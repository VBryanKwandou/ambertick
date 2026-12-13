"use client";
import Link from "next/link";
import { Wordmark } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { LanguagePicker } from "./LanguagePicker";
import { ConnectButton } from "./Wallet";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap bar-inner">
        <Link href="/" style={{ textDecoration: "none" }} aria-label="Ambertick home" className="notranslate" translate="no">
          <Wordmark size={34} />
        </Link>
        <nav className="site-nav" aria-label="Main">
          <Link href="/app">Dashboard</Link>
          <Link href="/#proof">Proof</Link>
          <Link href="/#how">How it works</Link>
          <Link href="/#receipts">Receipts</Link>
          <Link href="/#run">Run it yourself</Link>
          <Link href="/deck">Deck</Link>
        </nav>
        <div className="header-tools">
          <LanguagePicker />
          <ThemeToggle />
          <ConnectButton />
        </div>
      </div>
    </header>
  );
}
