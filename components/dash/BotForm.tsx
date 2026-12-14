"use client";
import { useEffect, useState } from "react";
import { TOKENS } from "@/lib/tokens";
import { STRATEGY_HELP, STRATEGY_LABEL, botStore, newBot, type Bot, type StrategyKind } from "@/lib/bots";
import { LineChart } from "./LineChart";
import type { StrategyResult } from "@/lib/engine.mjs";

interface Preview {
  costPerSide: number;
  days: number;
  candles: number;
  pool: { name: string; dex: string };
  result: StrategyResult;
  hold: [number, number][];
}

export interface FormValues {
  name: string;
  symbol: string;
  strategy: StrategyKind;
  budgetUsd: number;
  takeProfit: number;
  stopAtr: number;
  useGate: boolean;
  minEdge: number;
  dcaEvery: number;
  dcaMax: number;
  mode: "paper" | "sign";
  dailyLossCap: number;
}

export const DEFAULTS: FormValues = {
  name: "",
  symbol: "SOL",
  strategy: "tricandle",
  budgetUsd: 250,
  takeProfit: 0,
  stopAtr: 2,
  useGate: true,
  minEdge: 0,
  dcaEvery: 16,
  dcaMax: 4,
  mode: "paper",
  dailyLossCap: 0.05,
};

export function previewQuery(v: Pick<FormValues, "symbol" | "strategy" | "takeProfit" | "stopAtr" | "useGate" | "minEdge" | "dcaEvery" | "dcaMax">) {
  return `/api/backtest?symbol=${v.symbol}&strategy=${v.strategy}&tp=${v.takeProfit}&sl=${v.stopAtr}&gate=${v.useGate ? 1 : 0}&edge=${v.minEdge}&every=${v.dcaEvery}&slices=${v.dcaMax}`;
}

export function useStrategyPreview(v: Parameters<typeof previewQuery>[0]) {
  const [res, setRes] = useState<{ q: string; data: Preview | null; err: string | null } | null>(null);
  const q = previewQuery(v);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(q);
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        if (alive) setRes({ q, data: j, err: null });
      } catch (e) {
        const err = e instanceof Error ? e.message : "Preview failed.";
        if (alive) setRes((prev) => ({ q, data: prev?.data ?? null, err }));
      }
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);
  return { data: res?.data ?? null, err: res?.err ?? null, busy: res?.q !== q };
}

