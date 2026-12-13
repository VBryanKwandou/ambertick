export function LogoMark({ size = 36, animated = false }: { size?: number; animated?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Ambertick" className={animated ? "float" : undefined}>
      <defs>
        <linearGradient id="at-tile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1a2a45" />
          <stop offset="1" stopColor="#0b1220" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="13" fill="url(#at-tile)" />
      <rect x="1.5" y="1.5" width="45" height="45" rx="12.5" fill="none" stroke="#2b3d5c" />
      {/* green, green, amber: the buy pattern */}
      <line x1="13" y1="16" x2="13" y2="37" stroke="#2fb67c" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="9.5" y="22" width="7" height="12" rx="1.6" fill="#2fb67c" />
      <line x1="24" y1="9.5" x2="24" y2="31" stroke="#2fb67c" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="20.5" y="13" width="7" height="14" rx="1.6" fill="#2fb67c" />
      <line x1="35" y1="14" x2="35" y2="26" stroke="#f2a93b" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="31.5" y="16.5" width="7" height="7" rx="1.6" fill="#f2a93b" />
      {/* the tick: amber check that closes the pattern */}
      <path d="M27 36.5 L 31.5 40.5 L 40 29.5" fill="none" stroke="#f2a93b" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ size = 34 }: { size?: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <LogoMark size={size} />
      <span className="display" style={{ fontSize: size * 0.66, fontWeight: 800, letterSpacing: "-0.035em" }}>
        ambertick
      </span>
    </span>
  );
}
