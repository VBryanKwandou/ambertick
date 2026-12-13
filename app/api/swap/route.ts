import { NextResponse } from "next/server";
import { USDC, findToken } from "@/lib/tokens";

export const runtime = "nodejs";
export const maxDuration = 30;

const JUP = "https://lite-api.jup.ag/swap/v1";
const RPC = process.env.SOLANA_MAINNET_RPC || "https://api.mainnet-beta.solana.com";
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Builds a real Jupiter swap for the connected wallet and simulates it on mainnet.
 * The server never signs. The unsigned transaction goes back to the browser,
 * where the person approves it in their own wallet, or does not.
 */
export async function POST(req: Request) {
  let body: { symbol?: string; side?: string; usd?: number; amount?: number; wallet?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send JSON with symbol, side, usd and wallet." }, { status: 400 });
  }
  const token = findToken(body.symbol);
  if (!token) return NextResponse.json({ error: "Unknown token." }, { status: 400 });
  if (!body.wallet || !BASE58.test(body.wallet)) return NextResponse.json({ error: "Connect a Solana wallet first." }, { status: 400 });
  const side = body.side === "SELL" ? "SELL" : "BUY";
  const usd = Math.min(1000, Math.max(1, Number(body.usd) || 5));

  try {
    let inputMint: string, outputMint: string, amount: number;
    if (side === "BUY") {
      inputMint = USDC;
      outputMint = token.mint;
      amount = Math.round(usd * 1e6);
    } else {
      inputMint = token.mint;
      outputMint = USDC;
      const tokens = Number(body.amount);
      if (!tokens || tokens <= 0) return NextResponse.json({ error: "Say how many tokens to sell." }, { status: 400 });
      amount = Math.round(tokens * 10 ** token.decimals);
    }
    const qr = await fetch(`${JUP}/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amount}&slippageBps=50`, { cache: "no-store" });
    if (!qr.ok) throw new Error(`Jupiter quote failed (${qr.status}).`);
    const quote = await qr.json();
    const sr = await fetch(`${JUP}/swap`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ quoteResponse: quote, userPublicKey: body.wallet, wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true }),
      cache: "no-store",
    });
    if (!sr.ok) throw new Error(`Jupiter could not build the swap (${sr.status}).`);
    const swap = await sr.json();
    const sim = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "simulateTransaction",
        params: [swap.swapTransaction, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "processed" }],
      }),
      cache: "no-store",
    }).then((r) => r.json());
    const v = sim?.result?.value ?? {};
    const logs: string[] = v.logs ?? [];
    const errText = JSON.stringify(v.err ?? "");
    const insufficient = logs.some((l) => /insufficient/i.test(l)) || errText.includes("Insufficient");
    // the fee payer has no SOL (or no account at all) on mainnet
    const noFeeSol = /InvalidAccountForFee|AccountNotFound/.test(errText);
    return NextResponse.json({
      side,
      symbol: token.symbol,
      quote: {
        inAmount: quote.inAmount,
        outAmount: quote.outAmount,
        priceImpactPct: Number(quote.priceImpactPct) * 100,
        route: (quote.routePlan ?? []).map((r: { swapInfo: { label?: string } }) => r.swapInfo.label),
      },
      transaction: swap.swapTransaction,
      lastValidBlockHeight: swap.lastValidBlockHeight,
      simulation: {
        ok: v.err == null,
        error: v.err ?? null,
        hint: v.err == null ? null : noFeeSol ? "This wallet has no SOL on mainnet to pay the network fee." : insufficient ? "This wallet does not hold enough of the input token on mainnet." : "The swap would fail right now. Try again on the next candle.",
        computeUnits: v.unitsConsumed ?? null,
        jupiterRan: logs.some((l) => l.includes("JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4")),
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Swap build failed." }, { status: 502 });
  }
}
