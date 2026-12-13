// Trade ledger behind data/proof.json. Rebuilds the same candle window for each token
// (same pool, same three pages of 15-minute candles, ending where the proof run ended),
// re-runs the same backtest and writes every trade plus the gate's decision for it.
// A token is marked "matches" only when count, net, hold and drawdown equal the proof row.
// Run: node scripts/ledger.mjs   (needs COINGECKO_API_KEY in env or .env.local)
import fs from "node:fs";
import { RULES, colourCandles, backtest, backtestGated, runStrategy, signalAt } from "../lib/engine.mjs";

let KEY = process.env.COINGECKO_API_KEY;
if (!KEY && fs.existsSync(".env.local")) KEY = (fs.readFileSync(".env.local", "utf8").match(/COINGECKO_API_KEY=(.+)/) || [])[1]?.trim().replace(/"/g, "");
if (!KEY) { console.error("Set COINGECKO_API_KEY (env or .env.local)."); process.exit(1); }
const CG = "https://pro-api.coingecko.com/api/v3";
const H = { "x-cg-pro-api-key": KEY };

const MINTS = {
  SOL: "So11111111111111111111111111111111111111112",
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  WIF: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  JTO: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL",
  RAY: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
  PYTH: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
  ORCA: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE",
  POPCAT: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
  RENDER: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof",
};

const j = async (url) => {
  for (let a = 0; a < 5; a++) {
    const r = await fetch(url, { headers: H });
    if (r.status === 429) { await new Promise((s) => setTimeout(s, 2000 * (a + 1))); continue; }
    if (!r.ok) throw new Error(`${r.status} ${url.split("?")[0]}`);
    return r.json();
  }
  throw new Error("rate limited");
};

async function findPool(mint, name, dex) {
  for (let page = 1; page <= 3; page++) {
    const d = await j(`${CG}/onchain/networks/solana/tokens/${mint}/pools?page=${page}`);
    const hit = d.data.find((p) => p.attributes.name === name && p.relationships?.dex?.data?.id === dex && p.relationships?.base_token?.data?.id === `solana_${mint}`)
      ?? d.data.find((p) => p.attributes.name === name && p.relationships?.dex?.data?.id === dex);
    if (hit) return { address: hit.attributes.address, name, dex };
    if (!d.data.length) break;
  }
  return null;
}

async function candles(pool, mint, end) {
  let all = [];
  let before = end;
  for (let p = 0; p < 3; p++) {
    const q = new URLSearchParams({ aggregate: "15", limit: "1000", currency: "usd", token: mint });
    if (before) q.set("before_timestamp", String(before));
    const d = await j(`${CG}/onchain/networks/solana/pools/${pool}/ohlcv/minute?${q}`);
    const list = d.data.attributes.ohlcv_list;
    if (!list.length) break;
    all = all.concat(list);
    before = list[list.length - 1][0];
  }
  const seen = new Set();
  return all.filter((c) => (seen.has(c[0]) ? false : seen.add(c[0]))).sort((a, b) => a[0] - b[0]);
}

const pct = (x, d = 1) => (x * 100).toFixed(d);
const proof = JSON.parse(fs.readFileSync("data/proof.json", "utf8"));
const runAt = Math.floor(Date.parse(proof.generatedAt) / 1000);
const COST = proof.costPerSide;
const out = { generatedAt: new Date().toISOString(), proofGeneratedAt: proof.generatedAt, costPerSide: COST, tokens: [] };

for (const row of proof.rows) {
  const mint = MINTS[row.sym];
  const pool = await findPool(mint, row.pool, row.dex);
  if (!pool) { out.tokens.push({ sym: row.sym, error: "pool not found" }); console.log(row.sym, "pool not found"); continue; }
  let best = null;
  for (const shift of [900, 0, 1800, -900, 2700]) {
    const c = await candles(pool.address, mint, runAt + shift);
    const rows = colourCandles(c);
    const bt = backtest(rows, COST);
    const got = { candles: c.length, trades: bt.count, net: pct(bt.netReturn), hold: pct(bt.buyHold), dd: pct(bt.maxDrawdown) };
    const want = { candles: row.candles, trades: row.trades, net: row.net, hold: row.hold, dd: row.dd };
    const same = Object.keys(want).filter((k) => String(got[k]) === String(want[k]));
    if (!best || same.length > best.same.length) best = { shift, c, rows, bt, got, same, want };
    // Several end points can give the same trades. Keep looking until buy-and-hold matches too;
    // when none does (the proof run read its last candle while it was still forming), the
    // closest window wins. Trades, net and drawdown never depend on that last close.
    if (same.length === Object.keys(want).length) break;
  }
  const { c, rows, bt, got, want, same } = best;
  const trades = bt.trades.map((t, k) => {
    const prior = bt.trades.slice(0, k).filter((p) => p.exitT <= t.entryT);
    const avg = prior.length ? prior.reduce((s, p) => s + p.gross, 0) / prior.length : 0;
    const taken = prior.length >= 3 && avg > 2 * COST;
    const held = Math.round((t.exitT - t.entryT) / 900);
    return { n: k + 1, entryT: t.entryT, exitT: t.exitT, candlesHeld: held, entry: t.entry, exit: t.exit, gross: t.gross, net: t.net, exitReason: t.exitReason, gate: taken ? "taken" : "skipped", priorTrades: prior.length, priorAvgGross: avg };
  });
  const entry = {
    sym: row.sym, mint, pool,
    window: { from: c[0][0], to: c[c.length - 1][0], candles: c.length },
    check: { matches: same.length === Object.keys(want).length, matched: same, proof: want, rebuilt: got },
    summary: { trades: bt.count, winRate: bt.winRate, netReturn: bt.netReturn, buyHold: bt.buyHold, maxDrawdown: bt.maxDrawdown, avgGross: bt.avgGross, avgNet: bt.avgNet, botFees: bt.botFees },
    trades,
  };
  // Sensitivity: the same candles with one setting changed at a time.
  const gatedNet = (r, cost) => backtestGated(r, cost);
  const sens = { cost: [], adx: [], stop: [], strategies: [] };
  for (const cost of [0.001, 0.002, 0.003, 0.005]) {
    const b = backtest(rows, cost);
    const g = gatedNet(rows, cost);
    sens.cost.push({ cost, trades: b.count, net: b.netReturn, avgGross: b.avgGross, gatedTaken: g.taken, gatedNet: g.netReturn });
  }
  for (const adx of [15, 20, 25, 30]) {
    RULES.adxSideways = adx;
    const b = backtest(colourCandles(c), COST);
    sens.adx.push({ adx, trades: b.count, net: b.netReturn, winRate: b.winRate, avgGross: b.avgGross });
  }
  RULES.adxSideways = 20;
  const again = colourCandles(c);
  for (const stop of [1, 1.5, 2, 3, 99]) {
    RULES.stopAtr = stop;
    const b = backtest(again, COST);
    sens.stop.push({ stop, trades: b.count, net: b.netReturn, stops: b.trades.filter((t) => t.exitReason === "stop").length, maxDrawdown: b.maxDrawdown });
  }
  RULES.stopAtr = 2;
  for (const strategy of ["tricandle", "trend", "dca"]) {
    for (const useGate of [false, true]) {
      const s = runStrategy(again, { strategy, useGate, costPerSide: COST });
      sens.strategies.push({ strategy, useGate, trades: s.count, skipped: s.skipped, net: s.netReturn, maxDrawdown: s.maxDrawdown, winRate: s.winRate });
    }
  }
  entry.sensitivity = sens;
  // Candle-by-candle walk-through for SOL: the UTC day of its best trade.
  if (row.sym === "SOL" && trades.length) {
    const top = [...trades].sort((a, b) => b.net - a.net)[0];
    const day = top.entryT - (top.entryT % 86400);
    const idx = rows.map((r, i) => i).filter((i) => rows[i].t >= day && rows[i].t < day + 86400);
    entry.walkthrough = { day, trade: top.n, candles: idx.map((i) => {
      const r = rows[i];
      const s = signalAt(rows, i);
      return { t: r.t, o: r.o, h: r.h, l: r.l, c: r.c, emaFast: r.emaFast, emaSlow: r.emaSlow, hist: r.hist, adx: r.adx, atr: r.atr, colour: r.colour, action: s.action };
    }) };
  }
  out.tokens.push(entry);
  console.log(row.sym.padEnd(7), pool.address, "shift", best.shift, entry.check.matches ? "MATCH" : `partial ${same.join(",")}`, JSON.stringify(got));
}

fs.writeFileSync("data/ledger.json", JSON.stringify(out, null, 1));
console.log("wrote data/ledger.json");
