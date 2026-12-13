// Proof table: backtest the three-candle rule, with and without the cost gate, on ~31 days of
// 15-minute CoinGecko candles for ten liquid Solana tokens. Run: node scripts/proof.mjs
import fs from "node:fs";
import { colourCandles, backtest, backtestGated } from "../lib/engine.mjs";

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

const j = async (url, opt = {}) => {
  for (let a = 0; a < 4; a++) {
    const r = await fetch(url, opt);
    if (r.status === 429) { await new Promise((s) => setTimeout(s, 2000 * (a + 1))); continue; }
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }
  throw new Error("rate limited");
};

async function topPool(mint) {
  const d = await j(`${CG}/onchain/networks/solana/tokens/${mint}/pools?page=1`, { headers: H });
  const own = d.data.filter((x) => x.relationships?.base_token?.data?.id === `solana_${mint}`);
  const p = (own.length ? own : d.data)[0];
  return { address: p.attributes.address, name: p.attributes.name, reserveUsd: +p.attributes.reserve_in_usd, dex: p.relationships?.dex?.data?.id };
}

// Fixed window so the numbers match GET /api/backtest: 3,000 closed candles ending 11 Dec 2026 12:45 UTC.
const END = Date.UTC(2026, 11, 11, 12, 45) / 1000;
async function candles(pool, pages = 4, mint) {
  let all = [];
  let before = END;
  for (let p = 0; p < pages && all.length < 3010; p++) {
    const q = new URLSearchParams({ aggregate: "15", limit: "1000", currency: "usd", token: mint });
    if (before) q.set("before_timestamp", String(before));
    const d = await j(`${CG}/onchain/networks/solana/pools/${pool}/ohlcv/minute?${q}`, { headers: H });
    const list = d.data.attributes.ohlcv_list;
    if (!list.length) break;
    all = all.concat(list);
    before = list[list.length - 1][0];
  }
  const seen = new Set();
  return all.filter((c) => c[0] < END && (seen.has(c[0]) ? false : seen.add(c[0]))).sort((a, b) => a[0] - b[0]).slice(-3000);
}


const rows = [];
for (const [sym, mint] of Object.entries(TOKENS)) {
  try {
    const pool = await topPool(mint);
    const c = await candles(pool.address, 3, mint);
    const coloured = colourCandles(c);
    const bt = backtest(coloured, 0.002);
    const g = backtestGated(coloured, 0.002);
    const days = (c[c.length - 1][0] - c[0][0]) / 86400;
    rows.push({ sym, pool: pool.name, dex: pool.dex, liq: Math.round(pool.reserveUsd), candles: c.length, days: days.toFixed(1),
      trades: bt.count, win: (bt.winRate * 100).toFixed(0), net: (bt.netReturn * 100).toFixed(1), hold: (bt.buyHold * 100).toFixed(1),
      dd: (bt.maxDrawdown * 100).toFixed(1), avgGross: (bt.avgGross * 100).toFixed(2), gTaken: g.taken, gSkip: g.skipped, gNet: (g.netReturn * 100).toFixed(1), skippedNet: (g.skippedWouldHaveMade * 100).toFixed(1) });
  } catch (e) {
    rows.push({ sym, error: String(e.message).slice(0, 80) });
  }
}
console.table(rows);
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync("data/proof.json", JSON.stringify({ generatedAt: new Date().toISOString(), candle: "15m", costPerSide: 0.002, rows }, null, 2));
console.log("wrote data/proof.json");
