"use client";
import Link from "next/link";
import { STRATEGY_LABEL, botPnl, botStore, useBots } from "@/lib/bots";
import { Icon } from "@/components/dash/Icon";

export default function BotsPage() {
  const { bots } = useBots();
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">My bots</h1>
          <p>Bots live in this browser. They run while the dashboard is open, or all day through the launcher on your own computer.</p>
        </div>
        <Link href="/app/bots/new" className="btn btn-amber">
          <Icon name="plus" size={16} /> New bot
        </Link>
      </div>
      {!bots.length && (
        <div className="panel card-pad">
          <p style={{ margin: "0 0 12px" }}>You have no bots yet.</p>
          <Link href="/app/bots/new" className="btn btn-amber">Create your first bot</Link>
        </div>
      )}
      <div className="grid-3">
        {bots.map((b, i) => {
          const pnl = botPnl(b);
          const last = b.events[0];
          return (
            <article key={b.id} className="panel card-pad" style={{ display: "grid", gap: 12, animation: `rise-in .4s ${i * 0.05}s ease both` }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <div>
                  <Link href={`/app/bots/${b.id}`} className="display" style={{ fontSize: 20, fontWeight: 800, textDecoration: "none" }}>{b.name}</Link>
                  <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                    <span className="notranslate">{b.symbol}</span>, {STRATEGY_LABEL[b.strategy]}, {b.mode === "paper" ? "paper" : "wallet approval"}
                  </p>
                </div>
                <span className={b.status === "running" ? "up" : "muted"} style={{ fontSize: 13, fontWeight: 700, display: "inline-flex", gap: 5, alignItems: "center", whiteSpace: "nowrap" }}>
                  <Icon name={b.status === "running" ? "play" : "pause"} size={12} fill />
                  {b.status === "running" ? "Running" : "Paused"}
                </span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <div>
                  <p className="muted" style={{ margin: 0, fontSize: 12 }}>Balance</p>
                  <b className="notranslate">${b.equity.toFixed(2)}</b>
                </div>
                <div>
                  <p className="muted" style={{ margin: 0, fontSize: 12 }}>P&amp;L</p>
                  <b className={pnl >= 0 ? "up" : "down"}>{pnl >= 0 ? "+" : "−"}${Math.abs(pnl).toFixed(2)}</b>
                </div>
                <div>
                  <p className="muted" style={{ margin: 0, fontSize: 12 }}>Trades</p>
                  <b>{b.trades.length}</b>
                </div>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 13, minHeight: 38 }}>{b.position ? `Holding since ${new Date(b.position.entryT).toISOString().slice(5, 16).replace("T", " ")} UTC at $${b.position.entry.toPrecision(5)}.` : last?.text}</p>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-ghost" style={{ padding: "8px 12px", flex: 1 }} onClick={() => botStore.toggle(b.id)}>
                  <Icon name={b.status === "running" ? "pause" : "play"} size={14} />
                  {b.status === "running" ? "Pause" : "Start"}
                </button>
                <Link href={`/app/bots/${b.id}`} className="btn btn-ghost" style={{ padding: "8px 12px", flex: 1, justifyContent: "center" }}>Details</Link>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
