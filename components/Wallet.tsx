"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getWallets } from "@wallet-standard/app";
import type { Wallet as StdWallet, WalletAccount } from "@wallet-standard/base";

// ---------- tiny base58 (signature display) ----------
const ALPHA = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function base58(bytes: Uint8Array): string {
  const digits = [0];
  for (const b of bytes) {
    let carry = b;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i] << 8;
      digits[i] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (const b of bytes) {
    if (b === 0) out += "1";
    else break;
  }
  for (let i = digits.length - 1; i >= 0; i--) out += ALPHA[digits[i]];
  return out;
}


// ---------- wallets that inject a provider object instead of registering with Wallet Standard ----------
// The Base (Coinbase Wallet) extension exposes window.coinbaseSolana; older Phantom, Solflare and Backpack
// builds expose similar objects. Each one is wrapped so the rest of the app sees one wallet shape.
type LegacyProvider = {
  publicKey?: { toBase58(): string; toBytes(): Uint8Array } | null;
  connect(): Promise<unknown>;
  disconnect?(): Promise<void>;
  signAndSendTransaction(tx: unknown): Promise<{ signature: string } | string>;
};
const LEGACY: { name: string; icon: string; get: () => LegacyProvider | undefined }[] = [
  { name: "Base (Coinbase Wallet)", icon: "/wallets/coinbase.svg", get: () => (window as unknown as { coinbaseSolana?: LegacyProvider }).coinbaseSolana },
  { name: "Phantom", icon: "/wallets/phantom.svg", get: () => (window as unknown as { phantom?: { solana?: LegacyProvider } }).phantom?.solana },
  { name: "Solflare", icon: "/wallets/solflare.svg", get: () => (window as unknown as { solflare?: LegacyProvider }).solflare },
  { name: "Backpack", icon: "/wallets/backpack.png", get: () => (window as unknown as { backpack?: LegacyProvider }).backpack },
];

function base58Decode(s: string): Uint8Array {
  const bytes = [0];
  for (const ch of s) {
    let carry = ALPHA.indexOf(ch);
    if (carry < 0) throw new Error("Bad signature from wallet.");
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58;
      bytes[i] = carry & 0xff;
      carry >>= 8;
    }
    while (carry) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  for (const ch of s) {
    if (ch === "1") bytes.push(0);
    else break;
  }
  return Uint8Array.from(bytes.reverse());
}

function wrapLegacy(name: string, icon: string, p: LegacyProvider): StdWallet {
  const accounts: WalletAccount[] = [];
  const account = (): WalletAccount => {
    const pk = p.publicKey;
    if (!pk) throw new Error("The wallet returned no account.");
    return { address: pk.toBase58(), publicKey: pk.toBytes(), chains: ["solana:mainnet", "solana:devnet"], features: [] };
  };
  const w = {
    version: "1.0.0",
    name,
    icon,
    chains: ["solana:mainnet", "solana:devnet"],
    get accounts() {
      return accounts;
    },
    features: {
      "standard:connect": {
        version: "1.0.0",
        connect: async () => {
          await p.connect();
          accounts.splice(0, accounts.length, account());
          return { accounts };
        },
      },
      "standard:disconnect": { version: "1.0.0", disconnect: async () => { await p.disconnect?.(); accounts.length = 0; } },
      "solana:signAndSendTransaction": {
        version: "1.0.0",
        supportedTransactionVersions: ["legacy", 0],
        signAndSendTransaction: async (...inputs: { transaction: Uint8Array }[]) => {
          const { VersionedTransaction } = await import("@solana/web3.js");
          const out = [];
          for (const input of inputs) {
            const res = await p.signAndSendTransaction(VersionedTransaction.deserialize(input.transaction));
            const sig = typeof res === "string" ? res : res.signature;
            out.push({ signature: base58Decode(sig) });
          }
          return out;
        },
      },
    },
  };
  return w as unknown as StdWallet;
}

// Wallets we show even when not installed, with their official icons and install pages.
const KNOWN = [
  { name: "Phantom", icon: "/wallets/phantom.svg", url: "https://phantom.com/download" },
  { name: "Solflare", icon: "/wallets/solflare.svg", url: "https://solflare.com/download" },
  { name: "Backpack", icon: "/wallets/backpack.png", url: "https://backpack.app/download" },
  { name: "Coinbase Wallet", icon: "/wallets/coinbase.svg", url: "https://www.coinbase.com/wallet/downloads" },
  { name: "Trust", icon: "/wallets/trust.svg", url: "https://trustwallet.com/download" },
  { name: "Ledger", icon: "/wallets/ledger.svg", url: "https://www.ledger.com/ledger-live" },
];

type ConnectFeature = { connect: () => Promise<{ accounts: readonly WalletAccount[] }> };
type DisconnectFeature = { disconnect: () => Promise<void> };
type SignAndSend = {
  signAndSendTransaction: (...inputs: { account: WalletAccount; chain: string; transaction: Uint8Array }[]) => Promise<{ signature: Uint8Array }[]>;
};

