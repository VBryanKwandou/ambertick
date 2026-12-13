"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icon";
import { useBots } from "@/lib/bots";

const GROUPS: { title: string; items: { href: string; label: string; icon: string }[] }[] = [
  {
    title: "Trade",
    items: [
      { href: "/app", label: "Overview", icon: "overview" },
      { href: "/app/bots", label: "My bots", icon: "bots" },
      { href: "/app/bots/new", label: "New bot", icon: "plus" },
      { href: "/app/signals", label: "Live signals", icon: "signals" },
    ],
  },
  {
    title: "Research",
    items: [{ href: "/app/backtest", label: "Backtest", icon: "backtest" }],
  },
  {
    title: "Records",
    items: [
      { href: "/app/paper", label: "Paper run", icon: "trades" },
      { href: "/app/trades", label: "Trades and journal", icon: "trades" },
      { href: "/app/receipts", label: "Devnet receipts", icon: "receipts" },
    ],
  },
  {
    title: "Account",
    items: [
      { href: "/app/connections", label: "Connections", icon: "connections" },
      { href: "/app/risk", label: "Risk controls", icon: "risk" },
      { href: "/app/fees", label: "Fees", icon: "fees" },
      { href: "/app/settings", label: "Settings", icon: "settings" },
    ],
  },
];

export function Sidebar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const { bots, settings } = useBots();
  const running = bots.filter((b) => b.status === "running").length;
  const approvals = bots.reduce((n, b) => n + (b.events[0]?.kind === "approval" ? 1 : 0), 0);

  return (
    <>
      <button type="button" className="chip dash-menu-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="dash-nav" style={{ cursor: "pointer" }}>
        <Icon name="menu" /> Menu
      </button>
      <nav id="dash-nav" className={`dash-side${open ? " open" : ""}`} aria-label="Dashboard">
        {GROUPS.map((g) => (
          <div key={g.title} className="dash-group">
            <p className="dash-group-title">{g.title}</p>
            {g.items.map((it) => {
              const active = it.href === "/app" ? path === "/app" : path === it.href || (it.href !== "/app/bots" && path.startsWith(it.href + "/")) || (it.href === "/app/bots" && /^\/app\/bots\/(?!new)/.test(path));
              return (
                <Link key={it.href} href={it.href} className={`dash-link${active ? " active" : ""}`} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}>
                  <Icon name={it.icon} />
                  <span>{it.label}</span>
                  {it.href === "/app/bots" && <span className="dash-count">{running}/{bots.length}</span>}
                  {it.href === "/app/signals" && approvals > 0 && <span className="dash-count amber-bg">{approvals}</span>}
                </Link>
              );
            })}
          </div>
        ))}
        <div className="dash-side-foot">
          {settings.killSwitch ? (
            <p className="down" style={{ margin: 0, fontWeight: 700 }}>
              <Icon name="pause" size={14} /> All bots stopped
            </p>
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              <Icon name="play" size={12} fill /> {running} bot{running === 1 ? "" : "s"} running in this tab
            </p>
          )}
          <Link href="/" className="muted" style={{ fontSize: 13 }}>
            Back to the website
          </Link>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            <a href="https://www.geckoterminal.com" target="_blank" rel="noreferrer" style={{ color: "var(--ink-2)" }}>
              On-chain data provided by GeckoTerminal
            </a>
            .{" "}
            <a href="https://www.coingecko.com/en/api/" target="_blank" rel="noreferrer" style={{ color: "var(--ink-2)" }}>
              Powered by Coingecko API
            </a>
            . Swap quotes by{" "}
            <a href="https://jup.ag" target="_blank" rel="noreferrer" style={{ color: "var(--ink-2)" }}>
              Jupiter
            </a>
            .
          </p>
        </div>
      </nav>
    </>
  );
}
