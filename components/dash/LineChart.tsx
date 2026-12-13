"use client";

export interface Series {
  label: string;
  colour: string;
  points: [number, number][]; // [t, value]
  /** A quieter reference line (thinner, translucent), e.g. holding the token. */
  dashed?: boolean;
}

const pct = (v: number) => {
  const r = Math.round(v * 100);
  return r === 0 ? "0%" : `${r > 0 ? "+" : "−"}${Math.abs(r)}%`;
};

/** Normalised comparison chart: every series starts at 0%. */
export function LineChart({ series, height = 240 }: { series: Series[]; height?: number }) {
  const all = series.flatMap((s) => {
    const base = s.points[0]?.[1] || 1;
    return s.points.map(([, v]) => v / base - 1);
  });
  if (!all.length) return <div className="skeleton" style={{ height }} />;
  const W = 1000;
  const pad = 14;
  const t0 = Math.min(...series.map((s) => s.points[0]?.[0] ?? Infinity));
  const t1 = Math.max(...series.map((s) => s.points.at(-1)?.[0] ?? -Infinity));
  const hi = Math.max(0.01, ...all);
  const lo = Math.min(-0.01, ...all);
  const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * W;
  const y = (v: number) => pad + ((hi - v) / (hi - lo)) * (height - pad * 2);
  const ticks = [hi, 0, lo].filter((v, i, a) => a.findIndex((u) => Math.abs(u - v) < (hi - lo) * 0.12) === i);
  return (
    <div>
      <div style={{ position: "relative" }}>
        <svg viewBox={`0 0 ${W} ${height}`} width="100%" height={height} preserveAspectRatio="none" role="img" aria-label={series.map((s) => s.label).join(" vs ")}>
          {ticks.map((v) => (
            <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray={v === 0 ? undefined : "3 6"} vectorEffect="non-scaling-stroke" />
          ))}
          {/* reference lines first, so the bot's own line sits on top */}
          {[...series]
            .map((s, k) => ({ s, k }))
            .sort((a, b) => Number(!!b.s.dashed) - Number(!!a.s.dashed))
            .map(({ s, k }) => {
              const base = s.points[0]?.[1] || 1;
              const d = s.points.map(([t, v], i) => `${i ? "L" : "M"}${x(t).toFixed(1)},${y(v / base - 1).toFixed(1)}`).join(" ");
              return (
                <path
                  key={s.label}
                  d={d}
                  fill="none"
                  stroke={s.colour}
                  strokeWidth={s.dashed ? 1.4 : 2.4}
                  strokeOpacity={s.dashed ? 0.75 : 1}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  pathLength={1}
                  style={{ strokeDasharray: 1, strokeDashoffset: 1, animation: `sweep 1.2s ${k * 0.18}s cubic-bezier(.2,.8,.2,1) forwards`, ["--len" as string]: 1 }}
                />
              );
            })}
        </svg>
        {ticks.map((v) => (
          <span
            key={v}
            className="muted"
            aria-hidden
            style={{ position: "absolute", left: 0, top: `${(y(v) / height) * 100}%`, transform: "translateY(-115%)", fontSize: 11.5, fontWeight: 600, lineHeight: 1, padding: "0 4px", background: "var(--panel)", borderRadius: 4 }}
          >
            {pct(v)}
          </span>
        ))}
      </div>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 13, marginTop: 8 }}>
        {series.map((s) => {
          const base = s.points[0]?.[1] || 1;
          const end = (s.points.at(-1)?.[1] ?? base) / base - 1;
          const flat = Math.abs(end) < 0.0005;
          return (
            <span key={s.label} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
              <i style={{ width: 14, height: s.dashed ? 2 : 3, background: s.colour, opacity: s.dashed ? 0.75 : 1, display: "inline-block", borderRadius: 2 }} />
              <span className="muted">{s.label}</span>
              <b className={flat ? undefined : end > 0 ? "up" : "down"}>{flat ? "0.0%" : `${end > 0 ? "+" : "−"}${Math.abs(end * 100).toFixed(1)}%`}</b>
            </span>
          );
        })}
      </div>
    </div>
  );
}
