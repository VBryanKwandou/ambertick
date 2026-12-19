import "server-only";
import { backtest, backtestGated, colourCandles, gate, mergePages, runStrategy, signalAt, type Candle, type Row, type StrategyOpts } from "./engine.mjs";
import { USDC, type TokenInfo } from "./tokens";

const CG = "https://pro-api.coingecko.com/api/v3";
const JUP = "https://lite-api.jup.ag/swap/v1";
const CANDLE_SEC = 15 * 60;
const HISTORY_PAGES = 3; // 3 x 1000 candles of 15 minutes = about 31 days

export function cgHeaders(): HeadersInit {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY is not set on the server.");
  return { "x-cg-pro-api-key": key, accept: "application/json" };
}

async function getJson<T>(url: string, init?: RequestInit, tries = 3): Promise<T> {
  let last: unknown;
  for (let a = 0; a < tries; a++) {
    try {
      const r = await fetch(url, { ...init, cache: "no-store" });
      if (r.status === 429) {
        await new Promise((s) => setTimeout(s, 1200 * (a + 1)));
        continue;
      }
      if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
      return (await r.json()) as T;
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error("Request failed");
}

// ---------- tiny in-memory cache (per server instance) ----------
const cache = new Map<string, { until: number; value: unknown }>();
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value as T;
  const value = await fn();
  cache.set(key, { until: Date.now() + ttlMs, value });
  return value;
}

/** Milliseconds until the next 15-minute candle closes (+20 s for the indexer). */
export function msToNextCandle(now = Date.now()): number {
  const sec = Math.floor(now / 1000);
  return ((CANDLE_SEC - (sec % CANDLE_SEC)) % CANDLE_SEC) * 1000 + 20_000;
}

export interface PoolInfo {
  address: string;
  name: string;
  dex: string;
  liquidityUsd: number;
  volume24hUsd: number;
}

interface CgPool {
  attributes: { address: string; name: string; reserve_in_usd: string; volume_usd?: { h24?: string } };
  relationships?: { base_token?: { data?: { id?: string } }; dex?: { data?: { id?: string } } };
}

export function topPool(token: TokenInfo): Promise<PoolInfo> {
  return cached(`pool:${token.mint}`, 6 * 3600_000, async () => {
    const d = await getJson<{ data: CgPool[] }>(`${CG}/onchain/networks/solana/tokens/${token.mint}/pools?page=1`, { headers: cgHeaders() });
    const own = d.data.filter((p) => p.relationships?.base_token?.data?.id === `solana_${token.mint}`);
    const p = (own.length ? own : d.data)[0];
    if (!p) throw new Error(`No pool found for ${token.symbol}`);
    return {
      address: p.attributes.address,
      name: p.attributes.name,
      dex: p.relationships?.dex?.data?.id ?? "unknown",
      liquidityUsd: Number(p.attributes.reserve_in_usd),
      volume24hUsd: Number(p.attributes.volume_usd?.h24 ?? 0),
    };
  });
}

/**
 * Candle cache: history is fetched once; after that each refresh asks only for the
 * newest candles and merges them in. Entries expire when the next 15-minute candle closes.
 */
const candleStore = new Map<string, Candle[]>();

async function fetchCandlePage(pool: string, mint: string, limit: number, before?: number): Promise<Candle[]> {
  const q = new URLSearchParams({ aggregate: "15", limit: String(limit), currency: "usd", token: mint });
  if (before) q.set("before_timestamp", String(before));
  const d = await getJson<{ data: { attributes: { ohlcv_list: Candle[] } } }>(
    `${CG}/onchain/networks/solana/pools/${pool}/ohlcv/minute?${q}`,
    { headers: cgHeaders() },
  );
  return d.data.attributes.ohlcv_list;
}

export async function candles(token: TokenInfo, pool: PoolInfo): Promise<{ candles: Candle[]; fromCache: boolean; fetched: number }> {
  const key = `${pool.address}:${token.mint}`;
  let fetched = 0;
  const fresh = await cached(`candles:${key}`, msToNextCandle(), async () => {
    const have = candleStore.get(key);
    // Candles that have opened since the newest one held, so an instance that sat idle leaves no hole.
    const behind = have?.length ? Math.ceil((Date.now() / 1000 - have[have.length - 1][0]) / CANDLE_SEC) : Infinity;
    const pages: Candle[][] = [];
    if (!have || have.length < 200 || behind > 900) {
      let before: number | undefined;
      for (let p = 0; p < HISTORY_PAGES; p++) {
        const page = await fetchCandlePage(pool.address, token.mint, 1000, before);
        fetched += page.length;
        if (!page.length) break;
        pages.push(page);
        before = page[page.length - 1][0];
      }
    } else {
      const latest = await fetchCandlePage(pool.address, token.mint, Math.max(8, behind + 4));
      fetched += latest.length;
      // The oldest candle sits at the page edge and is already held, so it is left out.
      pages.push(have, latest.slice(0, -1));
    }
    const sorted = mergePages(pages, { keep: HISTORY_PAGES * 1000 });
    candleStore.set(key, sorted);
    return { list: sorted, at: Date.now() };
  });
  return { candles: fresh.list, fromCache: fetched === 0, fetched };
}

export interface QuoteInfo {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: number;
  route: string[];
  costPerSide: number;
  raw: unknown;
}

interface JupQuote {
  inAmount: string;
  outAmount: string;
  priceImpactPct: string;
  routePlan: { swapInfo: { label?: string } }[];
}

/** Quote $usd of USDC into the token and measure what the swap costs against the CoinGecko price. */
export async function liveCost(token: TokenInfo, priceUsd: number, usd = 250): Promise<QuoteInfo> {
  return cached(`cost:${token.mint}:${usd}`, 60_000, async () => {
    const amount = Math.round(usd * 1e6);
    const q = await getJson<JupQuote>(
      `${JUP}/quote?inputMint=${USDC}&outputMint=${token.mint}&amount=${amount}&slippageBps=50`,
    );
    const got = Number(q.outAmount) / 10 ** token.decimals;
    const expected = usd / priceUsd;
    const measured = 1 - got / expected;
    const costPerSide = Math.min(0.05, Math.max(0.0005, measured + 0.0005));
    return {
      inputMint: USDC,
      outputMint: token.mint,
      inAmount: q.inAmount,
      outAmount: q.outAmount,
      priceImpactPct: Number(q.priceImpactPct) * 100,
      route: q.routePlan.map((r) => r.swapInfo.label ?? "?"),
      costPerSide,
      raw: q,
    };
  });
}

export interface SignalReport {
  token: TokenInfo;
  pool: PoolInfo;
  updatedAt: number;
  nextRefreshInMs: number;
  candleCache: { fromCache: boolean; fetched: number; held: number };
  price: number;
  rows: Row[];
  signal: ReturnType<typeof gate>;
  rawSignal: ReturnType<typeof signalAt>;
  candleTime: number;
  backtest: {
    days: number;
    count: number;
    winRate: number;
    netReturn: number;
    buyHold: number;
    maxDrawdown: number;
    avgGross: number;
    gated: ReturnType<typeof backtestGated>;
    lastTrades: { entryT: number; exitT: number; net: number; exitReason: string }[];
  };
  cost: Omit<QuoteInfo, "raw">;
}

/**
 * costOverride: the per-side cost a page already showed. The explanation uses it so the
 * numbers in the plain-English text match the numbers on screen, even after the quote moves.
 */
export async function buildReport(token: TokenInfo, viewRows = 96, costOverride?: number): Promise<SignalReport> {
  const pool = await topPool(token);
  const { candles: list, fromCache, fetched } = await candles(token, pool);
  if (list.length < 60) throw new Error(`Only ${list.length} candles for ${token.symbol}; not enough to read a pattern.`);
  // The newest candle is still forming. Signals use closed candles only.
  const nowSec = Math.floor(Date.now() / 1000);
  const closed = list.filter((c) => c[0] + CANDLE_SEC <= nowSec);
  const rows = colourCandles(closed);
  const i = rows.length - 1;
  const price = list[list.length - 1][4];
  const quoted = await liveCost(token, price);
  const cost = costOverride !== undefined ? { ...quoted, costPerSide: costOverride } : quoted;
  const bt = backtest(rows, cost.costPerSide);
  const gated = backtestGated(rows, cost.costPerSide);
  const raw = signalAt(rows, i);
  const signal = gate(raw, bt, cost.costPerSide);
  const { raw: _ignored, ...costPublic } = cost;
  void _ignored;
  return {
    token,
    pool,
    updatedAt: Date.now(),
    nextRefreshInMs: msToNextCandle(),
    candleCache: { fromCache, fetched, held: list.length },
    price,
    rows: rows.slice(-viewRows),
    signal,
    rawSignal: raw,
    candleTime: rows[i].t,
    backtest: {
      days: (rows[i].t - rows[0].t) / 86400,
      count: bt.count,
      winRate: bt.winRate,
      netReturn: bt.netReturn,
      buyHold: bt.buyHold,
      maxDrawdown: bt.maxDrawdown,
      avgGross: bt.avgGross,
      gated,
      lastTrades: bt.trades.slice(-6).map((t) => ({ entryT: t.entryT, exitT: t.exitT, net: t.net, exitReason: t.exitReason })),
    },
    cost: costPublic,
  };
}

/** Closed, coloured candles plus the live cost, for the strategy builder and backtests. */
export async function loadRows(token: TokenInfo) {
  const pool = await topPool(token);
  const { candles: list } = await candles(token, pool);
  const nowSec = Math.floor(Date.now() / 1000);
  const rows = colourCandles(list.filter((c) => c[0] + CANDLE_SEC <= nowSec));
  const cost = await liveCost(token, list[list.length - 1][4]);
  return { pool, rows, costPerSide: cost.costPerSide, price: list[list.length - 1][4] };
}

export async function strategyReport(token: TokenInfo, opts: StrategyOpts) {
  const { pool, rows, costPerSide, price } = await loadRows(token);
  const res = runStrategy(rows, { costPerSide, ...opts });
  const step = Math.max(1, Math.floor(res.curve.length / 400));
  return {
    token,
    pool,
    price,
    costPerSide,
    days: (rows[rows.length - 1].t - rows[0].t) / 86400,
    candles: rows.length,
    result: {
      ...res,
      curve: res.curve.filter((_, i) => i % step === 0 || i === res.curve.length - 1),
      trades: res.trades.slice(-60),
    },
    hold: rows.filter((_, i) => i % step === 0).map((r) => [r.t, r.c] as [number, number]),
  };
}
