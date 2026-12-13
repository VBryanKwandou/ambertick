"use client";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

type Slide = { id: string; body: React.ReactNode };

const shot = (src: string, alt: string) => (
  <figure className="dk-shot">
    <Image src={src} alt={alt} width={1440} height={900} sizes="(max-width: 900px) 100vw, 60vw" loading="eager" />
  </figure>
);

const SLIDES: Slide[] = [
  {
    id: "title",
    body: (
      <div className="dk-title">
        <p className="dk-kicker">Ambertick</p>
        <h1 className="display">Most 15-minute signals on Solana lose to the swap cost. Ambertick checks the cost first.</h1>
        <p className="dk-lede">A non-custodial signal bot. CoinGecko candles in, a Jupiter quote as the price of acting, a devnet receipt for every call.</p>
      </div>
    ),
  },
  {
    id: "problem",
    body: (
      <div className="dk-split">
        <div>
          <h2 className="display">A signal that is right can still lose money.</h2>
          <p>A buy and a sell cost about 0.4% together on a liquid Solana pool. A three-candle pattern on 15-minute bars catches small moves.</p>
          <p>Across 10 tokens and 264 signals, the average move before costs was −0.33%. The pattern lost before anyone paid a fee, and every swap made it worse.</p>
        </div>
        <dl className="dk-figs">
          <div><dt>Round trip on a deep pool</dt><dd>0.4%</dd></div>
          <div><dt>Average move per signal, before costs</dt><dd>−0.33%</dd></div>
          <div><dt>Signals that won</dt><dd>22%</dd></div>
        </dl>
      </div>
    ),
  },
  {
    id: "proof",
    body: (
      <div>
        <h2 className="display">31 days, 10 tokens, 264 signals.</h2>
        <table className="dk-table">
          <thead>
            <tr><th>Approach</th><th>Average result</th><th>Trades taken</th></tr>
          </thead>
          <tbody>
            <tr><td>Hold the token</td><td className="neg">−33.2%</td><td>0</td></tr>
            <tr><td>Take every signal</td><td className="neg">−18.6%</td><td>264</td></tr>
            <tr className="dk-row-hi"><td>Ambertick, cost check on</td><td>−1.3%</td><td>10</td></tr>
          </tbody>
        </table>
        <p className="dk-note">Cost assumption: 0.2% per side on every buy and sell (0.4% round trip), stop at 2 ATR. 3,000 closed 15-minute candles per token ending 11 December 2026 12:45 UTC. The live endpoint returns these exact figures: <code>GET /api/backtest</code>. On WIF the cost check made it worse: −3.9% without it, −7.7% with it.</p>
      </div>
    ),
  },
  {
    id: "how",
    body: (
      <div>
        <h2 className="display">What happens every 15 minutes.</h2>
        <ol className="dk-steps">
          <li><b>Read.</b> CoinGecko returns the last closed candle from the deepest pool of each token.</li>
          <li><b>Colour.</b> EMA 9/21, MACD and ADX turn each candle green, red or amber. Green, green, amber is a buy.</li>
          <li><b>Price the action.</b> Jupiter quotes the swap. The quote is the cost the move has to beat.</li>
          <li><b>Decide.</b> If past moves of this pattern on this pool are smaller than twice the cost, the buy becomes SKIP.</li>
          <li><b>Seal.</b> The decision, price and candles are hashed into a memo transaction on Solana devnet.</li>
        </ol>
      </div>
    ),
  },
  {
    id: "dashboard",
    body: (
      <div className="dk-media">
        <div>
          <h2 className="display">One screen per question.</h2>
          <p>Overview, bots, live signals, trades, backtest, receipts, risk, fees and settings. Every number on the screen comes from the same engine the test used.</p>
        </div>
        {shot("/deck/app-dark.png", "Ambertick dashboard overview with bot results and the latest signals")}
      </div>
    ),
  },
  {
    id: "bot",
    body: (
      <div className="dk-media">
        <div>
          <h2 className="display">Each bot shows why it sat out.</h2>
          <p>The bot page lists every call with its pattern, the measured cost and the reason for SKIP, next to the chart that produced it.</p>
        </div>
        {shot("/deck/app-bots-detail-dark.png", "Bot detail page with chart, calls and skip reasons")}
      </div>
    ),
  },
  {
    id: "signals",
    body: (
      <div className="dk-media">
        <div>
          <h2 className="display">Live signals, in plain words.</h2>
          <p>Ten tokens on one board. Each row names the action, the three candle colours and the cost it was weighed against.</p>
        </div>
        {shot("/deck/app-signals-dark.png", "Live signals table for ten Solana tokens")}
      </div>
    ),
  },
  {
    id: "trust",
    body: (
      <div className="dk-media">
        <div>
          <h2 className="display">Your keys stay in your wallet.</h2>
          <p>Bots run on paper by default. To trade, the server builds an unsigned Jupiter swap, simulates it on mainnet and hands it to your wallet to sign.</p>
          <p>Every call can be sealed on devnet, so the record cannot be edited after the fact.</p>
        </div>
        {shot("/deck/app-receipts-dark.png", "Receipts page listing devnet memo transactions")}
      </div>
    ),
  },
  {
    id: "market",
    body: (
      <div className="dk-split">
        <div>
          <h2 className="display">Solana trades $43.6 billion on DEXs every 30 days.</h2>
          <p>That is 17% of all DEX volume on every chain. Most of it routes through five venues, the same pools Ambertick reads.</p>
          <p className="dk-note">Source: DefiLlama DEX volume, fetched 12 December 2026.</p>
        </div>
        <dl className="dk-figs">
          <div><dt>Orca</dt><dd>$7.0B</dd></div>
          <div><dt>BisonFi</dt><dd>$5.0B</dd></div>
          <div><dt>PumpSwap</dt><dd>$4.7B</dd></div>
          <div><dt>Raydium AMM</dt><dd>$4.6B</dd></div>
          <div><dt>Meteora DLMM</dt><dd>$4.4B</dd></div>
        </dl>
      </div>
    ),
  },
  {
    id: "model",
    body: (
      <div className="dk-split">
        <div>
          <h2 className="display">Paid only on new profit.</h2>
          <p>Ambertick takes 0.5% of profit above the bot&apos;s high-water mark. A bot that loses, or skips, pays nothing.</p>
          <p>The fee is inside every backtest number, so a user sees the result they would have kept.</p>
        </div>
        <dl className="dk-figs">
          <div><dt>Subscription</dt><dd>None</dd></div>
          <div><dt>Fee on profit above high-water mark</dt><dd>0.5%</dd></div>
          <div><dt>Fee when a bot is under water</dt><dd>0</dd></div>
        </dl>
      </div>
    ),
  },
  {
    id: "compare",
    body: (
      <div>
        <h2 className="display">What the usual options leave out.</h2>
        <table className="dk-table">
          <thead>
            <tr><th></th><th>Signal channels</th><th>Chart alerts</th><th>Custodial trading bots</th><th>Ambertick</th></tr>
          </thead>
          <tbody>
            <tr><td>Weighs the swap cost before a buy</td><td>No</td><td>No</td><td>Rarely</td><td>Yes</td></tr>
            <tr><td>You keep your keys</td><td>Yes</td><td>Yes</td><td>No</td><td>Yes</td></tr>
            <tr><td>Track record that cannot be edited</td><td>No</td><td>No</td><td>No</td><td>Devnet receipts</td></tr>
            <tr><td>Test you can run again</td><td>No</td><td>Partly</td><td>No</td><td>npm run proof</td></tr>
          </tbody>
        </table>
      </div>
    ),
  },
  {
    id: "limits",
    body: (
      <div className="dk-split">
        <div>
          <h2 className="display">What it does not do.</h2>
          <p>It did not make money in a falling month. It lost less, mostly by not trading.</p>
          <p>The parameters were fixed before the test and were not tuned for the best result. The gate needs three closed trades on a pool before it lets any buy through.</p>
        </div>
        <dl className="dk-figs">
          <div><dt>Buys let through in 31 days</dt><dd>10 of 264</dd></div>
          <div><dt>Tokens where the gate opened</dt><dd>WIF, PYTH</dd></div>
        </dl>
      </div>
    ),
  },
  {
    id: "next",
    body: (
      <div>
        <h2 className="display">Next.</h2>
        <ol className="dk-steps">
          <li><b>Cost per wallet.</b> Use the user&apos;s own trade size in the quote, not a fixed 250 USDC.</li>
          <li><b>More pools.</b> Let users add any Solana token that CoinGecko lists with a pool.</li>
          <li><b>Alerts.</b> Push a signal to the phone with the reason attached, signed when the user taps.</li>
          <li><b>Mainnet receipts.</b> Move sealing from devnet to mainnet once fees per receipt are under a cent.</li>
        </ol>
      </div>
    ),
  },
  {
    id: "close",
    body: (
      <div className="dk-title">
        <h2 className="display">Try it on paper. Nothing to sign until you choose to.</h2>
        <ul className="dk-links">
          <li><a href="/app">ambertick.vercel.app/app</a></li>
          <li><a href="/demo.mp4">Demo video, 2 min 27 s</a></li>
          <li><a href="https://github.com/bryankwandou/ambertick">github.com/bryankwandou/ambertick</a></li>
        </ul>
        <p className="dk-note">Swap quotes by Jupiter.</p>
      </div>
    ),
  },
];

