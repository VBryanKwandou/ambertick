"use client";
import { useEffect, useState } from "react";
import { useWallet } from "@/components/Wallet";
import { Icon } from "@/components/dash/Icon";

export default function ConnectionsPage() {
  const { wallets, wallet, address, open, disconnect } = useWallet();
  const [status, setStatus] = useState<{ name: string; ok: boolean; ms: number; detail: string }[] | null>(null);
  const check = () =>
    fetch("/api/status")
      .then((r) => r.json())
      .then((j) => setStatus(j.services))
      .catch(() => setStatus([]));
  const load = () => {
    setStatus(null);
    check();
  };
  useEffect(() => {
    check();
  }, []);
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Connections</h1>
          <p>Ambertick connects to a wallet you control and to public data services. It never asks for an exchange API key or a private key.</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="panel card-pad" style={{ alignSelf: "start" }}>
          <h2 className="card-title">Wallet</h2>
          {address && wallet ? (
            <div className="row-line">
              <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={wallet.icon} alt="" width={32} height={32} style={{ borderRadius: 8 }} />
                <span>
                  <b>{wallet.name}</b>
                  <br />
                  <span className="muted notranslate" style={{ fontSize: 13 }}>{address}</span>
                </span>
              </span>
              <button type="button" className="btn btn-ghost" onClick={disconnect}>Disconnect</button>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              <p style={{ margin: 0, color: "var(--ink-2)" }}>No wallet connected. Bots in wallet-approval mode need one; paper bots do not.</p>
              <button type="button" className="btn btn-amber" style={{ justifySelf: "start" }} onClick={open}>Connect wallet</button>
            </div>
          )}
          <p className="muted" style={{ fontSize: 13, margin: "12px 0 0" }}>
            {wallets.length ? `Detected in this browser: ${wallets.map((w) => w.name).join(", ")}.` : "No Solana wallet extension detected in this browser."}
          </p>
          <h3 style={{ fontSize: 16, margin: "20px 0 6px" }}>What the wallet is asked to do</h3>
          <ul style={{ margin: 0, paddingLeft: 18, color: "var(--ink-2)", fontSize: 14, display: "grid", gap: 4 }}>
            <li>Share your public address (connect).</li>
            <li>Sign and send a Jupiter swap that you have seen simulated first.</li>
            <li>Nothing else. No token approvals, no delegated authority, no deposits.</li>
          </ul>
        </div>
        <div className="panel card-pad">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 className="card-title">Data and execution services</h2>
            <button type="button" className="chip" style={{ cursor: "pointer" }} onClick={load}>Check again</button>
          </div>
          {!status && [0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 40, marginBottom: 8 }} />)}
          {status?.map((s) => (
            <div key={s.name} className="row-line" style={{ fontSize: 14 }}>
              <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                <span className={s.ok ? "up" : "down"}><Icon name={s.ok ? "check" : "x"} size={16} /></span>
                <b>{s.name}</b>
              </span>
              <span className="muted" style={{ textAlign: "right" }}>{s.detail} <span className="notranslate">({s.ms} ms)</span></span>
            </div>
          ))}
          <h3 style={{ fontSize: 16, margin: "20px 0 6px" }}>Run the bot all day</h3>
          <p style={{ margin: "0 0 8px", color: "var(--ink-2)", fontSize: 14 }}>
            Bots in this dashboard run while the tab is open. For a loop that keeps going, clone the repo and run <code>npm run launcher</code>, or run <code>npm run bot</code> directly. Keys stay in a local <code>.env.local</code> file on your machine.
          </p>
          <a className="btn btn-ghost" href="https://github.com/VBryanKwandou/ambertick#running-it-on-your-own-machine" target="_blank" rel="noreferrer">
            Launcher setup <Icon name="external" size={14} />
          </a>
        </div>
      </div>
    </>
  );
}
