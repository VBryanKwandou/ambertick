import { NextResponse } from "next/server";
import { buildReport } from "@/lib/market";
import { findToken } from "@/lib/tokens";

export const runtime = "nodejs";
export const maxDuration = 30;

const memo = new Map<string, string>();

// What each field means, so the model cannot read HOLD as "keep your position" or past backtest trades as the reader's own.
const SYSTEM = [
  "You explain one Ambertick signal to a retail trader in two or three short sentences of plain English.",
  "Meaning of action: BUY = the green, green, amber pattern fired and earlier trades of the rule on this pool beat the swap cost.",
  "SELL = the red, red, amber exit pattern fired. HOLD = no pattern on the last closed 15-minute candle, so the rule does nothing; it is not advice to keep or open a position.",
  "SKIP = the buy pattern fired, but earlier trades of the rule on this pool averaged less than the live round-trip swap cost, so the buy is skipped. WAIT = not enough candles yet.",
  "pastTrades, pastWinRatePct and pastAvgMoveBeforeCostsPct describe the rule's own simulated trades on this pool over the last `days` days, never the reader's trades.",
  "ADX below 20 means a flat market, 20 to 40 a clear trend, above 40 a strong trend.",
  "Use only the numbers given and no more than three of them. Say 'the rule', not 'you'. No advice, no hype, no emoji, no predictions. Mention the round-trip swap cost when the action is SKIP.",
].join(" ");

/** A plain-English read of the current signal, written by an LLM from the numbers only. */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const token = findToken(params.get("symbol") ?? "SOL");
  if (!token) return NextResponse.json({ error: "Unknown token." }, { status: 400 });
  // the per-side cost the board is showing; same bounds as liveCost
  const shown = Number(params.get("cost"));
  const cost = Number.isFinite(shown) && shown >= 0.0005 && shown <= 0.05 ? shown : undefined;
  try {
    const r = await buildReport(token, 6, cost);
    const key = `${token.symbol}:${r.candleTime}:${r.cost.costPerSide.toFixed(5)}`;
    // memo holds only LLM-written texts, so a hit is still Groq's wording
    if (memo.has(key)) return NextResponse.json({ text: memo.get(key), source: "groq" });
    const facts = {
      token: token.symbol,
      action: r.signal.action,
      engineReason: r.signal.reason,
      lastThreeColours: r.signal.pattern,
      adx: Number(r.rows.at(-1)?.adx.toFixed(1)),
      price: r.price,
      swapCostRoundTripPct: Number((r.cost.costPerSide * 200).toFixed(3)),
      pastTrades: r.backtest.count,
      pastWinRatePct: Number((r.backtest.winRate * 100).toFixed(0)),
      pastAvgMoveBeforeCostsPct: Number((r.backtest.avgGross * 100).toFixed(2)),
      holdingReturnPct: Number((r.backtest.buyHold * 100).toFixed(1)),
      days: Number(r.backtest.days.toFixed(0)),
    };
    const fallback = r.signal.reason;
    const key2 = process.env.GROQ_API_KEY;
    if (!key2) return NextResponse.json({ text: fallback, source: "engine" });
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key2}` },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
        temperature: 0.2,
        // gpt-oss thinks before it answers; the thinking counts against this budget, so keep it low and the budget roomy
        reasoning_effort: "low",
        max_completion_tokens: 1024,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: JSON.stringify(facts) },
        ],
      }),
      cache: "no-store",
    });
    if (!res.ok) return NextResponse.json({ text: fallback, source: "engine" });
    const data = await res.json();
    const choice = data?.choices?.[0];
    const text: string | undefined = choice?.message?.content?.trim();
    // an empty or cut-off answer falls back to the engine's own reason, labelled as such and never cached
    if (!text || choice?.finish_reason === "length") return NextResponse.json({ text: fallback, source: "engine" });
    memo.set(key, text);
    return NextResponse.json({ text, source: "groq" }, { headers: { "Cache-Control": "public, s-maxage=300" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Explain failed." }, { status: 502 });
  }
}
