import { Receipts } from "@/components/Receipts";

export default function ReceiptsPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Devnet receipts</h1>
          <p>Each sealed signal is an SPL Memo transaction on Solana devnet. The memo holds the token, candle time, colours, action, price and a SHA-256 fingerprint of the candles behind it.</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="panel card-pad">
          <Receipts />
        </div>
        <div className="panel card-pad" style={{ alignSelf: "start" }}>
          <h2 className="card-title">How to check one</h2>
          <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 8, color: "var(--ink-2)", fontSize: 15 }}>
            <li>Open a receipt on Solana Explorer and read the memo in the program logs.</li>
            <li>The format is <code>ambertick/v1|token|candle time|action|pattern|price|fingerprint</code>.</li>
            <li>Candle time is the opening second of the 15-minute candle, in Unix time.</li>
            <li>The server recomputes each signal itself before sealing, and refuses a second receipt for the same token and candle.</li>
            <li>Block time proves the signal existed before the next candle, so a track record built from receipts cannot be backfilled.</li>
          </ol>
        </div>
      </div>
    </>
  );
}
