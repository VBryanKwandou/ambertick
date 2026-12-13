"use client";
import { useBots } from "@/lib/bots";

export default function FeesPage() {
  const { bots } = useBots();
  const fees = bots.reduce((s, b) => s + b.fees, 0);
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Fees</h1>
          <p>One fee: 0.5% of net profit, charged only above each bot&apos;s previous best balance. No subscription, no fee on losses, no fee on volume.</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="panel card-pad" style={{ overflowX: "auto" }}>
          <h2 className="card-title">By bot</h2>
          <table className="proof-table" style={{ fontSize: 14 }}>
            <thead><tr><th>Bot</th><th>Start</th><th>Best balance</th><th>Now</th><th>Fees</th></tr></thead>
            <tbody>
              {bots.map((b) => (
                <tr key={b.id}>
                  <td>{b.name}</td>
                  <td className="notranslate">${b.budgetUsd.toFixed(2)}</td>
                  <td className="notranslate">${b.highWater.toFixed(2)}</td>
                  <td className="notranslate">${b.equity.toFixed(2)}</td>
                  <td className="notranslate">${b.fees.toFixed(4)}</td>
                </tr>
              ))}
              <tr><td><b>Total</b></td><td /><td /><td /><td className="notranslate"><b>${fees.toFixed(4)}</b></td></tr>
            </tbody>
          </table>
        </div>
        <div className="panel card-pad" style={{ alignSelf: "start" }}>
          <h2 className="card-title">How it is calculated</h2>
          <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 8, color: "var(--ink-2)", fontSize: 15 }}>
            <li>A trade closes. Its result is measured after the Jupiter swap cost on both sides.</li>
            <li>If the bot&apos;s balance is now above its best balance so far, 0.5% of the difference is the fee.</li>
            <li>The best balance moves up to the new balance after the fee.</li>
            <li>After a loss, nothing is charged until the balance climbs past the old best again.</li>
          </ol>
          <p className="muted" style={{ fontSize: 13, margin: "14px 0 0" }}>In this version the fee is calculated and shown, not collected. Paper bots never pay real money.</p>
        </div>
      </div>
    </>
  );
}
