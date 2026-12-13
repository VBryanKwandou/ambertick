"use client";
import { useSyncExternalStore } from "react";

export type StrategyKind = "tricandle" | "trend" | "dca";
export type BotMode = "paper" | "sign";

export interface BotTrade {
  entryT: number;
  entry: number;
  exitT?: number;
  exit?: number;
  net?: number;
  fee?: number;
  reason?: string;
  slices: number;
}

export interface BotEvent {
  t: number;
  kind: "buy" | "sell" | "skip" | "hold" | "info" | "approval";
  text: string;
}

export interface Bot {
  id: string;
  name: string;
  symbol: string;
  strategy: StrategyKind;
  budgetUsd: number;
  takeProfit: number; // fraction, 0 = off
  stopAtr: number; // 0 = off
  useGate: boolean;
  minEdge: number;
  dcaEvery: number;
  dcaMax: number;
  mode: BotMode;
  status: "running" | "paused";
  createdAt: number;
  equity: number; // paper account for this bot, starts at budget
  highWater: number;
  fees: number;
  position: (BotTrade & { stop: number; candlesHeld: number }) | null;
  trades: BotTrade[];
  events: BotEvent[];
  lastCandle: number;
  dailyLossCap: number; // fraction of budget, 0 = off
}

export interface Settings {
  notify: boolean;
  defaultMode: BotMode;
  maxOpenBots: number;
  killSwitch: boolean;
}

interface State {
  bots: Bot[];
  settings: Settings;
}

const KEY = "ambertick-bots-v1";
const DEFAULT: State = {
  bots: [],
  settings: { notify: false, defaultMode: "paper", maxOpenBots: 6, killSwitch: false },
};

let state: State = DEFAULT;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = { ...DEFAULT, ...JSON.parse(raw) };
  } catch {}
  if (!state.bots.length) state = { ...state, bots: [starterBot()] };
}

function emit() {
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

export function starterBot(): Bot {
  return newBot({ name: "SOL three-candle", symbol: "SOL", strategy: "tricandle", budgetUsd: 250 });
}

export function newBot(p: Partial<Bot> & { name: string; symbol: string; strategy: StrategyKind }): Bot {
  const budget = p.budgetUsd ?? 250;
  return {
    id: Math.random().toString(36).slice(2, 10),
    budgetUsd: budget,
    takeProfit: 0,
    stopAtr: 2,
    useGate: true,
    minEdge: 0,
    dcaEvery: 16,
    dcaMax: 4,
    mode: "paper",
    status: "running",
    createdAt: Date.now(),
    equity: budget,
    highWater: budget,
    fees: 0,
    position: null,
    trades: [],
    events: [{ t: Date.now(), kind: "info", text: "Bot created." }],
    lastCandle: 0,
    dailyLossCap: 0.05,
    ...p,
  };
}

export const botStore = {
  get: (): State => {
    load();
    return state;
  },
  subscribe(l: () => void) {
    load();
    listeners.add(l);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) {
        state = JSON.parse(e.newValue);
        listeners.forEach((x) => x());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", onStorage);
    };
  },
  add(b: Bot) {
    state = { ...state, bots: [b, ...state.bots] };
    emit();
  },
  update(id: string, fn: (b: Bot) => Bot) {
    state = { ...state, bots: state.bots.map((b) => (b.id === id ? fn(b) : b)) };
    emit();
  },
  /** Start or pause a bot, respecting the maximum number of running bots. Returns false if refused. */
  toggle(id: string): boolean {
    const b = state.bots.find((x) => x.id === id);
    if (!b) return false;
    if (b.status === "paused") {
      const running = state.bots.filter((x) => x.status === "running").length;
      if (running >= state.settings.maxOpenBots) {
        botStore.update(id, (x) => ({ ...x, events: [{ t: Date.now(), kind: "info" as const, text: `Not started: ${state.settings.maxOpenBots} bots are already running (Risk controls).` }, ...x.events] }));
        return false;
      }
    }
    botStore.update(id, (x) => ({ ...x, status: x.status === "running" ? "paused" : "running" }));
    return true;
  },
  remove(id: string) {
    state = { ...state, bots: state.bots.filter((b) => b.id !== id) };
    emit();
  },
  settings(p: Partial<Settings>) {
    state = { ...state, settings: { ...state.settings, ...p } };
    emit();
  },
  reset() {
    state = { ...DEFAULT, bots: [starterBot()] };
    emit();
  },
};

const serverSnapshot: State = DEFAULT;
export function useBots() {
  return useSyncExternalStore(botStore.subscribe, botStore.get, () => serverSnapshot);
}

export const STRATEGY_LABEL: Record<StrategyKind, string> = {
  tricandle: "Three-candle signal",
  trend: "Trend follow",
  dca: "Interval DCA",
};

export const STRATEGY_HELP: Record<StrategyKind, string> = {
  tricandle: "Buys after green, green, amber. Sells after red, red, amber. Sits out flat markets.",
  trend: "Buys the first strong green candle in an uptrend and exits on the first strong red one.",
  dca: "Buys a slice on a fixed interval, averages in up to a limit, and sells everything at the take-profit or stop.",
};

export function botPnl(b: Bot) {
  return b.equity - b.budgetUsd;
}
