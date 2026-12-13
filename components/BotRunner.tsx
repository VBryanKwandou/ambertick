"use client";
import { useEffect, useRef } from "react";
import { botStore, type Bot, type BotEvent } from "@/lib/bots";
import type { SignalReport } from "@/lib/market";

const FEE = 0.005;

function notify(title: string, body: string) {
  if (!botStore.get().settings.notify || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, icon: "/icon.svg" });
  } catch {}
}

function push(b: Bot, e: Omit<BotEvent, "t">): Bot {
  return { ...b, events: [{ t: Date.now(), ...e }, ...b.events].slice(0, 120) };
}

function invested(b: Bot) {
  if (!b.position) return 0;
  return b.strategy === "dca" ? (b.budgetUsd / b.dcaMax) * b.position.slices : b.equity;
}

function closePos(b: Bot, r: SignalReport, reason: string, px?: number): Bot {
  if (!b.position) return b;
  const exit = (px ?? r.price) * (1 - r.cost.costPerSide);
  const net = exit / b.position.entry - 1;
  let equity = b.equity + invested(b) * net;
  let fee = 0;
  let highWater = b.highWater;
  if (equity > highWater) {
    fee = (equity - highWater) * FEE;
    equity -= fee;
    highWater = equity;
  }
  const { stop: _s, candlesHeld: _c, ...trade } = b.position;
  void _s;
  void _c;
  const done = { ...trade, exitT: r.candleTime * 1000, exit, net, fee, reason };
  const nb = { ...b, equity, highWater, fees: b.fees + fee, position: null, trades: [done, ...b.trades].slice(0, 200) };
  return push(nb, { kind: "sell", text: `Sold ${b.symbol} at $${exit.toPrecision(5)} (${reason}), ${net >= 0 ? "+" : ""}${(net * 100).toFixed(2)}% after costs.` });
}

function openPos(b: Bot, r: SignalReport, why: string): Bot {
  const last = r.rows.at(-1)!;
  const entry = r.price * (1 + r.cost.costPerSide);
  const stop = b.stopAtr > 0 && Number.isFinite(last.atr) ? r.price - b.stopAtr * last.atr : 0;
  const nb = { ...b, position: { entryT: r.candleTime * 1000, entry, slices: 1, stop, candlesHeld: 0 } };
  return push(nb, { kind: "buy", text: `Bought ${b.symbol} at $${entry.toPrecision(5)}: ${why}` });
}

function gateFails(b: Bot, r: SignalReport) {
  if (!b.useGate) return false;
  return r.backtest.count < 3 || r.backtest.avgGross <= r.cost.costPerSide * 2 + b.minEdge;
}

function todayLoss(b: Bot) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return b.trades.filter((t) => (t.exitT ?? 0) >= start.getTime()).reduce((s, t) => s + Math.min(0, (t.net ?? 0) * (b.budgetUsd / (b.strategy === "dca" ? b.dcaMax / t.slices : 1))), 0);
}

