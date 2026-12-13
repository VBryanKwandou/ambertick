"use client";

const STYLE: Record<string, { bg: string; fg: string; word: string }> = {
  BUY: { bg: "var(--green)", fg: "#04140c", word: "Buy" },
  SELL: { bg: "var(--red)", fg: "#1a0405", word: "Sell" },
  SKIP: { bg: "var(--amber)", fg: "var(--amber-ink)", word: "Skip" },
  HOLD: { bg: "var(--panel-2)", fg: "var(--ink)", word: "Hold" },
  WAIT: { bg: "var(--panel-2)", fg: "var(--ink)", word: "Wait" },
};

/** The verdict lands like a rubber stamp once per candle. */
export function VerdictStamp({ action, stampKey, size = 1 }: { action: string; stampKey: string | number; size?: number }) {
  const s = STYLE[action] ?? STYLE.HOLD;
  return (
    <span
      key={stampKey}
      className="stamp display"
      style={{
        display: "inline-block",
        background: s.bg,
        color: s.fg,
        border: action === "HOLD" || action === "WAIT" ? "2px solid var(--line)" : "2px solid transparent",
        fontSize: 40 * size,
        fontWeight: 800,
        padding: `${6 * size}px ${22 * size}px`,
        borderRadius: 14 * size,
        letterSpacing: "-0.03em",
        boxShadow: action === "SKIP" ? "0 16px 40px -16px var(--amber)" : undefined,
      }}
    >
      {s.word}
    </span>
  );
}
