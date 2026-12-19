// Ambertick signal engine. Pure functions, no network. Shared by the web app, the bot loop and the tests.
// Candle format: [timestampSec, open, high, low, close, volumeUsd], oldest first.

export const RULES = {
  emaFast: 9,
  emaSlow: 21,
  adxPeriod: 14,
  adxSideways: 20,
  atrPeriod: 14,
  stopAtr: 2,
  botFeeOnProfit: 0.005,
};

/**
 * Merge candle pages fetched with before_timestamp: newest page first, newest candle first in each page.
 * before_timestamp is inclusive, so the oldest candle of a page comes back at the head of the next page.
 * Keep that overlap, and let the second copy win. Inside a page CoinGecko opens every candle at the
 * previous close, but the oldest candle of a page has no previous candle there and opens at its first trade.
 */
export function mergePages(pages, { end = Infinity, keep = Infinity } = {}) {
  const byTime = new Map();
  for (const page of pages) for (const c of page) if (c[0] < end) byTime.set(c[0], c);
  const list = [...byTime.values()].sort((a, b) => a[0] - b[0]);
  return keep === Infinity ? list : list.slice(-keep);
}

export function ema(values, n) {
  const k = 2 / (n + 1);
  const out = new Array(values.length).fill(NaN);
  let prev = NaN;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (i === n - 1) {
      let s = 0;
      for (let j = 0; j < n; j++) s += values[j];
      prev = s / n;
    } else if (i >= n) {
      prev = v * k + prev * (1 - k);
    }
    out[i] = i >= n - 1 ? prev : NaN;
  }
  return out;
}

export function macdHistogram(closes) {
  const fast = ema(closes, 12);
  const slow = ema(closes, 26);
  const line = closes.map((_, i) => fast[i] - slow[i]);
  const firstValid = line.findIndex((v) => Number.isFinite(v));
  const sig = new Array(closes.length).fill(NaN);
  if (firstValid >= 0) {
    const tail = ema(line.slice(firstValid), 9);
    for (let i = 0; i < tail.length; i++) sig[firstValid + i] = tail[i];
  }
  return line.map((v, i) => v - sig[i]);
}

// Wilder smoothing
function wilder(values, n) {
  const out = new Array(values.length).fill(NaN);
  let prev = NaN;
  for (let i = 1; i < values.length; i++) {
    if (i === n) {
      let s = 0;
      for (let j = 1; j <= n; j++) s += values[j];
      prev = s;
    } else if (i > n) {
      prev = prev - prev / n + values[i];
    }
    if (i >= n) out[i] = prev;
  }
  return out;
}

