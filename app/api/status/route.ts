import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 20;

async function probe(name: string, fn: () => Promise<string>) {
  const t = performance.now();
  try {
    const detail = await fn();
    return { name, ok: true, ms: Math.round(performance.now() - t), detail };
  } catch (e) {
    return { name, ok: false, ms: Math.round(performance.now() - t), detail: e instanceof Error ? e.message : "failed" };
  }
}

/** Health of every service the bot depends on. No secrets in the output. */
export async function GET() {
  const key = process.env.COINGECKO_API_KEY;
  const stamper = process.env.NEXT_PUBLIC_STAMPER_ADDRESS;
  const results = await Promise.all([
    probe("CoinGecko API", async () => {
      if (!key) throw new Error("key not set");
      const r = await fetch("https://pro-api.coingecko.com/api/v3/ping", { headers: { "x-cg-pro-api-key": key }, cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return "key accepted";
    }),
    probe("Jupiter quote API", async () => {
      const r = await fetch("https://lite-api.jup.ag/swap/v1/quote?inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&outputMint=So11111111111111111111111111111111111111112&amount=1000000&slippageBps=50", { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      return `1 USDC = ${(Number(j.outAmount) / 1e9).toFixed(5)} SOL`;
    }),
    probe("Solana mainnet RPC", async () => {
      const r = await fetch(process.env.SOLANA_MAINNET_RPC || "https://api.mainnet-beta.solana.com", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getSlot" }), cache: "no-store" });
      const j = await r.json();
      return `slot ${j.result}`;
    }),
    probe("Solana devnet receipts", async () => {
      if (!stamper) throw new Error("signer not set");
      const r = await fetch(process.env.SOLANA_DEVNET_RPC || "https://api.devnet.solana.com", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBalance", params: [stamper] }), cache: "no-store" });
      const j = await r.json();
      return `signer holds ${(j.result.value / 1e9).toFixed(4)} devnet SOL`;
    }),
    probe("Groq explanations", async () => {
      if (!process.env.GROQ_API_KEY) throw new Error("key not set, engine text used");
      return "enabled";
    }),
  ]);
  return NextResponse.json({ checkedAt: Date.now(), services: results }, { headers: { "Cache-Control": "public, s-maxage=30" } });
}
