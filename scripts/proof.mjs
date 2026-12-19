// Proof table: backtest the three-candle rule, with and without the cost gate, on 3,000 closed
// 15-minute CoinGecko candles for ten liquid Solana tokens. The window and the pools are fixed, so the
// result equals GET /api/backtest (lib/proof.ts). Run: node scripts/proof.mjs
import fs from "node:fs";
import { colourCandles, backtest, backtestGated, mergePages } from "../lib/engine.mjs";

let KEY = process.env.COINGECKO_API_KEY;
if (!KEY && fs.existsSync(".env.local")) KEY = (fs.readFileSync(".env.local", "utf8").match(/COINGECKO_API_KEY=(.+)/) || [])[1]?.trim().replace(/"/g, "");
if (!KEY) { console.error("Set COINGECKO_API_KEY (env or .env.local)."); process.exit(1); }
const CG = "https://pro-api.coingecko.com/api/v3";
const H = { "x-cg-pro-api-key": KEY };

const TOKENS = {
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

// Same pools as lib/proof.ts, locked so a change in which pool is the deepest cannot move the numbers.
const POOLS = {
  SOL: "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
  JUP: "C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg",
  BONK: "5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9",
  WIF: "EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx",
  JTO: "G2FiE1yn9N9ZJx5e1E2LxxMnHvb1H3hCuHLPfKJ98smA",
  RAY: "6UmmUiYoBjSrhakAobJw8BvkmJtDVxaeBtbt7rxWo1mg",
  PYTH: "9n3dSLrERZQp95dHXywft7xV8D8xnGFLaUHtEhQVaXaC",
  ORCA: "Hxw77h9fEx598afiiZunwHaX3vYu9UskDk9EpPNZp1mG",
  POPCAT: "FRhB8L7Y9Qq41qZXYLtC2nw8An1RJfLLxRF2x9RwLLMo",
  RENDER: "FZ8MJvdTPbp8juhtFCCzb7LsKunhexgzShGQ59SUJkNL",
};

const j = async (url, opt = {}) => {
  for (let a = 0; a < 4; a++) {
    const r = await fetch(url, opt);
    if (r.status === 429) { await new Promise((s) => setTimeout(s, 2000 * (a + 1))); continue; }
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }
  throw new Error("rate limited");
};

async function poolInfo(address) {
  const p = (await j(`${CG}/onchain/networks/solana/pools/${address}`, { headers: H })).data;
  return { address, name: p.attributes.name, reserveUsd: +p.attributes.reserve_in_usd, dex: p.relationships?.dex?.data?.id };
}

// Fixed window so the numbers match GET /api/backtest: 3,000 closed candles ending 11 Dec 2026 12:45 UTC.
const END = Date.UTC(2026, 11, 11, 12, 45) / 1000;
async function candles(pool, mint) {
  const pages = [];
  let before = END;
  for (let p = 0; p < 4; p++) {
    const q = new URLSearchParams({ aggregate: "15", limit: "1000", currency: "usd", token: mint, before_timestamp: String(before) });
    const d = await j(`${CG}/onchain/networks/solana/pools/${pool}/ohlcv/minute?${q}`, { headers: H });
    const list = d.data.attributes.ohlcv_list;
    if (!list.length) break;
    pages.push(list);
    before = list[list.length - 1][0];
  }
  return mergePages(pages, { end: END, keep: 3000 });
}

const rows = [];
for (const [sym, mint] of Object.entries(TOKENS)) {
  try {
    const pool = await poolInfo(POOLS[sym]);
    const c = await candles(pool.address, mint);
    const coloured = colourCandles(c);
    const bt = backtest(coloured, 0.002);
    const g = backtestGated(coloured, 0.002);
    const days = (c[c.length - 1][0] - c[0][0]) / 86400;
    rows.push({ sym, pool: pool.name, poolAddress: pool.address, dex: pool.dex, liq: Math.round(pool.reserveUsd), candles: c.length, days: days.toFixed(1),
      trades: bt.count, win: (bt.winRate * 100).toFixed(0), net: (bt.netReturn * 100).toFixed(1), hold: (bt.buyHold * 100).toFixed(1),
      dd: (bt.maxDrawdown * 100).toFixed(1), avgGross: (bt.avgGross * 100).toFixed(2), gTaken: g.taken, gSkip: g.skipped, gNet: (g.netReturn * 100).toFixed(1), skippedNet: (g.skippedWouldHaveMade * 100).toFixed(1) });
  } catch (e) {
    rows.push({ sym, error: String(e.message).slice(0, 80) });
  }
}
console.table(rows);
const ok = rows.filter((r) => !r.error);
const avg = (k) => (ok.reduce((t, r) => t + Number(r[k]), 0) / ok.length).toFixed(1);
console.log(`average over ${ok.length} tokens: hold ${avg("hold")}%, rule ${avg("net")}%, cost check ${avg("gNet")}%; ${ok.reduce((t, r) => t + r.gTaken, 0)} trades taken, ${ok.reduce((t, r) => t + r.gSkip, 0)} skipped, 0.2% cost per side`);
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync("data/proof.json", JSON.stringify({ generatedAt: new Date().toISOString(), windowEnd: new Date(END * 1000).toISOString(), candle: "15m", costPerSide: 0.002,
  candlesPerToken: 3000, costNote: "0.2% cost per side on every buy and sell (0.4% round trip), fixed for every token. Stop at 2 ATR.",
  source: "GET https://ambertick.vercel.app/api/backtest returns these figures", rows }, null, 2));
console.log("wrote data/proof.json");
