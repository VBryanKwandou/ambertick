"use client";
import { useCallback, useEffect, useState } from "react";
import type { SignalReport } from "@/lib/market";

type Result = { key: string; data: SignalReport | null; error: string | null };

export function useSignal(symbol: string, view = 96) {
  const key = `${symbol}|${view}`;
  const [result, setResult] = useState<Result | null>(null);
  const [round, setRound] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function run() {
      try {
        const r = await fetch(`/api/signal?symbol=${symbol}&view=${view}`);
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "The signal could not be loaded.");
        if (!alive) return;
        setResult({ key, data: j, error: null });
        // the bot's rhythm: refresh when the next 15-minute candle closes
        timer = setTimeout(run, Math.max(30_000, j.nextRefreshInMs));
      } catch (e) {
        if (!alive) return;
        const message = e instanceof Error ? e.message : "The signal could not be loaded.";
        setResult((prev) => ({ key, data: prev?.key === key ? prev.data : null, error: message }));
        timer = setTimeout(run, 60_000);
      } finally {
        if (alive) setRefreshing(false);
      }
    }
    run();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [key, symbol, view, round]);

  const reload = useCallback(() => {
    setRefreshing(true);
    setRound((n) => n + 1);
  }, []);

  const current = result?.key === key ? result : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: refreshing || current === null,
    reload,
  };
}

export function useCountdown(targetMs: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!targetMs) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [targetMs]);
  const left = targetMs ? Math.max(0, targetMs - now) : 0;
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return { left, text: `${m}:${String(s).padStart(2, "0")}` };
}

export const fmtPct = (v: number, digits = 1) => {
  const r = Number((v * 100).toFixed(digits));
  if (r === 0) return `${(0).toFixed(digits)}%`;
  return `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(digits)}%`;
};

export function fmtPrice(v: number): string {
  if (v >= 100) return v.toFixed(2);
  if (v >= 1) return v.toFixed(3);
  if (v >= 0.01) return v.toFixed(4);
  return v.toPrecision(3);
}