export function atrAdx(candles, n = RULES.adxPeriod) {
  const len = candles.length;
  const tr = new Array(len).fill(0);
  const pdm = new Array(len).fill(0);
  const ndm = new Array(len).fill(0);
  for (let i = 1; i < len; i++) {
    const [, , h, l] = candles[i];
    const [, , ph, pl, pc] = candles[i - 1];
    tr[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    const up = h - ph;
    const down = pl - l;
    pdm[i] = up > down && up > 0 ? up : 0;
    ndm[i] = down > up && down > 0 ? down : 0;
  }
  const str = wilder(tr, n);
  const spdm = wilder(pdm, n);
  const sndm = wilder(ndm, n);
  const dx = new Array(len).fill(NaN);
  const atr = new Array(len).fill(NaN);
  for (let i = n; i < len; i++) {
    atr[i] = str[i] / n;
    const pdi = (100 * spdm[i]) / str[i];
    const ndi = (100 * sndm[i]) / str[i];
    const sum = pdi + ndi;
    dx[i] = sum === 0 ? 0 : (100 * Math.abs(pdi - ndi)) / sum;
  }
  const adx = new Array(len).fill(NaN);
  let prev = NaN;
  for (let i = n; i < len; i++) {
    if (i === 2 * n - 1) {
      let s = 0;
      for (let j = n; j <= i; j++) s += dx[j];
      prev = s / n;
    } else if (i >= 2 * n) {
      prev = (prev * (n - 1) + dx[i]) / n;
    }
    if (i >= 2 * n - 1) adx[i] = prev;
  }
  return { atr, adx };
}

/**
 * Colour every candle.
 * green  = fast EMA above slow EMA and the MACD histogram is positive and growing
 * red    = fast EMA below slow EMA and the MACD histogram is negative and falling
 * amber  = anything else: momentum is fading
 */
export function colourCandles(candles) {
  const closes = candles.map((c) => c[4]);
  const fast = ema(closes, RULES.emaFast);
  const slow = ema(closes, RULES.emaSlow);
  const hist = macdHistogram(closes);
  const { atr, adx } = atrAdx(candles);
  return candles.map((c, i) => {
    const ready = i > 0 && [fast[i], slow[i], hist[i], hist[i - 1], adx[i]].every(Number.isFinite);
    let colour = "none";
    if (ready) {
      if (fast[i] > slow[i] && hist[i] > 0 && hist[i] >= hist[i - 1]) colour = "green";
      else if (fast[i] < slow[i] && hist[i] < 0 && hist[i] <= hist[i - 1]) colour = "red";
      else colour = "amber";
    }
    return {
      t: c[0], o: c[1], h: c[2], l: c[3], c: c[4], v: c[5],
      colour,
      emaFast: fast[i], emaSlow: slow[i], hist: hist[i], adx: adx[i], atr: atr[i],
      sideways: Number.isFinite(adx[i]) && adx[i] < RULES.adxSideways,
    };
  });
}

/** Signal on the last closed candle i. */
export function signalAt(rows, i) {
  if (i < 2) return { action: "WAIT", reason: "Not enough candles yet." };
  const a = rows[i - 2].colour, b = rows[i - 1].colour, c = rows[i].colour;
  const pattern = [a, b, c];
  if (rows[i].sideways) {
    return { action: "HOLD", pattern, reason: `Market is flat: ADX ${rows[i].adx.toFixed(1)} is under ${RULES.adxSideways}.` };
  }
  if (a === "green" && b === "green" && c === "amber") {
    return { action: "BUY", pattern, reason: "Two strong up candles, then the push paused. The rule buys the pause inside an uptrend." };
  }
  if (a === "red" && b === "red" && c === "amber") {
    return { action: "SELL", pattern, reason: "Two strong down candles, then the drop paused. The rule exits before the next leg down." };
  }
  return { action: "HOLD", pattern, reason: "No green-green-amber or red-red-amber pattern on the last three candles." };
}

/**
 * Long-only spot backtest. Entry and exit fill at the next candle's open.
 * costPerSide: fraction lost per swap (price impact + slippage + fees), e.g. 0.002 = 0.2%.
 */
export function backtest(rows, costPerSide = 0.002) {
  const trades = [];
  let pos = null;
  let equity = 1;
  let peak = 1;
  let maxDd = 0;
  let highWater = 1;
  let botFees = 0;
  for (let i = 2; i < rows.length - 1; i++) {
    const sig = signalAt(rows, i);
    const next = rows[i + 1];
    if (pos) {
      const stopHit = next.l <= pos.stop;
      if (sig.action === "SELL" || stopHit) {
        const exitPx = stopHit && sig.action !== "SELL" ? Math.min(pos.stop, next.o) : next.o;
        const gross = exitPx / pos.entry - 1;
        const net = (1 - costPerSide) * (1 + gross) * (1 - costPerSide) - 1;
        equity *= 1 + net;
        let fee = 0;
        if (equity > highWater) {
          fee = (equity - highWater) * RULES.botFeeOnProfit;
          equity -= fee;
          botFees += fee;
          highWater = equity;
        }
        trades.push({ entryT: pos.t, exitT: next.t, entry: pos.entry, exit: exitPx, gross, net, exitReason: stopHit && sig.action !== "SELL" ? "stop" : "signal", fee });
        pos = null;
      }
    } else if (sig.action === "BUY") {
      const atr = rows[i].atr;
      pos = { t: next.t, entry: next.o, stop: next.o - RULES.stopAtr * atr };
    }
    peak = Math.max(peak, equity);
    maxDd = Math.max(maxDd, 1 - equity / peak);
  }
  const wins = trades.filter((t) => t.net > 0).length;
  const first = rows.find((r) => r.colour !== "none") || rows[0];
  const last = rows[rows.length - 1];
  const avgNet = trades.length ? trades.reduce((s, t) => s + t.net, 0) / trades.length : 0;
  const avgGross = trades.length ? trades.reduce((s, t) => s + t.gross, 0) / trades.length : 0;
  return {
    trades,
    count: trades.length,
    winRate: trades.length ? wins / trades.length : 0,
    netReturn: equity - 1,
    buyHold: last.c / first.c - 1,
    maxDrawdown: maxDd,
    avgNet,
    avgGross,
    botFees,
    openPosition: pos,
    costPerSide,
  };
}

/** The gate: skip a BUY when the round-trip cost eats the historical edge. */
export function gate(signal, bt, liveCostPerSide) {
  if (signal.action !== "BUY") return { ...signal, gated: false };
  const roundTrip = 2 * liveCostPerSide;
  if (bt.count < 3) {
    return { ...signal, action: "SKIP", gated: true, reason: `Only ${bt.count} past trades on this pool. Too few to trust the pattern here.` };
  }
  if (bt.avgGross <= roundTrip) {
    return {
      ...signal,
      action: "SKIP",
      gated: true,
      reason: `Past trades made ${(bt.avgGross * 100).toFixed(2)}% on average before costs. A swap right now costs about ${(roundTrip * 100).toFixed(2)}% round trip, so the trade would most likely lose.`,
    };
  }
  return { ...signal, gated: false };
}

/**
 * Walk-forward gate: a BUY is taken only if the trades that closed before it
 * (on the same pool) made more on average than the round-trip cost.
 * Uses no future data.
 */
export function backtestGated(rows, costPerSide = 0.002, minTrades = 3) {
  const raw = backtest(rows, costPerSide);
  let equity = 1, peak = 1, maxDd = 0;
  const taken = [], skipped = [];
  raw.trades.forEach((t, k) => {
    const prior = raw.trades.slice(0, k).filter((p) => p.exitT <= t.entryT);
    const avg = prior.length ? prior.reduce((s, p) => s + p.gross, 0) / prior.length : 0;
    const pass = prior.length >= minTrades && avg > 2 * costPerSide;
    if (pass) {
      equity *= 1 + t.net;
      taken.push(t);
    } else skipped.push(t);
    peak = Math.max(peak, equity);
    maxDd = Math.max(maxDd, 1 - equity / peak);
  });
  const skippedNet = skipped.reduce((m, t) => m * (1 + t.net), 1) - 1;
  return { taken: taken.length, skipped: skipped.length, netReturn: equity - 1, maxDrawdown: maxDd, skippedWouldHaveMade: skippedNet };
}

/**
 * Configurable backtest used by the bot builder and the Backtest page.
 * opts.strategy: "tricandle" (the Ambertick rule), "trend" (enter on the first green after a non-green
 *   candle while EMA fast > slow, exit on the first red), "dca" (buy a slice every `dcaEvery` candles,
 *   up to `dcaMax` slices, sell everything at take-profit or stop on the average price).
 * opts.takeProfit, opts.stopAtr (0 = off), opts.costPerSide, opts.useGate, opts.minEdge (extra edge over cost).
 * Returns equity curve (per candle) so the UI can draw it.
 */
export function runStrategy(rows, opts = {}) {
  const o = { strategy: "tricandle", takeProfit: 0, stopAtr: RULES.stopAtr, costPerSide: 0.002, useGate: true, minEdge: 0, dcaEvery: 16, dcaMax: 4, ...opts };
  const trades = [];
  const curve = [];
  let equity = 1, peak = 1, maxDd = 0, highWater = 1, botFees = 0;
  let pos = null; // { t, entry, stop, slices }
  let skipped = 0;
  const closedBefore = (t) => trades.filter((x) => x.exitT <= t);
  const passGate = (t) => {
    if (!o.useGate) return true;
    const prior = closedBefore(t).concat(skippedTrades.filter((x) => x.exitT <= t));
    if (prior.length < 3) return false;
    const avg = prior.reduce((s, x) => s + x.gross, 0) / prior.length;
    return avg > 2 * o.costPerSide + o.minEdge;
  };
  // shadow trades: what skipped entries would have done, so the gate keeps learning
  const skippedTrades = [];
  let shadow = null;

  const close = (i, px, reason, isShadow) => {
    const p = isShadow ? shadow : pos;
    const gross = px / p.entry - 1;
    const net = (1 - o.costPerSide) * (1 + gross) * (1 - o.costPerSide) - 1;
    const rec = { entryT: p.t, exitT: rows[i].t, entry: p.entry, exit: px, gross, net, exitReason: reason, fee: 0, slices: p.slices || 1 };
    if (isShadow) {
      skippedTrades.push(rec);
      shadow = null;
      return;
    }
    equity *= 1 + net;
    if (equity > highWater) {
      rec.fee = (equity - highWater) * RULES.botFeeOnProfit;
      equity -= rec.fee;
      botFees += rec.fee;
      highWater = equity;
    }
    trades.push(rec);
    pos = null;
  };

  for (let i = 2; i < rows.length - 1; i++) {
    const r = rows[i], next = rows[i + 1];
    const sig = signalAt(rows, i);
    for (const isShadow of [false, true]) {
      const p = isShadow ? shadow : pos;
      if (!p) continue;
      const tpHit = o.takeProfit > 0 && next.h >= p.entry * (1 + o.takeProfit);
      const slHit = p.stop > 0 && next.l <= p.stop;
      let exitSignal = false;
      if (o.strategy === "tricandle") exitSignal = sig.action === "SELL";
      if (o.strategy === "trend") exitSignal = r.colour === "red";
      if (slHit) close(i + 1, Math.min(p.stop, next.o), "stop", isShadow);
      else if (tpHit) close(i + 1, Math.max(p.entry * (1 + o.takeProfit), next.o), "take-profit", isShadow);
      else if (exitSignal) close(i + 1, next.o, "signal", isShadow);
      else if (o.strategy === "dca" && (i - p.startI) % o.dcaEvery === 0 && p.slices < o.dcaMax) {
        // add a slice: average the entry
        p.entry = (p.entry * p.slices + next.o) / (p.slices + 1);
        p.slices += 1;
      }
    }
    if (!pos && !shadow) {
      let enter = false;
      if (o.strategy === "tricandle") enter = sig.action === "BUY";
      if (o.strategy === "trend") enter = r.colour === "green" && rows[i - 1].colour !== "green" && r.emaFast > r.emaSlow && !r.sideways;
      if (o.strategy === "dca") enter = (i % o.dcaEvery) === 0 && !r.sideways;
      if (enter) {
        const stop = o.stopAtr > 0 && Number.isFinite(r.atr) ? next.o - o.stopAtr * r.atr : 0;
        const p = { t: next.t, entry: next.o, stop, slices: 1, startI: i };
        if (passGate(next.t)) pos = p;
        else {
          shadow = p;
          skipped += 1;
        }
      }
    }
    peak = Math.max(peak, equity);
    maxDd = Math.max(maxDd, 1 - equity / peak);
    curve.push([rows[i].t, equity]);
  }
  const wins = trades.filter((t) => t.net > 0).length;
  const first = rows.find((r) => r.colour !== "none") || rows[0];
  return {
    opts: o,
    trades,
    curve,
    count: trades.length,
    skipped,
    winRate: trades.length ? wins / trades.length : 0,
    netReturn: equity - 1,
    buyHold: rows[rows.length - 1].c / first.c - 1,
    maxDrawdown: maxDd,
    botFees,
    open: pos,
  };
}
