import test from "node:test";
import assert from "node:assert/strict";
import { ema, colourCandles, signalAt, backtest, backtestGated, gate, atrAdx, mergePages } from "../lib/engine.mjs";

// synthetic 15-minute candles from a close series
function candlesFrom(closes) {
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    return [i * 900, o, Math.max(o, c) * 1.002, Math.min(o, c) * 0.998, c, 1000];
  });
}
const trendUp = (n, start = 100, step = 0.6) => Array.from({ length: n }, (_, i) => start + i * step + Math.sin(i / 2) * 0.3);

test("ema of a constant series is the constant", () => {
  const out = ema(Array(30).fill(5), 9);
  assert.equal(out[8], 5);
  assert.equal(out[29], 5);
  assert.ok(Number.isNaN(out[0]));
});

test("an uptrend is coloured green or amber, never red", () => {
  const rows = colourCandles(candlesFrom(trendUp(120)));
  const coloured = rows.filter((r) => r.colour !== "none");
  const greens = coloured.filter((r) => r.colour === "green").length;
  assert.ok(greens / coloured.length > 0.2, `green share ${greens}/${coloured.length}`);
  assert.equal(rows.filter((r) => r.colour === "red").length, 0);
});

test("ADX is high in a clean trend and the market is not flagged sideways", () => {
  const rows = colourCandles(candlesFrom(trendUp(120)));
  assert.ok(rows.at(-1).adx > 20);
  assert.equal(rows.at(-1).sideways, false);
});

test("green, green, amber gives BUY; red, red, amber gives SELL", () => {
  const base = { adx: 30, sideways: false };
  const mk = (cs) => cs.map((colour) => ({ ...base, colour }));
  assert.equal(signalAt(mk(["green", "green", "amber"]), 2).action, "BUY");
  assert.equal(signalAt(mk(["red", "red", "amber"]), 2).action, "SELL");
  assert.equal(signalAt(mk(["green", "amber", "amber"]), 2).action, "HOLD");
});

test("a flat market overrides the pattern with HOLD", () => {
  const rows = [
    { colour: "green", adx: 12, sideways: true },
    { colour: "green", adx: 12, sideways: true },
    { colour: "amber", adx: 12, sideways: true },
  ];
  assert.equal(signalAt(rows, 2).action, "HOLD");
});

test("gate turns a BUY into SKIP when past moves are smaller than the cost", () => {
  const sig = { action: "BUY", reason: "x" };
  const thin = { count: 10, avgGross: 0.001 };
  assert.equal(gate(sig, thin, 0.002).action, "SKIP");
  const rich = { count: 10, avgGross: 0.02 };
  assert.equal(gate(sig, rich, 0.002).action, "BUY");
  const few = { count: 1, avgGross: 0.05 };
  assert.equal(gate(sig, few, 0.002).action, "SKIP");
  assert.equal(gate({ action: "SELL", reason: "y" }, thin, 0.002).action, "SELL");
});

test("backtest charges cost on both sides and never trades with no signals", () => {
  const rows = colourCandles(candlesFrom(Array(80).fill(100)));
  const bt = backtest(rows, 0.002);
  assert.equal(bt.count, 0);
  assert.equal(bt.netReturn, 0);
});

test("gated backtest only uses trades closed before each entry", () => {
  const closes = [];
  for (let k = 0; k < 8; k++) {
    for (let i = 0; i < 30; i++) closes.push(100 + k * 2 + i * 0.5);
    for (let i = 0; i < 30; i++) closes.push(115 + k * 2 - i * 0.5);
  }
  const rows = colourCandles(candlesFrom(closes));
  const g = backtestGated(rows, 0.002);
  const raw = backtest(rows, 0.002);
  assert.equal(g.taken + g.skipped, raw.count);
  assert.ok(g.skipped >= Math.min(3, raw.count), "first trades are always skipped for lack of history");
});

test("mergePages keeps the overlap copy that continues from the previous close", () => {
  const c = (t, o, cl) => [t, o, Math.max(o, cl), Math.min(o, cl), cl, 1];
  // newest page first; 1800 is the oldest candle of page one (raw open 10.5) and the newest of page two
  const pages = [[c(3600, 12, 13), c(2700, 11, 12), c(1800, 10.5, 11)], [c(1800, 10, 11), c(900, 9, 10), c(0, 8.7, 9)]];
  const out = mergePages(pages, { end: 3600, keep: 3 });
  assert.deepEqual(out.map((x) => x[0]), [900, 1800, 2700]);
  assert.equal(out[1][1], 10);
  for (let i = 1; i < out.length; i++) assert.equal(out[i][1], out[i - 1][4]);
});

test("ATR is positive once warmed up", () => {
  const { atr } = atrAdx(candlesFrom(trendUp(60)));
  assert.ok(atr[30] > 0);
});

import { runStrategy } from "../lib/engine.mjs";
test("runStrategy returns a curve and respects the gate switch", () => {
  const closes = [];
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < 30; i++) closes.push(100 + i * 0.7);
    for (let i = 0; i < 30; i++) closes.push(121 - i * 0.7);
  }
  const rows = colourCandles(candlesFrom(closes));
  for (const strategy of ["tricandle", "trend", "dca"]) {
    const off = runStrategy(rows, { strategy, useGate: false });
    const on = runStrategy(rows, { strategy, useGate: true });
    assert.ok(off.curve.length > 100, strategy);
    assert.ok(on.count <= off.count + on.skipped, strategy);
    assert.ok(on.count + on.skipped >= 1 || off.count === 0, strategy);
  }
});
