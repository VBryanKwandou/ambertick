import { NextResponse } from "next/server";
import { strategyReport } from "@/lib/market";
import { findToken } from "@/lib/tokens";
import { PROOF, proofAll, proofFor } from "@/lib/proof";

export const runtime = "nodejs";
export const maxDuration = 60;

const clamp = (v: string | null, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, n)) : d;
};

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  // No strategy parameter: return the published proof model (fixed window, fixed pools, 0.2% per side).
  if (!q.get("strategy")) {
    const model = { model: "proof", costPerSide: PROOF.costPerSide, costNote: PROOF.costNote, stopAtr: PROOF.stopAtr, windowEnd: new Date(PROOF.end * 1000).toISOString(), candlesPerToken: PROOF.candles, data: "On-chain data provided by GeckoTerminal (CoinGecko API), https://www.geckoterminal.com" };
    const cache = { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } };
    try {
      const sym = (q.get("symbol") ?? "ALL").toUpperCase();
      if (sym === "ALL") return NextResponse.json({ ...model, ...(await proofAll()) }, cache);
      const t = findToken(sym);
      if (!t) return NextResponse.json({ error: "Unknown token." }, { status: 400 });
      return NextResponse.json({ ...model, ...(await proofFor(t)) }, cache);
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Backtest failed." }, { status: 502 });
    }
  }
  const token = findToken(q.get("symbol") ?? "SOL");
  if (!token) return NextResponse.json({ error: "Unknown token." }, { status: 400 });
  const strategy = (["tricandle", "trend", "dca"].includes(q.get("strategy") ?? "") ? q.get("strategy") : "tricandle") as "tricandle" | "trend" | "dca";
  try {
    const report = await strategyReport(token, {
      strategy,
      takeProfit: clamp(q.get("tp"), 0, 0.5, 0) ,
      stopAtr: clamp(q.get("sl"), 0, 10, 2),
      useGate: q.get("gate") !== "0",
      minEdge: clamp(q.get("edge"), 0, 0.05, 0),
      dcaEvery: Math.round(clamp(q.get("every"), 1, 96, 16)),
      dcaMax: Math.round(clamp(q.get("slices"), 1, 20, 4)),
    });
    return NextResponse.json({ model: "live", costNote: `Live cost: the gap between a Jupiter quote for a $250 swap and the pool price, plus 0.05%, never under 0.05%. ${(report.costPerSide * 100).toFixed(2)}% per side right now. Last 3,000 candles, so results move every 15 minutes.`, ...report }, { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Backtest failed." }, { status: 502 });
  }
}
