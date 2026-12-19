import Link from "next/link";
import { GeckoAttribution } from "./GeckoAttribution";
import { Wordmark } from "./Logo";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap" style={{ display: "grid", gap: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 20, alignItems: "center" }}>
          <span className="notranslate" translate="no">
            <Wordmark size={28} />
          </span>
          <nav aria-label="Footer" style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <a href="https://github.com/VBryanKwandou/ambertick" target="_blank" rel="noreferrer">GitHub</a>
            <Link href="/app">Dashboard</Link>
            <Link href="/#receipts">Receipts</Link>
            <Link href="/#run">Run it yourself</Link>
          </nav>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <GeckoAttribution />
          <p style={{ margin: 0 }}>
            Swap quotes and routes by{" "}
            <a href="https://jup.ag" target="_blank" rel="noreferrer" style={{ color: "var(--ink)" }}>
              Jupiter
            </a>
            . Signal receipts on Solana devnet.
          </p>
        </div>
        <p style={{ margin: 0, maxWidth: "80ch" }}>
          Ambertick is a tool, not financial advice. Signals can be wrong and past results do not predict future ones. Swaps you approve in your wallet are
          real mainnet transactions and you are responsible for them.
        </p>
      </div>
    </footer>
  );
}
