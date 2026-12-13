"use client";
import { useEffect, useMemo, useState } from "react";
import { TOKENS } from "@/lib/tokens";
import type { SignalReport } from "@/lib/market";
import { CandleChart, PatternDots } from "./CandleChart";
import { VerdictStamp } from "./Verdict";
import { Receipts } from "./Receipts";
import { useWallet } from "./Wallet";
import { fmtPct, fmtPrice, useCountdown, useSignal } from "./useSignal";
import { parseStored, useStoredRaw, writeStored } from "@/lib/useStored";

// ---------------- paper journal (browser only) ----------------
interface PaperTrade {
  symbol: string;
  entryT: number;
  entry: number;
  exitT?: number;
  exit?: number;
  net?: number;
  fee?: number;
  how: "signal" | "manual";
}
interface Journal {
  start: number;
  equity: number;
  highWater: number;
  fees: number;
  trades: PaperTrade[];
  seen: Record<string, number>;
  follow: boolean;
}
const FEE = 0.005;
const fresh = (): Journal => ({ start: 1000, equity: 1000, highWater: 1000, fees: 0, trades: [], seen: {}, follow: true });

function useJournal() {
  const raw = useStoredRaw("ambertick-journal");
  const j = useMemo<Journal>(() => ({ ...fresh(), ...parseStored<Partial<Journal>>(raw, {}) }), [raw]);
  const save = (next: Journal) => writeStored("ambertick-journal", next);
  return [j, save] as const;
}

function openPos(j: Journal, symbol: string) {
  return j.trades.find((t) => t.symbol === symbol && t.exit === undefined);
}

function paperBuy(j: Journal, r: SignalReport, how: PaperTrade["how"]): Journal {
  if (openPos(j, r.token.symbol)) return j;
  const entry = r.price * (1 + r.cost.costPerSide);
  return { ...j, trades: [...j.trades, { symbol: r.token.symbol, entryT: Date.now(), entry, how }] };
}

function paperSell(j: Journal, r: SignalReport): Journal {
  const pos = openPos(j, r.token.symbol);
  if (!pos) return j;
  const exit = r.price * (1 - r.cost.costPerSide);
  const net = exit / pos.entry - 1;
  // each paper position uses a $250 slice of the account
  let equity = j.equity + 250 * net;
  let fee = 0;
  let highWater = j.highWater;
  if (equity > highWater) {
    fee = (equity - highWater) * FEE;
    equity -= fee;
    highWater = equity;
  }
  return {
    ...j,
    equity,
    highWater,
    fees: j.fees + fee,
    trades: j.trades.map((t) => (t === pos ? { ...t, exitT: Date.now(), exit, net, fee } : t)),
  };
}

