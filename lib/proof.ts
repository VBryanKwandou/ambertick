import "server-only";
import { backtest, backtestGated, colourCandles, type Candle } from "./engine.mjs";
import { TOKENS, type TokenInfo } from "./tokens";
import { cgHeaders } from "./market";

/**
 * The published proof model, fixed so anyone can re-run it and get the same numbers:
 * 3,000 closed 15-minute candles ending 11 December 2026 12:45 UTC, the pools below,
 * the three-candle rule with a 2 ATR stop, and 0.2% cost per side on every buy and sell.
 * GET /api/backtest with no strategy parameter returns exactly this.
 */
export const PROOF = {
  end: Date.UTC(2026, 11, 11, 12, 45) / 1000,
  candles: 3000,
  costPerSide: 0.002,
  stopAtr: 2,
  costNote: "0.2% cost per side on every buy and sell (0.4% round trip), fixed for every token. Stop at 2 ATR.",
  pools: {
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
  } as Record<string, string>,
};

const CG = "https://pro-api.coingecko.com/api/v3";
const memo = new Map<string, ReturnType<typeof run>>();

async function page(pool: string, mint: string, before: number): Promise<Candle[]> {
  const q = new URLSearchParams({ aggregate: "15", limit: "1000", currency: "usd", token: mint, before_timestamp: String(before) });
  for (let a = 0; a < 4; a++) {
    const r = await fetch(`${CG}/onchain/networks/solana/pools/${pool}/ohlcv/minute?${q}`, { headers: cgHeaders(), cache: "no-store" });
    if (r.status === 429) { await new Promise((s) => setTimeout(s, 1500 * (a + 1))); continue; }
    if (!r.ok) throw new Error(`CoinGecko ${r.status}`);
    const d = (await r.json()) as { data: { attributes: { ohlcv_list: Candle[] } } };
    return d.data.attributes.ohlcv_list;
  }
  throw new Error("CoinGecko rate limit");
}

async function run(token: TokenInfo) {
  const pool = PROOF.pools[token.symbol];
  let all: Candle[] = [];
  let before = PROOF.end;
  for (let p = 0; p < 4 && all.length < PROOF.candles + 10; p++) {
    const list = await page(pool, token.mint, before);
    if (!list.length) break;
    all = all.concat(list);
    before = list[list.length - 1][0];
  }
  const byT = new Map<number, Candle>();
  for (const c of all) if (c[0] < PROOF.end) byT.set(c[0], c);
  const c = [...byT.values()].sort((a, b) => a[0] - b[0]).slice(-PROOF.candles);
  const rows = colourCandles(c);
  const bt = backtest(rows, PROOF.costPerSide);
  const g = backtestGated(rows, PROOF.costPerSide);
  return {
    symbol: token.symbol,
    pool,
    from: new Date(c[0][0] * 1000).toISOString(),
    to: new Date((c[c.length - 1][0] + 900) * 1000).toISOString(),
    candles: c.length,
    hold: bt.buyHold,
    plain: { trades: bt.count, netReturn: bt.netReturn, winRate: bt.winRate, maxDrawdown: bt.maxDrawdown },
    gated: { taken: g.taken, skipped: g.skipped, netReturn: g.netReturn, maxDrawdown: g.maxDrawdown },
  };
}

export function proofFor(token: TokenInfo) {
  if (!PROOF.pools[token.symbol]) throw new Error("No proof pool for this token.");
  let p = memo.get(token.symbol);
  if (!p) {
    p = run(token);
    memo.set(token.symbol, p);
    p.catch(() => memo.delete(token.symbol));
  }
  return p;
}

export async function proofAll() {
  const rows: Awaited<ReturnType<typeof run>>[] = [];
  for (const t of TOKENS.filter((x) => PROOF.pools[x.symbol])) rows.push(await proofFor(t));
  const avg = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0) / rows.length;
  return {
    rows,
    average: {
      hold: avg((r) => r.hold),
      plain: avg((r) => r.plain.netReturn),
      gated: avg((r) => r.gated.netReturn),
      trades: rows.reduce((s, r) => s + r.plain.trades, 0),
      taken: rows.reduce((s, r) => s + r.gated.taken, 0),
      skipped: rows.reduce((s, r) => s + r.gated.skipped, 0),
    },
  };
}
