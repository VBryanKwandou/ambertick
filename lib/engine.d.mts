export type Candle = [number, number, number, number, number, number];
export type Colour = "green" | "red" | "amber" | "none";
export type Action = "BUY" | "SELL" | "HOLD" | "WAIT" | "SKIP";

export interface Row {
  t: number; o: number; h: number; l: number; c: number; v: number;
  colour: Colour;
  emaFast: number; emaSlow: number; hist: number; adx: number; atr: number;
  sideways: boolean;
}

export interface Signal {
  action: Action;
  pattern?: Colour[];
  reason: string;
  gated?: boolean;
}

export interface Trade {
  entryT: number; exitT: number; entry: number; exit: number;
  gross: number; net: number; exitReason: string; fee: number;
}

export interface Backtest {
  trades: Trade[];
  count: number;
  winRate: number;
  netReturn: number;
  buyHold: number;
  maxDrawdown: number;
  avgNet: number;
  avgGross: number;
  botFees: number;
  openPosition: { t: number; entry: number; stop: number } | null;
  costPerSide: number;
}

export interface GatedBacktest {
  taken: number;
  skipped: number;
  netReturn: number;
  maxDrawdown: number;
  skippedWouldHaveMade: number;
}

export const RULES: {
  emaFast: number; emaSlow: number; adxPeriod: number; adxSideways: number;
  atrPeriod: number; stopAtr: number; botFeeOnProfit: number;
};
export function mergePages(pages: Candle[][], opts?: { end?: number; keep?: number }): Candle[];
export function ema(values: number[], n: number): number[];
export function macdHistogram(closes: number[]): number[];
export function atrAdx(candles: Candle[], n?: number): { atr: number[]; adx: number[] };
export function colourCandles(candles: Candle[]): Row[];
export function signalAt(rows: Row[], i: number): Signal;
export function backtest(rows: Row[], costPerSide?: number): Backtest;
export function gate(signal: Signal, bt: Backtest, liveCostPerSide: number): Signal;
export function backtestGated(rows: Row[], costPerSide?: number, minTrades?: number): GatedBacktest;

export interface StrategyOpts {
  strategy?: "tricandle" | "trend" | "dca";
  takeProfit?: number;
  stopAtr?: number;
  costPerSide?: number;
  useGate?: boolean;
  minEdge?: number;
  dcaEvery?: number;
  dcaMax?: number;
}
export interface StrategyTrade extends Trade {
  slices: number;
}
export interface StrategyResult {
  opts: Required<StrategyOpts>;
  trades: StrategyTrade[];
  curve: [number, number][];
  count: number;
  skipped: number;
  winRate: number;
  netReturn: number;
  buyHold: number;
  maxDrawdown: number;
  botFees: number;
  open: { t: number; entry: number; stop: number; slices: number } | null;
}
export function runStrategy(rows: Row[], opts?: StrategyOpts): StrategyResult;