interface WalletState {
  wallets: StdWallet[];
  wallet: StdWallet | null;
  account: WalletAccount | null;
  address: string | null;
  open: () => void;
  disconnect: () => Promise<void>;
  signAndSend: (txBase64: string) => Promise<string>;
}

const Ctx = createContext<WalletState | null>(null);

export function useWallet() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}

function isSolana(w: StdWallet) {
  return w.chains.some((c) => c.startsWith("solana:")) && "standard:connect" in w.features;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [wallets, setWallets] = useState<StdWallet[]>([]);
  const [wallet, setWallet] = useState<StdWallet | null>(null);
  const [account, setAccount] = useState<WalletAccount | null>(null);
  const [modal, setModal] = useState(false);
  const [phase, setPhase] = useState<{ name: string; icon: string; state: "connecting" | "done" | "error"; msg?: string } | null>(null);

  useEffect(() => {
    const api = getWallets();
    const refresh = () => {
      const std = api.get().filter(isSolana);
      const names = std.map((w) => w.name.toLowerCase());
      const legacy = LEGACY.filter((l) => !names.some((n) => n.includes(l.name.split(" ")[0].toLowerCase()) || (l.name.startsWith("Base") && n.includes("coinbase"))))
        .map((l) => ({ l, p: l.get() }))
        .filter((x): x is { l: (typeof LEGACY)[number]; p: LegacyProvider } => !!x.p && typeof x.p.connect === "function")
        .map(({ l, p }) => wrapLegacy(l.name, l.icon, p));
      setWallets([...std, ...legacy]);
    };
    refresh();
    const off1 = api.on("register", refresh);
    const off2 = api.on("unregister", refresh);
    const late = setTimeout(refresh, 1200);
    return () => {
      off1();
      off2();
      clearTimeout(late);
    };
  }, []);

  const connect = useCallback(async (w: StdWallet) => {
    setPhase({ name: w.name, icon: w.icon, state: "connecting" });
    try {
      const res = await (w.features["standard:connect"] as ConnectFeature).connect();
      const acc = res.accounts[0] ?? w.accounts[0];
      if (!acc) throw new Error("The wallet returned no account.");
      setWallet(w);
      setAccount(acc);
      setPhase({ name: w.name, icon: w.icon, state: "done" });
      setTimeout(() => {
        setModal(false);
        setPhase(null);
      }, 1100);
    } catch (e) {
      setPhase({ name: w.name, icon: w.icon, state: "error", msg: e instanceof Error ? e.message : "Request was declined." });
    }
  }, []);

  const disconnect = useCallback(async () => {
    try {
      const f = wallet?.features["standard:disconnect"] as DisconnectFeature | undefined;
      await f?.disconnect();
    } catch {}
    setWallet(null);
    setAccount(null);
  }, [wallet]);

  const signAndSend = useCallback(
    async (txBase64: string) => {
      if (!wallet || !account) throw new Error("Connect a wallet first.");
      const f = wallet.features["solana:signAndSendTransaction"] as SignAndSend | undefined;
      if (!f) throw new Error(`${wallet.name} cannot send transactions from this page.`);
      const bytes = Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0));
      const [out] = await f.signAndSendTransaction({ account, chain: "solana:mainnet", transaction: bytes });
      return base58(out.signature);
    },
    [wallet, account],
  );

  const value = useMemo<WalletState>(
    () => ({ wallets, wallet, account, address: account?.address ?? null, open: () => setModal(true), disconnect, signAndSend }),
    [wallets, wallet, account, disconnect, signAndSend],
  );

  const installedNames = new Set(wallets.map((w) => w.name.toLowerCase()));
  const missing = KNOWN.filter((k) => ![...installedNames].some((n) => n.includes(k.name.split(" ")[0].toLowerCase())));

  return (
    <Ctx.Provider value={value}>
      {children}
      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Connect a wallet"
          onMouseDown={(e) => e.target === e.currentTarget && !phase && setModal(false)}
          onKeyDown={(e) => e.key === "Escape" && setModal(false)}
          style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(5,9,18,.62)", backdropFilter: "blur(6px)", display: "grid", placeItems: "center", padding: 16, animation: "overlay-in .2s ease both" }}
        >
          <div className="panel" style={{ width: "min(440px, 100%)", padding: 22, boxShadow: "var(--shadow)", animation: "sheet-in .32s cubic-bezier(.2,.8,.2,1) both", position: "relative", overflow: "hidden" }}>
            {phase ? (
              <ConnectingView phase={phase} onBack={() => setPhase(null)} />
            ) : (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <h2 className="display" style={{ fontSize: 26, margin: 0 }}>Connect a wallet</h2>
                  <button type="button" className="chip" style={{ cursor: "pointer" }} onClick={() => setModal(false)} aria-label="Close">
                    <svg width="14" height="14" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </div>
                <p className="muted" style={{ fontSize: 14, margin: "0 0 16px" }}>
                  Ambertick never holds your keys. Your wallet shows every swap and you approve it there, or you don&apos;t.
                </p>
                {wallets.length > 0 && (
                  <>
                    <p style={{ fontSize: 13, fontWeight: 700, margin: "0 0 8px", color: "var(--ink-2)" }}>Found in this browser</p>
                    <ul style={{ listStyle: "none", padding: 0, margin: "0 0 14px", display: "grid", gap: 8 }}>
                      {wallets.map((w, i) => (
                        <li key={w.name} style={{ animation: `row-in .35s ${0.05 * i}s cubic-bezier(.2,.8,.2,1) both` }}>
                          <button type="button" onClick={() => connect(w)} className="wallet-row">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={w.icon} alt="" width={32} height={32} style={{ borderRadius: 8 }} />
                            <span style={{ fontWeight: 700 }}>{w.name}</span>
                            <span className="up" style={{ marginLeft: "auto", fontSize: 13 }}>Detected</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p style={{ fontSize: 13, fontWeight: 700, margin: "0 0 8px", color: "var(--ink-2)" }}>{wallets.length ? "Other wallets" : "No wallet found. Install one:"}</p>
                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {missing.map((k, i) => (
                    <li key={k.name} style={{ animation: `row-in .35s ${0.05 * (i + wallets.length)}s cubic-bezier(.2,.8,.2,1) both` }}>
                      <a href={k.url} target="_blank" rel="noreferrer" className="wallet-row" style={{ textDecoration: "none" }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={k.icon} alt="" width={28} height={28} style={{ borderRadius: 7 }} />
                        <span style={{ fontWeight: 600, fontSize: 14 }}>{k.name}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

function ConnectingView({ phase, onBack }: { phase: { name: string; icon: string; state: string; msg?: string }; onBack: () => void }) {
  return (
    <div style={{ textAlign: "center", padding: "18px 6px 8px" }} aria-live="polite">
      <div style={{ position: "relative", width: 112, height: 112, margin: "0 auto 18px" }}>
        {phase.state === "connecting" && (
          <svg width="112" height="112" viewBox="0 0 112 112" style={{ position: "absolute", inset: 0, animation: "orbit 1.1s linear infinite" }} aria-hidden>
            <circle cx="56" cy="56" r="52" fill="none" stroke="var(--line)" strokeWidth="4" />
            <path d="M56 4 A52 52 0 0 1 108 56" fill="none" stroke="var(--amber)" strokeWidth="4" strokeLinecap="round" />
          </svg>
        )}
        {phase.state === "done" && (
          <svg width="112" height="112" viewBox="0 0 112 112" style={{ position: "absolute", inset: 0 }} aria-hidden>
            <circle cx="56" cy="56" r="52" fill="none" stroke="var(--green)" strokeWidth="4" style={{ strokeDasharray: 330, animation: "sweep .6s ease both", ["--len" as string]: 330 }} />
          </svg>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={phase.icon} alt="" width={64} height={64} style={{ position: "absolute", left: 24, top: 24, borderRadius: 16, animation: phase.state === "done" ? "tick-pulse .5s ease" : undefined }} />
        {phase.state === "done" && (
          <span style={{ position: "absolute", right: 2, bottom: 6, width: 30, height: 30, borderRadius: 99, background: "var(--green)", display: "grid", placeItems: "center", animation: "stamp-in .4s ease both" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" style={{ strokeDasharray: 30, animation: "check-draw .4s .15s ease both" }} />
            </svg>
          </span>
        )}
      </div>
      <h3 className="display" style={{ fontSize: 22, margin: "0 0 6px" }}>
        {phase.state === "connecting" ? `Opening ${phase.name}` : phase.state === "done" ? `${phase.name} connected` : "Not connected"}
      </h3>
      <p className="muted" style={{ fontSize: 14, margin: 0 }}>
        {phase.state === "connecting" ? "Approve the request in your wallet." : phase.state === "done" ? "You can sign swaps from the board now." : phase.msg}
      </p>
      {phase.state === "error" && (
        <button type="button" className="btn btn-ghost" style={{ marginTop: 16 }} onClick={onBack}>
          Choose another wallet
        </button>
      )}
    </div>
  );
}

export function ConnectButton() {
  const { address, wallet, open, disconnect } = useWallet();
  if (address && wallet) {
    return (
      <button type="button" className="chip" style={{ cursor: "pointer", fontWeight: 700 }} onClick={disconnect} title="Disconnect">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={wallet.icon} alt="" width={18} height={18} style={{ borderRadius: 5 }} />
        <span className="notranslate" translate="no">{address.slice(0, 4)}…{address.slice(-4)}</span>
      </button>
    );
  }
  const stack = KNOWN.filter((k) => ["Phantom", "Solflare", "Coinbase Wallet"].includes(k.name));
  return (
    <button type="button" className="btn btn-amber cw-btn" onClick={open}>
      <span className="cw-icons" aria-hidden>
        {stack.map((k, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={k.name} src={k.icon} alt="" width={20} height={20} style={{ marginLeft: i ? -7 : 0, zIndex: 3 - i }} />
        ))}
      </span>
      <span className="cw-label">Connect wallet</span>
      <span className="cw-short">Connect</span>
    </button>
  );
}
