import { NextResponse } from "next/server";
import { strategyReport } from "@/lib/market";
import { findToken } from "@/lib/tokens";

export const runtime = "nodejs";
export const maxDuration = 30;

const clamp = (v: string | null, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, n)) : d;
};

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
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
    return NextResponse.json(report, { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Backtest failed." }, { status: 502 });
  }
}
