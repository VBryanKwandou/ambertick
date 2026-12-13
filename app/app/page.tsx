"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { botPnl, botStore, useBots } from "@/lib/bots";
import type { SignalReport } from "@/lib/market";
import { Icon } from "@/components/dash/Icon";
import { PatternDots } from "@/components/CandleChart";
import { Receipts } from "@/components/Receipts";
import { fmtPrice } from "@/components/useSignal";

const ACTION_CLASS: Record<string, string> = { BUY: "up", SELL: "down", SKIP: "amber", HOLD: "muted", WAIT: "muted" };
const KIND_CLASS: Record<string, string> = { buy: "up", sell: "down", skip: "amber", hold: "muted", info: "muted", approval: "amber" };

export default function Overview() {
  const { bots, settings } = useBots();
  const watch = [...new Set([...bots.map((b) => b.symbol), "SOL", "JUP", "WIF", "BONK"])].slice(0, 6);
  const [sig, setSig] = useState<Record<string, SignalReport | "err">>({});
  const [status, setStatus] = useState<{ name: string; ok: boolean; ms: number; detail: string }[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      for (const s of watch) {
        try {
          const r = await fetch(`/api/signal?symbol=${s}&view=20`);
          const j = await r.json();
          if (alive) setSig((m) => ({ ...m, [s]: r.ok ? j : "err" }));
        } catch {
          if (alive) setSig((m) => ({ ...m, [s]: "err" }));
        }
      }
    })();
    fetch("/api/status")
      .then((r) => r.json())
      .then((j) => alive && setStatus(j.services))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [watch.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const equity = bots.reduce((s, b) => s + b.equity, 0);
  const budget = bots.reduce((s, b) => s + b.budgetUsd, 0);
  const pnl = bots.reduce((s, b) => s + botPnl(b), 0);
  const fees = bots.reduce((s, b) => s + b.fees, 0);
  const running = bots.filter((b) => b.status === "running").length;
  const open = bots.filter((b) => b.position).length;
  const events = bots
    .flatMap((b) => b.events.map((e) => ({ ...e, bot: b.name, symbol: b.symbol })))
    .sort((a, b) => b.t - a.t)
    .slice(0, 40);
  const skips = bots.reduce((n, b) => n + b.events.filter((e) => e.kind === "skip").length, 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Overview</h1>
          <p>Every bot here runs on paper or asks your wallet to approve. Nothing trades on its own with your money.</p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" className="btn btn-ghost" onClick={() => botStore.settings({ killSwitch: !settings.killSwitch })} style={settings.killSwitch ? { borderColor: "var(--red)", color: "var(--red)" } : undefined}>
            <Icon name={settings.killSwitch ? "play" : "pause"} size={16} />
            {settings.killSwitch ? "Resume all bots" : "Stop all bots"}
          </button>
          <Link href="/app/bots/new" className="btn btn-amber">
            <Icon name="plus" size={16} /> New bot
          </Link>
        </div>
      </div>

      <div className="kpis">
        <div className="panel kpi">
          <p className="k">Paper balance</p>
          <p className="v notranslate">${equity.toFixed(2)}</p>
          <p className="s">across {bots.length} bot{bots.length === 1 ? "" : "s"}, started with ${budget.toFixed(0)}</p>
        </div>
        <div className="panel kpi">
          <p className="k">Profit and loss</p>
          <p className={`v notranslate ${pnl >= 0 ? "up" : "down"}`}>
            {pnl >= 0 ? "+" : "−"}${Math.abs(pnl).toFixed(2)}
          </p>
          <p className="s">after swap costs and fees</p>
        </div>
        <div className="panel kpi">
          <p className="k">Bots</p>
          <p className="v">
            {running}
            <span className="muted" style={{ fontSize: 18 }}> running</span>
          </p>
          <p className="s">
            {open} holding a position, {skips} buys skipped for cost
          </p>
        </div>
        <div className="panel kpi">
          <p className="k">Fees owed</p>
          <p className="v notranslate">${fees.toFixed(2)}</p>
          <p className="s">0.5% of net profit above the high-water mark</p>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 18 }}>
        <div className="panel card-pad" style={{ overflowX: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 className="card-title">Watchlist</h2>
            <Link href="/app/signals" className="muted" style={{ fontSize: 13 }}>
              Open live signals
            </Link>
          </div>
          <table className="proof-table" style={{ fontSize: 14 }}>
            <thead>
              <tr>
                <th>Token</th>
                <th>Price</th>
                <th>Last 3</th>
                <th>Signal</th>
                <th>Round trip</th>
                <th>Past edge</th>
              </tr>
            </thead>
            <tbody>
              {watch.map((s) => {
                const r = sig[s];
                if (!r)
                  return (
                    <tr key={s}>
                      <td><b>{s}</b></td>
                      <td colSpan={5}><span className="skeleton" style={{ display: "block", height: 18 }} /></td>
                    </tr>
                  );
                if (r === "err")
                  return (
                    <tr key={s}>
                      <td><b>{s}</b></td>
                      <td colSpan={5} className="muted">Data unavailable right now</td>
                    </tr>
                  );
                return (
                  <tr key={s}>
                    <td><b className="notranslate">{s}</b></td>
                    <td className="notranslate">${fmtPrice(r.price)}</td>
                    <td><PatternDots pattern={r.signal.pattern} size={16} /></td>
                    <td className={ACTION_CLASS[r.signal.action]} style={{ fontWeight: 800 }}>{r.signal.action}</td>
                    <td>{(r.cost.costPerSide * 200).toFixed(2)}%</td>
                    <td className={r.backtest.avgGross > r.cost.costPerSide * 2 ? "up" : "amber"}>{(r.backtest.avgGross * 100).toFixed(2)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="panel card-pad">
          <h2 className="card-title">Activity</h2>
          {events.length ? (
            <ul className="feed">
              {events.map((e, i) => (
                <li key={`${e.t}-${i}`}>
                  <span className="muted notranslate">{new Date(e.t).toISOString().slice(11, 16)} UTC</span>
                  <span className={`tag ${KIND_CLASS[e.kind]}`}>{e.kind}</span>
                  <span>{e.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No activity yet. Bots write here every time a candle closes.</p>
          )}
        </div>
      </div>

      <div className="grid-2">
        <div className="panel card-pad">
          <h2 className="card-title">Recent devnet receipts</h2>
          <Receipts compact />
        </div>
        <div className="panel card-pad">
          <h2 className="card-title">Services</h2>
          {!status && [0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 36, marginBottom: 8 }} />)}
          {status?.map((s) => (
            <div key={s.name} className="row-line" style={{ fontSize: 14 }}>
              <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                <span className={s.ok ? "up" : "down"}>
                  <Icon name={s.ok ? "check" : "x"} size={16} />
                </span>
                <b>{s.name}</b>
              </span>
              <span className="muted" style={{ textAlign: "right" }}>
                {s.detail} <span className="notranslate">({s.ms} ms)</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