/** Apply one closed candle to one bot. Exported for the bot detail page's "step now" button. */
export function stepBot(b: Bot, r: SignalReport): Bot {
  if (r.candleTime <= b.lastCandle) return b;
  let nb: Bot = { ...b, lastCandle: r.candleTime };
  const rows = r.rows;
  const last = rows.at(-1)!;
  const prev = rows.at(-2);

  if (nb.dailyLossCap > 0 && -todayLoss(nb) >= nb.dailyLossCap * nb.budgetUsd) {
    return push({ ...nb, status: "paused" }, { kind: "info", text: `Paused: today's losses reached the ${(nb.dailyLossCap * 100).toFixed(0)}% daily cap.` });
  }

  // exits first: stop and take-profit on the candle that just closed
  if (nb.position) {
    nb = { ...nb, position: { ...nb.position, candlesHeld: nb.position.candlesHeld + 1 } };
    const p = nb.position!;
    if (p.stop > 0 && last.l <= p.stop) return closePos(nb, r, "stop", p.stop);
    if (nb.takeProfit > 0 && last.h >= p.entry * (1 + nb.takeProfit)) return closePos(nb, r, "take-profit", p.entry * (1 + nb.takeProfit));
  }

  const signMode = nb.mode === "sign";
  const wantBuy = (why: string) => {
    if (gateFails(nb, r)) {
      return push(nb, { kind: "skip", text: `Skipped a ${nb.symbol} buy: past moves averaged ${(r.backtest.avgGross * 100).toFixed(2)}%, a round trip costs ${(r.cost.costPerSide * 200).toFixed(2)}%.` });
    }
    if (signMode) {
      notify(`Ambertick: ${nb.symbol} buy`, `${nb.name} wants to buy. Approve the swap on the Signals page.`);
      return push(nb, { kind: "approval", text: `Buy signal for ${nb.symbol}. Open Signals, choose Sign a swap and approve it in your wallet.` });
    }
    notify(`Ambertick: ${nb.symbol} buy`, `${nb.name} opened a paper position.`);
    return openPos(nb, r, why);
  };
  const wantSell = (why: string) => {
    if (signMode) {
      notify(`Ambertick: ${nb.symbol} sell`, `${nb.name} wants to sell.`);
      return push(nb, { kind: "approval", text: `Sell signal for ${nb.symbol}: ${why}. Approve the swap in your wallet.` });
    }
    return closePos(nb, r, "signal");
  };

  if (nb.strategy === "tricandle") {
    const raw = r.rawSignal.action;
    if (raw === "BUY" && !nb.position) return wantBuy("green, green, amber.");
    if (raw === "SELL" && nb.position) return wantSell("red, red, amber");
    return push(nb, { kind: "hold", text: `${nb.symbol}: ${r.rawSignal.reason}` });
  }
  if (nb.strategy === "trend") {
    if (!nb.position && last.colour === "green" && prev?.colour !== "green" && last.emaFast > last.emaSlow && !last.sideways) return wantBuy("first strong green candle in an uptrend.");
    if (nb.position && last.colour === "red") return wantSell("first strong red candle");
    return push(nb, { kind: "hold", text: `${nb.symbol}: no trend entry or exit on this candle.` });
  }
  // dca
  const idx = Math.floor(r.candleTime / 900);
  if (idx % nb.dcaEvery === 0 && !last.sideways) {
    if (!nb.position) return wantBuy(`interval buy, slice 1 of ${nb.dcaMax}.`);
    if (nb.position.slices < nb.dcaMax && !signMode) {
      const p = nb.position;
      const px = r.price * (1 + r.cost.costPerSide);
      const entry = (p.entry * p.slices + px) / (p.slices + 1);
      return push({ ...nb, position: { ...p, entry, slices: p.slices + 1 } }, { kind: "buy", text: `Added slice ${p.slices + 1} of ${nb.dcaMax} at $${px.toPrecision(5)}. Average $${entry.toPrecision(5)}.` });
    }
  }
  return push(nb, { kind: "hold", text: `${nb.symbol}: waiting for the next interval.` });
}

/** Runs every running bot when a new 15-minute candle closes, while the dashboard is open. */
export function BotRunner() {
  const busy = useRef(false);
  useEffect(() => {
    const tick = async () => {
      if (busy.current) return;
      const { bots, settings } = botStore.get();
      if (settings.killSwitch) return;
      const running = bots.filter((b) => b.status === "running");
      const symbols = [...new Set(running.map((b) => b.symbol))];
      if (!symbols.length) return;
      busy.current = true;
      try {
        for (const s of symbols) {
          const r = await fetch(`/api/signal?symbol=${s}&view=40`);
          if (!r.ok) continue;
          const rep: SignalReport = await r.json();
          for (const b of botStore.get().bots.filter((x) => x.symbol === s && x.status === "running")) {
            if (rep.candleTime > b.lastCandle) botStore.update(b.id, (cur) => stepBot(cur, rep));
          }
        }
      } finally {
        busy.current = false;
      }
    };
    tick();
    const id = setInterval(tick, 45_000);
    return () => clearInterval(id);
  }, []);
  return null;
}
