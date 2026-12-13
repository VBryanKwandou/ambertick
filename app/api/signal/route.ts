import { NextResponse } from "next/server";
import { buildReport, msToNextCandle } from "@/lib/market";
import { findToken } from "@/lib/tokens";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = findToken(url.searchParams.get("symbol") ?? "SOL");
  if (!token) return NextResponse.json({ error: "Unknown token. Pick one from the list." }, { status: 400 });
  const view = Math.min(300, Math.max(24, Number(url.searchParams.get("view") ?? 96) || 96));
  try {
    const report = await buildReport(token, view);
    const fresh = Math.max(30, Math.floor(msToNextCandle() / 1000));
    return NextResponse.json(report, {
      headers: { "Cache-Control": `public, s-maxage=60, stale-while-revalidate=${fresh}` },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not build the signal." }, { status: 502 });
  }
}