// ---------------- board ----------------
export function Board({ embedded = false }: { embedded?: boolean }) {
  const [symbol, setSymbol] = useState("SOL");
  const { data, error, loading, reload } = useSignal(symbol, 120);
  const [journal, saveJournal] = useJournal();
  const [mode, setMode] = useState<"paper" | "sign">("paper");
  const nextAt = data ? data.updatedAt + data.nextRefreshInMs : null;
  const { text: countdown } = useCountdown(nextAt);
  const [explained, setExplained] = useState<{ key: string; text: string; source: string } | null>(null);
  const explainKey = data ? `${data.token.symbol}|${data.candleTime}|${data.cost.costPerSide}` : "";
  const explain = explained && explained.key === explainKey ? explained : null;

  useEffect(() => {
    if (!data) return;
    let alive = true;
    const key = `${data.token.symbol}|${data.candleTime}|${data.cost.costPerSide}`;
    fetch(`/api/explain?symbol=${data.token.symbol}&cost=${data.cost.costPerSide}`)
      .then((r) => r.json())
      .then((j) => alive && j.text && setExplained({ key, text: j.text, source: j.source }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [data?.token.symbol, data?.candleTime, data?.cost.costPerSide]); // eslint-disable-line react-hooks/exhaustive-deps

  // follow signals automatically, once per candle per token
  useEffect(() => {
    if (!data || !journal.follow) return;
    const key = data.token.symbol;
    if (journal.seen[key] === data.candleTime) return;
    let next: Journal = { ...journal, seen: { ...journal.seen, [key]: data.candleTime } };
    if (data.signal.action === "BUY") next = paperBuy(next, data, "signal");
    if (data.signal.action === "SELL") next = paperSell(next, data);
    saveJournal(next);
  }, [data?.candleTime, data?.token.symbol]); // eslint-disable-line react-hooks/exhaustive-deps

  const last = data?.rows.at(-1);
  const roundTrip = data ? data.cost.costPerSide * 2 : 0;
  const pos = data ? openPos(journal, data.token.symbol) : undefined;

  return (
    <div className={embedded ? undefined : "paper"} style={embedded ? undefined : { minHeight: "100vh", borderBottom: "1px solid var(--line)" }}>
      <div className={embedded ? undefined : "wrap"} style={embedded ? undefined : { padding: "28px 0 70px" }}>
        <div role="tablist" aria-label="Token" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 22 }}>
          {TOKENS.map((t) => (
            <button
              key={t.symbol}
              role="tab"
              aria-selected={t.symbol === symbol}
              type="button"
              onClick={() => setSymbol(t.symbol)}
              className="chip notranslate"
              style={{
                cursor: "pointer",
                fontWeight: 700,
                background: t.symbol === symbol ? "var(--amber)" : "var(--panel)",
                color: t.symbol === symbol ? "var(--amber-ink)" : "var(--ink-2)",
                borderColor: t.symbol === symbol ? "var(--amber)" : "var(--line)",
                transition: "background-color .2s ease, color .2s ease",
              }}
            >
              {t.symbol}
            </button>
          ))}
        </div>

        <div className="board-grid">
          <div style={{ display: "grid", gap: 18, minWidth: 0 }}>
            <div className="panel" style={{ padding: 22 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", alignItems: "flex-end" }}>
                <div>
                  <h1 className="display" style={{ fontSize: 40, margin: 0, fontWeight: 800 }}>
                    <span className="notranslate">{symbol}</span>{" "}
                    <span className="muted" style={{ fontSize: 22, fontWeight: 600 }}>
                      {TOKENS.find((t) => t.symbol === symbol)?.name}
                    </span>
                  </h1>
                  <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                    {data ? (
                      <>
                        {data.pool.name} on {data.pool.dex}, ${Math.round(data.pool.liquidityUsd).toLocaleString("en-US")} liquidity, 15-minute candles
                      </>
                    ) : (
                      "Loading pool"
                    )}
                  </p>
                </div>
                <div style={{ textAlign: "right" }}>
                  <p className="display notranslate" style={{ fontSize: 34, margin: 0, fontWeight: 800 }}>{data ? `$${fmtPrice(data.price)}` : "…"}</p>
                  <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                    Next candle closes in <b className="notranslate" style={{ color: "var(--ink)" }}>{data ? countdown : "--:--"}</b>
                    <button type="button" onClick={reload} className="chip" style={{ marginLeft: 8, cursor: "pointer", padding: "3px 8px", fontSize: 12 }} disabled={loading}>
                      {loading ? "Refreshing" : "Refresh"}
                    </button>
                  </p>
                </div>
              </div>
              <div style={{ margin: "16px -4px 6px" }}>
                {data && data.token.symbol === symbol ? <CandleChart rows={data.rows} height={300} label={`${symbol} candles`} /> : <div className="skeleton" style={{ height: 300 }} />}
              </div>
              <div style={{ display: "flex", gap: 16, fontSize: 13, flexWrap: "wrap" }} className="muted">
                <span><i style={{ display: "inline-block", width: 10, height: 10, background: "var(--green)", borderRadius: 2 }} /> trend up and strengthening</span>
                <span><i style={{ display: "inline-block", width: 10, height: 10, background: "var(--red)", borderRadius: 2 }} /> trend down and strengthening</span>
                <span><i style={{ display: "inline-block", width: 10, height: 10, background: "var(--amber)", borderRadius: 2 }} /> momentum fading</span>
                <span>faded candles: flat market</span>
              </div>
              {error && <p className="down" role="alert">{error}</p>}
            </div>

            <div className="panel" style={{ padding: 22, display: "grid", gap: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
                {data ? <VerdictStamp action={data.signal.action} stampKey={`${data.token.symbol}-${data.candleTime}`} size={1.15} /> : <span className="skeleton" style={{ width: 140, height: 64, display: "inline-block" }} />}
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                    <PatternDots pattern={data?.signal.pattern} size={26} />
                    {data && (
                      <span className="muted notranslate" style={{ fontSize: 13 }}>
                        candle closed {new Date(data.candleTime * 1000 + 15 * 60000).toISOString().slice(11, 16)} UTC, ADX {last?.adx.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p style={{ margin: 0, color: "var(--ink-2)" }}>{data?.signal.reason ?? "Reading candles"}</p>
                </div>
              </div>
              {data?.rawSignal.action !== data?.signal.action && data && (
                <p style={{ margin: 0, fontSize: 14 }} className="amber">
                  The pattern said {data.rawSignal.action.toLowerCase()}. The cost check turned it into a skip.
                </p>
              )}
              <div style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <p style={{ margin: "0 0 4px", fontSize: 13, fontWeight: 700, color: "var(--ink-2)" }}>In plain words</p>
                <p style={{ margin: 0, fontSize: 15 }}>{explain ? explain.text : <span className="skeleton" style={{ display: "block", height: 40 }} />}</p>
                {explain && <p className="muted" style={{ margin: "4px 0 0", fontSize: 12 }}>{explain.source === "groq" ? "Written by an LLM on Groq from the numbers above." : "From the signal engine."}</p>}
              </div>
            </div>

            <div className="panel" style={{ padding: 22 }}>
              <h2 className="display" style={{ fontSize: 24, margin: "0 0 12px" }}>Signal receipts on devnet</h2>
              <Receipts symbol={symbol} />
            </div>
          </div>

          <aside style={{ display: "grid", gap: 18, alignContent: "start", minWidth: 0 }}>
            <div className="panel" style={{ padding: 20 }}>
              <h2 className="display" style={{ fontSize: 22, margin: "0 0 4px" }}>Cost check</h2>
              <p className="muted" style={{ fontSize: 13, margin: "0 0 14px" }}>Live Jupiter quote for $250 against the past average move on this pool.</p>
              {data ? (
                <>
                  <Meter label="Round-trip swap cost now" signed={false} value={roundTrip} max={Math.max(roundTrip, Math.abs(data.backtest.avgGross), 0.004) * 1.25} colour="var(--red)" />
                  <Meter label="Average move per past trade" value={data.backtest.avgGross} max={Math.max(roundTrip, Math.abs(data.backtest.avgGross), 0.004) * 1.25} colour={data.backtest.avgGross > roundTrip ? "var(--green)" : "var(--amber)"} />
                  <p style={{ fontSize: 14, margin: "10px 0 0" }}>
                    {data.backtest.avgGross > roundTrip ? (
                      <span className="up">Past moves beat the cost. Buy signals here pass.</span>
                    ) : (
                      <span className="amber">Past moves were smaller than the cost. Buy signals here become skips.</span>
                    )}
                  </p>
                  <p className="muted" style={{ fontSize: 12.5, margin: "8px 0 0" }}>
                    Route: {data.cost.route.join(" then ")}. Price impact {data.cost.priceImpactPct.toFixed(3)}%.
                  </p>
                </>
              ) : (
                <div className="skeleton" style={{ height: 110 }} />
              )}
            </div>

            <div className="panel" style={{ padding: 20 }}>
              <h2 className="display" style={{ fontSize: 22, margin: "0 0 10px" }}>This pool, last {data ? Math.round(data.backtest.days) : "…"} days</h2>
              {data ? (
                <dl className="stats">
                  <dt>Held the token</dt>
                  <dd className={data.backtest.buyHold >= 0 ? "up" : "down"}>{fmtPct(data.backtest.buyHold)}</dd>
                  <dt>Rule alone</dt>
                  <dd className={data.backtest.netReturn >= 0 ? "up" : "down"}>{fmtPct(data.backtest.netReturn)}</dd>
                  <dt>With cost check</dt>
                  <dd className="amber">{fmtPct(data.backtest.gated.netReturn)}</dd>
                  <dt>Trades, win rate</dt>
                  <dd>
                    {data.backtest.count}, {(data.backtest.winRate * 100).toFixed(0)}%
                  </dd>
                  <dt>Taken, skipped</dt>
                  <dd>
                    {data.backtest.gated.taken}, {data.backtest.gated.skipped}
                  </dd>
                  <dt>Worst drop, rule alone</dt>
                  <dd className={data.backtest.maxDrawdown > 0.0005 ? "down" : undefined}>{data.backtest.maxDrawdown > 0.0005 ? `−${(data.backtest.maxDrawdown * 100).toFixed(1)}%` : "none"}</dd>
                </dl>
              ) : (
                <div className="skeleton" style={{ height: 150 }} />
              )}
            </div>

            <div className="panel" style={{ padding: 20 }}>
              <div role="tablist" aria-label="Mode" style={{ display: "flex", gap: 6, background: "var(--panel-2)", padding: 4, borderRadius: 12, marginBottom: 14 }}>
                {(["paper", "sign"] as const).map((m) => (
                  <button key={m} role="tab" aria-selected={mode === m} type="button" onClick={() => setMode(m)} style={{ flex: 1, padding: "8px 10px", borderRadius: 9, border: 0, font: "inherit", fontWeight: 700, fontSize: 14, cursor: "pointer", background: mode === m ? "var(--panel)" : "transparent", color: mode === m ? "var(--ink)" : "var(--muted)", boxShadow: mode === m ? "0 2px 10px -4px rgba(0,0,0,.4)" : "none", transition: "all .2s ease" }}>
                    {m === "paper" ? "Paper trading" : "Sign a swap"}
                  </button>
                ))}
              </div>
              {mode === "paper" ? (
                <PaperPanel journal={journal} save={saveJournal} data={data} pos={pos} />
              ) : (
                <SignPanel data={data} />
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Meter({ label, value, max, colour, signed = true }: { label: string; value: number; max: number; colour: string; signed?: boolean }) {
  const w = Math.max(2, (Math.abs(value) / (max || 1)) * 100);
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
        <span className="muted">{label}</span>
        <b>{signed ? fmtPct(value, 2) : `${(value * 100).toFixed(2)}%`}</b>
      </div>
      <div style={{ height: 8, borderRadius: 6, background: "var(--panel-2)", overflow: "hidden", marginTop: 4 }}>
        <div key={`${label}-${value}`} className="bar" style={{ height: "100%", width: `${Math.min(100, w)}%`, background: colour, borderRadius: 6 }} />
      </div>
    </div>
  );
}

function PaperPanel({ journal, save, data, pos }: { journal: Journal; save: (j: Journal) => void; data: SignalReport | null; pos?: PaperTrade }) {
  const closed = journal.trades.filter((t) => t.exit !== undefined).slice(-6).reverse();
  const open = journal.trades.filter((t) => t.exit === undefined);
  const pnl = journal.equity - journal.start;
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span className="muted" style={{ fontSize: 13 }}>Paper account</span>
        <b className="display notranslate" style={{ fontSize: 26 }}>
          ${journal.equity.toFixed(2)}
        </b>
      </div>
      <p style={{ margin: 0, fontSize: 13 }} className="muted">
        <span className={pnl >= 0 ? "up" : "down"}>{pnl >= 0 ? "+" : "−"}${Math.abs(pnl).toFixed(2)}</span> since start, ${journal.fees.toFixed(2)} paid in 0.5% profit fees. Each position uses $250.
      </p>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
        <input type="checkbox" checked={journal.follow} onChange={(e) => save({ ...journal, follow: e.target.checked })} />
        Follow buy and sell signals while this tab is open
      </label>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="btn btn-ghost" style={{ flex: 1, padding: "9px 10px" }} disabled={!data || !!pos} onClick={() => data && save(paperBuy(journal, data, "manual"))}>
          Paper buy
        </button>
        <button type="button" className="btn btn-ghost" style={{ flex: 1, padding: "9px 10px" }} disabled={!data || !pos} onClick={() => data && save(paperSell(journal, data))}>
          Paper sell
        </button>
      </div>
      {open.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, fontSize: 13, display: "grid", gap: 4 }}>
          {open.map((t) => (
            <li key={t.entryT} className="notranslate">
              Open {t.symbol} at ${fmtPrice(t.entry)} ({t.how})
            </li>
          ))}
        </ul>
      )}
      {closed.length > 0 && (
        <table className="proof-table" style={{ fontSize: 13 }}>
          <thead>
            <tr>
              <th>Trade</th>
              <th>Net</th>
              <th>Fee</th>
            </tr>
          </thead>
          <tbody>
            {closed.map((t) => (
              <tr key={t.entryT}>
                <td className="notranslate">{t.symbol} ${fmtPrice(t.entry)} to ${fmtPrice(t.exit ?? 0)}</td>
                <td className={(t.net ?? 0) >= 0 ? "up" : "down"}>{fmtPct(t.net ?? 0, 2)}</td>
                <td>${(t.fee ?? 0).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <button type="button" className="muted" style={{ background: "none", border: 0, font: "inherit", fontSize: 12, cursor: "pointer", textAlign: "left", padding: 0, textDecoration: "underline" }} onClick={() => save(fresh())}>
        Reset paper account
      </button>
    </div>
  );
}

interface SwapResult {
  side: string;
  quote: { inAmount: string; outAmount: string; priceImpactPct: number; route: string[] };
  transaction: string;
  simulation: { ok: boolean; error: unknown; hint: string | null; computeUnits: number | null; jupiterRan: boolean };
}

function SignPanel({ data }: { data: SignalReport | null }) {
  const { address, open, signAndSend } = useWallet();
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [usd, setUsd] = useState(5);
  const [qty, setQty] = useState(0.05);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<SwapResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sig, setSig] = useState<string | null>(null);
  const token = data?.token;
  const outText = useMemo(() => {
    if (!res || !token) return "";
    return res.side === "BUY" ? `${(Number(res.quote.outAmount) / 10 ** token.decimals).toLocaleString("en-US", { maximumSignificantDigits: 6 })} ${token.symbol}` : `${(Number(res.quote.outAmount) / 1e6).toFixed(2)} USDC`;
  }, [res, token]);

  if (!address)
    return (
      <div style={{ display: "grid", gap: 10 }}>
        <p style={{ margin: 0, fontSize: 14, color: "var(--ink-2)" }}>
          Connect a wallet to build a real Jupiter swap for it. Ambertick simulates the swap on mainnet first, then your wallet asks you to approve it.
        </p>
        <button type="button" className="btn btn-amber" onClick={open}>
          Connect wallet
        </button>
      </div>
    );

  async function build() {
    if (!token) return;
    setBusy(true);
    setErr(null);
    setRes(null);
    setSig(null);
    try {
      const r = await fetch("/api/swap", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol: token.symbol, side, usd, amount: qty, wallet: address }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setRes(j);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not build the swap.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!res) return;
    setBusy(true);
    setErr(null);
    try {
      setSig(await signAndSend(res.transaction));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "The wallet did not send the swap.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 6 }}>
        {(["BUY", "SELL"] as const).map((s) => (
          <button key={s} type="button" onClick={() => setSide(s)} className="chip" style={{ cursor: "pointer", flex: 1, justifyContent: "center", fontWeight: 700, background: side === s ? (s === "BUY" ? "var(--green)" : "var(--red)") : "var(--panel)", color: side === s ? "#fff" : "var(--ink-2)" }}>
            {s === "BUY" ? `Buy ${token?.symbol ?? ""} with USDC` : `Sell ${token?.symbol ?? ""} for USDC`}
          </button>
        ))}
      </div>
      <label style={{ fontSize: 14, display: "grid", gap: 4 }}>
        {side === "BUY" ? "Amount in USDC" : `Amount of ${token?.symbol ?? "token"}`}
        <input type="number" min={0} step="any" value={side === "BUY" ? usd : qty} onChange={(e) => (side === "BUY" ? setUsd(Number(e.target.value)) : setQty(Number(e.target.value)))} style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--panel-2)", color: "var(--ink)", font: "inherit" }} />
      </label>
      <button type="button" className="btn btn-ghost" onClick={build} disabled={busy || !token}>
        {busy && !res ? "Building and simulating" : "Build and simulate on mainnet"}
      </button>
      {err && <p className="down" role="alert" style={{ margin: 0, fontSize: 14 }}>{err}</p>}
      {res && (
        <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, fontSize: 14, animation: "rise-in .3s ease both" }}>
          <p style={{ margin: "0 0 6px" }}>
            You would get about <b className="notranslate">{outText}</b> via {res.quote.route.join(" then ")}.
          </p>
          <p style={{ margin: "0 0 6px" }} className={res.simulation.ok ? "up" : "amber"}>
            {res.simulation.ok ? `Simulation passed: Jupiter ran, ${res.simulation.computeUnits?.toLocaleString("en-US")} compute units.` : `Simulation failed. ${res.simulation.hint ?? ""}`}
          </p>
          <button type="button" className="btn btn-amber" onClick={send} disabled={busy || !res.simulation.ok} style={{ width: "100%", justifyContent: "center" }}>
            {busy ? "Waiting for your wallet" : "Approve in wallet and send on mainnet"}
          </button>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 12 }}>This is a real mainnet swap with your own funds. Your wallet shows the details before anything is sent.</p>
        </div>
      )}
      {sig && (
        <p className="up" style={{ margin: 0, fontSize: 14 }}>
          Sent.{" "}
          <a href={`https://solscan.io/tx/${sig}`} target="_blank" rel="noreferrer" className="notranslate">
            {sig.slice(0, 10)}… on Solscan
          </a>
        </p>
      )}
    </div>
  );
}
