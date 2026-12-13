"use client";
import Link from "next/link";
import { botStore, useBots } from "@/lib/bots";

export default function RiskPage() {
  const { bots, settings } = useBots();
  const exposure = bots.filter((b) => b.position).reduce((s, b) => s + b.equity, 0);
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Risk controls</h1>
          <p>Limits that apply to every bot, checked before each candle is acted on.</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="panel card-pad" style={{ alignSelf: "start" }}>
          <div className="row-line">
            <div>
              <b>Stop all bots</b>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Freezes every bot immediately. Open paper positions stay as they are.</p>
            </div>
            <button type="button" role="switch" aria-checked={settings.killSwitch} aria-label="Stop all bots" className="switch" onClick={() => botStore.settings({ killSwitch: !settings.killSwitch })} />
          </div>
          <div className="row-line">
            <div>
              <b>Maximum running bots</b>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Starting another bot past this number pauses it.</p>
            </div>
            <select className="select" style={{ width: 100 }} value={settings.maxOpenBots} onChange={(e) => botStore.settings({ maxOpenBots: Number(e.target.value) })}>
              {[1, 3, 6, 10, 20].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="row-line">
            <div>
              <b>Cost check on every bot</b>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Turn the cost check on for all bots at once.</p>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => bots.forEach((b) => botStore.update(b.id, (x) => ({ ...x, useGate: true })))}>Apply to all</button>
          </div>
          <div className="row-line">
            <div>
              <b>2 x ATR stop on every bot</b>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>A stop two average candle ranges below entry.</p>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => bots.forEach((b) => botStore.update(b.id, (x) => ({ ...x, stopAtr: x.stopAtr || 2 })))}>Apply to all</button>
          </div>
        </div>
        <div className="panel card-pad" style={{ overflowX: "auto" }}>
          <h2 className="card-title">Per-bot limits</h2>
          <p className="muted" style={{ fontSize: 14, marginTop: 0 }}>Paper money in open positions: ${exposure.toFixed(2)}</p>
          <table className="proof-table" style={{ fontSize: 14 }}>
            <thead><tr><th>Bot</th><th>Stop</th><th>Take profit</th><th>Cost check</th><th>Daily cap</th></tr></thead>
            <tbody>
              {bots.map((b) => (
                <tr key={b.id}>
                  <td><Link href={`/app/bots/${b.id}`}>{b.name}</Link></td>
                  <td className={b.stopAtr ? undefined : "amber"}>{b.stopAtr ? `${b.stopAtr} x ATR` : "Off"}</td>
                  <td>{b.takeProfit ? `+${b.takeProfit * 100}%` : "Off"}</td>
                  <td className={b.useGate ? "up" : "amber"}>{b.useGate ? "On" : "Off"}</td>
                  <td>{b.dailyLossCap ? `${b.dailyLossCap * 100}%` : "Off"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
