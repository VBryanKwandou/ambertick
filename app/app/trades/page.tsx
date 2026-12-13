"use client";
import { useMemo, useState } from "react";
import { useBots } from "@/lib/bots";
import { fmtPrice } from "@/components/useSignal";
import { parseStored, useStoredRaw } from "@/lib/useStored";

interface ManualTrade { symbol: string; entryT: number; entry: number; exitT?: number; exit?: number; net?: number; fee?: number; how: string }

export default function TradesPage() {
  const { bots } = useBots();
  const journalRaw = useStoredRaw("ambertick-journal");
  const manual = useMemo(() => parseStored<{ trades?: ManualTrade[] }>(journalRaw, {}).trades ?? [], [journalRaw]);
  const [filter, setFilter] = useState("all");
  const rows = [
    ...bots.flatMap((b) => b.trades.map((t) => ({ source: b.name, symbol: b.symbol, entryT: t.entryT, exitT: t.exitT, entry: t.entry, exit: t.exit, net: t.net, fee: t.fee, reason: t.reason ?? "", open: false }))),
    ...bots.filter((b) => b.position).map((b) => ({ source: b.name, symbol: b.symbol, entryT: b.position!.entryT, exitT: undefined, entry: b.position!.entry, exit: undefined, net: undefined, fee: undefined, reason: "open", open: true })),
    ...manual.map((t) => ({ source: "Manual paper", symbol: t.symbol, entryT: t.entryT, exitT: t.exitT, entry: t.entry, exit: t.exit, net: t.net, fee: t.fee, reason: t.exit === undefined ? "open" : t.how, open: t.exit === undefined })),
  ]
    .filter((r) => filter === "all" || (filter === "open" ? r.open : !r.open))
    .sort((a, b) => (b.exitT ?? b.entryT) - (a.exitT ?? a.entryT));
  const closed = rows.filter((r) => !r.open);
  const total = closed.reduce((s, r) => s + (r.net ?? 0), 0);
  const fees = closed.reduce((s, r) => s + (r.fee ?? 0), 0);

  function exportCsv() {
    const head = "source,symbol,entry_time,exit_time,entry,exit,net_pct,fee_usd,reason";
    const body = rows.map((r) => [r.source, r.symbol, new Date(r.entryT).toISOString(), r.exitT ? new Date(r.exitT).toISOString() : "", r.entry, r.exit ?? "", r.net !== undefined ? (r.net * 100).toFixed(3) : "", (r.fee ?? 0).toFixed(4), r.reason].join(","));
    const blob = new Blob([[head, ...body].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ambertick-trades.csv";
    a.click();
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Trades and journal</h1>
          <p>Bot trades and manual paper trades in one list, with costs and fees already taken out.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <div className="seg" role="group" aria-label="Filter">
            {["all", "open", "closed"].map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f[0].toUpperCase() + f.slice(1)}</button>
            ))}
          </div>
          <button type="button" className="btn btn-ghost" onClick={exportCsv} disabled={!rows.length}>Export CSV</button>
        </div>
      </div>
      <div className="kpis" style={{ gridTemplateColumns: "repeat(3, minmax(0,1fr))" }}>
        <div className="panel kpi"><p className="k">Closed trades</p><p className="v">{closed.length}</p></div>
        <div className="panel kpi"><p className="k">Sum of trade returns</p><p className={`v ${total >= 0 ? "up" : "down"}`}>{(total * 100).toFixed(2)}%</p></div>
        <div className="panel kpi"><p className="k">Fees</p><p className="v notranslate">${fees.toFixed(2)}</p></div>
      </div>
      <div className="panel card-pad" style={{ overflowX: "auto" }}>
        {rows.length ? (
          <table className="proof-table" style={{ fontSize: 14 }}>
            <thead>
              <tr><th>Source</th><th>Token</th><th>Opened (UTC)</th><th>Closed</th><th>Entry</th><th>Exit</th><th>Why</th><th>Net</th><th>Fee</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.source}-${r.entryT}-${i}`}>
                  <td>{r.source}</td>
                  <td className="notranslate"><b>{r.symbol}</b></td>
                  <td className="notranslate">{new Date(r.entryT).toISOString().slice(5, 16).replace("T", " ")}</td>
                  <td className="notranslate">{r.exitT ? new Date(r.exitT).toISOString().slice(5, 16).replace("T", " ") : "open"}</td>
                  <td className="notranslate">${fmtPrice(r.entry)}</td>
                  <td className="notranslate">{r.exit ? `$${fmtPrice(r.exit)}` : ""}</td>
                  <td>{r.reason}</td>
                  <td className={(r.net ?? 0) >= 0 ? "up" : "down"}>{r.net !== undefined ? `${(r.net * 100).toFixed(2)}%` : ""}</td>
                  <td>{r.fee !== undefined ? `$${r.fee.toFixed(2)}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted" style={{ margin: 0 }}>No trades yet. Bots trade when their rule fires and the cost check passes, which in a falling market can take a while.</p>
        )}
      </div>
    </>
  );
}