export function Deck() {
  const [i, setI] = useState(0);
  const go = useCallback((n: number) => setI((c) => Math.min(SLIDES.length - 1, Math.max(0, c + n))), []);

  useEffect(() => {
    history.replaceState(null, "", `#${SLIDES[i].id}`);
  }, [i]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(1); }
      if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); go(-1); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [go]);

  return (
    <div className="dk">
      <section className="dk-slide" key={SLIDES[i].id} aria-roledescription="slide" aria-label={`${i + 1} of ${SLIDES.length}`}>
        {SLIDES[i].body}
        <p className="dk-attr">
          <a href="https://www.geckoterminal.com" target="_blank" rel="noreferrer">On-chain data provided by GeckoTerminal</a>
          {" "}
          <a href="https://www.coingecko.com/en/api/" target="_blank" rel="noreferrer">Powered by Coingecko API</a>
        </p>
      </section>
      <nav className="dk-bar" aria-label="Slides">
        <button type="button" onClick={() => go(-1)} disabled={i === 0}>Previous</button>
        <span className="dk-count">{i + 1} / {SLIDES.length}</span>
        <div className="dk-track" aria-hidden="true"><span style={{ width: `${((i + 1) / SLIDES.length) * 100}%` }} /></div>
        <button type="button" onClick={() => go(1)} disabled={i === SLIDES.length - 1}>Next</button>
      </nav>
    </div>
  );
}
