"use client";
import { useState } from "react";
import { TOKENS } from "@/lib/tokens";
import { STRATEGY_LABEL, type StrategyKind } from "@/lib/bots";
import { DEFAULTS, PreviewPanel, useStrategyPreview } from "@/components/dash/BotForm";

export default function BacktestPage() {
  const [v, setV] = useState({ ...DEFAULTS });
  const on = useStrategyPreview({ ...v, useGate: true });
  const off = useStrategyPreview({ ...v, useGate: false });
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((s) => ({ ...s, [k]: val }));
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Backtest</h1>
          <p>The same strategy twice on the same candles: once with the cost check, once without. Fills at the next candle&apos;s open, live Jupiter cost on both sides, 0.5% fee on new profit.</p>
        </div>
      </div>
      <div className="panel card-pad" style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "end", marginBottom: 18 }}>
        <label className="field" style={{ minWidth: 140 }}>
          Token
          <select className="select" value={v.symbol} onChange={(e) => set("symbol", e.target.value)}>
            {TOKENS.map((t) => (
              <option key={t.symbol} value={t.symbol}>{t.symbol}, {t.name}</option>
            ))}
          </select>
        </label>
        <label className="field" style={{ minWidth: 190 }}>
          Strategy
          <select className="select" value={v.strategy} onChange={(e) => set("strategy", e.target.value as StrategyKind)}>
            {(Object.keys(STRATEGY_LABEL) as StrategyKind[]).map((k) => (
              <option key={k} value={k}>{STRATEGY_LABEL[k]}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Take profit
          <select className="select" value={v.takeProfit} onChange={(e) => set("takeProfit", Number(e.target.value))}>
            <option value={0}>Off</option>
            {[0.01, 0.02, 0.03, 0.05, 0.08].map((x) => (
              <option key={x} value={x}>+{x * 100}%</option>
            ))}
          </select>
        </label>
        <label className="field">
          Stop loss
          <select className="select" value={v.stopAtr} onChange={(e) => set("stopAtr", Number(e.target.value))}>
            <option value={0}>Off</option>
            {[1, 1.5, 2, 3, 4].map((x) => (
              <option key={x} value={x}>{x} x ATR</option>
            ))}
          </select>
        </label>
        {v.strategy === "dca" && (
          <label className="field">
            Buy every
            <select className="select" value={v.dcaEvery} onChange={(e) => set("dcaEvery", Number(e.target.value))}>
              {[4, 8, 16, 32, 96].map((x) => (
                <option key={x} value={x}>{x * 15 >= 60 ? `${(x * 15) / 60} h` : `${x * 15} min`}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="grid-2" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <PreviewPanel {...on} title="With cost check" />
        <PreviewPanel {...off} title="Without cost check" />
      </div>
    </>
  );
}
