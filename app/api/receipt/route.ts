import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { buildReport } from "@/lib/market";
import { findToken } from "@/lib/tokens";

export const runtime = "nodejs";
export const maxDuration = 30;

const DEVNET = process.env.SOLANA_DEVNET_RPC || "https://api.devnet.solana.com";
const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const PREFIX = "ambertick/v1";

function stamper(): Keypair | null {
  const raw = process.env.DEVNET_STAMPER_SECRET;
  if (!raw) return null;
  try {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  } catch {
    return null;
  }
}

function stamperAddress(): string | null {
  return process.env.NEXT_PUBLIC_STAMPER_ADDRESS || stamper()?.publicKey.toBase58() || null;
}

interface Receipt {
  signature: string;
  slot: number;
  blockTime: number | null;
  symbol: string;
  candleTime: number;
  action: string;
  pattern: string;
  price: string;
  digest: string;
}

function parse(sig: { signature: string; slot: number; blockTime?: number | null; memo?: string | null }): Receipt | null {
  if (!sig.memo) return null;
  const text = sig.memo.replace(/^\[\d+\]\s*/, "");
  if (!text.startsWith(PREFIX)) return null;
  const [, symbol, candleTime, action, pattern, price, digest] = text.split("|");
  return { signature: sig.signature, slot: sig.slot, blockTime: sig.blockTime ?? null, symbol, candleTime: Number(candleTime), action, pattern, price, digest };
}

async function recent(conn: Connection, addr: string, limit = 40): Promise<Receipt[]> {
  const sigs = await conn.getSignaturesForAddress(new PublicKey(addr), { limit });
  return sigs.map(parse).filter((r): r is Receipt => r !== null);
}

export async function GET() {
  const addr = stamperAddress();
  if (!addr) return NextResponse.json({ address: null, receipts: [], note: "Receipts are switched off on this server." });
  try {
    const conn = new Connection(DEVNET, "confirmed");
    const receipts = await recent(conn, addr);
    return NextResponse.json({ address: addr, cluster: "devnet", receipts }, { headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=60" } });
  } catch (e) {
    return NextResponse.json({ address: addr, receipts: [], error: e instanceof Error ? e.message : "Devnet read failed." }, { status: 502 });
  }
}

/** Seal the current signal for a token on devnet. The server recomputes the signal; it never trusts the browser's copy. */
export async function POST(req: Request) {
  const kp = stamper();
  if (!kp) return NextResponse.json({ error: "Receipts are switched off on this server." }, { status: 503 });
  let symbol = "SOL";
  try {
    symbol = (await req.json()).symbol ?? "SOL";
  } catch {}
  const token = findToken(symbol);
  if (!token) return NextResponse.json({ error: "Unknown token." }, { status: 400 });
  try {
    const report = await buildReport(token, 3);
    const conn = new Connection(DEVNET, "confirmed");
    const existing = (await recent(conn, kp.publicKey.toBase58(), 60)).find((r) => r.symbol === token.symbol && r.candleTime === report.candleTime);
    if (existing) return NextResponse.json({ receipt: existing, reused: true });

    const pattern = (report.signal.pattern ?? []).map((c) => c[0]).join("");
    const payload = {
      symbol: token.symbol,
      pool: report.pool.address,
      candleTime: report.candleTime,
      action: report.signal.action,
      pattern,
      price: report.price,
      costPerSide: report.cost.costPerSide,
      rows: report.rows.map((r) => [r.t, r.o, r.h, r.l, r.c, r.colour]),
    };
    const digest = createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 32);
    const memo = [PREFIX, token.symbol, report.candleTime, report.signal.action, pattern || "-", report.price.toPrecision(6), digest].join("|");

    const tx = new Transaction().add(new TransactionInstruction({ programId: MEMO, keys: [], data: Buffer.from(memo, "utf8") }));
    tx.feePayer = kp.publicKey;
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
    tx.recentBlockhash = blockhash;
    tx.sign(kp);
    const signature = await conn.sendRawTransaction(tx.serialize());
    await conn.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
    return NextResponse.json({
      reused: false,
      receipt: { signature, symbol: token.symbol, candleTime: report.candleTime, action: report.signal.action, pattern, price: report.price.toPrecision(6), digest },
      payload,
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not write the receipt." }, { status: 502 });
  }
}