export function PreviewPanel({ data, err, busy, title = "Preview on real candles" }: { data: Preview | null; err: string | null; busy: boolean; title?: string }) {
  const r = data?.result;
  return (
    <div className="panel card-pad" style={{ position: "relative" }} aria-busy={busy}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
        <h2 className="card-title">{title}</h2>
        <span className="muted" style={{ fontSize: 12.5 }}>{busy ? "Running" : data ? `${data.candles.toLocaleString("en-US")} candles, ${Math.round(data.days)} days, ${data.pool.name}` : ""}</span>
      </div>
      {err && <p className="down">{err}</p>}
      {data && r ? (
        <div style={{ opacity: busy ? 0.55 : 1, transition: "opacity .2s ease" }}>
          <LineChart
            key={JSON.stringify(r.opts)}
            series={[
              { label: "This bot", colour: "var(--amber)", points: r.curve },
              { label: "Holding the token", colour: "var(--muted)", points: data.hold, dashed: true },
            ]}
          />
          <dl className="stats" style={{ marginTop: 14 }}>
            <dt>Net result after costs and fee</dt>
            <dd className={Math.abs(r.netReturn) < 0.00005 ? undefined : r.netReturn > 0 ? "up" : "down"}>{Math.abs(r.netReturn) < 0.00005 ? "0.00%" : `${r.netReturn > 0 ? "+" : "−"}${Math.abs(r.netReturn * 100).toFixed(2)}%`}</dd>
            <dt>Holding the token instead</dt>
            <dd className={r.buyHold >= 0 ? "up" : "down"}>{`${r.buyHold >= 0 ? "+" : "−"}${Math.abs(r.buyHold * 100).toFixed(1)}%`}</dd>
            <dt>Trades taken, skipped for cost</dt>
            <dd>
              {r.count}, {r.skipped}
            </dd>
            <dt>Win rate</dt>
            <dd>{r.count ? `${(r.winRate * 100).toFixed(0)}%` : "no trades"}</dd>
            <dt>Worst drop</dt>
            <dd className={r.maxDrawdown > 0.0005 ? "down" : undefined}>{r.maxDrawdown > 0.0005 ? `−${(r.maxDrawdown * 100).toFixed(1)}%` : "none"}</dd>
            <dt>Swap cost per side now</dt>
            <dd>{(data.costPerSide * 100).toFixed(2)}%</dd>
          </dl>
          {r.trades.length > 0 && (
            <details style={{ marginTop: 12 }}>
              <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 700 }}>Last {Math.min(10, r.trades.length)} trades</summary>
              <table className="proof-table" style={{ fontSize: 13, marginTop: 6 }}>
                <thead>
                  <tr>
                    <th>Entry (UTC)</th>
                    <th>Exit</th>
                    <th>Net</th>
                  </tr>
                </thead>
                <tbody>
                  {r.trades.slice(-10).reverse().map((t) => (
                    <tr key={t.entryT}>
                      <td className="notranslate">{new Date(t.entryT * 1000).toISOString().slice(5, 16).replace("T", " ")}</td>
                      <td>{t.exitReason}</td>
                      <td className={t.net >= 0 ? "up" : "down"}>{`${t.net >= 0 ? "+" : "−"}${Math.abs(t.net * 100).toFixed(2)}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </div>
      ) : (
        !err && <div className="skeleton" style={{ height: 320 }} />
      )}
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />;
}

export function BotForm({ initial, onSaved, editId }: { initial?: Partial<FormValues>; onSaved: (id: string) => void; editId?: string }) {
  const [v, setV] = useState<FormValues>({ ...DEFAULTS, ...initial });
  const set = <K extends keyof FormValues>(k: K, val: FormValues[K]) => setV((s) => ({ ...s, [k]: val }));
  const preview = useStrategyPreview(v);

  function save() {
    const name = v.name.trim() || `${v.symbol} ${STRATEGY_LABEL[v.strategy].toLowerCase()}`;
    if (editId) {
      botStore.update(editId, (b: Bot) => ({ ...b, ...v, name }));
      onSaved(editId);
      return;
    }
    const b = newBot({ ...v, name });
    botStore.add(b);
    onSaved(b.id);
  }

  return (
    <div className="grid-2">
      <form
        className="panel card-pad"
        style={{ display: "grid", gap: 18, alignContent: "start" }}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="field" htmlFor="bot-name">
          Bot name
          <input id="bot-name" name="name" className="input" value={v.name} placeholder={`${v.symbol} ${STRATEGY_LABEL[v.strategy].toLowerCase()}`} onChange={(e) => set("name", e.target.value)} maxLength={40} />
        </label>

        <div className="field">
          Token
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {TOKENS.map((t) => (
              <button key={t.symbol} type="button" aria-pressed={v.symbol === t.symbol} onClick={() => set("symbol", t.symbol)} className="chip notranslate" style={{ cursor: "pointer", fontWeight: 700, background: v.symbol === t.symbol ? "var(--amber)" : "var(--panel-2)", color: v.symbol === t.symbol ? "var(--amber-ink)" : "var(--ink-2)", borderColor: v.symbol === t.symbol ? "var(--amber)" : "var(--line)" }}>
                {t.symbol}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          Strategy
          <div className="seg" role="group" aria-label="Strategy">
            {(Object.keys(STRATEGY_LABEL) as StrategyKind[]).map((k) => (
              <button key={k} type="button" aria-pressed={v.strategy === k} onClick={() => set("strategy", k)}>
                {STRATEGY_LABEL[k]}
              </button>
            ))}
          </div>
          <small>{STRATEGY_HELP[v.strategy]}</small>
        </div>

        <div className="grid-3" style={{ gap: 12 }}>
          <label className="field" htmlFor="bot-budget">
            Budget (USD)
            <input id="bot-budget" name="budgetUsd" className="input" type="number" min={10} step={10} value={v.budgetUsd} onChange={(e) => set("budgetUsd", Math.max(10, Number(e.target.value) || 10))} />
          </label>
          <label className="field" htmlFor="bot-tp">
            Take profit
            <select id="bot-tp" name="takeProfit" className="select" value={v.takeProfit} onChange={(e) => set("takeProfit", Number(e.target.value))}>
              <option value={0}>Off</option>
              {[0.01, 0.02, 0.03, 0.05, 0.08, 0.12].map((x) => (
                <option key={x} value={x}>+{x * 100}%</option>
              ))}
            </select>
          </label>
          <label className="field" htmlFor="bot-sl">
            Stop loss
            <select id="bot-sl" name="stopAtr" className="select" value={v.stopAtr} onChange={(e) => set("stopAtr", Number(e.target.value))}>
              <option value={0}>Off</option>
              {[1, 1.5, 2, 3, 4].map((x) => (
                <option key={x} value={x}>{x} x ATR</option>
              ))}
            </select>
          </label>
        </div>

        {v.strategy === "dca" && (
          <div className="grid-3" style={{ gap: 12, gridTemplateColumns: "1fr 1fr" }}>
            <label className="field" htmlFor="bot-dca-every">
              Buy every
              <select id="bot-dca-every" name="dcaEvery" className="select" value={v.dcaEvery} onChange={(e) => set("dcaEvery", Number(e.target.value))}>
                {[4, 8, 16, 32, 96].map((x) => (
                  <option key={x} value={x}>{x * 15 >= 60 ? `${(x * 15) / 60} h` : `${x * 15} min`}</option>
                ))}
              </select>
            </label>
            <label className="field" htmlFor="bot-dca-max">
              Max slices
              <select id="bot-dca-max" name="dcaMax" className="select" value={v.dcaMax} onChange={(e) => set("dcaMax", Number(e.target.value))}>
                {[2, 3, 4, 6, 8].map((x) => (
                  <option key={x} value={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
        )}

        <div className="panel" style={{ padding: 14, background: "var(--panel-2)", display: "grid", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <div>
              <b>Cost check</b>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Skip a buy when earlier trades on this pool averaged less than the live round-trip swap cost.</p>
            </div>
            <Switch checked={v.useGate} onChange={(x) => set("useGate", x)} label="Cost check" />
          </div>
          {v.useGate && (
            <label className="field" htmlFor="bot-min-edge">
              Extra edge required on top of cost
              <select id="bot-min-edge" name="minEdge" className="select" value={v.minEdge} onChange={(e) => set("minEdge", Number(e.target.value))}>
                {[0, 0.001, 0.002, 0.005].map((x) => (
                  <option key={x} value={x}>{x === 0 ? "None" : `+${(x * 100).toFixed(1)}%`}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="grid-3" style={{ gap: 12, gridTemplateColumns: "1fr 1fr" }}>
          <div className="field">
            Execution
            <div className="seg" role="group" aria-label="Execution">
              <button type="button" aria-pressed={v.mode === "paper"} onClick={() => set("mode", "paper")}>Paper</button>
              <button type="button" aria-pressed={v.mode === "sign"} onClick={() => set("mode", "sign")}>Wallet approval</button>
            </div>
            <small>{v.mode === "paper" ? "Simulated fills at the live Jupiter cost." : "Each signal asks you to approve a Jupiter swap in your wallet."}</small>
          </div>
          <label className="field" htmlFor="bot-daily-loss">
            Daily loss cap
            <select id="bot-daily-loss" name="dailyLossCap" className="select" value={v.dailyLossCap} onChange={(e) => set("dailyLossCap", Number(e.target.value))}>
              <option value={0}>Off</option>
              {[0.02, 0.05, 0.1].map((x) => (
                <option key={x} value={x}>{x * 100}% of budget</option>
              ))}
            </select>
            <small>The bot pauses itself for the day when hit.</small>
          </label>
        </div>

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", borderTop: "1px solid var(--line)", paddingTop: 16 }}>
          <button type="submit" className="btn btn-amber">{editId ? "Save changes" : "Create and start bot"}</button>
        </div>
      </form>

      <div style={{ position: "sticky", top: 86, alignSelf: "start" }}>
        <PreviewPanel {...preview} />
      </div>
    </div>
  );
}
