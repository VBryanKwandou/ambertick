import Link from "next/link";
import proof from "@/data/proof.json";
import { Hero } from "@/components/Hero";
import { Receipts } from "@/components/Receipts";
import { Footer } from "@/components/Footer";
import { GeckoAttribution } from "@/components/GeckoAttribution";
import { DemoVideo } from "@/components/DemoVideo";

interface ProofRow {
  sym: string;
  pool: string;
  dex: string;
  liq: number;
  days: string;
  trades: number;
  win: string;
  net: string;
  hold: string;
  dd: string;
  gTaken: number;
  gSkip: number;
  gNet: string;
}

const rows = (proof.rows as ProofRow[]).filter((r) => r.net !== undefined);
const avg = (k: "hold" | "net" | "gNet") => rows.reduce((s, r) => s + Number(r[k]), 0) / rows.length;
const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : "muted");
const pct = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`;

export default function Home() {
  const worst = Math.min(...rows.map((r) => Number(r.hold)));
  return (
    <>
      <Hero />

      <div className="ticker" aria-hidden>
        <div className="ticker-track">
          {[...rows, ...rows].map((r, i) => (
            <span className="ticker-item" key={i}>
              <b className="display">{r.sym}</b>
              <span className="muted">held</span>
              <span className={tone(Number(r.hold))}>{pct(Number(r.hold))}</span>
              <span className="muted">rule</span>
              <span className={tone(Number(r.net))}>{pct(Number(r.net))}</span>
              <span className="muted">Ambertick</span>
              <span className="amber">{pct(Number(r.gNet))}</span>
            </span>
          ))}
        </div>
      </div>

      <section id="proof" className="section">
        <div className="wrap">
          <h2 className="display">Last month, sitting out was the winning trade.</h2>
          <p className="lede measure">
            We ran the same rule on {rows.length} liquid Solana tokens: buy after green, green, amber; sell after red, red, amber; stay flat when the trend is weak.
            Every swap pays 0.2% each way. Then we ran it again with Ambertick&apos;s cost check, which only takes a buy when earlier trades on that pool beat the
            round-trip cost, using data from before the signal only.
          </p>

          <div className="panel" style={{ padding: "8px 18px 4px", overflowX: "auto" }}>
            <table className="proof-table">
              <thead>
                <tr>
                  <th scope="col">Token and pool</th>
                  <th scope="col">Days</th>
                  <th scope="col">Held</th>
                  <th scope="col">Rule alone</th>
                  <th scope="col">Trades</th>
                  <th scope="col">Win rate</th>
                  <th scope="col">With cost check</th>
                  <th scope="col">Taken / skipped</th>
                  <th scope="col" style={{ width: 160 }}>
                    Compared
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const w = (v: number) => `${(Math.abs(v) / Math.abs(worst)) * 100}%`;
                  return (
                    <tr key={r.sym}>
                      <td>
                        <b className="display" style={{ fontSize: 17 }}>
                          {r.sym}
                        </b>{" "}
                        <span className="muted" style={{ fontSize: 13 }}>
                          {r.pool}, {r.dex}
                        </span>
                      </td>
                      <td className="muted">{r.days}</td>
                      <td className={tone(Number(r.hold))}>{pct(Number(r.hold))}</td>
                      <td className={tone(Number(r.net))}>{pct(Number(r.net))}</td>
                      <td>{r.trades}</td>
                      <td className="muted">{r.win}%</td>
                      <td className="amber" style={{ fontWeight: 800 }}>
                        {pct(Number(r.gNet))}
                      </td>
                      <td className="muted">
                        {r.gTaken} / {r.gSkip}
                      </td>
                      <td>
                        <div style={{ display: "grid", gap: 3 }} aria-hidden>
                          <span className="bar" style={{ height: 5, width: w(Number(r.hold)), background: "var(--red)", opacity: 0.45, borderRadius: 3, animationDelay: `${i * 0.05}s` }} />
                          <span className="bar" style={{ height: 5, width: w(Number(r.net)), background: "var(--red)", borderRadius: 3, animationDelay: `${i * 0.05 + 0.1}s` }} />
                          <span className="bar" style={{ height: 5, width: `max(3px, ${w(Number(r.gNet))})`, background: "var(--amber)", borderRadius: 3, animationDelay: `${i * 0.05 + 0.2}s` }} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                <tr>
                  <td>
                    <b>Average</b>
                  </td>
                  <td />
                  <td className="down" style={{ fontWeight: 800 }}>
                    {pct(avg("hold"))}
                  </td>
                  <td className="down" style={{ fontWeight: 800 }}>
                    {pct(avg("net"))}
                  </td>
                  <td />
                  <td />
                  <td className="amber" style={{ fontWeight: 800 }}>
                    {pct(avg("gNet"))}
                  </td>
                  <td />
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          <div className="split" style={{ marginTop: 32 }}>
            <p className="muted" style={{ margin: 0, fontSize: 15 }}>
              What this does not show: a winning strategy. The rule lost money on every token in a month when everything fell. The cost check mostly kept
              you out, which is the point. On WIF it took five trades and lost 7.7% while the skipped ones would have made 4.1%, so it can be wrong too.
            </p>
            <div>
              <p className="muted" style={{ margin: 0, fontSize: 15 }}>
                Cost assumption: 0.2% per side on every buy and sell, 0.4% round trip, stop at 2 ATR. Data: 3,000 closed 15-minute on-chain candles per token
                from each token&apos;s deepest pool, ending 11 Dec 2026 12:45 UTC. <code>GET /api/backtest</code> returns these exact figures.
              </p>
              <GeckoAttribution className="proof-cg" />
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="section paper">
        <div className="wrap">
          <h2 className="display">What happens every 15 minutes</h2>
          <p className="lede measure">The bot wakes up when a candle closes, does five things in about two seconds, then goes back to sleep.</p>
          <ol className="steps">
            <li>
              <span className="n">1</span>
              <h3>Read the candle</h3>
              <p>CoinGecko&apos;s on-chain OHLCV for the token&apos;s deepest pool. Old candles stay in cache; only the newest are fetched.</p>
            </li>
            <li>
              <span className="n">2</span>
              <h3>Colour it</h3>
              <p>Green when the trend is up and getting stronger, red when it is down and getting stronger, amber when the push fades.</p>
            </li>
            <li>
              <span className="n">3</span>
              <h3>Match the pattern</h3>
              <p>Green, green, amber means buy the pause. Red, red, amber means get out. A flat market (ADX under 20) means do nothing.</p>
            </li>
            <li>
              <span className="n">4</span>
              <h3>Price the swap</h3>
              <p>A live Jupiter quote tells us what the trade costs. If past moves on this pool were smaller than that, the buy becomes a skip.</p>
            </li>
            <li>
              <span className="n">5</span>
              <h3>You decide</h3>
              <p>Paper-trade it, or let Ambertick build the Jupiter swap so you can approve it in Phantom, Solflare or Backpack.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="wrap split">
          <div>
            <h2 className="display">Your keys stay in your wallet.</h2>
            <p className="lede" style={{ marginBottom: 18 }}>
              Most Solana trading bots ask you to deposit funds or paste a private key. When one of them gets hacked, everyone&apos;s money goes with it.
            </p>
            <p style={{ color: "var(--ink-2)", margin: 0 }}>
              Ambertick has no deposit address and no key field. It builds the swap transaction, simulates it on mainnet so you can see it would go through,
              and hands it to your wallet. Nothing moves until you approve it there.
            </p>
          </div>
          <div className="panel" style={{ padding: 26 }}>
            <h3 className="display" style={{ fontSize: 26, margin: "0 0 10px" }}>
              0.5% of net profit. Nothing on losses.
            </h3>
            <p style={{ color: "var(--ink-2)", margin: "0 0 14px" }}>
              The fee only applies to profit above your previous best balance, so you never pay twice for winning back what you lost. The board shows the
              fee on every closed trade in your journal.
            </p>
            <table className="proof-table" style={{ fontSize: 14 }}>
              <tbody>
                <tr>
                  <td>You start with</td>
                  <td>$1,000</td>
                </tr>
                <tr>
                  <td>A trade makes +4% after swap costs</td>
                  <td className="up">$1,040</td>
                </tr>
                <tr>
                  <td>Fee: 0.5% of the $40 gain</td>
                  <td>$0.20</td>
                </tr>
                <tr>
                  <td>Next trade loses 3%, then wins it back</td>
                  <td className="muted">no fee until you pass $1,039.80</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section id="receipts" className="section paper">
        <div className="wrap split">
          <div>
            <h2 className="display">Signals you can&apos;t rewrite later.</h2>
            <p className="lede">
              Signal sellers love screenshots of their best calls. Ambertick writes each sealed signal to Solana devnet as a memo: token, candle time,
              colours, action, price and a fingerprint of the candles behind it. Anyone can check it on the explorer, and nobody can edit it afterwards.
            </p>
            <Link href="/app/receipts" className="btn btn-ghost">
              Seal signals for other tokens on the board
            </Link>
          </div>
          <Receipts compact />
        </div>
      </section>

      <section id="run" className="section">
        <div className="wrap split">
          <div>
            <h2 className="display">Run the bot on your own machine.</h2>
            <p className="lede">
              The website refreshes while it is open. To keep the 15-minute loop going all day, run the launcher that ships with the repo. It opens a small
              control panel in your browser that installs everything, stores your CoinGecko key on your computer, and starts the board and a paper-trading
              loop that writes a journal file.
            </p>
            <ol style={{ paddingLeft: 20, color: "var(--ink-2)", margin: 0, display: "grid", gap: 6 }}>
              <li>Clone the repo and run npm run launcher.</li>
              <li>Press Install, then paste your CoinGecko key and press Save.</li>
              <li>Press Start next to Board and Paper loop.</li>
            </ol>
          </div>
          <div>
            <pre className="codeblock">{`git clone https://github.com/VBryanKwandou/ambertick
cd ambertick
npm run launcher             # control panel on 127.0.0.1:4170

# or by hand
cp .env.example .env.local   # add COINGECKO_API_KEY
npm install
npm run dev                  # board on localhost:3000
npm run bot                  # 15-minute paper loop`}</pre>
            <p className="muted" style={{ fontSize: 14 }}>
              The loop never sends a transaction. It records what the rule would have done, with the live Jupiter cost, in data/journal.json.
            </p>
          </div>
        </div>
      </section>

      <DemoVideo />

      <Footer />
    </>
  );
}
