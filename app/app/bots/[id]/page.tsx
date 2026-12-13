"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { STRATEGY_LABEL, botPnl, botStore, useBots } from "@/lib/bots";
import { Icon } from "@/components/dash/Icon";
import { BotForm } from "@/components/dash/BotForm";
import { stepBot } from "@/components/BotRunner";
import { CandleChart } from "@/components/CandleChart";
import { useSignal, fmtPrice, useCountdown } from "@/components/useSignal";

const KIND_CLASS: Record<string, string> = { buy: "up", sell: "down", skip: "amber", hold: "muted", info: "muted", approval: "amber" };

export default function BotDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { bots } = useBots();
  const bot = bots.find((b) => b.id === id);
  const [tab, setTab] = useState<"activity" | "trades" | "settings">("activity");
  const { data } = useSignal(bot?.symbol ?? "SOL", 64);
  const { text: countdown } = useCountdown(data ? data.updatedAt + data.nextRefreshInMs : null);

  if (!bot)
    return (
      <div className="panel card-pad">
        <p>This bot does not exist in this browser.</p>
        <Link href="/app/bots" className="btn btn-ghost">Back to my bots</Link>
      </div>
    );

  const pnl = botPnl(bot);
  const wins = bot.trades.filter((t) => (t.net ?? 0) > 0).length;
  const unreal = bot.position && data ? (data.price * (1 - data.cost.costPerSide)) / bot.position.entry - 1 : null;

  return (
    <>
      <div className="page-head">
        <div>
          <p style={{ margin: 0 }}>
            <Link href="/app/bots" className="muted" style={{ fontSize: 13 }}>My bots</Link>
          </p>
          <h1 className="display">{bot.name}</h1>
          <p>
            <span className="notranslate">{bot.symbol}</span>, {STRATEGY_LABEL[bot.strategy]}, {bot.mode === "paper" ? "paper trading" : "wallet approval"}, created {new Date(bot.createdAt).toISOString().slice(0, 10)}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-ghost" onClick={() => botStore.toggle(bot.id)}>
            <Icon name={bot.status === "running" ? "pause" : "play"} size={15} />
            {bot.status === "running" ? "Pause" : "Start"}
          </button>
          <button type="button" className="btn btn-ghost" disabled={!data} onClick={() => data && botStore.update(bot.id, (x) => stepBot({ ...x, lastCandle: Math.min(x.lastCandle, data.candleTime - 1) }, data))} title="Apply the last closed candle now">
            <Icon name="bolt" size={15} /> Check now
          </button>
          <button type="button" className="btn btn-ghost" style={{ color: "var(--red)" }} onClick={() => { botStore.remove(bot.id); router.push("/app/bots"); }}>
            <Icon name="trash" size={15} /> Delete
          </button>
        </div>
      </div>

      <div className="kpis">
        <div className="panel kpi">
          <p className="k">Balance</p>
          <p className="v notranslate">${bot.equity.toFixed(2)}</p>
          <p className="s">started with ${bot.budgetUsd}</p>
        </div>
        <div className="panel kpi">
          <p className="k">Realised P&amp;L</p>
          <p className={`v ${pnl >= 0 ? "up" : "down"}`}>{pnl >= 0 ? "+" : "−"}${Math.abs(pnl).toFixed(2)}</p>
          <p className="s">{bot.trades.length} trades, {bot.trades.length ? Math.round((wins / bot.trades.length) * 100) : 0}% won</p>
        </div>
        <div className="panel kpi">
          <p className="k">Position</p>
          <p className="v" style={{ fontSize: 24 }}>{bot.position ? `${bot.position.slices > 1 ? `${bot.position.slices} slices` : "Open"}` : "Flat"}</p>
          <p className="s">
            {bot.position ? (
              <>
                entry ${fmtPrice(bot.position.entry)}
                {unreal !== null && <span className={unreal >= 0 ? "up" : "down"}>, {unreal >= 0 ? "+" : "−"}{Math.abs(unreal * 100).toFixed(2)}% now</span>}
                {bot.position.stop > 0 && `, stop $${fmtPrice(bot.position.stop)}`}
              </>
            ) : (
              "waiting for an entry"
            )}
          </p>
        </div>
        <div className="panel kpi">
          <p className="k">Next check</p>
          <p className="v notranslate">{data ? countdown : "--:--"}</p>
          <p className="s">{bot.status === "running" ? "when the candle closes" : "paused"}</p>
        </div>
      </div>

      <div className="grid-2">
        <div style={{ display: "grid", gap: 18, alignContent: "start" }}>
          <div className="panel card-pad">
            <h2 className="card-title">
              <span className="notranslate">{bot.symbol}</span> now{data && <span className="muted" style={{ fontSize: 15, fontWeight: 600 }}> ${fmtPrice(data.price)}, signal {data.signal.action.toLowerCase()}</span>}
            </h2>
            {data ? <CandleChart rows={data.rows} height={200} /> : <div className="skeleton" style={{ height: 200 }} />}
          </div>
          <div className="panel card-pad">
            <div className="seg" role="tablist" style={{ marginBottom: 14 }}>
              {(["activity", "trades", "settings"] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
                  {t === "activity" ? "Activity" : t === "trades" ? "Trades" : "Settings"}
                </button>
              ))}
            </div>
            {tab === "activity" && (
              <ul className="feed">
                {bot.events.map((e, i) => (
                  <li key={`${e.t}-${i}`}>
                    <span className="muted notranslate">{new Date(e.t).toISOString().slice(11, 16)} UTC</span>
                    <span className={`tag ${KIND_CLASS[e.kind]}`}>{e.kind}</span>
                    <span>{e.text}</span>
                  </li>
                ))}
              </ul>
            )}
            {tab === "trades" &&
              (bot.trades.length ? (
                <table className="proof-table" style={{ fontSize: 14 }}>
                  <thead>
                    <tr>
                      <th>Closed (UTC)</th>
                      <th>Entry</th>
                      <th>Exit</th>
                      <th>Why</th>
                      <th>Net</th>
                      <th>Fee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bot.trades.map((t) => (
                      <tr key={t.entryT}>
                        <td className="notranslate">{new Date(t.exitT ?? 0).toISOString().slice(5, 16).replace("T", " ")}</td>
                        <td className="notranslate">${fmtPrice(t.entry)}</td>
                        <td className="notranslate">${fmtPrice(t.exit ?? 0)}</td>
                        <td>{t.reason}</td>
                        <td className={(t.net ?? 0) >= 0 ? "up" : "down"}>{((t.net ?? 0) * 100).toFixed(2)}%</td>
                        <td>${(t.fee ?? 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted">No closed trades yet.</p>
              ))}
            {tab === "settings" && <p className="muted" style={{ margin: 0 }}>Edit the settings in the form on the right. Saving keeps the bot&apos;s balance and history.</p>}
          </div>
        </div>
        <div>
          {tab === "settings" ? (
            <BotForm initial={bot} editId={bot.id} onSaved={() => setTab("activity")} />
          ) : (
            <div className="panel card-pad">
              <h2 className="card-title">Settings</h2>
              <dl className="stats">
                <dt>Strategy</dt>
                <dd>{STRATEGY_LABEL[bot.strategy]}</dd>
                <dt>Budget</dt>
                <dd>${bot.budgetUsd}</dd>
                <dt>Take profit</dt>
                <dd>{bot.takeProfit ? `+${bot.takeProfit * 100}%` : "Off"}</dd>
                <dt>Stop loss</dt>
                <dd>{bot.stopAtr ? `${bot.stopAtr} x ATR` : "Off"}</dd>
                <dt>Cost check</dt>
                <dd>{bot.useGate ? `On${bot.minEdge ? `, +${(bot.minEdge * 100).toFixed(1)}% edge` : ""}` : "Off"}</dd>
                {bot.strategy === "dca" && (
                  <>
                    <dt>Interval, slices</dt>
                    <dd>{bot.dcaEvery * 15} min, {bot.dcaMax}</dd>
                  </>
                )}
                <dt>Daily loss cap</dt>
                <dd>{bot.dailyLossCap ? `${bot.dailyLossCap * 100}%` : "Off"}</dd>
                <dt>Fees paid</dt>
                <dd>${bot.fees.toFixed(2)}</dd>
              </dl>
              <button type="button" className="btn btn-ghost" style={{ marginTop: 14 }} onClick={() => setTab("settings")}>Edit settings</button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
