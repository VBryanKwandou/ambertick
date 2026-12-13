"use client";
import type { Row } from "@/lib/engine.mjs";

const COLOUR: Record<string, string> = { green: "var(--green)", red: "var(--red)", amber: "var(--amber)", none: "var(--muted)" };

/**
 * Candles drawn as SVG. Each candle is filled with the colour the engine gave it,
 * not with plain up/down, so the pattern the rule reads is the thing you see.
 */
export function CandleChart({ rows, height = 260, highlightLast = 3, animate = true, label }: { rows: Row[]; height?: number; highlightLast?: number; animate?: boolean; label?: string }) {
  if (!rows.length) return <div className="skeleton" style={{ height }} />;
  const W = 1000;
  const pad = 14;
  const hi = Math.max(...rows.map((r) => r.h));
  const lo = Math.min(...rows.map((r) => r.l));
  const span = hi - lo || 1;
  const y = (v: number) => pad + ((hi - v) / span) * (height - pad * 2);
  const step = W / rows.length;
  const bw = Math.max(2, step * 0.62);
  const ema = (key: "emaFast" | "emaSlow") =>
    rows
      .map((r, i) => (Number.isFinite(r[key]) ? `${i === 0 ? "M" : "L"}${(i + 0.5) * step},${y(r[key])}` : ""))
      .filter(Boolean)
      .join(" ")
      .replace(/^L/, "M");
  const firstHl = rows.length - highlightLast;
  return (
    <svg viewBox={`0 0 ${W} ${height}`} width="100%" height={height} preserveAspectRatio="none" role="img" aria-label={label ?? "Fifteen-minute candles coloured by the engine"}>
      {highlightLast > 0 && (
        <rect x={firstHl * step} y={0} width={highlightLast * step} height={height} fill="var(--amber)" opacity="0.08" rx="6" />
      )}
      <path d={ema("emaSlow")} fill="none" stroke="var(--muted)" strokeWidth="1.4" strokeDasharray="4 5" opacity="0.7" vectorEffect="non-scaling-stroke" />
      <path d={ema("emaFast")} fill="none" stroke="var(--ink-2)" strokeWidth="1.4" opacity="0.55" vectorEffect="non-scaling-stroke" />
      {rows.map((r, i) => {
        const x = (i + 0.5) * step;
        const top = y(Math.max(r.o, r.c));
        const bot = y(Math.min(r.o, r.c));
        const c = COLOUR[r.colour] ?? COLOUR.none;
        const delay = animate ? `${Math.min(i * 0.012, 1.1)}s` : "0s";
        const isLast = i === rows.length - 1;
        return (
          <g key={r.t}>
            <line x1={x} x2={x} y1={y(r.h)} y2={y(r.l)} stroke={c} strokeWidth="1.2" vectorEffect="non-scaling-stroke" className={animate ? "candle-wick" : undefined} style={{ animationDelay: delay }} />
            <rect
              x={x - bw / 2}
              y={top}
              width={bw}
              height={Math.max(1.5, bot - top)}
              rx={Math.min(2, bw / 4)}
              fill={c}
              opacity={r.sideways ? 0.55 : 1}
              className={animate ? (isLast && r.colour === "amber" ? "candle-amber-last" : "candle-body") : undefined}
              style={{ animationDelay: delay }}
            />
          </g>
        );
      })}
    </svg>
  );
}

export function PatternDots({ pattern, size = 22 }: { pattern?: string[]; size?: number }) {
  const p = pattern ?? [];
  return (
    <span style={{ display: "inline-flex", gap: 6 }} aria-label={`Last three candles: ${p.join(", ")}`}>
      {p.map((c, i) => (
        <span key={i} style={{ width: size * 0.62, height: size, borderRadius: 4, background: COLOUR[c] ?? COLOUR.none, display: "inline-block", animation: `rise-in .4s ${0.12 * i}s ease both` }} />
      ))}
    </span>
  );
}
