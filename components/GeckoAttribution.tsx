import Image from "next/image";

type GeckoAttributionProps = {
  compact?: boolean;
  className?: string;
};

export function GeckoAttribution({ compact = false, className }: GeckoAttributionProps) {
  const classes = ["cg-attrib", compact ? "compact" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <div className={classes}>
      <a
        className="cg-link"
        href="https://www.geckoterminal.com"
        target="_blank"
        rel="noopener noreferrer"
      >
        <Image
          src="/brand/geckoterminal-symbol.svg"
          alt=""
          aria-hidden="true"
          width={18}
          height={18}
          unoptimized
          className="cg-mark"
        />
        <span>On-chain data provided by GeckoTerminal</span>
      </a>
      <a
        className="cg-link cg-api-link"
        href="https://www.coingecko.com/en/api/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Powered by Coingecko API"
      >
        <span>Powered by</span>
        <Image
          src="/brand/coingecko-dark.png"
          alt="CoinGecko API"
          width={512}
          height={89}
          unoptimized
          className="cg-logo cg-logo-dark"
        />
        <Image
          src="/brand/coingecko-light.png"
          alt="CoinGecko API"
          width={512}
          height={89}
          unoptimized
          className="cg-logo cg-logo-light"
        />
      </a>
    </div>
  );
}
