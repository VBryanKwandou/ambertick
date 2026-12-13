"use client";
import { useCallback, useEffect, useState } from "react";

interface Receipt {
  signature: string;
  blockTime?: number | null;
  symbol: string;
  candleTime: number;
  action: string;
  pattern: string;
  price: string;
  digest: string;
}

const explorer = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
const COL: Record<string, string> = { g: "var(--green)", r: "var(--red)", a: "var(--amber)", n: "var(--muted)" };

export function Receipts({ symbol = "SOL", compact = false }: { symbol?: string; compact?: boolean }) {
  const [list, setList] = useState<Receipt[]>([]);
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string; sig?: string } | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/receipt");
      const j = await r.json();
      setList(j.receipts ?? []);
      setAddress(j.address ?? null);
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function seal() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/receipt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Sealing failed.");
      setMsg({
        tone: "ok",
        text: j.reused ? `This ${symbol} candle was already sealed. Here is its receipt.` : `Sealed the ${symbol} signal on Solana devnet.`,
        sig: j.receipt.signature,
      });
      await load();
    } catch (e) {
      setMsg({ tone: "err", text: e instanceof Error ? e.message : "Sealing failed." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <button type="button" className="btn btn-amber" onClick={seal} disabled={busy || !address}>
          {busy ? "Sealing on devnet" : `Seal the current ${symbol} signal`}
        </button>
        {address && (
          <a className="muted" style={{ fontSize: 13 }} href={`https://explorer.solana.com/address/${address}?cluster=devnet`} target="_blank" rel="noreferrer">
            Signer <span className="notranslate">{address.slice(0, 4)}…{address.slice(-4)}</span> on Solana Explorer
          </a>
        )}
      </div>
      {msg && (
        <p role="status" className={msg.tone === "ok" ? "up" : "down"} style={{ fontSize: 14, margin: "0 0 12px", animation: "rise-in .35s ease both" }}>
          {msg.text}{" "}
          {msg.sig && (
            <a href={explorer(msg.sig)} target="_blank" rel="noreferrer">
              View transaction
            </a>
          )}
        </p>
      )}
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
        {!loaded && [0, 1, 2].map((i) => <li key={i} className="skeleton" style={{ height: 50 }} />)}
        {loaded && !list.length && <li className="muted" style={{ fontSize: 14 }}>No receipts yet. Seal the first one.</li>}
        {list.slice(0, compact ? 5 : 12).map((r, i) => (
          <li key={r.signature} className="receipt" style={{ animation: `print-out .5s ${0.06 * i}s ease both` }}>
            <span className="display" style={{ fontWeight: 800, minWidth: 64 }}>{r.symbol}</span>
            <span style={{ display: "inline-flex", gap: 3 }} aria-label={`pattern ${r.pattern}`}>
              {(r.pattern === "-" ? "" : r.pattern).split("").map((c, k) => (
                <span key={k} style={{ width: 8, height: 18, borderRadius: 2, background: COL[c] ?? COL.n }} />
              ))}
            </span>
            <span style={{ fontWeight: 700, minWidth: 48 }}>{r.action}</span>
            <span className="muted notranslate" style={{ fontSize: 13 }}>
              {new Date(r.candleTime * 1000).toISOString().slice(5, 16).replace("T", " ")} UTC
            </span>
            <span className="muted notranslate" style={{ fontSize: 13 }}>${r.price}</span>
            <a href={explorer(r.signature)} target="_blank" rel="noreferrer" style={{ marginLeft: "auto", fontSize: 13 }} className="notranslate">
              {r.signature.slice(0, 6)}…
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
