# Ambertick

Ambertick is a 15-minute signal bot for Solana tokens that knows when to sit out. It reads candles from the CoinGecko API, prices the swap on Jupiter, and turns a buy signal into a skip when the move the pattern usually catches is smaller than what the swap costs. It never holds keys or funds. Every bot runs on paper or asks your own wallet to approve, and any signal can be sealed as a memo transaction on Solana devnet so the track record cannot be rewritten later.

| | |
|---|---|
| Live website | https://ambertick.vercel.app |
| Bot dashboard | https://ambertick.vercel.app/app |
| Demo video, 2 min 27 s, English voice-over | https://ambertick.vercel.app/demo.mp4 |
| Source code | https://github.com/VBryanKwandou/ambertick |
| Pitch deck, 14 slides | https://ambertick.vercel.app/deck |
| Paper run, the bot trading by itself | https://ambertick.vercel.app/app/paper |
| Demo post on X | https://x.com/nayrbryanGaming/status/2132007381366345894 |
| Published backtest, live | https://ambertick.vercel.app/api/backtest (0.2% cost per side, fixed window) |
| Devnet receipt signer | `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3` |

On-chain data provided by [GeckoTerminal](https://www.geckoterminal.com). [Powered by Coingecko API](https://www.coingecko.com/en/api/).

Read this document in: **English** (below) | [Bahasa Indonesia](#bahasa-indonesia)

[Demo video (2 min 27 s): the live board, a skipped signal, a simulated Jupiter swap and a receipt sealed on devnet](https://ambertick.vercel.app/demo.mp4)

Built from 1 December 2026 onwards for the Long Tail hackathon Trading & Financial Markets track.

---

# English

## Status

Everything in this table was checked against the running system on 12 December 2026, not copied from a plan.

| Part | State | How it was checked |
|---|---|---|
| Website and dashboard | Live at https://ambertick.vercel.app, production deployment `READY` | HTTP 200 on `/`, `/app`, `/api/status` and `/demo.mp4` |
| CoinGecko API | Key accepted on the server, 15-minute on-chain candles for 10 tokens | `GET /api/status` reports `CoinGecko API: key accepted` |
| Jupiter quote | Live quote for 250 USDC into each token, used as the swap cost | `GET /api/status` reports `1 USDC = 0.01715 SOL` at check time |
| Jupiter swap build and mainnet simulation | Unsigned transaction built for the connected wallet, simulated on mainnet RPC | `POST /api/swap` returns a base64 transaction and a simulation block |
| Solana mainnet RPC | Reachable | `GET /api/status` reports the current slot |
| Devnet receipts | 11 receipts: one per token for the 17:15 UTC candle of 11 December 2026, and a SOL SKIP for the 14:45 UTC candle of 12 December 2026 | Read back from devnet with `getSignaturesForAddress` and `getTransaction` |
| Plain-English explanation | Groq `openai/gpt-oss-20b`, falls back to the engine's own reason | `GET /api/explain?symbol=SOL` returns `source: "groq"` |
| Tests | 17 of 17 pass: 11 engine, 6 starting-language | `npm test` (Node's built-in test runner) |
| Type check and lint | Clean | `tsc --noEmit`, `eslint app components lib launcher` |
| Production build | Compiles with Next.js 16.5.1 (Turbopack) | `next build` |
| Demo video | 1920 x 1080, 30 fps, 147.7 s, H.264 and AAC, 55 English captions | `ffprobe` and a full decode with `ffmpeg -f null` |
| Trading with real money | Only when you approve a swap in your own wallet. New bots default to paper. | By design: the server has no signing key for mainnet |

## Contents

- [The problem](#the-problem)
- [What Ambertick is, and what it is not](#what-ambertick-is-and-what-it-is-not)
- [The 31-day test](#the-31-day-test)
- [How a signal is made, every 15 minutes](#how-a-signal-is-made-every-15-minutes)
- [The engine, formula by formula](#the-engine-formula-by-formula)
- [The three strategies](#the-three-strategies)
- [How the backtests fill trades](#how-the-backtests-fill-trades)
- [How the CoinGecko API is used](#how-the-coingecko-api-is-used)
- [How Solana is used](#how-solana-is-used)
- [Devnet receipts: format and how to verify one](#devnet-receipts-format-and-how-to-verify-one)
- [The website](#the-website)
- [The dashboard, page by page](#the-dashboard-page-by-page)
- [Bots: data, lifecycle and limits](#bots-data-lifecycle-and-limits)
- [Fees](#fees)
- [HTTP API reference](#http-api-reference)
- [Running it on your own machine](#running-it-on-your-own-machine)
- [Environment variables](#environment-variables)
- [npm scripts](#npm-scripts)
- [The launcher](#the-launcher)
- [The paper loop](#the-paper-loop)
- [Tests](#tests)
- [Deploying your own copy](#deploying-your-own-copy)
- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Languages](#languages)
- [Design and accessibility](#design-and-accessibility)
- [Security and trust model](#security-and-trust-model)
- [Limitations](#limitations)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)
- [Glossary](#glossary)
- [Changelog](#changelog)
- [Credits and data sources](#credits-and-data-sources)
- [Disclaimer](#disclaimer)

---

## The problem

A retail trading bot usually fires a buy the moment its pattern appears. On a 15-minute chart that habit is expensive. The move a short-term pattern catches is often a few tenths of a percent, and a swap on a Solana DEX costs something on the way in and again on the way out: price impact against the pool, slippage between quote and fill, and the pool's own fee. When the move is smaller than the round trip, every signal that "works" still loses money.

Ambertick was built around that one observation. Over the month from 10 November to 11 December 2026, on 15-minute candles from the CoinGecko API for ten liquid Solana tokens:

| Approach | Average result per token |
|---|---|
| Holding the token for the whole month | −33.2% |
| The raw three-candle rule, 0.2% cost per swap side | −18.6% |
| The same rule with Ambertick's cost check | −1.3% |

The rule did not make money in that month. Nothing long-only did, because every one of the ten tokens fell between 24.8% and 56.4%. What the cost check did was refuse 254 of 264 trades because the moves before them had not paid for the swap, and that refusal saved most of what the raw rule gave away. The landing page says it plainly: last month, sitting out was the winning trade.

The interesting part for a trader is not the headline. It is that the check is cheap to compute, it uses only information that existed at the time of each trade, and it can be shown on screen before you click anything: the live round-trip cost from a Jupiter quote next to the average move the pattern has caught on that pool.

## What Ambertick is, and what it is not

Ambertick is:

- A signal engine that colours every closed 15-minute candle green, red or amber from two moving averages and the MACD histogram, ignores flat markets using ADX, and reads a buy or a sell from the last three colours.
- A cost check that prices the swap with a live Jupiter quote for 250 USDC and compares it with the average move the same rule caught on the same pool over the last month.
- A dashboard with ten tokens, a bot builder with three strategies, backtests that run the same strategy with and without the cost check, a trade journal, risk limits and a fee page.
- A non-custodial way to act on a signal: the server builds a real Jupiter swap for your wallet address, simulates it on mainnet, and sends it back unsigned. Your wallet asks you to approve it, or you do not.
- A public record. Any signal can be sealed on Solana devnet with the SPL Memo program. The memo holds the token, the candle, the colours, the action, the price and a SHA-256 fingerprint of the candles, and the block time shows it was written before the next candle closed.
- A small local launcher that runs the board and a paper loop on your own computer, with no extra dependencies.

Ambertick is not:

- Custodial. There are no deposits, no exchange API keys and no private keys on the server for mainnet. The only key the server can hold is an optional devnet signer for receipts.
- An auto-trader with your money. A bot in wallet-approval mode can only ask. A bot in paper mode never touches a wallet.
- A promise of profit. The 31-day test above lost money on every token with the raw rule. The cost check reduced the loss; it did not turn it into a gain.
- A high-frequency system. It acts once per closed 15-minute candle, after CoinGecko has indexed it.
- Investment advice.

## Paper run: the bot trading by itself

The paper bot (`bot/paper.mjs`) runs in the cloud on GitHub Actions, so it keeps going with no computer switched on. The workflow `.github/workflows/paper.yml` is scheduled every 5 minutes and works at most once per closed 15-minute candle. Each round it:

1. asks `/api/signal` for each of the ten tokens, which reads the closed candle from CoinGecko and the swap cost from a live Jupiter quote;
2. walks two paper books: **Ambertick** follows the cost check, **Every signal** takes every green-green-amber buy;
3. fills a buy at the live price plus the quoted cost per side, a sell at the price minus that cost, and a stop at 2 ATR below the entry;
4. seals the decision on Solana devnet through `POST /api/receipt`, so each round carries an on-chain block time;
5. commits the new state to the `paper-data` branch, one commit per round, so the history of every round is public: https://github.com/VBryanKwandou/ambertick/commits/paper-data

The dashboard page **Paper run** (`/app/paper`) reads that branch directly and shows both books, every decision and a link to each devnet receipt on Solana Explorer. Every run of the job is listed at https://github.com/VBryanKwandou/ambertick/actions/workflows/paper.yml. GitHub does not promise the exact minute of a `schedule` trigger: between 18 December 23:59 and 19 December 10:35 UTC the job started 17 times, 40 minutes apart on average, so some 15-minute candles have no round. To run the same loop on your own machine instead, use `npm run paper`; it writes `data/paper-run.json` and `public/paper-run.json`.

The repository moved to its current address on 18 December 2026. The state file was carried over, so the public history holds the first rounds of 13 December and then continues from 18 December 23:59 UTC. Rounds between those two points are not on the branch.

## The 31-day test

The numbers on the landing page, in the deck, in the video and in this README come from one fixed window: 3,000 closed 15-minute candles per token ending 11 December 2026 12:45 UTC, the pools listed below, and **0.2% cost per side (0.4% round trip)**. The live app returns the same figures: `GET https://ambertick.vercel.app/api/backtest` (all ten tokens and the averages) or `?symbol=WIF` for one token. Anyone with a CoinGecko API key can rebuild them locally with `npm run proof`, which uses the same window and writes `data/proof.json`.

### Method

| Choice | Value | Why |
|---|---|---|
| Tokens | SOL, JUP, BONK, WIF, JTO, RAY, PYTH, ORCA, POPCAT, RENDER | Ten liquid Solana tokens across majors, DeFi and meme coins |
| Pool | For each token, the first pool from CoinGecko's `tokens/{mint}/pools` whose base token is the token itself; the first pool overall if none matches | The deepest pool is where a retail swap would actually route most of its size |
| Candles | 15-minute OHLCV from CoinGecko's on-chain endpoint, `aggregate=15`, `currency=usd`, `token={mint}` | DEX trades on Solana, priced in USD for the token, not for its pair |
| History | Pages of 1,000 candles paged backwards from 11 Dec 2026 12:45 UTC with `before_timestamp`, de-duplicated by timestamp, sorted, last 3,000 closed candles kept | 3,000 candles per token, about 31 days on a pool with no gaps |
| Cost | 0.2% per swap side, fixed | A fixed number keeps the ten tokens comparable; the live app uses the measured Jupiter cost instead |
| Entry | Open of the candle after a BUY | No look-ahead: the signal candle has closed before the order exists |
| Exit | Open of the candle after a SELL, or the stop | Same rule on the way out |
| Stop | 2 x ATR(14) below the entry, filled at the lower of the stop and the next open | A gap through the stop fills at the open, not at a price that never traded |
| Fee | 0.5% of new profit above the high-water mark | Included in the rule's result, as a paying user would see it |
| Cost check | Walk-forward: a BUY is taken only if at least 3 earlier trades on the same pool had closed before it and their average move before costs was larger than the round trip, 0.4% | Uses no information from the future |
| Parameters | EMA 9 and 21, MACD 12, 26 and 9, ADX 14 with a flat threshold of 20, ATR 14 | Fixed before the test, not searched for the best result |

The window ends on 11 December 2026 at 12:45 UTC. For most pools it starts on 10 November 2026. CoinGecko leaves out a 15-minute interval with no trades, so on a thin pool the same 3,000 candles stretch over more days; the JUP pool on Meteora covers 48.1 days. On WIF the cost check made the result worse: −3.9% without it, −7.7% with it.

### Results per token

"Rule alone" is the three-candle rule with the stop and the fee. "With check" is the same trades filtered by the walk-forward cost check. "Skipped would have made" is the compounded result of only the trades the check refused.

| Token | Pool (DEX) | Liquidity (USD) | Days | Trades | Win rate | Rule alone | Holding | Worst drop, rule | Average move before costs | Check: taken / skipped | With check | Skipped would have made |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| SOL | SOL / USDC (Orca) | 14,173,142 | 31.2 | 24 | 21% | −17.4% | −31.6% | 19.2% | −0.37% | 0 / 24 | 0.0% | −17.4% |
| JUP | JUP / SOL (Meteora) | 1,326,123 | 48.1 | 27 | 22% | −9.5% | −33.6% | 21.2% | +0.12% | 0 / 27 | 0.0% | −9.5% |
| BONK | Bonk / SOL (Orca) | 180,609 | 31.2 | 24 | 25% | −16.5% | −33.6% | 22.3% | −0.30% | 0 / 24 | 0.0% | −16.5% |
| WIF | $WIF / SOL (Raydium) | 3,244,557 | 34.7 | 19 | 26% | −3.9% | −28.7% | 13.7% | +0.25% | 5 / 14 | −7.7% | +4.1% |
| JTO | JTO / JitoSOL (Orca) | 457,293 | 34.9 | 33 | 15% | −40.9% | −56.4% | 41.4% | −1.18% | 0 / 33 | 0.0% | −40.9% |
| RAY | RAY / USDC (Raydium) | 5,228,351 | 32.6 | 29 | 28% | −12.8% | −31.4% | 18.7% | −0.01% | 0 / 29 | 0.0% | −12.8% |
| PYTH | PYTH / SOL 0.25% (Raydium CLMM) | 247,857 | 33.5 | 24 | 25% | −12.9% | −34.4% | 16.4% | −0.13% | 5 / 19 | −5.4% | −7.8% |
| ORCA | ORCA / SOL (Orca) | 342,625 | 31.5 | 29 | 14% | −28.0% | −24.8% | 28.0% | −0.70% | 0 / 29 | 0.0% | −28.0% |
| POPCAT | POPCAT / SOL (Raydium) | 1,940,191 | 32.6 | 30 | 20% | −19.2% | −27.4% | 19.2% | −0.29% | 0 / 30 | 0.0% | −19.2% |
| RENDER | RENDER / SOL 0.25% (Raydium CLMM) | 226,758 | 33.1 | 25 | 24% | −24.9% | −30.3% | 24.9% | −0.73% | 0 / 25 | 0.0% | −24.9% |
| **Average of 10** | | | | **26.4** | **22%** | **−18.6%** | **−33.2%** | **22.5%** | **−0.33%** | **10 / 254 in total** | **−1.3%** | |

The averages are simple means of the ten tokens, not a portfolio. A portfolio that split money evenly across the ten pools and rebalanced would give a slightly different number.

### Reading the table token by token

- **SOL.** The deepest pool in the set, 14.2 million USD on Orca. The rule traded 24 times and won 21% of them. The average move before costs was −0.37%, which means the pattern was catching losing moves even before anyone paid for a swap. The check skipped all 24.
- **JUP.** One of only two tokens where the average move before costs was positive, +0.12%. That is still far below a 0.4% round trip, so the check skipped all 27 trades and the rule's −9.5% never happened. The Meteora pool has gaps, which is why 3,000 candles cover 48.1 days.
- **BONK.** The thinnest pool of the ten, 181 thousand USD. On a pool this size the live Jupiter cost for 250 USDC is usually higher than the 0.2% used in the test, so the real result of trading it would have been worse than −16.5%.
- **WIF.** The month the check was wrong, and the page says so. Early WIF trades averaged more than the round trip, so the check let 5 trades through. Those 5 lost 7.7% together, while the raw rule over all 19 trades lost only 3.9%. The 14 trades it refused would have made +4.1%. The check is a filter on cost. It does not predict the next trade.
- **JTO.** The worst month in the set: holding lost 56.4%, the rule lost 40.9% over 33 trades with a 15% win rate and a 41.4% worst drop. The pool pairs JTO with JitoSOL, so part of the move on the chart is the price of staked SOL.
- **RAY.** An average move before costs of −0.01%. The pattern caught nothing at all, and each of the 29 round trips paid the swap cost for it.
- **PYTH.** The second token where the check took trades: 5 taken for −5.4%. Here the check still helped against the raw rule (−12.9%), and the 19 trades it refused would have lost 7.8% more.
- **ORCA.** The one token where the raw rule did worse than holding: −28.0% against −24.8%, with a 14% win rate. A rule that trades 29 times in a falling month adds its costs to the fall.
- **POPCAT.** 30 trades, 20% wins, −19.2% against −27.4% for holding.
- **RENDER.** −24.9% for the rule against −30.3% for holding, with an average move before costs of −0.73%.

### What the test does not show

- One month, one direction. Every token fell. A rising month would give the rule more winning trades and give holding a positive number, and the check would let more trades through.
- Long only. The rule never shorts. A SELL closes a position; it does not open one.
- A fixed cost. The live app measures the cost per token every minute. In the test, a thin pool like BONK pays the same 0.2% as SOL, which flatters the thin pools.
- No search for parameters. The indicator lengths were fixed before the run. That avoids fitting the past, and it also means nobody tuned the rule to look good.
- Ten tokens is a small sample. The script makes it easy to add more: add a mint to the `TOKENS` map in `scripts/proof.mjs`.

### Run it yourself

```bash
git clone https://github.com/VBryanKwandou/ambertick
cd ambertick
npm install
echo "COINGECKO_API_KEY=your-key" > .env.local
npm run proof
```

The script prints a table to the console and writes `data/proof.json`. It makes 5 CoinGecko calls per token (one pool lookup, four pages of candles), 50 calls for the full set, and retries with a growing wait when the API answers 429.

## How a signal is made, every 15 minutes

The same pipeline runs for the signal page, the overview watchlist, the bots, the paper loop and the receipts. It lives in `lib/market.ts` (network and caching) and `lib/engine.mjs` (pure maths, no network).

1. **Find the pool.** Ask CoinGecko for the token's pools and keep the first one whose base token is the token itself. The answer is cached for 6 hours per server instance.
2. **Load the candles.** The first request for a pool downloads 3 pages of 1,000 fifteen-minute candles, about 31 days. Every later request asks only for the newest 8 candles and merges them in by timestamp, keeping at most 3,000. The merged list is cached until the next 15-minute candle closes, plus 20 seconds for CoinGecko's indexer to catch up.
3. **Drop the candle that is still forming.** Only candles whose close time, `t + 900` seconds, is already in the past are used. A signal is never computed from a half-built candle.
4. **Colour every candle.** Green when the 9-period EMA is above the 21-period EMA and the MACD histogram is positive and not shrinking. Red when the EMA order is the other way and the histogram is negative and not rising. Amber for everything else: the trend is still there but momentum is fading. The first 34 candles stay uncoloured while the indicators warm up.
5. **Check for a flat market.** If ADX(14) on the last candle is below 20, the market has no direction. The signal is HOLD whatever the colours say, and the chart draws those candles faded.
6. **Read the pattern on the last three closed candles.** Green, green, amber is a BUY: two strong up candles, then the push paused, so the rule buys the pause inside an uptrend. Red, red, amber is a SELL: two strong down candles, then the drop paused, so the rule exits before the next leg down. Anything else is HOLD. With fewer than three candles the answer is WAIT.
7. **Price the swap.** Ask Jupiter for a quote of 250 USDC into the token with 0.5% slippage allowed. Compare the tokens Jupiter would deliver with the tokens the CoinGecko price says 250 USDC should buy. The shortfall, plus a 0.05% allowance, is the cost of one swap side, kept between 0.05% and 5%. The quote is cached for 60 seconds per token.
8. **Backtest the rule on this pool** over the cached month, with that live cost on both sides.
9. **Apply the cost check.** A BUY becomes SKIP when the pool has fewer than 3 past trades, or when the average move those trades caught before costs is not larger than the round trip, twice the cost per side. SELL and HOLD pass through unchanged.
10. **You decide.** The page shows the action, the reason in plain words, the cost check, and three ways to act: a paper trade, a real Jupiter swap that your wallet must approve, or a receipt sealed on devnet.

### A real example: SOL, 12 December 2026, the 14:30 UTC candle

This is the response the live app returned at 14:48:13 UTC, after the 14:30 to 14:45 candle had closed.

| Step | What the engine saw |
|---|---|
| Pool | SOL / USDC on Orca, `Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE`, 14.36 million USD of liquidity, 51.3 million USD traded in 24 hours |
| Candles | 3,000 fetched on this cold start, 2,998 held after de-duplication |
| 14:00 candle | EMA9 57.9716 above EMA21 57.9340, but the MACD histogram was −0.0035, so **amber** |
| 14:15 candle | EMA9 57.9969 above EMA21 57.9489, histogram +0.0029 and rising, so **green** |
| 14:30 candle | EMA9 58.0259 above EMA21 57.9664, histogram +0.0091, larger than +0.0029, so **green** |
| ADX(14) | 28.33, above 20, so the market is trending and the pattern counts |
| Pattern | amber, green, green: neither green-green-amber nor red-red-amber, so **HOLD** |
| Price | 58.12143 USD, the close of the newest CoinGecko candle |
| Expected for 250 USDC | 250 / 58.12143 = 4.301340 SOL |
| Jupiter quote | 4.298325 SOL through BisonFi, price impact 0.020% |
| Shortfall | 1 − 4.298325 / 4.301340 = 0.0701% |
| Cost per side | 0.0701% + 0.05% allowance = 0.1201% |
| Round trip | 0.2402% |
| Past trades on this pool | 23 in 31.2 days, 21.7% won, average move before costs −0.365% |
| Cost check | Not needed for a HOLD. Had the next candle turned amber, the BUY would have become SKIP, because −0.365% is not larger than 0.240% |
| Next refresh | 727 seconds later, at 15:00:20 UTC: the next close plus 20 seconds |

The next candle did turn amber. At 15:03 UTC the 14:45 candle had closed with the colours green, green, amber, ADX was 28.43, and the raw pattern said BUY. Jupiter now quoted 4.307427 SOL for 250 USDC, so the cost was 0.0964% per side and 0.193% round trip. The 23 earlier trades on this pool still averaged −0.365% before costs, which is not larger than 0.193%, so the board showed **SKIP** with the engine's reason:

> Past trades made -0.37% on average before costs. A swap right now costs about 0.19% round trip, so the trade would most likely lose.

That SKIP was sealed on devnet at 15:03:54 UTC. The receipt is described in [Devnet receipts](#devnet-receipts-format-and-how-to-verify-one).

## The engine, formula by formula

All indicator code is in `lib/engine.mjs`, about 350 lines with no dependencies. It is shared by the web app, the paper loop, the proof script and the tests, so the number on the screen and the number in the test come from the same function. A candle is the array CoinGecko returns: `[timestampSeconds, open, high, low, close, volumeUsd]`, oldest first.

### Fixed parameters

| Name | Value | Used for |
|---|---|---|
| `emaFast` | 9 | Fast moving average of closes |
| `emaSlow` | 21 | Slow moving average of closes |
| MACD | 12, 26, 9 | Histogram sign and direction |
| `adxPeriod` | 14 | Trend strength and ATR |
| `adxSideways` | 20 | Below this ADX the market counts as flat |
| `atrPeriod` | 14 | Average true range for stops |
| `stopAtr` | 2 | Stop distance in ATRs |
| `botFeeOnProfit` | 0.005 | 0.5% of new profit above the high-water mark |

### Exponential moving average

```text
k       = 2 / (n + 1)                      n = 9 gives k = 0.2, n = 21 gives k = 0.0909
EMA[n-1] = average of the first n closes   (the seed)
EMA[t]   = close[t] * k + EMA[t-1] * (1 - k)
```

Before index `n - 1` the value is undefined (`NaN`), so nothing downstream can use a half-seeded average.

### MACD histogram

```text
line[t]      = EMA12(close)[t] - EMA26(close)[t]           valid from index 25
signal[t]    = EMA9 of line, seeded at the first valid line value   valid from index 33
histogram[t] = line[t] - signal[t]
```

### True range, directional movement, ATR and ADX (Wilder)

```text
TR[t]  = max(high[t] - low[t], |high[t] - close[t-1]|, |low[t] - close[t-1]|)
up     = high[t] - high[t-1]
down   = low[t-1] - low[t]
+DM[t] = up   if up > down and up > 0,   else 0
-DM[t] = down if down > up and down > 0, else 0

Wilder sum S over n = 14:
S[14] = x[1] + x[2] + ... + x[14]
S[t]  = S[t-1] - S[t-1] / 14 + x[t]                 for t > 14

ATR[t] = S_TR[t] / 14
+DI[t] = 100 * S_+DM[t] / S_TR[t]
-DI[t] = 100 * S_-DM[t] / S_TR[t]
DX[t]  = 100 * |+DI - -DI| / (+DI + -DI)              0 when both are 0

ADX[27] = average of DX[14..27]
ADX[t]  = (ADX[t-1] * 13 + DX[t]) / 14              for t > 27
```

### Candle colour

```text
ready  = index > 0 and EMA9, EMA21, histogram[t], histogram[t-1] and ADX[t] are all defined
green  = ready and EMA9 > EMA21 and histogram[t] > 0 and histogram[t] >= histogram[t-1]
red    = ready and EMA9 < EMA21 and histogram[t] < 0 and histogram[t] <= histogram[t-1]
amber  = ready and neither of the above
none   = not ready (the first 34 candles)
flat   = ADX[t] < 20, drawn faded on the chart
```

### Signal on the last closed candle `i`

```text
if i < 2                                  -> WAIT  "Not enough candles yet."
if flat[i]                                -> HOLD  "Market is flat: ADX x is under 20."
if colours[i-2..i] = green, green, amber  -> BUY
if colours[i-2..i] = red, red, amber      -> SELL
otherwise                                 -> HOLD
```

### The cost check on a live signal

```text
roundTrip = 2 * costPerSide
if action is BUY and pastTrades < 3          -> SKIP  "Only N past trades on this pool. Too few to trust the pattern here."
if action is BUY and avgMoveBeforeCosts <= roundTrip
                                             -> SKIP  "Past trades made x% on average before costs. A swap right now costs about y% round trip, so the trade would most likely lose."
otherwise the action is unchanged
```

`avgMoveBeforeCosts` is the mean of `exit / entry - 1` over every trade the rule closed on this pool in the cached month. A live signal comes after all of those trades, so this uses no future data.

### Swap cost from a Jupiter quote

```text
expectedTokens = 250 / coingeckoClose
receivedTokens = quote.outAmount / 10^decimals
shortfall      = 1 - receivedTokens / expectedTokens
costPerSide    = min(5%, max(0.05%, shortfall + 0.05%))
```

The 0.05% allowance covers what a quote cannot see: the price moving between quote and fill, and the priority fee. The floor of 0.05% stops a stale CoinGecko close from producing a zero or negative cost when the quote happens to be better than the last candle.

## The three strategies

The signal page uses the three-candle rule. The bot builder and the Backtest page offer three strategies, all sharing the same coloured candles, the same stop and take-profit handling, the same cost check and the same fee.

| Strategy | Enters when | Exits when | Sits out when |
|---|---|---|---|
| **Three-candle signal** (`tricandle`) | The last three closed candles are green, green, amber | Red, red, amber; or the stop; or the take-profit | ADX is under 20 |
| **Trend follow** (`trend`) | The candle is green, the one before it was not, EMA9 is above EMA21 | The first red candle; or the stop; or the take-profit | ADX is under 20 |
| **Interval DCA** (`dca`) | Every N candles, if no position is open | Take-profit measured from the average entry, or the stop set when the first slice was bought; meanwhile it adds a slice every N candles up to the maximum | ADX is under 20 at the interval |

Settings each bot can change, with the values the form offers:

| Setting | Choices | Default |
|---|---|---|
| Token | SOL, JUP, BONK, WIF, JTO, RAY, PYTH, ORCA, POPCAT, RENDER | SOL |
| Budget (USD) | 10 or more, in steps of 10 | 250 |
| Take profit | Off, +1%, +2%, +3%, +5%, +8%, +12% | Off |
| Stop loss | Off, 1, 1.5, 2, 3 or 4 x ATR | 2 x ATR |
| Buy every (DCA only) | 1 h, 2 h, 4 h, 8 h, 24 h (4, 8, 16, 32 or 96 candles) | 4 h |
| Max slices (DCA only) | 2, 3, 4, 6, 8 | 4 |
| Cost check | On or off | On |
| Extra edge required on top of cost | None, +0.1%, +0.2%, +0.5% | None |
| Execution | Paper, or Wallet approval | Paper (changeable in Settings) |
| Daily loss cap | Off, 2%, 5% or 10% of budget | 5% |

## How the backtests fill trades

There are three backtest functions. They agree on the fill rules and differ in what they report.

| Function | Used by | What it adds |
|---|---|---|
| `backtest(rows, cost)` | Signal page, proof script, live cost check | The raw three-candle rule with a 2 x ATR stop and the fee |
| `backtestGated(rows, cost)` | Signal page, proof script | Replays the raw trades and keeps only those the walk-forward check would have taken |
| `runStrategy(rows, opts)` | Bot builder preview, Backtest page, `GET /api/backtest` | Any of the three strategies, take-profit, any stop, the extra-edge setting, an equity curve per candle |

Fill rules shared by all three:

- A signal on candle `i` acts at the **open of candle `i + 1`**.
- **Stop:** if the low of the next candle reaches the stop, the trade exits at `min(stop, next open)`. A gap below the stop fills at the open.
- **Take-profit:** if the high of the next candle reaches `entry * (1 + takeProfit)`, the trade exits at `max(target, next open)`. The stop is checked first, so a candle that touches both counts as a stop. That is the cautious choice.
- **Cost on both sides:** `net = (1 - cost) * (1 + gross) * (1 - cost) - 1`, where `gross = exit / entry - 1`.
- **Fee:** after each closed trade, if the balance is above its best balance so far, 0.5% of the difference is taken and the best balance moves up.
- **Worst drop** is measured on the balance after every candle, from the highest balance reached before it.
- **Holding** is `last close / first coloured close - 1` over the same candles.

How the walk-forward check decides, in `backtestGated` and `runStrategy`:

```text
for each entry at time T:
    prior = trades that closed at or before T on this pool
    take the entry if  count(prior) >= 3
                  and  average(prior.gross) > 2 * costPerSide + extraEdge
    otherwise skip it
```

In `runStrategy`, a skipped entry is still followed to its exit as a **shadow trade**. Shadow trades join the history the check learns from but never touch the balance. Without them, a check that skipped everything would stop learning on the first day.

One simplification to know about: in `runStrategy` a DCA position is treated as the whole balance when its result is applied. Live paper bots are more precise and size each slice at budget divided by the maximum number of slices.

## How the CoinGecko API is used

CoinGecko is the only source of prices and candles in Ambertick. Every chart, every colour, every backtest and every receipt starts from the on-chain DEX data CoinGecko indexes for Solana. The calls are made from the server with the Pro API base URL and the `x-cg-pro-api-key` header. The key is read from the server's environment and never reaches the browser.

### Endpoints

| Endpoint | Parameters Ambertick sends | Fields it reads | Cached for | Code |
|---|---|---|---|---|
| `GET /api/v3/onchain/networks/solana/tokens/{mint}/pools` | `page=1` | `attributes.address`, `attributes.name`, `attributes.reserve_in_usd`, `attributes.volume_usd.h24`, `relationships.base_token.data.id`, `relationships.dex.data.id` | 6 hours per token | `topPool()` in `lib/market.ts` |
| `GET /api/v3/onchain/networks/solana/pools/{pool}/ohlcv/minute` | `aggregate=15`, `limit=1000` for history or `limit=8` for refreshes, `currency=usd`, `token={mint}`, `before_timestamp` when paging back | `data.attributes.ohlcv_list`: `[t, open, high, low, close, volumeUsd]` | Until the next 15-minute close plus 20 seconds | `candles()` in `lib/market.ts` |
| `GET /api/v3/ping` | none | HTTP status only | 30 seconds at the CDN | `GET /api/status` |

Why these choices:

- **On-chain DEX candles, not exchange candles.** Ambertick acts by swapping on Solana pools. The price that decides whether a trade pays is the pool's price, so the candles come from the pool.
- **`token={mint}`.** Many of the deepest pools pair the token with SOL rather than USDC (JUP / SOL, Bonk / SOL, $WIF / SOL). Passing the token's mint makes CoinGecko return the token's own USD price for that pool, so the JUP chart shows JUP in dollars, not SOL in JUP.
- **The pool whose base token is the token.** CoinGecko lists every pool that contains the mint, including pools where it is the quote side. Ambertick prefers the first pool where the token is the base, and falls back to the first pool of any kind.
- **`aggregate=15` on the minute endpoint.** Fifteen minutes is long enough for indicators to mean something on a DEX chart and short enough to act on during a day.
- **20 seconds after the close.** The newest candle can still change for a few seconds after its 15 minutes end, while the indexer catches the last trades. Waiting 20 seconds keeps a signal from being computed on an incomplete candle.
- **Pages overlap by one candle, on purpose.** `before_timestamp` is inclusive, so the oldest candle of one page is also the newest candle of the next. Inside a page every candle opens at the previous close: 39,960 of 39,960 in a check on 19 December 2026 (ten pools, four pages each). The oldest candle of a page has no previous candle there, so it opens at its first trade, and that open was different on 24 of 30 page edges, by up to 0.98% (JTO). `mergePages()` in `lib/engine.mjs` keeps the copy from the next page.

### How many calls it makes

A cold server instance needs 4 calls per token to start: one pool lookup and three pages of history. After that it needs one call per token per 15 minutes, and only while someone is looking at that token or a bot is running on it.

| Situation | CoinGecko calls |
|---|---|
| First view of one token on a fresh server | 4 |
| Each new candle after that, per token being watched | 1 |
| All 10 tokens watched all day on one instance | at most 10 x 96 = 960 candle calls, plus 40 pool lookups |
| `npm run proof` for 10 tokens | 50 |
| Service check on `/api/status` | 1 ping, at most once per 30 seconds per edge location |

On top of the in-memory cache, `/api/signal` responses carry `Cache-Control: public, s-maxage=60, stale-while-revalidate=<seconds to the next candle>`, so many visitors looking at the same token share one server computation.

### Errors and rate limits

Every CoinGecko request is tried up to 3 times. On HTTP 429 the server waits 1.2 seconds, then 2.4, then 3.6 before giving up. Any other non-OK answer becomes an error like `502 from pro-api.coingecko.com`, which the API route returns as JSON with status 502. The page shows "Data unavailable right now" for that token and keeps the others working.

## How Solana is used

Ambertick touches Solana in four places: a Jupiter quote to price every signal, a Jupiter swap that your wallet can approve, a mainnet simulation of that swap before you see the approve button, and a devnet memo for receipts.

### Addresses and programs

| What | Address | Network |
|---|---|---|
| USDC mint (quote currency for costs and swaps) | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` | Mainnet |
| Wrapped SOL mint | `So11111111111111111111111111111111111111112` | Mainnet |
| Jupiter aggregator program, checked in simulation logs | `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4` | Mainnet |
| SPL Memo program, used for receipts | `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` | Devnet |
| Receipt signer of the public deployment | `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3` | Devnet |

Token mints used by the app:

| Symbol | Name | Mint | Decimals |
|---|---|---|---:|
| SOL | Solana | `So11111111111111111111111111111111111111112` | 9 |
| JUP | Jupiter | `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` | 6 |
| BONK | Bonk | `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | 5 |
| WIF | dogwifhat | `EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm` | 6 |
| JTO | Jito | `jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL` | 9 |
| RAY | Raydium | `4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R` | 6 |
| PYTH | Pyth Network | `HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3` | 6 |
| ORCA | Orca | `orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE` | 6 |
| POPCAT | Popcat | `7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr` | 9 |
| RENDER | Render | `rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof` | 8 |

### 1. Pricing a signal with a Jupiter quote

```text
GET https://lite-api.jup.ag/swap/v1/quote
    ?inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v   (USDC)
    &outputMint=<token mint>
    &amount=250000000                                        (250 USDC, 6 decimals)
    &slippageBps=50                                          (0.5%)
```

The quote is never executed. Ambertick only compares `outAmount` with what the CoinGecko price says 250 USDC should buy, as shown in the formula above. The answer is cached for 60 seconds per token, and the page shows the route Jupiter picked (for example `BisonFi`, `Meteora DLMM` or `Raydium CLMM`) and the price impact Jupiter reports.

### 2. Building a swap for your wallet

When you choose **Sign a swap** on the signal page and press **Build and simulate on mainnet**, the browser sends your public address, the token, the side and the amount to `POST /api/swap`. The server then:

1. Asks Jupiter for a fresh quote: USDC into the token for a BUY (1 to 1,000 USD), or a token amount into USDC for a SELL, with 0.5% slippage allowed.
2. Sends the quote to `POST https://lite-api.jup.ag/swap/v1/swap` with `userPublicKey` set to your address, `wrapAndUnwrapSol: true` and `dynamicComputeUnitLimit: true`. Jupiter returns a versioned transaction, base64-encoded and unsigned.
3. Simulates that transaction on a mainnet RPC with `sigVerify: false`, `replaceRecentBlockhash: true` and commitment `processed`.
4. Returns the unsigned transaction, the quote summary and the simulation result: whether it succeeded, the error if not, compute units used, whether the Jupiter program actually ran, and a plain hint when it failed (no SOL for the network fee, not enough of the input token, or a general failure).

The server never signs and never sends. The approve button only appears when the simulation passed.

### 3. Approving it in your wallet

The browser finds installed wallets through the Wallet Standard and connects with `standard:connect`. The connect window lists Phantom, Solflare, Backpack, Coinbase Wallet, Trust and Ledger, with a download link for any that is not installed. After a passing simulation, **Approve in wallet and send on mainnet** hands the transaction to the wallet with `solana:signAndSendTransaction`. The wallet shows you the transaction, and you approve or reject it there. When it is sent, the page links the signature on Solscan.

What Ambertick asks a wallet to do, in full:

- share its public address when you connect;
- sign and send one Jupiter swap that you have just seen simulated.

Nothing else: no token approvals, no delegated authority, no deposits, no message signatures.

### 4. Sealing receipts on devnet

Covered in detail in the next section. In short, the server signs a one-instruction transaction for the SPL Memo program on devnet with its own devnet key, and the memo text is the signal.

```mermaid
sequenceDiagram
    participant You as You (browser)
    participant App as Ambertick server
    participant CG as CoinGecko API
    participant Jup as Jupiter API
    participant Main as Solana mainnet RPC
    participant W as Your wallet
    participant Dev as Solana devnet
    You->>App: GET /api/signal?symbol=WIF
    App->>CG: pools, then 15-minute OHLCV
    App->>Jup: quote 250 USDC into WIF
    App-->>You: colours, signal, cost check, backtest
    You->>App: POST /api/swap (address, side, amount)
    App->>Jup: quote, then swap build for your address
    App->>Main: simulateTransaction
    App-->>You: unsigned transaction and simulation result
    You->>W: approve?
    W->>Main: signed transaction, only if you approved
    You->>App: POST /api/receipt (symbol)
    App->>CG: recompute the signal on the server
    App->>Dev: memo transaction signed by the devnet key
    App-->>You: signature, memo, fingerprint
```

## Devnet receipts: format and how to verify one

A receipt is proof that Ambertick showed a particular signal for a particular candle before the next candle closed. It is a normal Solana transaction on devnet with one instruction for the SPL Memo program.

### The memo

This is the memo of a real receipt, sealed on 12 December 2026 for the SOL candle that opened at 14:45 UTC. It is the moment the worked example above was waiting for: the candle closed amber after two greens, the pattern said BUY, and the cost check turned it into SKIP.

```text
ambertick/v1|SOL|1797086700|SKIP|gga|58.0123|94644bf1228d9382872399c2dd1f492d
```

| Field | Example | Meaning |
|---|---|---|
| Version | `ambertick/v1` | Format version, so the format can change without breaking old receipts |
| Token | `SOL` | Symbol from the list of ten |
| Candle time | `1797086700` | Opening second of the 15-minute candle in Unix time: 12 December 2026, 14:45:00 UTC |
| Action | `SKIP` | The action after the cost check: BUY, SELL, SKIP, HOLD or WAIT |
| Pattern | `gga` | First letter of each of the last three colours: `g` green, `r` red, `a` amber, `n` not yet coloured; `-` if empty |
| Price | `58.0123` | Close of the newest candle, 6 significant digits |
| Fingerprint | `94644bf1228d9382872399c2dd1f492d` | First 32 hex characters of SHA-256 over the JSON payload below |

The payload behind the fingerprint is the server's own copy of the signal, returned in full by `POST /api/receipt`. This is the payload of that receipt, unchanged:

```json
{
  "symbol": "SOL",
  "pool": "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
  "candleTime": 1797086700,
  "action": "SKIP",
  "pattern": "gga",
  "price": 58.0123474203846,
  "costPerSide": 0.0009640946991800732,
  "rows": [
    [1797084900, 58.10508396721408, 58.190912942223406, 58.09436711000988, 58.097729374832504, "green"],
    [1797085800, 58.097729374832504, 58.317894119764595, 58.097729374832504, 58.14204970698443, "green"],
    [1797086700, 58.14204970698443, 58.143007229430694, 58.04788106603029, 58.08915955070266, "amber"]
  ]
}
```

Each row is one of the three candles in the pattern: open time, open, high, low, close, colour.

### The SKIP receipt of 12 December 2026

| | |
|---|---|
| Signature | [3BqXXjxHjtVS8gNT67BrdNVvTxSSPug6cQg7ZurarAEpNCdPC3vmVctfo8Hxed2io3wPT4rAjhHfFHey9po59m9G](https://explorer.solana.com/tx/3BqXXjxHjtVS8gNT67BrdNVvTxSSPug6cQg7ZurarAEpNCdPC3vmVctfo8Hxed2io3wPT4rAjhHfFHey9po59m9G?cluster=devnet) |
| Network | Solana devnet |
| Slot | 532,301,814 |
| Block time | 2026-12-12 15:03:54 UTC |
| Candle | Opened 14:45:00, closed 15:00:00 UTC |
| Next candle closed | 15:15:00 UTC, eleven minutes after the receipt |
| Signer | `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3` |
| Fee | 5,000 lamports |
| Compute | 28,899 of 200,000 units |
| Program log | `Memo (len 77): "ambertick/v1|SOL|1797086700|SKIP|gga|58.0123|94644bf1228d9382872399c2dd1f492d"` |
| Why SKIP | The pattern said BUY. The 23 earlier trades on this pool averaged −0.37% before costs, and a swap cost about 0.19% round trip, so the trade would most likely lose. |
| Swap cost at that moment | 250 USDC quoted to 4.307427 SOL through BisonFi, 0.0464% short of the CoinGecko price, so 0.0964% per side |

### Rules the server follows

- **It recomputes the signal itself.** The browser only sends a token symbol. The server builds the report from CoinGecko and Jupiter again and seals that, so a page cannot ask for a receipt of a signal it made up.
- **One receipt per token and candle.** Before sending, the server reads the signer's last 60 signatures. If that token and candle is already sealed, it returns the existing receipt with `"reused": true` and writes nothing.
- **Devnet only.** The signer key is a devnet key. Receipts cost 5,000 lamports of devnet SOL each, which has no market value.

### The receipts sealed on 11 December 2026

For the candle that opened at 17:15 UTC, one receipt was sealed for each of the ten tokens between 17:36:03 and 17:37:04 UTC. All of them read HOLD: it was a quiet candle. They are all on devnet, signed by `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3`.

| Token | Action | Pattern | Price | Fingerprint | Slot | Block time (UTC) | Transaction |
|---|---|---|---:|---|---:|---|---|
| SOL | HOLD | aaa | 56.6894 | `dc62445b5879ff9af4fd03b301043e23` | 531979941 | 17:36:03 | [292z4Lad…ijcnHC](https://explorer.solana.com/tx/292z4LadYjvx19G1mVHmSYjhfT8PRSHqgQh5ejuV89D3P7CRSnmLiFP6A3G51Nn3hM2MFhXTX8zW46pnZ8jicnHC?cluster=devnet) |
| JUP | HOLD | aaa | 0.189458 | `ff9ab03bbaeb9bfa518b69724201349c` | 531979951 | 17:36:06 | [3tfBtgGQ…n3ZXXB](https://explorer.solana.com/tx/3tfBtgGQXUrQSHocDwq8hcrDeTrTWKdSUM2ajZZJrKAj1v9FF9y45XQFV8Wn6cHS4osKe3iUCGVbjuZWFcn3ZXXB?cluster=devnet) |
| BONK | HOLD | agg | 0.00000187529 | `4c349db4141c4858238ef7144ffd8751` | 531979970 | 17:36:10 | [56R73V4e…ihNGBVHKU](https://explorer.solana.com/tx/56R73V4eQJNQsGHn7GnC3n78xqMJqdR6CGgG2SE5k1E6WSeXrXKHxvGwq9PLfQ5NcrPdficqzeV69ruihNGBVHKU?cluster=devnet) |
| WIF | HOLD | rag | 0.116149 | `601933f71171b66be25d593efad183b0` | 531979986 | 17:36:14 | [2htVrSvC…RngV17NK](https://explorer.solana.com/tx/2htVrSvCPHKkJVHQmqx5CydNiRaTqPtu1mareiuxFwwGb6sK1jddRY9HUzhv255v4qoZ3u7y3JN5xLaoRngV17NK?cluster=devnet) |
| JTO | HOLD | agg | 0.156789 | `abcdda98f40f7115843a1a36716ea7bc` | 531980015 | 17:36:21 | [3tFtz6PQ…7Zx4zauj](https://explorer.solana.com/tx/3tFtz6PQWyj2nmi9YaTVF9bTDPBDSMp1uaG43M1nGAZLtNuEerL1Lqb547Cti9zPiATbmKsAFLD3ZPW67Zx4zauj?cluster=devnet) |
| RAY | HOLD | raa | 1.14550 | `3d4efda9952afa2df8fdcbc6b0b220e0` | 531980039 | 17:36:27 | [qb43Q4Jx…DV5h2b3Qh](https://explorer.solana.com/tx/qb43Q4JxUW8UQDQfj4Mhmd9uGy7B1YdxupA2ncdva9tcZmScgNCuGZFmV2ZbiE5ZbWWUniauFWo6ZsDV5h2b3Qh?cluster=devnet) |
| PYTH | HOLD | agg | 0.0416468 | `5104b2c9a11a7146ff169366d1e94693` | 531980064 | 17:36:33 | [3Xs7Zmtr…GeMuW2xLD](https://explorer.solana.com/tx/3Xs7ZmtrHDggerML6MqXB3y3htUdvmXvf6ZkF6R2zgtJsbX66e7gBjzCnnQUUX4e2vS7mGTDYT1XE9GeMuW2xLD?cluster=devnet) |
| ORCA | HOLD | rgg | 1.00966 | `c96251f02fb434e7a4f3df9f29ca5195` | 531980088 | 17:36:39 | [TG1ekJ1V…vzp8kGcg](https://explorer.solana.com/tx/TG1ekJ1VZ92neHt9ZiZ2s99puh7NAoLD2gDjqufDTYPtvJb3sCepX6hy6MGeZMdAsyR97AYJorGjZKSvzp1kGcg?cluster=devnet) |
| POPCAT | HOLD | aga | 0.0245609 | `63369c665e1adcd08612f65be017d920` | 531980120 | 17:36:46 | [2Gx2qEJW…Mn4docNgg](https://explorer.solana.com/tx/2Gx2qEJWieowRdxn6Qo4azxWFH8nsGXHsUaacxsPP7HfnGjAVa72UTvBEUi3mQWasKyLGCxkXM7CzfMNn4docNgg?cluster=devnet) |
| RENDER | HOLD | aaa | 1.05856 | `313cb1a482530849e0c9070a3dff7b18` | 531980197 | 17:37:04 | [4KA4Amim…L18vEJKPm](https://explorer.solana.com/tx/4KA4AmimjgqRrtyP3mGGTnTSev7zKR7suexk39Gbm3146AUTTYjmZ3vjkTo9Vkdn6W1EScNT3AtW45CL18vEJKPm?cluster=devnet) |

The SOL receipt, read back from devnet: slot 531,979,941, block time 2026-12-11 17:36:03 UTC, fee 5,000 lamports, 28,899 compute units, status success.

### Verify a receipt yourself, step by step

1. **Open it.** Click a transaction link above, or open `https://explorer.solana.com/tx/<signature>?cluster=devnet`. Make sure the cluster selector says Devnet.
2. **Check the signer.** The fee payer and only signer must be `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3`, the address the Devnet receipts page and `GET /api/receipt` publish. A memo from any other address is not an Ambertick receipt.
3. **Read the memo.** Under the instruction for the Memo program, or in the program logs, you see the memo text. Split it on `|`.
4. **Convert the candle time.** `date -u -d @1797009300` prints `Fri Dec 11 17:15:00 UTC 2026`. That candle ran from 17:15 to 17:30. The signal was computed after 17:30, when the candle closed.
5. **Compare with the block time.** The receipt's block time, 17:36:03, is before 17:45:00, when the next candle closed. The signal was public before anyone could know how the next candle ended.
6. **Check the fingerprint, if you kept the payload.** `POST /api/receipt` returns the payload it hashed. Hash it again:

```js
// node verify.mjs payload.json
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const payload = JSON.parse(readFileSync(process.argv[2], "utf8"));
console.log(createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 32));
```

The output must equal the last field of the memo. Because the payload contains the candles themselves, a changed candle changes the fingerprint.

You can do the same check without a browser:

```bash
curl -s https://api.devnet.solana.com -H 'content-type: application/json' -d '{
  "jsonrpc": "2.0", "id": 1, "method": "getTransaction",
  "params": ["292z4LadYjvx19G1mVHmSYjhfT8PRSHqgQh5ejuV89D3P7CRSnmLiFP6A3G51Nn3hM2MFhXTX8zW46pnZ8jicnHC",
             {"encoding": "jsonParsed", "maxSupportedTransactionVersion": 0}]
}'
```

### What a receipt proves, and what it does not

It proves that this signer published this signal for this candle no later than the block time, and that the record has not changed since. It does not prove that the CoinGecko candles were correct, and it does not stop an operator from sealing only the candles they like. In this version receipts are sealed on request. A track record meant to be audited should seal every candle for every token, which is a small change to the paper loop.

## The website

https://ambertick.vercel.app is one page that explains the idea and shows it working. It is written in English and opens in the language of the country the visitor browses from (see [Languages](#languages)). Every number on it comes from the live API or from `data/proof.json`.

![Website, dark theme](docs/img/landing-dark.png)

| Part | What it shows | Where the data comes from |
|---|---|---|
| Header | Logo, links to Dashboard, Proof, How it works, Receipts, Run it yourself, the language picker, the light and dark switch, and the wallet button | Static |
| Hero | The headline "Most trade signals deserve a skip.", one paragraph on what Ambertick does, the buttons **Open the dashboard** and **See the 31-day test**, and three numbers: holding 10 tokens −33.2%, raw 3-candle rule −18.6%, rule with Ambertick's cost check −1.3% | `data/proof.json` |
| Live card | SOL right now: pool and DEX, price, a countdown to the next candle, a chart of the last 56 candles in green, red and amber, the verdict stamp for the last closed candle, the three pattern dots, the reason, and the round-trip cost of a 250 USD swap with the Jupiter route | `GET /api/signal?symbol=SOL&view=56` |
| Ticker | All ten tokens scrolling: held, rule, Ambertick | `data/proof.json` |
| Proof (`#proof`) | "Last month, sitting out was the winning trade.": the full table for the ten tokens and a note on WIF, the month the check was wrong | `data/proof.json` |
| How it works (`#how`) | Five steps the bot runs when a candle closes: read the candle, colour it, match the pattern, price the swap, you decide | Static |
| Keys | "Your keys stay in your wallet.": what a wallet is and is not asked to do | Static |
| Receipts (`#receipts`) | "Signals you can't rewrite later.": the latest devnet receipts and the button to seal the current signal | `GET /api/receipt`, `POST /api/receipt` |
| Run it yourself (`#run`) | Three steps to run the launcher and the commands to do it by hand | Static |
| Demo video | The 2 min 27 s walkthrough with a poster frame, played from `/demo.mp4` | `public/demo.mp4` |
| Footer | GitHub, Dashboard, Receipts, Run it yourself, and the data credits to the CoinGecko API and Jupiter | Static |

The wallet button opens a connect window that lists the wallets installed in the browser through the Wallet Standard.

[Screenshot: Connect window](docs/img/wallet-modal-dark.png)

## The dashboard, page by page

The dashboard lives at https://ambertick.vercel.app/app. A sidebar groups the pages into Trade, Research, Records and Account. On narrow screens it folds into a **Menu** button. The footer of the sidebar shows how many bots are running in this tab, or "All bots stopped" when the kill switch is on.

| Group | Page | Address | What it is for |
|---|---|---|---|
| Trade | Overview | `/app` | Totals, watchlist, activity, receipts and service health |
| Trade | My bots | `/app/bots` | Every bot as a card with start, pause and details |
| Trade | New bot | `/app/bots/new` | The bot builder with a live 31-day preview |
| Trade | Live signals | `/app/signals` | The full board for one token, with paper trades, real swaps and receipts |
| Research | Backtest | `/app/backtest` | Any strategy on any token, with and without the cost check |
| Records | Trades and journal | `/app/trades` | Every closed trade from bots and manual paper trades, with CSV export |
| Records | Devnet receipts | `/app/receipts` | All sealed signals and how to check them |
| Account | Connections | `/app/connections` | Wallet, data services and how to run the bot all day |
| Account | Risk controls | `/app/risk` | Kill switch, running-bot limit and per-bot limits |
| Account | Fees | `/app/fees` | The one fee, per bot, and how it is calculated |
| Account | Settings | `/app/settings` | Theme, language, notifications, default execution, export and reset |
| (Trade) | Bot detail | `/app/bots/{id}` | One bot's balance, position, activity, trades and settings |

Bots, settings and the paper journal are stored in the browser's `localStorage`. Nothing about your bots is sent to a server. Two consequences follow: the same bots are not visible on another device, and clearing site data deletes them. **Settings → Export** downloads everything as JSON first.

### Overview

[Screenshot: Overview](docs/img/app-dark.png)

- **Stop all bots / Resume all bots.** The kill switch. While it is on, no running bot acts on a candle, and the sidebar says so.
- **New bot**, the shortcut to the builder.
- **Four totals.** Paper balance across all bots and what they started with. Profit and loss after swap costs and fees. Bots running, how many hold a position, and how many buys were skipped for cost. Fees owed, 0.5% of net profit above the high-water mark.
- **Watchlist.** The tokens your bots trade plus SOL, JUP, WIF and BONK, up to six. For each: price, the last three colours as dots, the signal after the cost check, the live round-trip cost, and the past edge, the average move before costs on that pool, green when it beats the cost and amber when it does not. A token whose data cannot be loaded says "Data unavailable right now" and the rest still load.
- **Activity.** The newest 40 events from all bots, in UTC: buy, sell, skip, hold, info and approval, each with the bot's own sentence.
- **Recent devnet receipts.** The latest receipts with links to Solana Explorer.
- **Services.** A tick or a cross for the CoinGecko API, the Jupiter quote API, the Solana mainnet RPC, the devnet receipt signer and the Groq explanations, each with its response time.

### My bots

[Screenshot: My bots](docs/img/app-bots-dark.png)

One card per bot: name, token, strategy, execution mode, running or paused, balance, profit and loss, number of trades, and either the open position ("Holding since 12-10 14:45 UTC at $57.232") or the bot's latest event. Each card has **Pause** or **Start** and **Details**. A new browser starts with one sample bot, "SOL three-candle", on paper with 250 USD, so the pages are never empty.

Starting a bot is refused when the number of running bots has reached the limit on Risk controls; the bot's activity then says "Not started: 6 bots are already running (Risk controls)."

### New bot

[Screenshot: New bot](docs/img/app-bots-new-dark.png)

The builder on the left, a preview on the right.

- **Bot name**, up to 40 characters; it suggests one from the token and strategy.
- **Token**, one of the ten.
- **Strategy**: Three-candle signal, Trend follow or Interval DCA, with a one-line explanation under the choice.
- **Budget (USD)**, **Take profit**, **Stop loss**, and for DCA **Buy every** and **Max slices**.
- **Cost check** switch and **Extra edge required on top of cost**.
- **Execution**: Paper ("Simulated fills at the live Jupiter cost.") or Wallet approval ("Each signal asks you to approve a Jupiter swap in your wallet.").
- **Daily loss cap**: "The bot pauses itself for the day when hit."
- **Create and start bot.**

The preview runs the chosen settings over the last month of real candles for that token, through `GET /api/backtest`, as soon as a setting changes. It draws the bot's balance against holding the token, and lists: net result after costs and fee, holding the token instead, trades taken and skipped for cost, win rate, worst drop, the swap cost per side now, and the most recent simulated trades.

### Bot detail

[Screenshot: Bot detail](docs/img/app-bots-detail-dark.png)

- **Header:** name, token, strategy, mode, and the buttons **Pause** or **Start**, **Check now** ("Apply the last closed candle now"), and **Delete**.
- **Figures:** balance, realised profit and loss, the open position with entry, stop and candles held, and the time of the next check.
- **Tabs:** Activity (every event this bot wrote), Trades (closed trades with close time in UTC, entry, exit, why it closed, net after costs and fee), and Settings (strategy, budget, take profit, stop loss, cost check, interval and slices, daily loss cap, fees paid).
- **Edit settings** opens the same builder. "Saving keeps the bot's balance and history."

### Live signals

![Live signals](docs/img/app-signals-dark.png)

The full board for one token at a time, chosen from a row of ten tabs.

- **Chart.** The last 120 closed candles, coloured. The legend explains the colours: green, trend up and strengthening; red, trend down and strengthening; amber, momentum fading; faded candles, flat market.
- **Verdict.** The action after the cost check, the three pattern dots, and the engine's reason.
- **In plain words.** A two or three sentence explanation written from the same numbers by a language model, or the engine's own sentence when the model is off or returns nothing usable. A line under it says which one you are reading: "Written by an LLM on Groq from the numbers above." or "From the signal engine."
- **Cost check.** "Live Jupiter quote for $250 against the past average move on this pool." A meter compares the two, and the line under it says either "Past moves beat the cost. Buy signals here pass." or "Past moves were smaller than the cost. Buy signals here become skips."
- **The month on this pool.** Held the token, rule alone, with cost check, trades and win rate, taken and skipped, worst drop of the rule alone, and the last six trades.
- **Act on it.** Two tabs:
  - **Paper trading**: **Paper buy** and **Paper sell** fill at the current price with the live cost on each side. A paper account shows the balance, the open position and every paper trade, with **Reset paper account**.
  - **Sign a swap**: choose BUY or SELL and an amount, press **Build and simulate on mainnet**, read the result ("Simulation passed: Jupiter ran, N compute units." or the reason it failed), then **Approve in wallet and send on mainnet**. A warning above the button says it plainly: "This is a real mainnet swap with your own funds. Your wallet shows the details before anything is sent."
- **Signal receipts on devnet.** The latest receipts and **Seal the current SOL signal** (the symbol follows the selected tab). If the candle was already sealed, the page says "This SOL candle was already sealed. Here is its receipt."

### Backtest

![Backtest](docs/img/app-backtest-dark.png)

"The same strategy twice on the same candles: once with the cost check, once without. Fills at the next candle's open, live Jupiter cost on both sides, 0.5% fee on new profit." Choose the token, strategy, take profit, stop loss and, for DCA, the buy interval. Two result panels, **With cost check** and **Without cost check**, each with the equity curve against holding, net result, trades, win rate, worst drop and the trade list.

### Trades and journal

[Screenshot: Trades](docs/img/app-trades-dark.png)

"Bot trades and manual paper trades in one list, with costs and fees already taken out." Totals for closed trades, the sum of trade returns and fees, then a table with source, token, opened and closed times in UTC, entry, exit, why it closed, net and fee. **Export CSV** downloads `ambertick-trades.csv`. With no trades yet the page explains why: "Bots trade when their rule fires and the cost check passes, which in a falling market can take a while."

### Devnet receipts

![Receipts](docs/img/app-receipts-dark.png)

The receipts among the signer's 40 most recent transactions, newest first, with token, action, pattern, price, fingerprint, time and an Explorer link, plus a short guide: what the memo contains, the exact format `ambertick/v1|token|candle time|action|pattern|price|fingerprint`, that candle time is the opening second of the candle in Unix time, that the server recomputes each signal and refuses a second receipt for the same token and candle, and that the block time proves the signal existed before the next candle.

### Connections

[Screenshot: Connections](docs/img/app-connections-dark.png)

"Ambertick connects to a wallet you control and to public data services. It never asks for an exchange API key or a private key."

- **Wallet:** the connected address with **Disconnect**, or **Connect wallet**. "Bots in wallet-approval mode need one; paper bots do not."
- **What the wallet is asked to do:** share your public address; sign and send a Jupiter swap that you have seen simulated first; nothing else, no token approvals, no delegated authority, no deposits.
- **Data and execution services:** the same five checks as the Overview with **Check again**.
- **Run the bot all day:** how to start the launcher, or `npm run bot` directly, with keys kept in a local `.env.local`.

### Risk controls

[Screenshot: Risk controls](docs/img/app-risk-dark.png)

"Limits that apply to every bot, checked before each candle is acted on."

| Control | Effect |
|---|---|
| Stop all bots | Freezes every bot immediately. Open paper positions stay as they are. |
| Maximum running bots | 1, 3, 6, 10 or 20. Starting another bot past this number pauses it. Default 6. |
| Cost check on every bot | **Apply to all** turns the cost check on for every bot at once. |
| 2 x ATR stop on every bot | **Apply to all** sets a stop two average candle ranges below entry on every bot. |
| Per-bot limits | A table of every bot's stop, take profit, cost check and daily cap. |

### Fees

[Screenshot: Fees](docs/img/app-fees-dark.png)

"One fee: 0.5% of net profit, charged only above each bot's previous best balance. No subscription, no fee on losses, no fee on volume." A table per bot with start, best balance, now and total fees, and the four rules of the calculation, described in [Fees](#fees) below. "In this version the fee is calculated and shown, not collected. Paper bots never pay real money."

### Settings

[Screenshot: Settings](docs/img/app-settings-dark.png)

"Stored in this browser only. Nothing here is sent to a server."

| Setting | Choices |
|---|---|
| Theme | Light or dark |
| Language | Starts in the language of the visitor's country (a browser language spoken there wins); English is the original, other languages are machine translated; a pick made here is saved |
| Browser notifications | On or off. When on, the browser asks for permission and a notification appears when a bot buys, sells or needs your approval |
| Default execution for new bots | Paper or Wallet approval |
| Export | **Download JSON** saves bots and settings as `ambertick-bots.json` |
| Reset | **Reset dashboard** deletes every bot and starts again with one sample bot |

### Light theme and phones

Every page has a light theme, and the layout works on a 390-pixel-wide phone screen, the size the screenshots below were taken at.

| Light | Phone |
|---|---|
| [Screenshot: Overview, light](docs/img/app-light.png) | [Screenshot: Overview on a phone](docs/img/m-app.png) |
| [Screenshot: Signals, light](docs/img/app-signals-light.png) | [Screenshot: Signals on a phone](docs/img/m-app-signals.png) |

## Bots: data, lifecycle and limits

### What a bot is

A bot is a record in the browser. The full shape, from `lib/bots.ts`:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Random 8-character id |
| `name` | string | Your name for it |
| `symbol` | string | One of the ten tokens |
| `strategy` | `tricandle`, `trend` or `dca` | See [The three strategies](#the-three-strategies) |
| `budgetUsd` | number | Starting paper balance, and the size of a full position |
| `takeProfit` | fraction | 0 means off; 0.03 means +3% |
| `stopAtr` | number | 0 means off; 2 means two ATRs below entry |
| `useGate` | boolean | Cost check on or off |
| `minEdge` | fraction | Extra edge required above the round-trip cost |
| `dcaEvery`, `dcaMax` | numbers | DCA interval in candles and maximum slices |
| `mode` | `paper` or `sign` | Paper fills, or a request for your wallet's approval |
| `status` | `running` or `paused` | Whether it acts on new candles |
| `equity`, `highWater`, `fees` | numbers | Paper balance, best balance so far, fees charged |
| `position` | object or null | Entry time and price, slices, stop, candles held |
| `trades` | list | Up to 200 closed trades |
| `events` | list | Up to 120 events, newest first |
| `lastCandle` | number | Open time of the last candle this bot acted on, so no candle is used twice |
| `dailyLossCap` | fraction | 0 means off; 0.05 means 5% of budget |

### What happens when a candle closes

While the dashboard is open in a tab, a runner checks every 45 seconds whether a new candle has closed for any token a running bot trades. It fetches each token's signal once, then applies it to every running bot on that token, in this order:

1. **Kill switch.** If **Stop all bots** is on, nothing happens.
2. **New candle only.** A bot ignores a candle it has already processed.
3. **Daily loss cap.** If today's realised losses (UTC day) reach the cap, the bot pauses itself and writes "Paused: today's losses reached the 5% daily cap."
4. **Exits first.** With a position open: the stop, if the candle's low reached it; then the take-profit, if the candle's high reached it.
5. **The strategy's own entry or exit.** For the three-candle bot: BUY on green, green, amber without a position; SELL on red, red, amber with one. For trend follow: buy on the first strong green candle in an uptrend; sell on the first red. For DCA: on the interval, open the first slice or add the next one up to the maximum.
6. **The cost check, on every buy.** If it fails, the bot writes the skip with both numbers: "Skipped a SOL buy: past moves averaged -0.37%, a round trip costs 0.19%."
7. **Execution.** A paper bot fills at the current price plus the cost on the way in and minus it on the way out. A wallet-approval bot writes an approval event instead ("Buy signal for SOL. Open Signals, choose Sign a swap and approve it in your wallet.") and, if notifications are on, the browser shows a notification titled "Ambertick: SOL buy". You then build, simulate and approve the swap yourself.
8. **Otherwise HOLD,** with the engine's reason.

Each step writes a dated event, which is what you read in Activity.

### Running all day without the browser

A tab that is closed does not run. For a loop that keeps going, use the launcher or `npm run bot` on your own computer: see [The launcher](#the-launcher) and [The paper loop](#the-paper-loop).

## Fees

Ambertick has one fee, and in this version it is calculated and shown but never collected.

1. A trade closes. Its result is measured after the Jupiter swap cost on both sides.
2. If the bot's balance is now above its best balance so far, 0.5% of the difference is the fee.
3. The best balance moves up to the new balance after the fee.
4. After a loss nothing is charged until the balance climbs past the old best again.

Example: a bot starts with 250 USD. A trade lifts it to 260 USD: the fee is 0.5% of 10 = 0.05 USD, the balance becomes 259.95 and the best balance 259.95. The next trade drops it to 255: no fee. The one after lifts it to 262: the fee is 0.5% of 2.05 = 0.01025 USD.

No subscription, no fee on volume, no fee on losses. The backtests charge the same fee, so a backtest result is what a bot would have kept.

## HTTP API reference

The dashboard uses the same seven endpoints anyone can call. They are Next.js route handlers on the Node.js runtime under `app/api/`. All of them answer JSON, none of them needs a login, and none of them ever returns a key.

Base URL of the public deployment: `https://ambertick.vercel.app`

| Method | Path | What it does | Edge cache |
|---|---|---|---|
| GET | `/api/signal` | Candles, colours, signal, cost check, month on this pool | 60 s, then stale until the next candle |
| GET | `/api/backtest` | Any strategy over the last month, with an equity curve | 120 s, stale for 600 s |
| GET | `/api/explain` | The current signal in two or three plain sentences | 300 s when written by the language model |
| GET | `/api/status` | Health of the five services the bot depends on | 30 s |
| GET | `/api/receipt` | Recent receipts sealed by the devnet signer | 20 s, stale for 60 s |
| POST | `/api/receipt` | Seal the current signal of a token on devnet | none |
| POST | `/api/swap` | Build a Jupiter swap for a wallet and simulate it on mainnet | none |

Conventions:

- Candle times (`t`, `candleTime`, `entryT`, `exitT`) are Unix **seconds**, the opening second of the candle. `updatedAt` and `checkedAt` are Unix **milliseconds**.
- Returns, costs and rates are **fractions**: `0.0012` is 0.12%. The one exception is `priceImpactPct`, which is already a percentage, as Jupiter reports it.
- Token symbols are case-insensitive and must be one of SOL, JUP, BONK, WIF, JTO, RAY, PYTH, ORCA, POPCAT or RENDER.
- Errors are JSON with one field, `error`, and status 400 for a bad request, 502 when an upstream service failed, and 503 when a feature is switched off on that server.

### GET /api/signal

The main endpoint. Everything on the signal page is drawn from one call.

| Parameter | Default | Allowed | Meaning |
|---|---|---|---|
| `symbol` | `SOL` | the ten symbols | Token |
| `view` | `96` | 24 to 300 | How many of the newest closed candles to return in `rows` |

```bash
curl "https://ambertick.vercel.app/api/signal?symbol=SOL&view=24"
```

Response fields:

| Field | Meaning |
|---|---|
| `token` | `symbol`, `name`, `mint`, `decimals` |
| `pool` | `address`, `name`, `dex`, `liquidityUsd`, `volume24hUsd` of the pool the candles come from |
| `updatedAt` | When this report was built, in milliseconds |
| `nextRefreshInMs` | Milliseconds until the next candle closes, plus 20 seconds |
| `candleCache` | `fromCache` (no new CoinGecko call was needed), `fetched` (candles downloaded for this report), `held` (candles held for this pool) |
| `price` | Close of the newest candle from CoinGecko, in USD |
| `rows[]` | Closed candles, oldest first: `t`, `o`, `h`, `l`, `c`, `v` (USD volume), `colour`, `emaFast`, `emaSlow`, `hist`, `adx`, `atr`, `sideways` |
| `signal` | The action after the cost check: `action`, `pattern` (three colours), `reason`, `gated` (true when the check turned a BUY into SKIP) |
| `rawSignal` | The action from the pattern alone, before the cost check |
| `candleTime` | Open time of the candle the signal is about |
| `backtest` | The month on this pool with the live cost: `days`, `count`, `winRate`, `netReturn`, `buyHold`, `maxDrawdown`, `avgGross`, `gated` (`taken`, `skipped`, `netReturn`, `maxDrawdown`, `skippedWouldHaveMade`) and `lastTrades` (up to six: `entryT`, `exitT`, `net`, `exitReason`) |
| `cost` | The Jupiter quote behind the cost: `inputMint`, `outputMint`, `inAmount`, `outAmount`, `priceImpactPct`, `route`, `costPerSide` |

Example, the SOL report of 12 December 2026 at 14:48 UTC with 22 of the 24 rows left out:

```json
{
  "token": { "symbol": "SOL", "name": "Solana", "mint": "So11111111111111111111111111111111111111112", "decimals": 9 },
  "pool": {
    "address": "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
    "name": "SOL / USDC",
    "dex": "orca",
    "liquidityUsd": 14364722.0919,
    "volume24hUsd": 51345954.6401491
  },
  "updatedAt": 1797086893451,
  "nextRefreshInMs": 727000,
  "candleCache": { "fromCache": false, "fetched": 3000, "held": 2998 },
  "price": 58.12142764683563,
  "rows": [
    { "t": 1797084900, "o": 58.10508, "h": 58.19091, "l": 58.09437, "c": 58.09773, "v": 794460.3,
      "colour": "green", "emaFast": 57.99686, "emaSlow": 57.94886, "hist": 0.002866417,
      "adx": 27.72124, "atr": 0.1580122, "sideways": false },
    { "t": 1797085800, "o": 58.09773, "h": 58.31789, "l": 58.09773, "c": 58.14205, "v": 282770.8,
      "colour": "green", "emaFast": 58.0259, "emaSlow": 57.96643, "hist": 0.009052397,
      "adx": 28.33383, "atr": 0.1624517, "sideways": false }
  ],
  "signal": {
    "action": "HOLD",
    "pattern": ["amber", "green", "green"],
    "reason": "No green-green-amber or red-red-amber pattern on the last three candles.",
    "gated": false
  },
  "rawSignal": {
    "action": "HOLD",
    "pattern": ["amber", "green", "green"],
    "reason": "No green-green-amber or red-red-amber pattern on the last three candles."
  },
  "candleTime": 1797085800,
  "backtest": {
    "days": 31.208333333333332,
    "count": 23,
    "winRate": 0.21739130434782608,
    "netReturn": -0.1354367750142742,
    "buyHold": -0.31780392056523665,
    "maxDrawdown": 0.16140195440570138,
    "avgGross": -0.0036526330741452205,
    "gated": { "taken": 0, "skipped": 23, "netReturn": 0, "maxDrawdown": 0, "skippedWouldHaveMade": -0.1354367750142742 },
    "lastTrades": [
      { "entryT": 1796817600, "exitT": 1796846400, "net": 0.015486838282675164, "exitReason": "signal" },
      { "entryT": 1796913900, "exitT": 1796914800, "net": -0.01774906884731331, "exitReason": "stop" }
    ]
  },
  "cost": {
    "inputMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "outputMint": "So11111111111111111111111111111111111111112",
    "inAmount": "250000000",
    "outAmount": "4298325373",
    "priceImpactPct": 0.02026032365765496,
    "route": ["BisonFi"],
    "costPerSide": 0.0012007713224909118
  }
}
```

Errors:

```json
{ "error": "Unknown token. Pick one from the list." }
```

returned with status 400 for `?symbol=DOGE`, and status 502 with messages such as `COINGECKO_API_KEY is not set on the server.` or `Only 41 candles for X; not enough to read a pattern.` when the server cannot build a report.

### GET /api/backtest

With no `strategy` parameter it returns the published proof model: the fixed window ending 11 December 2026 12:45 UTC, the same ten pools, 0.2% cost per side, stop at 2 ATR. `symbol` defaults to `ALL`, which returns every token plus the averages shown on the website. The response carries `costPerSide` and `costNote` next to the result.

```bash
curl "https://ambertick.vercel.app/api/backtest"
curl "https://ambertick.vercel.app/api/backtest?symbol=WIF"
```

With a `strategy` parameter it runs that strategy over the last 3,000 candles for one token, with the live Jupiter cost (also printed as `costPerSide` and `costNote`), so those results move every 15 minutes.

| Parameter | Default | Allowed | Meaning |
|---|---|---|---|
| `symbol` | `SOL` | the ten symbols | Token |
| `strategy` | `tricandle` | `tricandle`, `trend`, `dca` | Strategy |
| `tp` | `0` | 0 to 0.5 | Take-profit as a fraction; 0 is off |
| `sl` | `2` | 0 to 10 | Stop in ATRs; 0 is off |
| `gate` | on | `0` turns it off | Cost check |
| `edge` | `0` | 0 to 0.05 | Extra edge required above the round trip |
| `every` | `16` | 1 to 96 | DCA interval in candles |
| `slices` | `4` | 1 to 20 | DCA maximum slices |

Values outside the range are clamped, not rejected.

```bash
curl "https://ambertick.vercel.app/api/backtest?symbol=SOL&strategy=tricandle&sl=2&gate=0"
```

Response fields: `token`, `pool`, `price`, `costPerSide`, `days`, `candles`, `result` and `hold`. `result` holds the options used (`opts`), `count`, `skipped`, `winRate`, `netReturn`, `buyHold`, `maxDrawdown`, `botFees`, the open position if any (`open`), the newest 60 trades, and `curve`, the balance after each candle thinned to about 400 points. `hold` is the token's close at the same points, for drawing the holding line.

Example, SOL with the three-candle rule, a 2 x ATR stop and the cost check off, on 12 December 2026 (points of the two curves left out):

```json
{
  "token": { "symbol": "SOL", "name": "Solana", "mint": "So11111111111111111111111111111111111111112", "decimals": 9 },
  "pool": { "address": "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE", "name": "SOL / USDC", "dex": "orca", "liquidityUsd": 14338300, "volume24hUsd": 50899600 },
  "price": 58.07,
  "costPerSide": 0.0005,
  "days": 31.2083,
  "candles": 2997,
  "result": {
    "opts": { "strategy": "tricandle", "takeProfit": 0, "stopAtr": 2, "costPerSide": 0.0005, "useGate": false, "minEdge": 0, "dcaEvery": 16, "dcaMax": 4 },
    "count": 23,
    "skipped": 0,
    "winRate": 0.217391,
    "netReturn": -0.107089,
    "buyHold": -0.317804,
    "maxDrawdown": 0.139958,
    "botFees": 0,
    "open": { "t": 1797032700, "entry": 57.2322, "stop": 56.5994, "slices": 1, "startI": 2936 },
    "trades": [
      { "entryT": 1796817600, "exitT": 1796846400, "entry": 60.6856, "exit": 61.7737, "gross": 0.01793, "net": 0.0169123, "exitReason": "signal", "fee": 0, "slices": 1 },
      { "entryT": 1796913900, "exitT": 1796914800, "entry": 60.1925, "exit": 59.2663, "gross": -0.0153859, "net": -0.0163703, "exitReason": "stop", "fee": 0, "slices": 1 }
    ],
    "curve": [[1794391200, 1], [1794397500, 1], [1797084900, 0.892911]]
  },
  "hold": [[1794389400, 83.0422], [1794395700, 83.4814], [1797085800, 58.142]]
}
```

The `costPerSide` of 0.0005 in this run is the floor: at that minute Jupiter's quote was slightly better than the last CoinGecko close, so the measured shortfall was below zero. With the cost check on, the same request returns `"count": 0, "skipped": 24`: the check refused every SOL entry of the month.

### GET /api/explain

The signal in plain words, for the "In plain words" panel.

| Parameter | Default | Allowed | Meaning |
|---|---|---|---|
| `symbol` | `SOL` | the ten symbols | Token |
| `cost` | the live cost | 0.0005 to 0.05 | The cost per side the page is already showing, so the sentence uses the same number as the screen even if the quote has moved since |

How it answers:

1. Build the report for the token, using `cost` when given.
2. If a sentence was already written for this token, candle and cost, return it.
3. Send the model only the numbers: token, action, the engine's reason, the three colours, ADX, price, the round-trip cost in percent, past trades, past win rate, the average move before costs, the holding return and the number of days. The instructions say what each action and number means, ask for two or three sentences, and forbid advice, predictions and hype.
4. Return `{ "text": ..., "source": "groq" }` when the model answered in full.
5. Return the engine's reason with `"source": "engine"` when no model key is set, the model call fails, the answer is empty, or the answer was cut off by the length limit. Engine answers are never cached, so the next request tries the model again.

```bash
curl "https://ambertick.vercel.app/api/explain?symbol=SOL"
```

Answer from production on 13 December 2026:

```json
{
  "text": "The rule has no green‑green‑amber or red‑red‑amber pattern on the last closed 15‑minute candle, so it does nothing. The ADX of 21.1 indicates a clear trend, but the rule’s past 24 trades over 31 days had only a 21 % win rate and an average move before costs of –0.36 %. Therefore the rule stays inactive.",
  "source": "groq"
}
```

### GET /api/status

Checks, in parallel, the five services a signal depends on. The answer never contains a key; a missing key shows as `ok: false` with `key not set`.

| Service | Check | `detail` when healthy |
|---|---|---|
| CoinGecko API | `GET /api/v3/ping` with the key | `key accepted` |
| Jupiter quote API | Quote 1 USDC into SOL | `1 USDC = 0.01715 SOL` |
| Solana mainnet RPC | `getSlot` | `slot 480639693` |
| Solana devnet receipts | `getBalance` of the signer on devnet | `signer holds 0.2500 devnet SOL` |
| Groq explanations | Whether a key is configured | `enabled` |

```bash
curl "https://ambertick.vercel.app/api/status"
```

Answer from production on 13 December 2026. `checkedAt` is milliseconds since 1970 (UTC); `ms` is the round trip for each check.

```json
{
  "checkedAt": 1797139738122,
  "services": [
    {
      "name": "CoinGecko API",
      "ok": true,
      "ms": 104,
      "detail": "key accepted"
    },
    {
      "name": "Jupiter quote API",
      "ok": true,
      "ms": 78,
      "detail": "1 USDC = 0.01714 SOL"
    },
    {
      "name": "Solana mainnet RPC",
      "ok": true,
      "ms": 80,
      "detail": "slot 480890575"
    },
    {
      "name": "Solana devnet receipts",
      "ok": true,
      "ms": 82,
      "detail": "signer holds 0.2499 devnet SOL"
    },
    {
      "name": "Groq explanations",
      "ok": true,
      "ms": 20,
      "detail": "enabled"
    }
  ]
}
```

### GET /api/receipt

Lists receipts among the signer's 40 most recent devnet transactions, newest first. Transactions without an `ambertick/v1` memo are ignored.

```bash
curl "https://ambertick.vercel.app/api/receipt"
```

Answer from production on 13 December 2026. It held 11 receipts; the first two are shown.

```json
{
  "address": "FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3",
  "cluster": "devnet",
  "receipts": [
    {
      "signature": "3BqXXjxHjtVS8gNT67BrdNVvTxSSPug6cQg7ZurarAEpNCdPC3vmVctfo8Hxed2io3wPT4rAjhHfFHey9po59m9G",
      "slot": 532301814,
      "blockTime": 1797087834,
      "symbol": "SOL",
      "candleTime": 1797086700,
      "action": "SKIP",
      "pattern": "gga",
      "price": "58.0123",
      "digest": "94644bf1228d9382872399c2dd1f492d"
    },
    {
      "signature": "4KA4AmimjgqRrtyP3mGGTnTSev7zKR7suexk39Gbm3146AUTTYjmZ3vjkTo9Vkdn6W1EScNT3AtW45CL18vEJKPm",
      "slot": 531980197,
      "blockTime": 1797010624,
      "symbol": "RENDER",
      "candleTime": 1797009300,
      "action": "HOLD",
      "pattern": "aaa",
      "price": "1.05856",
      "digest": "313cb1a482530849e0c9070a3dff7b18"
    }
  ]
}
```

When a server has no signer configured, the answer is `{ "address": null, "receipts": [], "note": "Receipts are switched off on this server." }`. When devnet cannot be read, it is status 502 with the address, an empty list and the error.

### POST /api/receipt

Seals the current signal of one token on devnet.

| Body field | Default | Meaning |
|---|---|---|
| `symbol` | `SOL` | Token |

```bash
curl -X POST "https://ambertick.vercel.app/api/receipt" \
  -H "content-type: application/json" \
  -d '{"symbol":"SOL"}'
```

The real answer that sealed the SKIP of 12 December 2026:

```json
{
  "reused": false,
  "receipt": {
    "signature": "3BqXXjxHjtVS8gNT67BrdNVvTxSSPug6cQg7ZurarAEpNCdPC3vmVctfo8Hxed2io3wPT4rAjhHfFHey9po59m9G",
    "symbol": "SOL",
    "candleTime": 1797086700,
    "action": "SKIP",
    "pattern": "gga",
    "price": "58.0123",
    "digest": "94644bf1228d9382872399c2dd1f492d"
  },
  "payload": {
    "symbol": "SOL",
    "pool": "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
    "candleTime": 1797086700,
    "action": "SKIP",
    "pattern": "gga",
    "price": 58.0123474203846,
    "costPerSide": 0.0009640946991800732,
    "rows": [
      [1797084900, 58.10508396721408, 58.190912942223406, 58.09436711000988, 58.097729374832504, "green"],
      [1797085800, 58.097729374832504, 58.317894119764595, 58.097729374832504, 58.14204970698443, "green"],
      [1797086700, 58.14204970698443, 58.143007229430694, 58.04788106603029, 58.08915955070266, "amber"]
    ]
  }
}
```

A second request for the same token during the same candle writes nothing and answers `{ "receipt": { ...the existing receipt with slot and blockTime... }, "reused": true }`. Other answers: 400 `Unknown token.`, 503 `Receipts are switched off on this server.` when no signer key is configured, 502 with the error when devnet or the data services fail.

### POST /api/swap

Builds a real Jupiter swap for a wallet address and simulates it on mainnet. The answer contains an unsigned transaction. Nothing is signed or sent by the server.

| Body field | Required | Allowed | Meaning |
|---|---|---|---|
| `symbol` | yes | the ten symbols | Token |
| `side` | no | `BUY` or `SELL`, default `BUY` | BUY spends USDC; SELL sells the token for USDC |
| `usd` | for BUY | 1 to 1,000, default 5 | USDC to spend |
| `amount` | for SELL | more than 0 | Tokens to sell, in whole tokens |
| `wallet` | yes | a base58 address, 32 to 44 characters | The wallet that will sign; it is also the fee payer |

```bash
curl -X POST "https://ambertick.vercel.app/api/swap" \
  -H "content-type: application/json" \
  -d '{"symbol":"SOL","side":"BUY","usd":5,"wallet":"FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3"}'
```

Answer from production on 13 December 2026. The `transaction` field is a base64 string of 716 characters, cut here after 48. Without a wallet the answer is status 400 with `{"error":"Connect a Solana wallet first."}`.

```json
{
  "side": "BUY",
  "symbol": "SOL",
  "quote": {
    "inAmount": "5000000",
    "outAmount": "85735304",
    "priceImpactPct": 0,
    "route": [
      "BisonFi"
    ]
  },
  "transaction": "AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA…",
  "lastValidBlockHeight": 458897959,
  "simulation": {
    "ok": false,
    "error": "InvalidAccountForFee",
    "hint": "This wallet has no SOL on mainnet to pay the network fee.",
    "computeUnits": 0,
    "jupiterRan": false
  }
}
```

`simulation` fields: `ok` is true when the simulation had no error; `error` is the RPC's error when it had one; `hint` is a plain reading of the error; `computeUnits` is what the simulation used; `jupiterRan` says whether the Jupiter program appears in the logs, which separates "the swap ran and failed" from "the transaction failed before the swap".

Errors with status 400: `Send JSON with symbol, side, usd and wallet.`, `Unknown token.`, `Connect a Solana wallet first.` (no or malformed address), `Say how many tokens to sell.` Errors with status 502: `Jupiter quote failed (429).` and `Jupiter could not build the swap (400).`, with the upstream status in brackets.

## Running it on your own machine

### What you need

- Node.js 22.18 or newer, and npm. Next.js 16 itself needs 20.9 or newer; the test runner imports one TypeScript file directly, which Node supports without flags from 22.18 and 23.6. Development used Node 24.13.
- A CoinGecko API key with access to the on-chain endpoints. Without it there are no candles, and every signal endpoint answers 502.
- Optional: a Groq API key for the plain-English sentences, and a devnet keypair for receipts.
- No database, no Docker, no wallet extension needed to run the board. A wallet is only needed to sign a real swap.

### The quickest way: the launcher

```bash
git clone https://github.com/VBryanKwandou/ambertick
cd ambertick
npm run launcher
```

A control panel opens at `http://127.0.0.1:4170`. Press **Install**, paste the CoinGecko key and press **Save**, then press **Start** next to **Board** and **Paper loop**. The board runs at `http://localhost:3000`.

### By hand

```bash
git clone https://github.com/VBryanKwandou/ambertick
cd ambertick
cp .env.example .env.local      # then put your key after COINGECKO_API_KEY=
npm install
npm run dev                     # board at http://localhost:3000
npm run bot                     # in a second terminal: the 15-minute paper loop
```

For a production build on your machine:

```bash
npm run build
npm start                       # serves the build on port 3000
```

## Environment variables

Put them in `.env.local` for local runs, or in your host's environment settings for a deployment. `.env.local` is ignored by git. Only names are listed here; never commit values.

| Name | Required | Used by | Effect when missing |
|---|---|---|---|
| `COINGECKO_API_KEY` | Yes | Server: candles, pools, status; `npm run proof` | No data. Signal, backtest, explain and receipt endpoints answer 502; status shows `key not set` |
| `GROQ_API_KEY` | No | Server: `/api/explain` | The "In plain words" panel shows the engine's own reason, labelled "From the signal engine." |
| `GROQ_MODEL` | No | Server: `/api/explain` | Defaults to `openai/gpt-oss-20b` |
| `DEVNET_STAMPER_SECRET` | No | Server: `POST /api/receipt` | Receipts are switched off. `POST /api/receipt` answers 503 |
| `NEXT_PUBLIC_STAMPER_ADDRESS` | No | Browser and server: which address to read receipts from | Derived from `DEVNET_STAMPER_SECRET` when that is set; otherwise receipts are off |
| `SOLANA_MAINNET_RPC` | No | Server: swap simulation and status | `https://api.mainnet-beta.solana.com` |
| `SOLANA_DEVNET_RPC` | No | Server: receipts and status | `https://api.devnet.solana.com` |
| `AMBERTICK_URL` | No | `npm run bot` | `http://localhost:3000` |
| `AMBERTICK_WATCH` | No | `npm run bot` | `SOL,JUP,WIF,BONK` |
| `LAUNCHER_PORT` | No | `npm run launcher` | `4170` |
| `LAUNCHER_NO_OPEN` | No | `npm run launcher` | When set, the launcher does not open a browser tab |

`DEVNET_STAMPER_SECRET` is the JSON array of 64 numbers that `solana-keygen new --outfile key.json` writes. Use a key made for this purpose, fund it with a little devnet SOL from a wallet you already have, and never reuse a mainnet key. Each receipt costs 5,000 lamports.

The public RPC endpoints are rate-limited. For steady use, point `SOLANA_MAINNET_RPC` and `SOLANA_DEVNET_RPC` at an RPC provider of your choice.

## npm scripts

| Script | Runs | What it does |
|---|---|---|
| `npm run dev` | `next dev` | The website and dashboard with hot reload on port 3000 |
| `npm run build` | `next build` | Production build: 21 routes, 6 API routes rendered on demand and the rest static |
| `npm start` | `next start` | Serves the production build |
| `npm run lint` | `eslint` | ESLint with the Next.js config |
| `npm test` | `node --test tests/engine.test.mjs tests/geo.test.mjs` | The 17 tests (11 engine, 6 language), no network |
| `npm run bot` | `node bot/loop.mjs` | The paper loop; add `-- --once` for a single pass |
| `npm run proof` | `node scripts/proof.mjs` | Rebuilds `data/proof.json` from CoinGecko |
| `npm run ledger` | `node scripts/ledger.mjs` | Rebuilds `data/ledger.json`: every trade behind the proof table, checked against it |
| `npm run launcher` | `node launcher/index.mjs` | The local control panel |

## The launcher

`launcher/index.mjs` is a small Node.js server with no dependencies, plus one HTML page, `launcher/panel.html`. It exists so that someone who does not live in a terminal can run the board and the paper loop all day on their own computer.

| Panel section | Button | Runs |
|---|---|---|
| Set up once | Install | `npm install` |
| Set up once | Save | Writes `COINGECKO_API_KEY=...` into `.env.local`, creating it from `.env.example` if needed |
| Run | Board, Start / Stop | `npm run dev` |
| Run | Paper loop, Start / Stop | `npm run bot` |
| Run | Tests, Run | `npm test` |
| Run | Proof table, Run | `npm run proof` |

The output of every task streams into the panel through server-sent events, the last 600 lines kept in memory.

How it keeps your computer safe:

- It listens on `127.0.0.1` only, never on your network.
- It runs a fixed list of five npm scripts. Nothing typed into the page is ever executed.
- POST requests from any other origin than the panel itself are refused with 403.
- The key field accepts only 8 to 80 letters, digits, `_` and `-`. The key is written to `.env.local` and is never sent back to the page; the panel only learns whether a key is present.
- Stopping a task ends its whole process tree (on Windows through `taskkill /T`), and closing the launcher stops every task it started.

## The paper loop

`bot/loop.mjs` is the all-day version of the bot for your own machine. It never sends a transaction.

- At start, and then 25 seconds after every 15-minute close, it calls `GET /api/signal?symbol=X&view=3` on the board for every token in `AMBERTICK_WATCH`.
- A candle it has already seen for a token is skipped, so a restart does not double-count.
- A **BUY** after the cost check opens a paper position at the price plus the cost. A **SELL** closes it at the price minus the cost. SKIP and HOLD are logged and change nothing.
- Each position is 250 USD of a paper account that starts at 1,000 USD. The 0.5% fee on new profit above the high-water mark applies.
- Everything is written to `data/journal.json`, which git ignores.

```json
{
  "start": 1000,
  "equity": 1000,
  "highWater": 1000,
  "fees": 0,
  "positions": { "WIF": { "entry": 0.1163, "at": "2026-12-12T14:45:00.000Z" } },
  "closed": [],
  "seen": { "SOL": 1797086700, "JUP": 1797086700, "WIF": 1797086700, "BONK": 1797086700 },
  "log": [
    { "at": "2026-12-12T14:45:00.000Z", "sym": "SOL", "action": "SKIP", "raw": "BUY", "price": 58.0123, "costPerSide": 0.00096 }
  ]
}
```

The shape above is what the loop writes; the WIF position in it shows where an open position goes. The console prints one line per token and candle, for example:

```text
2026-12-12T14:45:00.000Z SOL    SKIP (pattern said BUY) $58.0123474203846
paper equity $1000.00, open: none
```

## Tests

Both test files run on Node's built-in test runner. `tests/engine.test.mjs` uses synthetic candles and `tests/geo.test.mjs` uses the real language table, so neither needs a key or the network.

| Test | What it proves |
|---|---|
| ema of a constant series is the constant | The EMA seed and recursion are right |
| an uptrend is coloured green or amber, never red | The colour rule cannot call a steady rise a downtrend |
| ADX is high in a clean trend and the market is not flagged sideways | The Wilder maths and the flat threshold work together |
| green, green, amber gives BUY; red, red, amber gives SELL | The pattern table |
| a flat market overrides the pattern with HOLD | ADX below 20 wins over the colours |
| gate turns a BUY into SKIP when past moves are smaller than the cost | The cost check |
| backtest charges cost on both sides and never trades with no signals | No phantom trades, and costs on entry and exit |
| gated backtest only uses trades closed before each entry | No look-ahead in the walk-forward check |
| ATR is positive once warmed up | The stop distance is always defined after the warm-up |
| runStrategy returns a curve and respects the gate switch | The builder's backtest and the on/off switch |
| a visitor from the United States starts in English | `US` gives English even for an Indonesian browser |
| the country decides when the browser language is not spoken there | Germany gives German, China gives Simplified Chinese, Saudi Arabia gives Arabic, Japan gives Japanese, Indonesia gives Indonesian |
| a browser language wins where it is spoken in that country | A French browser in Canada gets French (Canada), a Tamil browser in India gets Tamil, a Spanish browser in the US gets Spanish |
| Google Translate spellings are used (Hebrew is iw) | ISO codes are mapped to the codes the translator expects |
| unknown or missing country falls back to the browser, then English | Local runs and blocked requests still get a sensible language |
| ?lang= values are normalized to offered codes | `?lang=he` becomes `iw`, `?lang=pt-BR` becomes `pt`, unknown values are ignored |

```text
$ npm test
ℹ tests 16
ℹ pass 16
ℹ fail 0
```

## Deploying your own copy

Ambertick is a standard Next.js app with no database, so any Node.js host works.

On Vercel:

1. Import your fork of the repository as a new project; the framework is detected as Next.js.
2. Add `COINGECKO_API_KEY` and, if you want them, the optional variables above, for the Production environment.
3. Deploy. The API routes run as Node.js functions with a 30-second limit (20 seconds for `/api/status`).

On any other host: `npm ci && npm run build && npm start`, with the variables in the environment.

Things to know about a deployment:

- The candle and quote caches live in the memory of each server instance. A new or recycled instance starts cold and needs its 4 calls per token again. The CDN cache headers soften this for busy tokens.
- The site sends `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `X-Frame-Options: SAMEORIGIN` on every response and does not announce the framework.
- `public/demo.mp4` is about 21 MB. Remove it, or host it elsewhere, if your plan limits static file size.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    Site[Website /]
    Dash[Dashboard /app]
    Runner[Bot runner, every 45 s]
    Store[(localStorage: bots, settings, paper journal)]
    Wallet[Wallet Standard wallet]
  end
  subgraph Server[Next.js route handlers]
    Signal[/api/signal/]
    Backtest[/api/backtest/]
    Explain[/api/explain/]
    Status[/api/status/]
    Receipt[/api/receipt/]
    Swap[/api/swap/]
    Market[lib/market.ts: pools, candles, quotes, caches]
    Engine[lib/engine.mjs: colours, signal, gate, backtests]
  end
  subgraph Local[Your computer, optional]
    Launcher[Launcher 127.0.0.1:4170]
    Loop[Paper loop]
    Journal[(data/journal.json)]
  end
  CG[(CoinGecko API)]
  Jup[(Jupiter API)]
  Main[(Solana mainnet RPC)]
  Dev[(Solana devnet)]
  Groq[(Groq)]

  Site --> Signal
  Dash --> Signal & Backtest & Explain & Status & Receipt & Swap
  Runner --> Signal
  Runner --> Store
  Dash --> Store
  Dash --> Wallet
  Wallet --> Main
  Signal & Backtest & Explain & Receipt --> Market
  Market --> Engine
  Market --> CG
  Market --> Jup
  Swap --> Jup
  Swap --> Main
  Receipt --> Dev
  Explain --> Groq
  Status --> CG & Jup & Main & Dev
  Launcher --> Loop
  Loop --> Signal
  Loop --> Journal
```

What runs where:

| Layer | Runs in | Holds |
|---|---|---|
| Pages and components | The browser | Nothing secret. Bots, settings and paper trades in `localStorage` |
| Bot runner | The browser, while a dashboard tab is open | The 45-second check and the per-bot state machine |
| API routes | The server (Node.js) | The CoinGecko key, the optional Groq key, the optional devnet signer |
| Market layer | The server | Caches: pools 6 h, candles until the next close + 20 s, quotes 60 s, explanations per candle |
| Engine | Anywhere: browser bundle, server, loop, tests | No state, no network |
| Launcher and paper loop | Your computer | `.env.local`, `data/journal.json` |

Caching, from the inside out:

| Cache | Key | Lifetime | Why |
|---|---|---|---|
| Pool lookup | token mint | 6 hours | The deepest pool changes rarely |
| Candle store | pool and mint | Until the next close + 20 s; history kept and extended | One CoinGecko call per token per candle |
| Jupiter cost | mint and size | 60 seconds | Costs move, but not every second |
| Explanation | token, candle and cost | Life of the instance | One model call per signal |
| CDN, `/api/signal` | URL | 60 s, then stale until the next candle | Many visitors, one computation |
| CDN, `/api/backtest` | URL | 120 s, stale for 600 s | Backtests over a month change slowly |
| CDN, `/api/status` | URL | 30 s | Health checks are cheap but not free |
| CDN, `/api/receipt` (GET) | URL | 20 s, stale for 60 s | New receipts appear within half a minute |

## Repository layout

| Path | What it is |
|---|---|
| `app/page.tsx` | The website: hero, ticker, proof, how it works, keys, receipts, run it yourself, demo video |
| `app/layout.tsx` | Root layout: fonts, theme script, language picker setup, wallet provider, metadata |
| `app/globals.css` | All styles: tokens for both themes, layout, tables, chart, dashboard |
| `app/board/page.tsx` | Redirects the old `/board` address to `/app/signals` |
| `app/app/layout.tsx` | Dashboard frame: sidebar, content, bot runner |
| `app/app/page.tsx` | Overview |
| `app/app/bots/page.tsx` | My bots |
| `app/app/bots/new/page.tsx` | New bot |
| `app/app/bots/[id]/page.tsx` | Bot detail |
| `app/app/signals/page.tsx` | Live signals |
| `app/app/backtest/page.tsx` | Backtest |
| `app/app/trades/page.tsx` | Trades and journal, CSV export |
| `app/app/receipts/page.tsx` | Devnet receipts |
| `app/app/connections/page.tsx` | Connections |
| `app/app/risk/page.tsx` | Risk controls |
| `app/app/fees/page.tsx` | Fees |
| `app/app/settings/page.tsx` | Settings |
| `app/api/signal/route.ts` | `GET /api/signal` |
| `app/api/backtest/route.ts` | `GET /api/backtest` |
| `app/api/explain/route.ts` | `GET /api/explain` |
| `app/api/status/route.ts` | `GET /api/status` |
| `app/api/receipt/route.ts` | `GET` and `POST /api/receipt` |
| `app/api/swap/route.ts` | `POST /api/swap` |
| `app/api/locale/route.ts` | `GET /api/locale` |
| `components/Board.tsx` | The signal board: chart, verdict, explanation, cost check, month, paper trading, swaps, receipts |
| `components/BotRunner.tsx` | The per-candle bot state machine and the 45-second runner |
| `components/CandleChart.tsx` | The coloured candle chart and the pattern dots |
| `components/Hero.tsx` | The live SOL card on the website |
| `components/Receipts.tsx` | Receipt list and the seal button |
| `components/Wallet.tsx` | Wallet Standard discovery, the connect window, signing |
| `components/LanguagePicker.tsx` | Starting-language detection (country, then browser) and the 241-language menu |
| `components/ThemeToggle.tsx` | Light and dark |
| `components/DemoVideo.tsx` | The demo video with its poster |
| `components/useSignal.ts` | Fetching hook, refresh at each candle, price formatting |
| `components/dash/*` | Sidebar, bot builder form, line chart, icons |
| `lib/engine.mjs` | Indicators, colours, signal, cost check, three backtests |
| `lib/engine.d.mts` | Types for the engine |
| `lib/market.ts` | CoinGecko and Jupiter calls, caches, report builders |
| `lib/bots.ts` | Bot types, the browser store, strategy labels |
| `lib/tokens.ts` | The ten tokens and USDC |
| `lib/languages.ts` | The 241 languages offered in the picker (Google Translate codes) |
| `lib/geo.ts` | Country to language table and the rules that pick the starting language |
| `lib/useStored.ts` | A small `localStorage` hook |
| `bot/loop.mjs` | The paper loop |
| `launcher/index.mjs`, `launcher/panel.html` | The local control panel |
| `scripts/proof.mjs` | The 31-day test |
| `data/proof.json` | Its latest result, used by the website |
| `scripts/ledger.mjs` | Rebuilds the trade ledger behind `data/proof.json` from the same candle windows |
| `data/ledger.json` | Every trade of the 31-day test with the gate's decision, plus a candle-by-candle day for SOL |
| `tests/engine.test.mjs` | The engine tests |
| `tests/geo.test.mjs` | The starting-language tests |
| `public/demo.mp4`, `public/demo-poster.jpg` | The demo video and its poster |
| `public/wallets/*` | Wallet logos for the connect window |
| `docs/img/*` | Screenshots used in this README |
| `.env.example` | Every variable name, no values |

## Languages

Ambertick is written in English, and English is the original text of every page. The language menu offers 241 entries: English plus 240 machine translations made in the browser by Google's website translator. Nobody has to switch by hand: the site opens in the language of the country the visitor browses from.

### How the starting language is picked

The rules run in this order, and the first one that gives an answer wins.

| Step | Source | What happens |
|---|---|---|
| 1 | A pick in the language menu, or a link with `?lang=<code>` | That language is used and saved in the browser (`localStorage` key `ambertick.lang.pick`). This is the only choice that is ever saved. |
| 2 | The visitor's country | Vercel adds an `x-vercel-ip-country` header to every request. `GET /api/locale` returns only that two-letter code. `lib/geo.ts` maps 180 countries to the languages spoken there, most common first. If one of the browser's own languages is spoken in that country, it wins; otherwise the country's most common language is used. |
| 3 | The browser's language list | Used when the country is unknown: a local run, a blocked request, or a country that is not in the table. |
| 4 | English | When nothing above matches. |

A detected language is never saved. A visitor who travels, or who turns a VPN on or off, gets the right language on the next visit. A visitor whose VPN shows the wrong country picks a language once in the menu, and that pick stays.

The automatic switch happens at most once per browser tab (`sessionStorage` key `ambertick.lang.auto`). If a browser blocks the translation cookie, the page stays in English instead of reloading again and again.

### Examples

Each row below is checked by `tests/geo.test.mjs` against the real language table.

| Country header | Browser languages | The page starts in |
|---|---|---|
| `US` | `en-US`, `en` | English |
| `US` | `id-ID` | English: Indonesian is not a language of the United States in the table |
| `US` | `es-MX` | Spanish: Spanish is spoken in the United States |
| `DE` | `en-US` | German |
| `CN` | `en-US` | Chinese (Simplified) |
| `SA` | `en-US` | Arabic |
| `JP` | none | Japanese |
| `ID` | `en-US` | Indonesian |
| `CA` | `fr-CA`, `en` | French (Canada) |
| `CA` | `fr-FR` | French (Canada) |
| `CH` | `fr-CH` | French |
| `IN` | `ta-IN`, `en` | Tamil |
| `HK` | `en-GB` | English |
| `IL` | `he-IL` | Hebrew, which Google's translator calls `iw` |
| unknown | `de-DE` | German, from the browser |
| unknown | `xx-YY` | English |

### Switching by hand

- The globe button in the header of every page opens a searchable list. Type part of a language's English name or its code.
- The same menu is on **Settings**, under **Language**.
- Picking **English** removes the translation cookie and shows the original text.
- Links can carry a language: `https://ambertick.vercel.app/?lang=en` always opens in English, and `?lang=ja` in Japanese. Unknown values are ignored. `?lang=he` is understood as Hebrew, and `?lang=pt-BR` as Portuguese.

### How the translation works

The translator script is loaded from `translate.google.com` with Next.js's `lazyOnload` strategy, after the page has finished loading, so it never delays the first paint. The chosen language is stored in a cookie named `googtrans` with the value `/en/<code>`, which is the format the script reads. The language menu is marked `translate="no"` so that language names stay readable in any language.

Machine translation can get wording wrong. The English page is the reference for every number, rule and claim. When a translated sentence reads oddly, switch to English.

### Privacy of the language check

`GET /api/locale` reads one header, `x-vercel-ip-country`, and returns `{"country":"US"}` or `{"country":null}` with `Cache-Control: private, no-store`. It does not read, store or return the IP address, and it calls no other service. When a language other than English is active, Google's translator sends the page's text to Google to translate it. That is how the website translator works. English visitors never load a translation.

## Design and accessibility

### The idea behind the look

The name comes from the one candle the rule acts on. After two strong candles, momentum fades and the third candle turns amber. That pause is where Ambertick buys or sells, and a tick is one 15-minute candle. The interface uses this logic:

- **Amber** is the only accent colour. It marks the candle where the rule acts, the main button on each screen and the verdict.
- **Green and red** appear only in data: candle colours, gains and losses. They are never used as decoration.
- Everything else is a quiet navy trading-desk palette. The chart, the verdict and the numbers stand out against it.

### Typefaces

| Role | Typeface | Where |
|---|---|---|
| Headings, verdicts and large figures | Bricolage Grotesque | Hero, page titles, the BUY / SELL / HOLD / SKIP verdict, figures on the overview |
| Body text, tables, forms | Manrope | Everything else |

Both are loaded with `next/font/google`, which downloads the files at build time and serves them from the site itself. A visitor's browser never contacts Google Fonts. Both typefaces use the SIL Open Font License.

### Colour tokens

All colours are CSS custom properties in `app/globals.css`. Each theme sets the same names, so components never hard-code a colour.

| Token | Dark theme | Light theme | Used for |
|---|---|---|---|
| `--bg` | `#0d1524` | `#edf1f6` | Page background |
| `--bg-2` | `#101a2c` | `#e4e9f1` | Bands and alternating sections |
| `--panel` | `#131e31` | `#ffffff` | Cards, tables, the chart frame |
| `--panel-2` | `#18263d` | `#f5f7fb` | Inputs, selected rows, hover |
| `--line` | `#22314a` | `#d3dbe6` | Borders and grid lines |
| `--ink` | `#e8edf5` | `#142033` | Main text |
| `--ink-2` | `#b9c4d6` | `#2f3d55` | Secondary text |
| `--muted` | `#8a97ab` | `#5b6b82` | Labels, captions, units |
| `--amber` | `#f2a93b` | `#9e5d00` | The acting candle, primary buttons, verdicts |
| `--amber-ink` | `#1d1406` | `#fff8ec` | Text placed on amber |
| `--green` | `#2fb67c` | `#0f7a4c` | Green candles, gains |
| `--red` | `#f0595e` | `#c8323a` | Red candles, losses, errors |

### Contrast

Contrast ratios computed with the WCAG 2.2 relative-luminance formula from the tokens above. 4.5:1 is the minimum for body text (level AA), and 3:1 is the minimum for large text and graphical objects.

| Pair | Tokens | Dark | Light |
|---|---|---|---|
| Main text on the page | `--ink` on `--bg` | 15.54:1 (AAA) | 14.42:1 (AAA) |
| Main text on a card | `--ink` on `--panel` | 14.20:1 (AAA) | 16.35:1 (AAA) |
| Secondary text on a card | `--ink-2` on `--panel` | 9.49:1 (AAA) | 10.94:1 (AAA) |
| Labels on the page | `--muted` on `--bg` | 6.17:1 (AA) | 4.78:1 (AA) |
| Labels on a card | `--muted` on `--panel` | 5.64:1 (AA) | 5.43:1 (AA) |
| Amber on the page | `--amber` on `--bg` | 9.14:1 (AAA) | 4.61:1 (AA) |
| Amber on a card | `--amber` on `--panel` | 8.36:1 (AAA) | 5.22:1 (AA) |
| Text on an amber button | `--amber-ink` on `--amber` | 9.10:1 (AAA) | 4.95:1 (AA) |
| Green on a card | `--green` on `--panel` | 6.44:1 (AA) | 5.37:1 (AA) |
| Green on a selected row | `--green` on `--panel-2` | 5.86:1 (AA) | 5.01:1 (AA) |
| Red on a card | `--red` on `--panel` | 5.01:1 (AA) | 5.29:1 (AA) |
| Red on a selected row | `--red` on `--panel-2` | 4.55:1 (AA) | 4.93:1 (AA) |

Every pair meets AA for body text, so amber, green and red can carry small text such as gains, losses and labels in both themes. The lowest ratio is 4.55:1. Three tokens were darkened or lightened on 13 December 2026 after this check found four pairs under 4.5:1: light amber `#c77d0a` became `#9e5d00`, light green `#138a57` became `#0f7a4c`, and dark red `#e5484d` became `#f0595e`.

### Motion

The site uses 17 named CSS animations. Each one shows a change of state, such as a candle forming, a receipt being sealed, a menu opening or a row arriving. Only four repeat: the amber glow on the acting candle, the loading shimmer, the price ticker and the logo float.

| Animation | Where | What it shows |
|---|---|---|
| `candle-rise` | Candle bodies on the website chart | Each candle grows from its open price when the chart first draws |
| `wick-grow` | Candle wicks on the website chart | The high-to-low line extends after the body |
| `amber-breathe` | The last amber candle on the website chart | A slow glow on the candle where the rule acts. It starts 1.6 s after the chart draws and repeats every 2.4 s |
| `stamp-in` | The verdict, and the green badge when a wallet connects | The verdict lands once like a stamp |
| `rise-in` | Board panels, the candle chart, the receipt list, the bot list, website sections | Content fades up once when it arrives |
| `sweep` | The equity line on bot and backtest charts, the green ring when a wallet connects | The line draws from left to right |
| `shimmer` | Loading placeholders | Shows that data is on its way. It repeats until the data arrives, then the placeholder is replaced |
| `marquee` | The price ticker on the website | Token prices scroll by, 48 s per pass |
| `overlay-in` | The wallet window's backdrop | The page dims when the connect window opens |
| `sheet-in` | The wallet window, the language menu, the dashboard menu on phones | Panels slide in when they open |
| `row-in` | Wallet rows in the connect window, the activity feed | Each row arrives in turn |
| `orbit` | The connect window while the wallet is asked | An amber arc circles the wallet logo until the wallet answers |
| `check-draw` | The connect window after approval | A check mark draws itself |
| `tick-pulse` | The wallet logo after approval | One short pulse |
| `bar-fill` | Result and cost bars on the website and the board | Bars fill to their value |
| `print-out` | Each receipt in the receipt list | Receipts slide out one after another, like printed slips |
| `float-y` | The animated logo | A slow 6-pixel float |

When the operating system asks for reduced motion (`prefers-reduced-motion: reduce`), every animation and transition is cut to 0.001 ms and runs once, and smooth scrolling is turned off. The page then shows its final state at once.

### Themes

- On the first visit, the theme follows the operating system (`prefers-color-scheme`).
- The sun and moon button switches themes. The choice is saved under the `localStorage` key `ambertick-theme`.
- A short inline script sets the theme before the first paint, so the page never flashes white on a dark system.
- The browser's toolbar colour follows the system theme (`theme-color` is `#0d1524` for dark and `#edf1f6` for light).

### Keyboard and screen readers

- **Skip to content** is the first focusable element on every page and jumps to `<main id="main">`.
- Every interactive element shows a visible focus ring through `:focus-visible`. Mouse clicks do not show the ring.
- The language menu is a button with `aria-haspopup="listbox"` and `aria-expanded`. Its list uses `role="listbox"` and `role="option"` with `aria-selected`. **Escape** closes it, and a click outside closes it too.
- Icon-only buttons (theme, language, close) have text labels for screen readers.
- Colour is never the only signal. The pattern dots carry a text label such as "Last three candles: green, green, amber", and every verdict is a word (BUY, SELL, HOLD, SKIP, WAIT), not just a colour.
- The page language is declared as `lang="en"`.

### Screen sizes

The layout was checked at 390 px wide (a typical phone) and at 1440 px (a laptop). On a phone, the dashboard sidebar folds into a menu button that slides the menu in, and two-column sections stack into one column. Screenshots of both sizes are in [The dashboard, page by page](#the-dashboard-page-by-page).

### Security headers

Every response carries `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `X-Frame-Options: SAMEORIGIN`. The `X-Powered-By` header is switched off.

## Security and trust model

Ambertick handles market data, swap transactions and wallet connections, so it is built to need as little trust as possible.

### What the server can and cannot do

| The server can | The server cannot |
|---|---|
| Read candles from CoinGecko with its own API key | Sign any mainnet transaction: it has no mainnet key |
| Ask Jupiter for a quote and an unsigned swap for the wallet address you send | Move, hold or freeze your tokens |
| Simulate that unsigned swap on a mainnet RPC node | Send a swap without your wallet's approval |
| Sign and send devnet memo transactions with its own devnet key | Write a receipt with text that you choose |
| Ask Groq for a plain-English sentence from computed numbers | See your bots, your journal or your settings: they live in your browser |

### Where each secret lives

| Secret | Where | Who can read it |
|---|---|---|
| `COINGECKO_API_KEY` | Server environment only. `lib/market.ts` imports `server-only`, so the build fails if a browser component ever imports it. | The API routes |
| `GROQ_API_KEY` | Server environment only | `/api/explain` |
| `DEVNET_STAMPER_SECRET` | Server environment only | `POST /api/receipt` |
| Your wallet's private key | Your wallet extension or app | Only your wallet. Ambertick never asks for it and never receives it. |

`.env.local` is listed in `.gitignore`. `.env.example` lists every variable name with an empty value. No key, secret or private address is in the repository or in this document.

### Swaps

1. The browser sends `POST /api/swap` with the token, the side and your public wallet address.
2. The server asks Jupiter for a quote and for a swap transaction built for that address. The transaction comes back unsigned.
3. The server simulates the transaction on a mainnet RPC node with `sigVerify: false` and `replaceRecentBlockhash: true`. The simulation shows what would happen, but it does not move anything.
4. The server returns the unsigned transaction and the simulation result.
5. Your wallet shows the transaction. Nothing is sent unless you approve it there, and your wallet sends it, not the server.

New bots default to paper mode. A bot switches to signing mode only when you choose that on the bot's page, and even then each swap still needs your approval in the wallet.

### Receipts

- `POST /api/receipt` accepts only a token symbol. The server rebuilds the signal for that token's last closed candle and writes the memo itself, so a caller cannot put any text of their own on chain.
- Unknown symbols are rejected with HTTP 400.
- There is at most one receipt per token per candle. Before sealing, the server reads the signer's last 60 signatures and returns the existing receipt if one already covers that candle.
- Receipts go to devnet only. The memo costs the 5,000-lamport network fee and nothing else, so the most the signer can spend is 10 tokens × 96 candles a day × 5,000 lamports = 0.0048 devnet SOL a day.
- The memo carries the first 32 hex characters of a SHA-256 hash of the full signal facts. Anyone can rebuild the facts and check the hash. See [Devnet receipts](#devnet-receipts-format-and-how-to-verify-one).

### The plain-English explanation

`/api/explain` sends Groq a JSON object of numbers the engine has already computed, such as the action, the pattern, the ADX, the cost and past trades, plus a fixed system message. No user-typed text ever reaches the model, so there is nothing to inject. If Groq is unreachable, slow or cut short, the endpoint returns the engine's own reason, labelled `source: "engine"`.

### Input checks

| Input | Check |
|---|---|
| `symbol` on every endpoint | Must be one of the 10 listed tokens. Otherwise HTTP 400 |
| Strategy options on `/api/backtest` | Numbers are clamped: take-profit 0 to 50%, stop 0 to 10 ATR, extra edge 0 to 5%, DCA interval 1 to 96 candles, DCA slices 1 to 20. Unknown strategies fall back to the three-candle rule |
| Wallet address on `/api/swap` | Must be a base58 string of Solana address length. Otherwise HTTP 400 with "Connect a Solana wallet first." |
| `?lang=` on any page | Must match one of the 241 offered codes. Otherwise it is ignored |

### What the browser stores

| Key | Kind | Content |
|---|---|---|
| `ambertick-theme` | `localStorage` | `dark` or `light` |
| `ambertick.lang.pick` | `localStorage` | `1` after a manual language pick |
| `ambertick.lang.auto` | `sessionStorage` | The language switched to automatically in this tab |
| `googtrans` | Cookie | `/en/<code>` while a translation is active |
| Bots, journal, risk and fee settings | `localStorage` | Your bots and their paper trades. They never leave the browser. |

There are no accounts, no analytics scripts and no tracking cookies.

### Threats considered

| Threat | What limits it |
|---|---|
| The CoinGecko key leaks through the browser | The key is used only in server code that imports `server-only` |
| Someone spams receipts to drain the devnet signer | One receipt per token per candle, content computed by the server, devnet only, at most 0.0048 SOL a day |
| Someone writes a fake receipt | Memo text is built by the server; the signer address is public, so any memo from another address is not an Ambertick receipt |
| A changed past is claimed later | Receipts are on chain with a block time; the hash binds price, pattern and action |
| A malicious swap is presented for signing | The transaction is built by Jupiter for the address you sent, simulated first, and shown in full by your own wallet before anything happens |
| Prompt injection into the explanation | Only computed numbers are sent to the model |
| Clickjacking | `X-Frame-Options: SAMEORIGIN` |
| MIME sniffing | `X-Content-Type-Options: nosniff` |

### Reporting a problem

Open an issue on the repository with the steps to reproduce. Do not paste keys, secret keys or seed phrases into an issue.

## Limitations

These are the known limits of the current version. They are written down so that nobody mistakes the MVP for more than it is.

### The rule and the test

- **The rule lost money in the test window.** Over the 31 days of the proof, all ten tokens fell, between 24.8% (ORCA) and 56.4% (JTO). The three-candle rule lost less than holding on every token except ORCA, but it still lost: between 3.9% and 40.9% before the gate. The cost gate kept the losses smaller by sitting out, and on SOL it skipped all 24 trades. This is the honest result, and it is shown on the website.
- **One window is not a track record.** 31 days of 15-minute candles is about 3,000 candles per token. A different month, especially a rising one, can give different numbers. The test can be re-run at any time with `npm run proof`.
- **Long only, spot only.** The rule buys and sells the token itself. It cannot profit from a falling market, it can only step aside.
- **Fills are modelled.** Backtests fill at the next candle's open. On this data a candle opens at the previous close, so that fill is the same number as the close of the signal candle: no future data, but no delay either. The 0.2% cost per side is the only allowance for it. A stop fills at the stop price, or at the next open if the market gapped through it. The order of prices inside a candle is not known, so a candle that touched both the stop and a sell signal is counted as a sell.
- **Cost is one number per token.** The live cost is measured with a 250 USDC quote. A larger order pays more price impact. The backtest uses the same cost on every trade.

### Data

- **Candles come from one pool per token.** Ambertick uses the token's top pool on CoinGecko's on-chain data, with the token as the base token. Other pools can print slightly different candles.
- **Thin pools have gaps.** A 15-minute candle exists only if someone traded in those 15 minutes. JUP's pool needed 48.1 days to fill 3,000 candles. Gaps do not break the indicators, but they stretch the time each candle covers.
- **Fresh data means waiting for the candle to close.** Candles are cached until the next candle closes plus 20 seconds, so a signal can be up to 20 seconds behind the close.

### The product

- **Bots run where you run them.** In the browser, a bot acts only while its tab is open. The runner checks every 45 seconds, and browsers slow down background tabs. For all-day paper trading, run `npm run bot` on your own machine.
- **Bots live in one browser.** There are no accounts, so bots and journals do not follow you to another browser or device. Clearing the site's data deletes them. Export the journal as CSV first.
- **The 0.5% fee is computed, not charged.** The fee on profit above the high-water mark is shown so that the economics are visible. No fee is collected on chain in this version.
- **Swaps need SOL for fees.** A mainnet swap simulation fails with "This wallet has no SOL on mainnet to pay the network fee" when the wallet holds no SOL.
- **Receipts prove timing, not trading.** A receipt proves what the engine said and when. It does not prove that anyone traded on it.
- **The explanation can fall back.** When Groq is busy or unreachable, the panel shows the engine's own sentence instead.
- **Translations are machine-made.** Only English is written by hand.
- **Public RPC endpoints are rate-limited.** For steady use, set `SOLANA_MAINNET_RPC` and `SOLANA_DEVNET_RPC` to a provider of your choice.

## Troubleshooting

Each entry gives the symptom, the usual cause and the fix. Error texts are quoted exactly as the app shows them.

### Running it locally

**`npm run dev` starts, but every signal says it could not load data.**
The server has no CoinGecko key. Copy `.env.example` to `.env.local`, set `COINGECKO_API_KEY`, and restart the dev server: Next.js reads `.env.local` only at start-up. `GET /api/status` shows `key not set` until the key is there.

**`/api/status` says the CoinGecko key was refused.**
The key is wrong, expired, or belongs to a plan without the on-chain endpoints. Ambertick calls `pro-api.coingecko.com` with the `x-cg-pro-api-key` header, which needs a paid key. A demo key does not work with the Pro host.

**`npm test` fails with a syntax error in `lib/geo.ts`.**
Your Node.js is older than 22.18. `tests/geo.test.mjs` imports a TypeScript file directly, which Node runs without flags from 22.18 and 23.6. Run `node -v` and upgrade. Development used Node 24.13.

**`npm run launcher` says the port is in use.**
Another program uses port 4170. Start it with another port: `LAUNCHER_PORT=4180 npm run launcher` (macOS, Linux) or `set LAUNCHER_PORT=4180 && npm run launcher` (Windows Command Prompt).

**The launcher opens a browser tab every time.**
Set `LAUNCHER_NO_OPEN=1` before starting it.

**`npm run proof` or `npm run ledger` stops with `rate limited`.**
CoinGecko answered HTTP 429 five times in a row. Both scripts already wait and retry. Wait a minute and run again, or run them when nothing else uses the same key.

**`npm run ledger` prints `partial` for some tokens.**
It means a rebuilt figure no longer equals `data/proof.json`. On 19 December 2026 all ten tokens printed `MATCH`. If CoinGecko later re-indexes an old candle, run `npm run proof` first and then `npm run ledger`, so both files describe the same data.

### Data and signals

**The verdict says WAIT.**
The engine needs at least three candles, and a candle has no colour until the 26-period MACD and the 14-period ADX have enough history. Every supported pool has months of history, so WAIT only appears for a pool with almost no candles.

**The verdict says SKIP although the pattern is green, green, amber.**
That is the cost check working. The reason line says which rule applied:
- "Only N past trades on this pool. Too few to trust the pattern here." There were fewer than 3 past trades.
- "Past trades made X% on average before costs. A swap right now costs about Y% round trip, so the trade would most likely lose." The average past move was not bigger than the round-trip cost.

**The verdict says HOLD while candles look strong.**
Check the reason. "Market is flat: ADX N is under 20." means the trend filter overrode the pattern. Otherwise no BUY or SELL pattern was on the last three candles.

**The board shows a candle that seems old.**
Candles are cached until the next candle closes plus 20 seconds. A 15-minute candle that closed at 14:30 UTC appears on the board shortly after 14:30:20. Reload after that.

**Two tokens show the same time but different numbers of candles.**
Thin pools have gaps: a 15-minute candle exists only if someone traded in that window. Indicators still work, but each candle can cover more time.

**The cost on the board differs from the cost in the backtest.**
The board prices a live Jupiter quote for 250 USDC at that moment. The proof table uses a fixed 0.2% per side so that tokens can be compared. Both numbers are labelled.

**"Unknown token. Pick one from the list."**
The `symbol` parameter is not one of the ten supported tokens. Use one of SOL, JUP, BONK, WIF, JTO, RAY, PYTH, ORCA, POPCAT or RENDER.

**A signal endpoint answers HTTP 502.**
An upstream service failed: CoinGecko, Jupiter or the RPC node. The JSON body names the failing call. The next request usually works; if not, check `GET /api/status`.

**The "In plain words" panel says "From the signal engine."**
Groq was not used for that request. Either `GROQ_API_KEY` is not set, Groq was slow or unreachable, or its answer was cut short. The engine's own sentence is shown instead, and nothing else changes.

### Wallet and swaps

**My wallet is not in the connect window.**
Ambertick lists wallets that announce themselves through the Wallet Standard. Install or enable the extension, unlock it, and reload the page. Well-known wallets that are not installed are listed under "Other wallets" with their official icons and install pages. On a phone, open the site inside your wallet app's own browser.

**"Approve the request in your wallet." stays on screen.**
The wallet is waiting for you. Open the extension or app and approve or reject the connection.

**"The wallet returned no account."**
The wallet connected but shared no address. Unlock it, choose an account, and connect again.

**"Connect a Solana wallet first."**
The swap request had no wallet address, or the address was not valid. Connect a wallet on the board before building a swap.

**"This wallet has no SOL on mainnet to pay the network fee."**
The simulation failed because the wallet holds no SOL. Every Solana transaction pays a small fee in SOL. Add a little SOL, or keep the bot on paper.

**"This wallet does not hold enough of the input token."**
For a buy, the wallet has less USDC than the amount entered. For a sell, it has fewer tokens than the amount to sell.

**"The swap would fail right now. Try again on the next candle."**
The simulation failed for another reason, for example a route that changed between the quote and the simulation. Nothing was sent. Try again later.

**"Say how many tokens to sell."**
A sell needs an amount of tokens greater than zero.

**"The wallet did not send the swap."**
You rejected the transaction in the wallet, or the wallet closed. Nothing was sent.

### Receipts

**"Receipts are switched off on this server."**
`DEVNET_STAMPER_SECRET` is not set, so the server has no devnet key to sign memos. Receipts are optional; everything else works.

**Sealing returned an existing receipt instead of a new one.**
That candle already has a receipt for that token. There is at most one per token per candle. Wait for the next candle.

**Sealing fails with HTTP 502.**
The devnet RPC node is busy, or the signer is out of devnet SOL. Set `SOLANA_DEVNET_RPC` to another devnet endpoint, and top up the signer from a devnet wallet you already have.

**The receipt does not show on Solana Explorer.**
Make sure Explorer is set to **Devnet**. Receipts are devnet transactions and do not exist on mainnet.

### Bots

**My bots are gone.**
Bots live in this browser's `localStorage`. Another browser, another device, a private window or clearing site data shows an empty list. Export the journal as CSV before clearing data.

**A bot did not act at the candle close.**
In the browser, a bot runs only while its tab is open. The runner checks every 45 seconds, and browsers slow down background tabs. Keep the tab visible, or run `npm run bot` for unattended paper trading.

**The CSV export is empty.**
The bot has no recorded events yet. A new bot writes its first trade only after a candle closes with a signal it can act on.

**`npm run bot` cannot reach the site.**
It calls `http://localhost:3000` by default. Start `npm run dev` first, or set `AMBERTICK_URL` to a deployed copy, for example `AMBERTICK_URL=https://ambertick.vercel.app npm run bot`.

### Language and display

**The site opened in the wrong language.**
The starting language comes from the country of your connection. A VPN or a company network can show another country. Pick your language once in the globe menu; that pick is saved and wins from then on. To force English through a link, add `?lang=en`.

**The page flickers once when it opens in another language.**
Google's translator replaces the English text after the page has loaded. The first visit in a new language reloads once to apply it. This happens at most once per tab.

**The theme does not match my system.**
A theme picked with the sun and moon button is saved and wins over the system setting. Pick again to change it.

**Animations do not play.**
Your system asks for reduced motion. The site then shows final states without animation, on purpose.

### Deploying

**The deployed site shows no data.**
The environment variables were not set on the host, or were set after the build. Add them in the host's settings and redeploy.

**Receipts work locally but not on the host.**
`DEVNET_STAMPER_SECRET` must be the full JSON array of 64 numbers, pasted as one line.

## FAQ

### The product

**What does Ambertick do, in one sentence?**
Every 15 minutes it reads the last candles of ten Solana tokens, checks a three-candle pattern, compares the move the pattern usually catches with what a swap costs right now, and says BUY, SELL, HOLD or SKIP.

**Who is it for?**
People who trade Solana tokens on short time frames and want a second opinion that counts the cost of the swap. It is also for anyone who wants to check a signal's record before trusting it: every signal can be sealed on devnet.

**Is it a trading bot or a signal service?**
Both. The board gives signals. Bots act on them, on paper by default, or by asking your own wallet to approve each swap.

**Does Ambertick hold my money?**
No. The server has no mainnet key. Paper bots never touch money. Signing bots ask your wallet to approve each swap, and your wallet sends it.

**Do I need an account?**
No. There is no sign-up. Bots and settings stay in your browser.

**Which tokens are supported?**
SOL, JUP, BONK, WIF, JTO, RAY, PYTH, ORCA, POPCAT and RENDER, each through its most liquid pool on CoinGecko's on-chain data.

**Why only ten tokens?**
They are liquid enough for a 250 USDC swap to cost a fraction of a percent, and they cover large caps, DeFi tokens and memecoins. The list lives in `lib/tokens.ts` and can be extended.

**Why 15-minute candles?**
Fast enough to act within a day, slow enough that a candle is more than noise, and long enough that a swap can land before the next candle.

**What does the name mean?**
The rule acts on the amber candle: the pause after two strong candles. A tick is one candle.

### Strategy and results

**What exactly is the rule?**
Each closed candle is coloured green, red or amber from two moving averages and the MACD histogram. Two greens followed by an amber mean BUY. Two reds followed by an amber mean SELL. When ADX is under 20, the market is flat and the answer is HOLD. A BUY becomes SKIP when past trades on that pool did not beat the round-trip cost. The full formulas are in [The engine, formula by formula](#the-engine-formula-by-formula).

**Why buy on amber instead of on green?**
Amber is where momentum pauses inside a trend. Buying the pause rather than the third green candle avoids paying the top of a burst. Whether that pays depends on the market, which is what the backtest and the cost check measure.

**Did the rule make money in the test?**
No. In the 31 days of the test, every token fell by 24.8% to 56.4%. The rule lost less than holding on nine of ten tokens, but it still lost. The cost gate made the losses smaller by sitting out. All of this is on the website and in [The 31-day test](#the-31-day-test).

**Then why would anyone use it?**
Because it tells you when not to trade. A signal that knows its own cost skips trades that would lose to fees and price impact. In a falling month, the best result is to lose less, and the gate did that. In a rising month, the same rule lets the profitable patterns through.

**What is the cost gate, simply?**
Before a BUY is passed on, Ambertick checks whether this pattern, on this pool, used to move more than a swap costs. If it did not, the BUY becomes SKIP.

**Does the backtest look into the future?**
No. Trades enter and exit at the next candle's open. The gated backtest uses only trades that closed before each entry. A test in `tests/engine.test.mjs` checks this.

**Why is there a stop at 2 ATR?**
To cap the loss on a trade that goes wrong. ATR measures how much the token usually moves in one candle, so the stop adapts to each token's volatility. The sensitivity tables in the appendix show the effect of 1, 1.5, 2 and 3 ATR.

**Can I change the settings?**
Yes, in the bot builder: strategy, take-profit, stop distance, extra edge over cost, cost gate on or off, and the DCA interval and slices. The Backtest page shows the effect on the last month before you save.

**What are the three strategies?**
The three-candle rule (the default), a trend follower that buys the first green candle in an uptrend and sells the first red one, and a DCA bot that buys in slices and sells everything at a take-profit or a stop. See [The three strategies](#the-three-strategies).

### Data

**Where does the data come from?**
From the CoinGecko API's on-chain endpoints: the token's pools, then 15-minute OHLCV candles of the top pool, in USD. Swap costs come from Jupiter quotes.

**How fresh is it?**
A candle appears about 20 seconds after it closes.

**How many CoinGecko calls does the site make?**
Few, because every candle is cached until the next one closes. See [How many calls it makes](#how-many-calls-it-makes).

**Why does one pool show a gap?**
No trades happened in that pool during those 15 minutes, so no candle exists.

### Solana and wallets

**Which wallets work?**
Any wallet that supports the Wallet Standard on Solana, for example Phantom, Solflare and Backpack. The connect window shows the wallets your browser has.

**What is simulated, and why?**
Before you sign, the server asks a mainnet RPC node to run the transaction without sending it. You see whether it would succeed, and what it would do, before your wallet asks for approval.

**Why is the swap on mainnet but the receipts on devnet?**
Swaps move real tokens, so they happen where the tokens are, and only when you approve. Receipts only need a timestamp that nobody can change, and devnet gives that for free without spending real SOL.

**Can Ambertick sign a swap without me?**
No. It has no key for your wallet. Your wallet asks you every time.

### Receipts

**What is a receipt?**
A devnet memo transaction that records the token, the candle time, the action, the pattern, the price and a hash of the full signal facts. See [Devnet receipts](#devnet-receipts-format-and-how-to-verify-one).

**What does a receipt prove?**
That the engine gave this signal for this candle no later than the block time of the transaction. Because the record is on chain, it cannot be rewritten later.

**Can someone fake a receipt?**
Anyone can write a memo, but only memos from the signer address `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3` are Ambertick receipts. The server writes the memo text itself and does not accept text from callers.

**Why not seal every signal automatically?**
Each receipt is a transaction. Sealing on demand keeps the signer's spending small and proves the same thing.

### Fees and money

**What does Ambertick charge?**
The model is 0.5% of profit above the high-water mark: no fee on losses, and no fee twice on the same gain. In this version the fee is computed and shown, not collected.

**What does a swap cost?**
The live cost is measured from a Jupiter quote: price impact, slippage and pool fees, plus a small allowance, clamped between 0.05% and 5% per side. The board shows it next to every signal.

**Is this financial advice?**
No. See the [Disclaimer](#disclaimer).

### Languages and access

**Why did the site open in my language?**
It reads the country of your connection from Vercel's edge, then picks the most common language there, or your browser's language if it is spoken there. See [Languages](#languages).

**How do I switch back to English?**
Choose **English** in the globe menu, or open any page with `?lang=en`.

**Does the site work on a phone?**
Yes. The website and the dashboard were checked at 390 px wide. To sign on a phone, open the site inside your wallet app's own browser.

**Does it work without JavaScript?**
The website text loads without it, but the board, bots and wallets need JavaScript.

### Running and building

**Can I run my own copy?**
Yes. Clone the repository, add a CoinGecko key to `.env.local`, and run `npm install` and `npm run dev`. The launcher (`npm run launcher`) does the same with buttons.

**What does it cost to host?**
The site uses Vercel's standard static hosting and functions, with no paid add-ons. The CoinGecko key needs a plan with on-chain endpoints. Jupiter's lite API and the public Solana RPC endpoints are free for light use, and Groq offers a free tier.

**Is there a database?**
No. Prices are cached in memory on the server, bots live in the browser, and receipts live on devnet.

## Glossary

| Term | Meaning in Ambertick |
|---|---|
| ADX | Average Directional Index (Wilder, 14 periods). Measures trend strength from 0 to 100, ignoring direction. Under 20 means flat, and the signal becomes HOLD |
| Amber candle | A candle where momentum fades: neither the green nor the red condition holds |
| ATR | Average True Range (Wilder, 14 periods). The typical size of one candle's move, used to place the stop |
| Backtest | Replaying the rule on past candles, with fills at the next candle's open and costs on both sides |
| Base token | The token being priced in a pool. For the SOL / USDC pool, SOL is the base token |
| Board | The live signal page for one token: chart, verdict, cost check, explanation, swaps, receipts |
| BUY | Two green candles followed by an amber one, in a market that is not flat, after passing the cost check |
| Buy-and-hold | Buying at the first coloured candle of the window and holding to the last one. The benchmark for the rule |
| Candle | Open, high, low and close prices over 15 minutes, plus volume in USD |
| CoinGecko on-chain data | CoinGecko API endpoints that read pools and trades directly from decentralised exchanges |
| Cost gate | The check that turns a BUY into SKIP when past moves on the pool were not bigger than the round-trip cost |
| Cost per side | The share of a trade's value lost when entering or exiting: price impact, slippage and fees |
| CSV | Comma-separated values. The journal export format, readable by any spreadsheet |
| DCA | Dollar-cost averaging: buying in equal slices at fixed intervals |
| Devnet | Solana's public test network. Its SOL has no monetary value |
| Drawdown | The largest fall of the equity curve from a previous peak, in percent |
| EMA | Exponential moving average. Ambertick uses 9 and 21 periods on closing prices |
| Equity curve | The value of 1 unit of money traded by the rule, candle by candle |
| Explorer | Solana Explorer, a public website that shows transactions, including receipts on devnet |
| Fill | The price at which a backtest trade enters or exits |
| Gross return | A trade's return before costs |
| Green candle | Fast EMA above slow EMA, MACD histogram positive and not falling |
| High-water mark | The highest equity reached so far. The fee applies only to profit above it |
| HOLD | No action: either the market is flat or no pattern is present |
| Jupiter | A Solana swap aggregator. Ambertick uses its quote and swap-build endpoints |
| Lamport | The smallest unit of SOL: one billionth of a SOL |
| Live mode | A bot setting where each swap is built for your wallet and sent only after you approve it |
| localStorage | Browser storage that keeps data on one device and one browser |
| MACD histogram | MACD line (EMA 12 minus EMA 26) minus its signal line (EMA 9 of the MACD line) |
| Mainnet | Solana's main network, where tokens have real value |
| Memo | A transaction that writes a short text on chain through the SPL Memo program |
| Mint | The address that defines a token on Solana |
| Net return | A trade's return after costs on both sides |
| OHLCV | Open, high, low, close, volume |
| Paper mode | A bot setting where trades are only recorded, never sent |
| Pattern | The colours of the last three closed candles, for example green, green, amber |
| Pool | A liquidity pool on a decentralised exchange, holding two tokens |
| Price impact | How much a trade moves the pool's price against the trader |
| Quote | Jupiter's answer to "how much of token B do I get for this much token A", with route and price impact |
| Receipt | A devnet memo that records a signal; see [Devnet receipts](#devnet-receipts-format-and-how-to-verify-one) |
| Red candle | Fast EMA below slow EMA, MACD histogram negative and not rising |
| Round trip | Entering and exiting: two swaps, so twice the cost per side |
| RPC node | A server that answers Solana requests, such as reading accounts or simulating transactions |
| SELL | Two red candles followed by an amber one, in a market that is not flat |
| Shadow trade | A trade the gate skipped, still tracked so the gate keeps learning from what it would have done |
| Signer | The devnet key the server uses to sign receipts. Its address is public |
| Simulation | Running a transaction on an RPC node without sending it, to see the result |
| SKIP | A BUY pattern that the cost gate blocked |
| Slippage | The difference between the quoted price and the price you get |
| SPL Memo program | The Solana program `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` that records memo text |
| Stop | The price at which a losing position is closed: entry minus 2 ATR |
| Take-profit | An optional price at which a winning position is closed |
| Three-candle rule | Ambertick's default strategy: BUY on green, green, amber and SELL on red, red, amber |
| Trend strategy | Buys the first green candle after a non-green one while the fast EMA is above the slow one, and sells on the first red candle |
| Wallet Standard | The shared interface that lets a website find and talk to installed Solana wallets |
| WAIT | Not enough candles yet to colour the pattern |
| Walk-forward | A test that, at each decision, uses only data from before that decision |
| Win rate | The share of trades with a positive net return |

## Changelog

Dates are UTC.

### 13 December 2026

- The site now opens in the visitor's language from the country of the connection: new `GET /api/locale` reads Vercel's `x-vercel-ip-country` header, and `lib/geo.ts` maps 180 countries to their languages. A browser language wins where it is spoken. Manual picks and `?lang=` links are saved; detected languages are not.
- Six new tests for the starting language. `npm test` now runs 16 tests.
- New `scripts/ledger.mjs` and `data/ledger.json`: every trade behind the 31-day test, the gate's decision for each, a candle-by-candle day of SOL, and sensitivity runs for cost, ADX threshold, stop distance and strategy.
- Colour contrast fixed in four places after a WCAG check: light amber, light green and dark red. Every text pair now meets AA (4.5:1) in both themes.
- An unused animation was removed; 17 remain.
- The plain-English explanation now asks Groq's reasoning model for low reasoning effort with room for 1,024 completion tokens, and falls back to the engine's sentence when an answer is cut short.
- Swap simulation now tells a wallet with no SOL that it cannot pay the network fee.
- The launcher no longer passes arguments to a shell on Windows, which removes a Node 24 deprecation warning.
- CoinGecko and Jupiter attribution added to the dashboard menu, so it shows on every dashboard page, not only on the website footer.
- One unused constant removed from `scripts/proof.mjs`; lint is clean.
- README rewritten in English and Bahasa Indonesia.

### 12 December 2026

- Production deployment on Vercel at https://ambertick.vercel.app.
- The dashboard: Overview, My bots, New bot, Bot detail, Live signals, Backtest, Trades and journal, Devnet receipts, Connections, Risk controls, Fees and Settings.
- Three strategies in the bot builder: the three-candle rule, trend and DCA, each with the cost gate on or off.
- Connect window built on the Wallet Standard, with each wallet's own logo and an animated connect sequence.
- Light and dark themes, and a 241-language menu.
- The launcher (`npm run launcher`) and the paper loop (`npm run bot`).
- A SOL SKIP receipt sealed for the 14:45 UTC candle: slot 532301814, block time 15:03:54 UTC.
- The demo video: 147.7 seconds, 1920 × 1080, English voice-over, music and 55 captions.

### 11 December 2026

- Data path proven end to end: CoinGecko on-chain 15-minute candles, a Jupiter quote, an unsigned swap built for a wallet, and a mainnet simulation, with no funds moved.
- The engine: candle colours from EMA 9 and 21 and the MACD histogram, the ADX flat filter, the ATR stop, the three-candle signal and the cost gate.
- The 31-day test for ten tokens with 0.2% cost per side, saved in `data/proof.json` at 12:45 UTC.
- The first receipts on devnet, one per token for the 17:15 UTC candle. The SOL receipt is in slot 531979941, block time 17:36:03 UTC.

## Credits and data sources

| What | Source | Notes |
|---|---|---|
| Pools and 15-minute candles | [CoinGecko API](https://www.coingecko.com/en/api), on-chain endpoints | Every screen that shows the data carries "On-chain data provided by GeckoTerminal" linking to https://www.geckoterminal.com and "Powered by Coingecko API" linking to https://www.coingecko.com/en/api/: website footer, dashboard menu, landing proof table, and every deck slide |
| Swap quotes, routes and transactions | [Jupiter](https://jup.ag), `lite-api.jup.ag/swap/v1` | Quotes price each signal; swaps are built for your wallet |
| Transaction simulation | Solana mainnet RPC | `https://api.mainnet-beta.solana.com` unless `SOLANA_MAINNET_RPC` is set |
| Receipts | Solana devnet and the SPL Memo program | `https://api.devnet.solana.com` unless `SOLANA_DEVNET_RPC` is set |
| Plain-English sentences | [Groq](https://groq.com), model `openai/gpt-oss-20b` | Optional; the engine's own sentence is the fallback |
| Translations | Google's website translator | Machine translation of the English original |
| Framework | Next.js 16.5, React 19.3, Tailwind CSS 4.3 | App Router, Node.js functions on Vercel |
| Solana client | `@solana/web3.js`, `@wallet-standard/app`, `@wallet-standard/base` | Wallet discovery, transactions, memo receipts |
| Typefaces | Bricolage Grotesque and Manrope | SIL Open Font License, self-hosted by `next/font` |
| Demo video voice | Microsoft Edge neural text-to-speech, voice "Andrew Multilingual" (en-US) | |
| Demo video music | "Motivational Day", Pixabay track 112790 | Pixabay Content License |
| Demo video rendering | Playwright (Chromium) for frames, FFmpeg for H.264, AAC and loudness | |
| Wallet logos | The wallets' own published icons | Trademarks of their owners, shown only to identify each wallet |

## Disclaimer

Ambertick is a minimum viable product. It is not financial advice, an offer, or a recommendation to buy or sell any token. Signals are produced by a fixed rule from past prices; past results, including every backtest in this document, do not predict future results, and the rule lost money in the test window shown here. Crypto tokens can lose most or all of their value quickly. Paper mode is the default. If you approve a swap in your own wallet, you alone are responsible for it. Devnet receipts have no monetary value. CoinGecko, Jupiter, Groq, Google, Vercel and the Solana networks are third-party services with their own terms, and their availability is outside this project's control.

## Appendix A: Every trade of the 31-day test

This appendix lists every trade behind the proof table in [The 31-day test](#the-31-day-test), so any row of that table can be checked by hand against a chart.

The list comes from `npm run ledger` (`scripts/ledger.mjs`), which rebuilds each token's candle window from CoinGecko (same pool, same 3,000 closed 15-minute candles ending 11 December 2026 12:45 UTC), runs the same backtest with 0.2% cost per side, and writes `data/ledger.json`. For all ten tokens the rebuilt candle count, trade count, net result, buy-and-hold and drawdown equal the proof table and `GET /api/backtest`. Last run on 19 December 2026.

How to read the columns:

- **Entry** and **Exit** are the UTC opening times of the candles whose open price filled the trade. The rule decides on a closed candle and fills at the next candle's open.

- **Held** is the number of 15-minute candles between entry and exit.

- **Gross** is the price change from entry to exit. **Net** subtracts the cost on both sides: (1 − cost) × (1 + gross) × (1 − cost) − 1.

- **Exit** says what closed the trade: `signal` for a red, red, amber pattern, `stop` for the 2 ATR stop.

- **Gate** is the walk-forward cost check at the moment of entry. `taken` means at least 3 earlier trades had closed and their average gross move was bigger than the round-trip cost of 0.4%. `skipped` means the gate sat out; the numbers in brackets are the earlier trades it could see and their average gross move.

| Token | Pool | Pool address | Window, UTC | Candles | Trades | Taken by the gate | Rule net | Check |
|---|---|---|---|---|---|---|---|---|
| SOL | SOL / USDC, Orca | `Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE` | 2026-11-10 06:45 to 2026-12-11 12:30 | 3000 | 24 | 0 | -17.4% | all five figures match |
| JUP | JUP / SOL, Meteora | `C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg` | 2026-10-24 09:00 to 2026-12-11 12:30 | 3000 | 27 | 0 | -9.5% | all five figures match |
| BONK | Bonk / SOL, Orca | `5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9` | 2026-11-10 06:45 to 2026-12-11 12:30 | 3000 | 24 | 0 | -16.5% | all five figures match |
| WIF | $WIF / SOL, Raydium | `EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx` | 2026-11-06 20:30 to 2026-12-11 12:30 | 3000 | 19 | 5 | -3.9% | all five figures match |
| JTO | JTO / JitoSOL, Orca | `G2FiE1yn9N9ZJx5e1E2LxxMnHvb1H3hCuHLPfKJ98smA` | 2026-11-06 15:00 to 2026-12-11 12:30 | 3000 | 33 | 0 | -40.9% | all five figures match |
| RAY | RAY / USDC, Raydium | `6UmmUiYoBjSrhakAobJw8BvkmJtDVxaeBtbt7rxWo1mg` | 2026-11-08 23:15 to 2026-12-11 12:30 | 3000 | 29 | 0 | -12.8% | all five figures match |
| PYTH | PYTH / SOL 0.25%, Raydium CLMM | `9n3dSLrERZQp95dHXywft7xV8D8xnGFLaUHtEhQVaXaC` | 2026-11-08 00:15 to 2026-12-11 12:30 | 3000 | 24 | 5 | -12.9% | all five figures match |
| ORCA | ORCA / SOL, Orca | `Hxw77h9fEx598afiiZunwHaX3vYu9UskDk9EpPNZp1mG` | 2026-11-10 00:45 to 2026-12-11 12:30 | 3000 | 29 | 0 | -28.0% | all five figures match |
| POPCAT | POPCAT / SOL, Raydium | `FRhB8L7Y9Qq41qZXYLtC2nw8An1RJfLLxRF2x9RwLLMo` | 2026-11-08 22:45 to 2026-12-11 12:30 | 3000 | 30 | 0 | -19.2% | all five figures match |
| RENDER | RENDER / SOL 0.25%, Raydium CLMM | `FZ8MJvdTPbp8juhtFCCzb7LsKunhexgzShGQ59SUJkNL` | 2026-11-08 09:00 to 2026-12-11 12:30 | 3000 | 25 | 0 | -24.9% | all five figures match |

### SOL: SOL / USDC on Orca

Pool `Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE`. Window 2026-11-10 06:45 to 2026-12-11 12:30 UTC, 3000 candles. 24 trades, win rate 21%, average gross -0.37%, rule net -17.4%, buy-and-hold -31.6% in the proof table, largest drawdown 19.2%.

| # | Entry, UTC | Exit, UTC | Held | Entry price | Exit price | Gross | Net | Exit | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-11 00:30 | 2026-11-11 23:45 | 93 | 83.2704 | 82.9073 | -0.44% | -0.83% | `signal` | skipped (0 earlier, avg +0.00%) |
| 2 | 2026-11-13 10:45 | 2026-11-13 15:30 | 19 | 80.3304 | 79.1061 | -1.52% | -1.92% | `stop` | skipped (1 earlier, avg -0.44%) |
| 3 | 2026-11-15 03:45 | 2026-11-15 07:15 | 14 | 71.6210 | 69.7530 | -2.61% | -3.00% | `stop` | skipped (2 earlier, avg -0.98%) |
| 4 | 2026-11-15 10:00 | 2026-11-15 15:45 | 23 | 71.7823 | 71.0359 | -1.04% | -1.44% | `signal` | skipped (3 earlier, avg -1.52%) |
| 5 | 2026-11-16 15:15 | 2026-11-17 17:15 | 104 | 70.3681 | 72.4315 | +2.93% | +2.52% | `signal` | skipped (4 earlier, avg -1.40%) |
| 6 | 2026-11-17 21:00 | 2026-11-18 17:00 | 80 | 72.8985 | 72.6041 | -0.40% | -0.80% | `signal` | skipped (5 earlier, avg -0.54%) |
| 7 | 2026-11-19 05:15 | 2026-11-19 16:00 | 43 | 74.5081 | 73.3268 | -1.59% | -1.98% | `stop` | skipped (6 earlier, avg -0.51%) |
| 8 | 2026-11-21 08:00 | 2026-11-21 23:15 | 61 | 67.4426 | 70.0734 | +3.90% | +3.49% | `signal` | skipped (7 earlier, avg -0.67%) |
| 9 | 2026-11-22 10:30 | 2026-11-22 20:15 | 39 | 70.5192 | 70.1014 | -0.59% | -0.99% | `signal` | skipped (8 earlier, avg -0.10%) |
| 10 | 2026-11-23 04:15 | 2026-11-24 03:00 | 91 | 71.2306 | 70.2054 | -1.44% | -1.83% | `stop` | skipped (9 earlier, avg -0.15%) |
| 11 | 2026-11-25 18:30 | 2026-11-26 07:15 | 51 | 69.5484 | 70.6658 | +1.61% | +1.20% | `signal` | skipped (10 earlier, avg -0.28%) |
| 12 | 2026-11-27 03:00 | 2026-11-27 14:30 | 46 | 72.4594 | 71.4006 | -1.46% | -1.85% | `stop` | skipped (11 earlier, avg -0.11%) |
| 13 | 2026-11-28 02:15 | 2026-11-28 02:30 | 1 | 72.0384 | 71.0659 | -1.35% | -1.74% | `stop` | skipped (12 earlier, avg -0.22%) |
| 14 | 2026-11-29 00:00 | 2026-11-29 01:45 | 7 | 70.5821 | 70.3643 | -0.31% | -0.71% | `signal` | skipped (13 earlier, avg -0.31%) |
| 15 | 2026-11-29 14:15 | 2026-11-29 21:30 | 29 | 71.6043 | 70.5104 | -1.53% | -1.92% | `stop` | skipped (14 earlier, avg -0.31%) |
| 16 | 2026-11-30 03:30 | 2026-11-30 12:00 | 34 | 71.9057 | 70.7910 | -1.55% | -1.94% | `stop` | skipped (15 earlier, avg -0.39%) |
| 17 | 2026-11-30 23:00 | 2026-12-02 23:00 | 192 | 71.8342 | 71.4487 | -0.54% | -0.93% | `signal` | skipped (16 earlier, avg -0.46%) |
| 18 | 2026-12-03 16:30 | 2026-12-03 18:15 | 7 | 68.5637 | 66.6683 | -2.76% | -3.15% | `stop` | skipped (17 earlier, avg -0.47%) |
| 19 | 2026-12-03 22:45 | 2026-12-04 02:15 | 14 | 70.3974 | 68.4995 | -2.70% | -3.08% | `stop` | skipped (18 earlier, avg -0.59%) |
| 20 | 2026-12-05 18:15 | 2026-12-06 23:15 | 116 | 56.8197 | 60.9059 | +7.19% | +6.76% | `signal` | skipped (19 earlier, avg -0.70%) |
| 21 | 2026-12-07 05:45 | 2026-12-07 14:15 | 34 | 61.6691 | 60.9573 | -1.15% | -1.55% | `signal` | skipped (20 earlier, avg -0.31%) |
| 22 | 2026-12-08 19:00 | 2026-12-08 21:00 | 8 | 60.8888 | 59.8269 | -1.74% | -2.14% | `stop` | skipped (21 earlier, avg -0.35%) |
| 23 | 2026-12-09 12:00 | 2026-12-09 20:00 | 32 | 60.6856 | 61.7737 | +1.79% | +1.39% | `signal` | skipped (22 earlier, avg -0.41%) |
| 24 | 2026-12-10 14:45 | 2026-12-10 15:00 | 1 | 60.1925 | 59.2663 | -1.54% | -1.93% | `stop` | skipped (23 earlier, avg -0.32%) |

### JUP: JUP / SOL on Meteora

Pool `C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg`. Window 2026-10-24 09:00 to 2026-12-11 12:30 UTC, 3000 candles. 27 trades, win rate 22%, average gross +0.12%, rule net -9.5%, buy-and-hold -33.6% in the proof table, largest drawdown 21.2%.

| # | Entry, UTC | Exit, UTC | Held | Entry price | Exit price | Gross | Net | Exit | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-10-26 16:00 | 2026-10-26 16:30 | 2 | 0.28196 | 0.27749 | -1.59% | -1.98% | `stop` | skipped (0 earlier, avg +0.00%) |
| 2 | 2026-10-27 15:00 | 2026-10-29 02:00 | 140 | 0.27725 | 0.2715 | -2.07% | -2.47% | `stop` | skipped (1 earlier, avg -1.59%) |
| 3 | 2026-10-29 16:30 | 2026-10-29 17:30 | 4 | 0.28198 | 0.27595 | -2.14% | -2.53% | `stop` | skipped (2 earlier, avg -1.83%) |
| 4 | 2026-10-30 07:00 | 2026-11-02 15:45 | 323 | 0.25487 | 0.2477 | -2.81% | -3.20% | `stop` | skipped (3 earlier, avg -1.93%) |
| 5 | 2026-11-04 00:15 | 2026-11-04 00:30 | 1 | 0.24887 | 0.24495 | -1.58% | -1.97% | `stop` | skipped (4 earlier, avg -2.15%) |
| 6 | 2026-11-04 09:00 | 2026-11-04 12:00 | 12 | 0.25465 | 0.25042 | -1.66% | -2.05% | `stop` | skipped (5 earlier, avg -2.04%) |
| 7 | 2026-11-04 16:15 | 2026-11-05 14:30 | 89 | 0.25939 | 0.25353 | -2.26% | -2.65% | `stop` | skipped (6 earlier, avg -1.98%) |
| 8 | 2026-11-06 07:15 | 2026-11-06 20:45 | 54 | 0.2483 | 0.24319 | -2.06% | -2.45% | `stop` | skipped (7 earlier, avg -2.02%) |
| 9 | 2026-11-09 15:00 | 2026-11-11 21:30 | 218 | 0.2418 | 0.26109 | +7.98% | +7.55% | `signal` | skipped (8 earlier, avg -2.02%) |
| 10 | 2026-11-12 12:30 | 2026-11-12 13:00 | 2 | 0.25771 | 0.2526 | -1.98% | -2.37% | `stop` | skipped (9 earlier, avg -0.91%) |
| 11 | 2026-11-12 15:15 | 2026-11-13 03:45 | 50 | 0.25748 | 0.26055 | +1.19% | +0.79% | `signal` | skipped (10 earlier, avg -1.02%) |
| 12 | 2026-11-15 03:00 | 2026-11-15 18:30 | 62 | 0.26085 | 0.26015 | -0.27% | -0.67% | `signal` | skipped (11 earlier, avg -0.82%) |
| 13 | 2026-11-17 05:15 | 2026-11-18 16:30 | 141 | 0.24768 | 0.24225 | -2.19% | -2.58% | `stop` | skipped (12 earlier, avg -0.77%) |
| 14 | 2026-11-19 00:30 | 2026-11-19 16:30 | 64 | 0.26254 | 0.25991 | -1.00% | -1.40% | `signal` | skipped (13 earlier, avg -0.88%) |
| 15 | 2026-11-20 14:45 | 2026-11-20 15:15 | 2 | 0.22914 | 0.22392 | -2.27% | -2.66% | `stop` | skipped (14 earlier, avg -0.89%) |
| 16 | 2026-11-21 14:30 | 2026-11-21 15:15 | 3 | 0.21984 | 0.21532 | -2.06% | -2.45% | `stop` | skipped (15 earlier, avg -0.98%) |
| 17 | 2026-11-22 11:15 | 2026-11-23 19:45 | 130 | 0.22239 | 0.23977 | +7.81% | +7.38% | `signal` | skipped (16 earlier, avg -1.05%) |
| 18 | 2026-11-25 19:00 | 2026-11-27 16:45 | 183 | 0.22414 | 0.24537 | +9.47% | +9.03% | `signal` | skipped (17 earlier, avg -0.53%) |
| 19 | 2026-11-27 23:45 | 2026-11-28 05:15 | 22 | 0.24766 | 0.24352 | -1.67% | -2.07% | `stop` | skipped (18 earlier, avg +0.03%) |
| 20 | 2026-11-29 02:15 | 2026-11-29 03:30 | 5 | 0.23865 | 0.23573 | -1.22% | -1.62% | `stop` | skipped (19 earlier, avg -0.06%) |
| 21 | 2026-11-29 14:15 | 2026-11-30 13:45 | 94 | 0.24207 | 0.2376 | -1.85% | -2.24% | `stop` | skipped (20 earlier, avg -0.12%) |
| 22 | 2026-11-30 18:45 | 2026-12-01 22:30 | 111 | 0.24448 | 0.23961 | -1.99% | -2.38% | `stop` | skipped (21 earlier, avg -0.20%) |
| 23 | 2026-12-03 15:15 | 2026-12-04 08:45 | 70 | 0.22359 | 0.23151 | +3.54% | +3.13% | `signal` | skipped (22 earlier, avg -0.28%) |
| 24 | 2026-12-05 18:15 | 2026-12-05 19:45 | 6 | 0.18813 | 0.18179 | -3.37% | -3.75% | `stop` | skipped (23 earlier, avg -0.12%) |
| 25 | 2026-12-05 21:00 | 2026-12-07 01:45 | 115 | 0.18666 | 0.21043 | +12.73% | +12.28% | `signal` | skipped (24 earlier, avg -0.25%) |
| 26 | 2026-12-07 05:45 | 2026-12-07 13:00 | 29 | 0.21357 | 0.20953 | -1.89% | -2.29% | `stop` | skipped (25 earlier, avg +0.27%) |
| 27 | 2026-12-09 14:15 | 2026-12-09 17:15 | 12 | 0.20512 | 0.20169 | -1.67% | -2.07% | `stop` | skipped (26 earlier, avg +0.18%) |

### BONK: Bonk / SOL on Orca

Pool `5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9`. Window 2026-11-10 06:45 to 2026-12-11 12:30 UTC, 3000 candles. 24 trades, win rate 25%, average gross -0.30%, rule net -16.5%, buy-and-hold -33.6% in the proof table, largest drawdown 22.3%.

| # | Entry, UTC | Exit, UTC | Held | Entry price | Exit price | Gross | Net | Exit | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-10 22:45 | 2026-11-11 20:00 | 85 | 0.0000028238 | 0.0000028085 | -0.54% | -0.94% | `signal` | skipped (0 earlier, avg +0.00%) |
| 2 | 2026-11-12 19:45 | 2026-11-13 03:15 | 30 | 0.0000026726 | 0.0000026244 | -1.80% | -2.20% | `stop` | skipped (1 earlier, avg -0.54%) |
| 3 | 2026-11-13 07:45 | 2026-11-14 02:15 | 74 | 0.0000026838 | 0.0000026273 | -2.10% | -2.49% | `stop` | skipped (2 earlier, avg -1.17%) |
| 4 | 2026-11-15 03:30 | 2026-11-15 15:15 | 47 | 0.0000023485 | 0.0000023713 | +0.97% | +0.57% | `signal` | skipped (3 earlier, avg -1.48%) |
| 5 | 2026-11-15 21:15 | 2026-11-16 00:15 | 12 | 0.0000023797 | 0.0000023416 | -1.60% | -1.99% | `stop` | skipped (4 earlier, avg -0.87%) |
| 6 | 2026-11-16 15:15 | 2026-11-17 11:15 | 80 | 0.0000023042 | 0.0000023519 | +2.07% | +1.66% | `signal` | skipped (5 earlier, avg -1.02%) |
| 7 | 2026-11-17 12:45 | 2026-11-17 15:30 | 11 | 0.0000023879 | 0.0000023482 | -1.66% | -2.05% | `stop` | skipped (6 earlier, avg -0.50%) |
| 8 | 2026-11-17 22:00 | 2026-11-18 15:30 | 70 | 0.0000023668 | 0.0000023239 | -1.82% | -2.21% | `stop` | skipped (7 earlier, avg -0.67%) |
| 9 | 2026-11-19 13:00 | 2026-11-19 15:15 | 9 | 0.000002384 | 0.000002346 | -1.59% | -1.99% | `stop` | skipped (8 earlier, avg -0.81%) |
| 10 | 2026-11-20 23:00 | 2026-11-21 03:00 | 16 | 0.0000021058 | 0.0000020561 | -2.36% | -2.75% | `stop` | skipped (9 earlier, avg -0.90%) |
| 11 | 2026-11-21 14:15 | 2026-11-22 05:15 | 60 | 0.0000020447 | 0.0000020013 | -2.12% | -2.52% | `stop` | skipped (10 earlier, avg -1.04%) |
| 12 | 2026-11-22 10:30 | 2026-11-22 18:30 | 32 | 0.0000020933 | 0.0000020556 | -1.80% | -2.19% | `stop` | skipped (11 earlier, avg -1.14%) |
| 13 | 2026-11-23 04:15 | 2026-11-23 23:15 | 76 | 0.0000020836 | 0.0000021595 | +3.64% | +3.23% | `signal` | skipped (12 earlier, avg -1.20%) |
| 14 | 2026-11-25 06:45 | 2026-11-25 07:30 | 3 | 0.0000020966 | 0.0000020628 | -1.61% | -2.00% | `stop` | skipped (13 earlier, avg -0.82%) |
| 15 | 2026-11-25 18:15 | 2026-11-26 13:30 | 77 | 0.0000021001 | 0.0000021873 | +4.15% | +3.74% | `signal` | skipped (14 earlier, avg -0.88%) |
| 16 | 2026-11-29 00:15 | 2026-11-29 05:30 | 21 | 0.0000020745 | 0.0000020492 | -1.22% | -1.62% | `stop` | skipped (15 earlier, avg -0.54%) |
| 17 | 2026-11-29 14:15 | 2026-11-29 21:30 | 29 | 0.0000020738 | 0.0000020418 | -1.54% | -1.94% | `stop` | skipped (16 earlier, avg -0.59%) |
| 18 | 2026-11-30 03:30 | 2026-12-01 23:15 | 175 | 0.0000020778 | 0.0000021297 | +2.50% | +2.09% | `signal` | skipped (17 earlier, avg -0.64%) |
| 19 | 2026-12-02 05:00 | 2026-12-02 23:15 | 73 | 0.0000021498 | 0.000002109 | -1.90% | -2.29% | `stop` | skipped (18 earlier, avg -0.47%) |
| 20 | 2026-12-03 15:00 | 2026-12-03 18:00 | 12 | 0.0000020797 | 0.0000020141 | -3.15% | -3.54% | `stop` | skipped (19 earlier, avg -0.54%) |
| 21 | 2026-12-03 22:15 | 2026-12-04 05:00 | 27 | 0.0000020693 | 0.0000020112 | -2.81% | -3.20% | `stop` | skipped (20 earlier, avg -0.67%) |
| 22 | 2026-12-05 18:15 | 2026-12-07 12:45 | 170 | 0.00000173 | 0.0000019451 | +12.43% | +11.98% | `signal` | skipped (21 earlier, avg -0.78%) |
| 23 | 2026-12-09 15:15 | 2026-12-09 17:30 | 9 | 0.0000019509 | 0.0000019175 | -1.71% | -2.10% | `stop` | skipped (22 earlier, avg -0.18%) |
| 24 | 2026-12-11 01:45 | 2026-12-11 03:00 | 5 | 0.0000018733 | 0.0000018443 | -1.55% | -1.94% | `stop` | skipped (23 earlier, avg -0.24%) |

### WIF: $WIF / SOL on Raydium

Pool `EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx`. Window 2026-11-06 20:30 to 2026-12-11 12:30 UTC, 3000 candles. 19 trades, win rate 26%, average gross +0.25%, rule net -3.9%, buy-and-hold -28.7% in the proof table, largest drawdown 13.7%.

| # | Entry, UTC | Exit, UTC | Held | Entry price | Exit price | Gross | Net | Exit | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 10:45 | 2026-11-10 16:30 | 119 | 0.15593 | 0.15367 | -1.45% | -1.84% | `stop` | skipped (0 earlier, avg +0.00%) |
| 2 | 2026-11-12 21:45 | 2026-11-13 02:15 | 18 | 0.1527 | 0.15085 | -1.22% | -1.61% | `stop` | skipped (1 earlier, avg -1.45%) |
| 3 | 2026-11-13 08:00 | 2026-11-13 15:30 | 30 | 0.15063 | 0.14849 | -1.42% | -1.81% | `stop` | skipped (2 earlier, avg -1.33%) |
| 4 | 2026-11-15 03:45 | 2026-11-17 17:30 | 247 | 0.13116 | 0.13296 | +1.37% | +0.97% | `signal` | skipped (3 earlier, avg -1.36%) |
| 5 | 2026-11-17 21:30 | 2026-11-18 16:00 | 74 | 0.1341 | 0.13214 | -1.47% | -1.86% | `stop` | skipped (4 earlier, avg -0.68%) |
| 6 | 2026-11-20 23:45 | 2026-11-21 01:30 | 7 | 0.12238 | 0.12018 | -1.80% | -2.20% | `stop` | skipped (5 earlier, avg -0.84%) |
| 7 | 2026-11-21 14:45 | 2026-11-21 16:15 | 6 | 0.12043 | 0.11827 | -1.79% | -2.18% | `stop` | skipped (6 earlier, avg -1.00%) |
| 8 | 2026-11-22 09:30 | 2026-11-23 20:30 | 140 | 0.11791 | 0.12564 | +6.56% | +6.14% | `signal` | skipped (7 earlier, avg -1.11%) |
| 9 | 2026-11-25 18:15 | 2026-11-27 00:00 | 119 | 0.12149 | 0.13594 | +11.90% | +11.45% | `signal` | skipped (8 earlier, avg -0.15%) |
| 10 | 2026-11-27 03:45 | 2026-11-27 15:00 | 45 | 0.13766 | 0.13492 | -1.99% | -2.38% | `stop` | taken |
| 11 | 2026-11-29 15:00 | 2026-11-29 22:45 | 31 | 0.1368 | 0.13526 | -1.13% | -1.52% | `signal` | taken |
| 12 | 2026-11-30 23:15 | 2026-12-01 07:30 | 33 | 0.1398 | 0.13956 | -0.17% | -0.57% | `signal` | taken |
| 13 | 2026-12-01 19:15 | 2026-12-01 22:00 | 11 | 0.13989 | 0.13783 | -1.47% | -1.86% | `stop` | taken |
| 14 | 2026-12-02 13:00 | 2026-12-02 23:15 | 41 | 0.13878 | 0.13713 | -1.19% | -1.58% | `stop` | taken |
| 15 | 2026-12-03 15:00 | 2026-12-03 18:00 | 12 | 0.13643 | 0.13238 | -2.97% | -3.35% | `stop` | skipped (14 earlier, avg +0.34%) |
| 16 | 2026-12-03 22:00 | 2026-12-04 22:15 | 97 | 0.13544 | 0.13159 | -2.84% | -3.22% | `stop` | skipped (15 earlier, avg +0.12%) |
| 17 | 2026-12-05 18:15 | 2026-12-06 05:15 | 44 | 0.11464 | 0.11982 | +4.52% | +4.11% | `signal` | skipped (16 earlier, avg -0.07%) |
| 18 | 2026-12-06 07:45 | 2026-12-07 18:00 | 137 | 0.12129 | 0.12367 | +1.96% | +1.55% | `signal` | skipped (17 earlier, avg +0.20%) |
| 19 | 2026-12-10 05:30 | 2026-12-10 11:15 | 23 | 0.11809 | 0.11739 | -0.60% | -0.99% | `signal` | skipped (18 earlier, avg +0.30%) |

### JTO: JTO / JitoSOL on Orca

Pool `G2FiE1yn9N9ZJx5e1E2LxxMnHvb1H3hCuHLPfKJ98smA`. Window 2026-11-06 15:00 to 2026-12-11 12:30 UTC, 3000 candles. 33 trades, win rate 15%, average gross -1.18%, rule net -40.9%, buy-and-hold -56.4% in the proof table, largest drawdown 41.4%.

| # | Entry, UTC | Exit, UTC | Held | Entry price | Exit price | Gross | Net | Exit | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 13:15 | 2026-11-10 03:30 | 57 | 0.3307 | 0.33472 | +1.22% | +0.81% | `signal` | skipped (0 earlier, avg +0.00%) |
| 2 | 2026-11-10 05:45 | 2026-11-10 13:30 | 31 | 0.338 | 0.33518 | -0.83% | -1.23% | `stop` | skipped (1 earlier, avg +1.22%) |
| 3 | 2026-11-12 19:15 | 2026-11-13 03:15 | 32 | 0.31688 | 0.31195 | -1.56% | -1.95% | `stop` | skipped (2 earlier, avg +0.19%) |
| 4 | 2026-11-13 08:15 | 2026-11-13 09:30 | 5 | 0.31962 | 0.31471 | -1.53% | -1.93% | `stop` | skipped (3 earlier, avg -0.39%) |
| 5 | 2026-11-15 03:30 | 2026-11-15 08:00 | 18 | 0.27305 | 0.26693 | -2.24% | -2.63% | `stop` | skipped (4 earlier, avg -0.68%) |
| 6 | 2026-11-16 15:15 | 2026-11-17 01:00 | 39 | 0.26573 | 0.26127 | -1.68% | -2.07% | `stop` | skipped (5 earlier, avg -0.99%) |
| 7 | 2026-11-17 22:15 | 2026-11-18 21:00 | 91 | 0.25799 | 0.25424 | -1.45% | -1.85% | `stop` | skipped (6 earlier, avg -1.10%) |
| 8 | 2026-11-19 07:00 | 2026-11-19 07:45 | 3 | 0.25932 | 0.25642 | -1.12% | -1.51% | `stop` | skipped (7 earlier, avg -1.15%) |
| 9 | 2026-11-20 01:15 | 2026-11-20 01:45 | 2 | 0.2493 | 0.24567 | -1.46% | -1.85% | `stop` | skipped (8 earlier, avg -1.15%) |
| 10 | 2026-11-21 14:45 | 2026-11-21 16:30 | 7 | 0.22535 | 0.22197 | -1.50% | -1.89% | `stop` | skipped (9 earlier, avg -1.18%) |
| 11 | 2026-11-22 09:00 | 2026-11-22 18:00 | 36 | 0.22856 | 0.23412 | +2.43% | +2.02% | `signal` | skipped (10 earlier, avg -1.22%) |
| 12 | 2026-11-23 06:30 | 2026-11-23 23:00 | 66 | 0.23748 | 0.23544 | -0.86% | -1.26% | `signal` | skipped (11 earlier, avg -0.88%) |
| 13 | 2026-11-25 18:45 | 2026-11-27 02:15 | 126 | 0.22543 | 0.23215 | +2.98% | +2.57% | `signal` | skipped (12 earlier, avg -0.88%) |
| 14 | 2026-11-27 03:30 | 2026-11-27 14:30 | 44 | 0.2361 | 0.23299 | -1.32% | -1.71% | `stop` | skipped (13 earlier, avg -0.59%) |
| 15 | 2026-11-27 23:30 | 2026-11-28 03:30 | 16 | 0.239 | 0.23524 | -1.58% | -1.97% | `stop` | skipped (14 earlier, avg -0.64%) |
| 16 | 2026-11-29 14:00 | 2026-11-29 21:30 | 30 | 0.22374 | 0.21977 | -1.77% | -2.16% | `stop` | skipped (15 earlier, avg -0.70%) |
| 17 | 2026-11-30 01:45 | 2026-11-30 14:45 | 52 | 0.22488 | 0.22595 | +0.48% | +0.08% | `signal` | skipped (16 earlier, avg -0.77%) |
| 18 | 2026-11-30 23:45 | 2026-12-01 00:15 | 2 | 0.23777 | 0.23461 | -1.33% | -1.72% | `stop` | skipped (17 earlier, avg -0.69%) |
| 19 | 2026-12-01 03:30 | 2026-12-01 07:00 | 14 | 0.24104 | 0.23758 | -1.43% | -1.83% | `stop` | skipped (18 earlier, avg -0.73%) |
| 20 | 2026-12-01 19:45 | 2026-12-01 21:30 | 7 | 0.23909 | 0.23547 | -1.51% | -1.91% | `stop` | skipped (19 earlier, avg -0.77%) |
| 21 | 2026-12-02 18:15 | 2026-12-02 19:45 | 6 | 0.22972 | 0.23064 | +0.40% | +0.00% | `signal` | skipped (20 earlier, avg -0.80%) |
| 22 | 2026-12-02 21:00 | 2026-12-02 21:15 | 1 | 0.23283 | 0.22905 | -1.62% | -2.02% | `stop` | skipped (21 earlier, avg -0.75%) |
| 23 | 2026-12-02 22:45 | 2026-12-02 23:15 | 2 | 0.23328 | 0.22922 | -1.74% | -2.13% | `stop` | skipped (22 earlier, avg -0.79%) |
| 24 | 2026-12-03 15:00 | 2026-12-03 18:00 | 12 | 0.22115 | 0.21389 | -3.28% | -3.67% | `stop` | skipped (23 earlier, avg -0.83%) |
| 25 | 2026-12-03 23:00 | 2026-12-04 01:15 | 9 | 0.21537 | 0.2085 | -3.19% | -3.57% | `stop` | skipped (24 earlier, avg -0.93%) |
| 26 | 2026-12-05 09:15 | 2026-12-05 10:30 | 5 | 0.16209 | 0.15757 | -2.79% | -3.18% | `stop` | skipped (25 earlier, avg -1.02%) |
| 27 | 2026-12-05 18:15 | 2026-12-05 19:45 | 6 | 0.15597 | 0.15073 | -3.35% | -3.74% | `stop` | skipped (26 earlier, avg -1.09%) |
| 28 | 2026-12-06 13:30 | 2026-12-07 00:30 | 44 | 0.16301 | 0.15957 | -2.11% | -2.51% | `stop` | skipped (27 earlier, avg -1.17%) |
| 29 | 2026-12-08 03:15 | 2026-12-08 15:00 | 47 | 0.15962 | 0.15744 | -1.36% | -1.76% | `stop` | skipped (28 earlier, avg -1.21%) |
| 30 | 2026-12-09 08:30 | 2026-12-09 12:00 | 14 | 0.15329 | 0.15115 | -1.40% | -1.79% | `stop` | skipped (29 earlier, avg -1.21%) |
| 31 | 2026-12-09 14:00 | 2026-12-09 17:30 | 14 | 0.15378 | 0.15074 | -1.98% | -2.37% | `stop` | skipped (30 earlier, avg -1.22%) |
| 32 | 2026-12-10 05:45 | 2026-12-10 11:00 | 21 | 0.15589 | 0.15567 | -0.14% | -0.54% | `signal` | skipped (31 earlier, avg -1.24%) |
| 33 | 2026-12-10 13:00 | 2026-12-10 18:45 | 23 | 0.15974 | 0.15952 | -0.14% | -0.54% | `signal` | skipped (32 earlier, avg -1.21%) |

### RAY: RAY / USDC on Raydium

Pool `6UmmUiYoBjSrhakAobJw8BvkmJtDVxaeBtbt7rxWo1mg`. Window 2026-11-08 23:15 to 2026-12-11 12:30 UTC, 3000 candles. 29 trades, win rate 28%, average gross -0.01%, rule net -12.8%, buy-and-hold -31.4% in the proof table, largest drawdown 18.7%.

| # | Entry, UTC | Exit, UTC | Held | Entry price | Exit price | Gross | Net | Exit | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 10:00 | 2026-11-10 01:30 | 62 | 1.7113 | 1.7472 | +2.10% | +1.69% | `signal` | skipped (0 earlier, avg +0.00%) |
| 2 | 2026-11-11 03:30 | 2026-11-11 06:15 | 11 | 1.6450 | 1.6156 | -1.78% | -2.17% | `stop` | skipped (1 earlier, avg +2.10%) |
| 3 | 2026-11-11 17:00 | 2026-11-11 22:30 | 22 | 1.6494 | 1.6242 | -1.52% | -1.92% | `stop` | skipped (2 earlier, avg +0.16%) |
| 4 | 2026-11-12 20:15 | 2026-11-13 03:15 | 28 | 1.5896 | 1.5629 | -1.68% | -2.07% | `stop` | skipped (3 earlier, avg -0.40%) |
| 5 | 2026-11-15 03:30 | 2026-11-17 16:15 | 243 | 1.3934 | 1.4237 | +2.17% | +1.76% | `signal` | skipped (4 earlier, avg -0.72%) |
| 6 | 2026-11-17 23:00 | 2026-11-18 07:15 | 33 | 1.4429 | 1.4423 | -0.05% | -0.45% | `signal` | skipped (5 earlier, avg -0.14%) |
| 7 | 2026-11-19 01:15 | 2026-11-19 13:00 | 47 | 1.3966 | 1.4134 | +1.20% | +0.80% | `signal` | skipped (6 earlier, avg -0.13%) |
| 8 | 2026-11-20 01:45 | 2026-11-20 04:00 | 9 | 1.4102 | 1.3839 | -1.86% | -2.26% | `stop` | skipped (7 earlier, avg +0.06%) |
| 9 | 2026-11-20 08:15 | 2026-11-20 11:30 | 13 | 1.4022 | 1.3813 | -1.49% | -1.88% | `stop` | skipped (8 earlier, avg -0.18%) |
| 10 | 2026-11-21 07:45 | 2026-11-22 03:45 | 80 | 1.2630 | 1.3027 | +3.14% | +2.73% | `signal` | skipped (9 earlier, avg -0.32%) |
| 11 | 2026-11-22 11:15 | 2026-11-22 12:15 | 4 | 1.3213 | 1.3029 | -1.39% | -1.79% | `stop` | skipped (10 earlier, avg +0.02%) |
| 12 | 2026-11-22 18:00 | 2026-11-22 18:15 | 1 | 1.3241 | 1.3089 | -1.14% | -1.54% | `stop` | skipped (11 earlier, avg -0.11%) |
| 13 | 2026-11-23 10:00 | 2026-11-23 18:30 | 34 | 1.3185 | 1.3488 | +2.30% | +1.89% | `signal` | skipped (12 earlier, avg -0.19%) |
| 14 | 2026-11-25 18:15 | 2026-11-26 07:30 | 53 | 1.2678 | 1.3142 | +3.67% | +3.25% | `signal` | skipped (13 earlier, avg -0.00%) |
| 15 | 2026-11-27 02:45 | 2026-11-27 14:30 | 47 | 1.3419 | 1.3194 | -1.68% | -2.07% | `stop` | skipped (14 earlier, avg +0.26%) |
| 16 | 2026-11-29 14:15 | 2026-11-29 22:45 | 34 | 1.2727 | 1.2598 | -1.02% | -1.41% | `signal` | skipped (15 earlier, avg +0.13%) |
| 17 | 2026-11-30 01:30 | 2026-11-30 14:45 | 53 | 1.2907 | 1.3027 | +0.93% | +0.53% | `signal` | skipped (16 earlier, avg +0.06%) |
| 18 | 2026-11-30 22:45 | 2026-12-01 07:00 | 33 | 1.3322 | 1.3280 | -0.31% | -0.71% | `signal` | skipped (17 earlier, avg +0.11%) |
| 19 | 2026-12-01 11:45 | 2026-12-01 14:30 | 11 | 1.3608 | 1.3406 | -1.49% | -1.88% | `stop` | skipped (18 earlier, avg +0.09%) |
| 20 | 2026-12-02 05:30 | 2026-12-02 19:00 | 54 | 1.3511 | 1.3288 | -1.65% | -2.05% | `stop` | skipped (19 earlier, avg +0.01%) |
| 21 | 2026-12-03 15:00 | 2026-12-03 18:15 | 13 | 1.3004 | 1.2572 | -3.32% | -3.71% | `stop` | skipped (20 earlier, avg -0.08%) |
| 22 | 2026-12-03 22:45 | 2026-12-04 02:15 | 14 | 1.3272 | 1.2920 | -2.65% | -3.04% | `stop` | skipped (21 earlier, avg -0.23%) |
| 23 | 2026-12-04 13:00 | 2026-12-04 14:30 | 6 | 1.2724 | 1.2489 | -1.85% | -2.24% | `stop` | skipped (22 earlier, avg -0.34%) |
| 24 | 2026-12-05 18:30 | 2026-12-06 23:30 | 116 | 1.0599 | 1.2360 | +16.62% | +16.16% | `signal` | skipped (23 earlier, avg -0.41%) |
| 25 | 2026-12-07 07:00 | 2026-12-07 11:15 | 17 | 1.2392 | 1.2187 | -1.66% | -2.05% | `stop` | skipped (24 earlier, avg +0.30%) |
| 26 | 2026-12-08 12:00 | 2026-12-08 13:30 | 6 | 1.2212 | 1.2070 | -1.16% | -1.56% | `stop` | skipped (25 earlier, avg +0.22%) |
| 27 | 2026-12-08 19:00 | 2026-12-09 01:15 | 25 | 1.2048 | 1.1870 | -1.48% | -1.88% | `stop` | skipped (26 earlier, avg +0.17%) |
| 28 | 2026-12-09 14:00 | 2026-12-09 19:00 | 20 | 1.2008 | 1.1794 | -1.78% | -2.18% | `stop` | skipped (27 earlier, avg +0.11%) |
| 29 | 2026-12-10 07:30 | 2026-12-10 09:00 | 6 | 1.2034 | 1.1848 | -1.54% | -1.93% | `stop` | skipped (28 earlier, avg +0.04%) |

### PYTH: PYTH / SOL 0.25% on Raydium CLMM

Pool `9n3dSLrERZQp95dHXywft7xV8D8xnGFLaUHtEhQVaXaC`. Window 2026-11-08 00:15 to 2026-12-11 12:30 UTC, 3000 candles. 24 trades, win rate 25%, average gross -0.13%, rule net -12.9%, buy-and-hold -34.4% in the proof table, largest drawdown 16.4%.

| # | Entry, UTC | Exit, UTC | Held | Entry price | Exit price | Gross | Net | Exit | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 02:45 | 2026-11-09 05:00 | 9 | 0.061821 | 0.060683 | -1.84% | -2.23% | `stop` | skipped (0 earlier, avg +0.00%) |
| 2 | 2026-11-09 10:00 | 2026-11-10 01:45 | 63 | 0.061263 | 0.064696 | +5.60% | +5.18% | `signal` | skipped (1 earlier, avg -1.84%) |
| 3 | 2026-11-11 02:00 | 2026-11-11 20:00 | 72 | 0.06686 | 0.066632 | -0.34% | -0.74% | `signal` | skipped (2 earlier, avg +1.88%) |
| 4 | 2026-11-12 16:45 | 2026-11-13 03:00 | 41 | 0.064039 | 0.065657 | +2.53% | +2.12% | `signal` | taken |
| 5 | 2026-11-13 07:45 | 2026-11-13 10:00 | 9 | 0.066964 | 0.065409 | -2.32% | -2.71% | `stop` | taken |
| 6 | 2026-11-15 03:15 | 2026-11-15 15:45 | 50 | 0.056228 | 0.056016 | -0.38% | -0.77% | `signal` | taken |
| 7 | 2026-11-17 04:00 | 2026-11-17 10:30 | 26 | 0.054915 | 0.053953 | -1.75% | -2.14% | `stop` | taken |
| 8 | 2026-11-17 13:30 | 2026-11-17 15:45 | 9 | 0.054564 | 0.053819 | -1.36% | -1.76% | `stop` | skipped (7 earlier, avg +0.21%) |
| 9 | 2026-11-18 14:45 | 2026-11-18 15:45 | 4 | 0.05405 | 0.053193 | -1.59% | -1.98% | `stop` | skipped (8 earlier, avg +0.02%) |
| 10 | 2026-11-19 04:45 | 2026-11-19 17:45 | 52 | 0.055152 | 0.054085 | -1.93% | -2.33% | `stop` | skipped (9 earlier, avg -0.16%) |
| 11 | 2026-11-21 13:30 | 2026-11-22 04:00 | 58 | 0.046951 | 0.047712 | +1.62% | +1.21% | `signal` | skipped (10 earlier, avg -0.34%) |
| 12 | 2026-11-22 09:45 | 2026-11-23 19:15 | 134 | 0.048244 | 0.051598 | +6.95% | +6.53% | `signal` | skipped (11 earlier, avg -0.16%) |
| 13 | 2026-11-24 06:15 | 2026-11-24 09:00 | 11 | 0.051721 | 0.050911 | -1.57% | -1.96% | `stop` | taken |
| 14 | 2026-11-25 18:00 | 2026-11-27 15:45 | 183 | 0.047941 | 0.048437 | +1.04% | +0.63% | `signal` | skipped (13 earlier, avg +0.28%) |
| 15 | 2026-11-29 14:15 | 2026-11-29 22:30 | 33 | 0.045612 | 0.044894 | -1.57% | -1.97% | `stop` | skipped (14 earlier, avg +0.33%) |
| 16 | 2026-11-30 23:30 | 2026-12-01 00:30 | 4 | 0.046433 | 0.045701 | -1.58% | -1.97% | `stop` | skipped (15 earlier, avg +0.21%) |
| 17 | 2026-12-01 03:30 | 2026-12-01 14:30 | 44 | 0.047785 | 0.047876 | +0.19% | -0.21% | `signal` | skipped (16 earlier, avg +0.09%) |
| 18 | 2026-12-03 15:15 | 2026-12-03 18:00 | 11 | 0.046877 | 0.045171 | -3.64% | -4.02% | `stop` | skipped (17 earlier, avg +0.10%) |
| 19 | 2026-12-03 23:00 | 2026-12-04 02:45 | 15 | 0.046699 | 0.04536 | -2.87% | -3.26% | `stop` | skipped (18 earlier, avg -0.11%) |
| 20 | 2026-12-05 18:15 | 2026-12-06 19:30 | 101 | 0.039121 | 0.042096 | +7.61% | +7.18% | `signal` | skipped (19 earlier, avg -0.25%) |
| 21 | 2026-12-08 09:45 | 2026-12-08 15:00 | 21 | 0.04187 | 0.041299 | -1.36% | -1.76% | `stop` | skipped (20 earlier, avg +0.14%) |
| 22 | 2026-12-09 08:30 | 2026-12-09 10:15 | 7 | 0.040827 | 0.040333 | -1.21% | -1.61% | `stop` | skipped (21 earlier, avg +0.07%) |
| 23 | 2026-12-09 14:00 | 2026-12-09 17:30 | 14 | 0.041868 | 0.0412 | -1.60% | -1.99% | `stop` | skipped (22 earlier, avg +0.01%) |
| 24 | 2026-12-10 13:45 | 2026-12-10 15:30 | 7 | 0.043445 | 0.042684 | -1.75% | -2.15% | `stop` | skipped (23 earlier, avg -0.06%) |

### ORCA: ORCA / SOL on Orca

Pool `Hxw77h9fEx598afiiZunwHaX3vYu9UskDk9EpPNZp1mG`. Window 2026-11-10 00:45 to 2026-12-11 12:30 UTC, 3000 candles. 29 trades, win rate 14%, average gross -0.70%, rule net -28.0%, buy-and-hold -24.8% in the proof table, largest drawdown 28.0%.

| # | Entry, UTC | Exit, UTC | Held | Entry price | Exit price | Gross | Net | Exit | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-12 11:30 | 2026-11-12 12:15 | 3 | 1.2464 | 1.2315 | -1.19% | -1.59% | `stop` | skipped (0 earlier, avg +0.00%) |
| 2 | 2026-11-12 20:15 | 2026-11-13 02:30 | 25 | 1.2337 | 1.2149 | -1.52% | -1.92% | `stop` | skipped (1 earlier, avg -1.19%) |
| 3 | 2026-11-13 08:00 | 2026-11-13 08:45 | 3 | 1.2726 | 1.2450 | -2.17% | -2.56% | `stop` | skipped (2 earlier, avg -1.36%) |
| 4 | 2026-11-13 11:00 | 2026-11-13 13:00 | 8 | 1.2886 | 1.2610 | -2.14% | -2.53% | `stop` | skipped (3 earlier, avg -1.63%) |
| 5 | 2026-11-15 03:45 | 2026-11-16 06:30 | 107 | 1.1693 | 1.1725 | +0.27% | -0.13% | `signal` | skipped (4 earlier, avg -1.76%) |
| 6 | 2026-11-17 22:00 | 2026-11-18 02:45 | 19 | 1.1876 | 1.1708 | -1.41% | -1.80% | `stop` | skipped (5 earlier, avg -1.35%) |
| 7 | 2026-11-20 22:30 | 2026-11-21 04:00 | 22 | 1.0874 | 1.0620 | -2.34% | -2.73% | `stop` | skipped (6 earlier, avg -1.36%) |
| 8 | 2026-11-21 07:45 | 2026-11-22 03:00 | 77 | 1.1018 | 1.1821 | +7.29% | +6.87% | `signal` | skipped (7 earlier, avg -1.50%) |
| 9 | 2026-11-22 06:30 | 2026-11-22 09:45 | 13 | 1.2137 | 1.1793 | -2.83% | -3.22% | `stop` | skipped (8 earlier, avg -0.40%) |
| 10 | 2026-11-23 02:30 | 2026-11-23 08:15 | 23 | 1.2072 | 1.1834 | -1.97% | -2.36% | `stop` | skipped (9 earlier, avg -0.67%) |
| 11 | 2026-11-23 15:00 | 2026-11-23 17:45 | 11 | 1.2221 | 1.1918 | -2.48% | -2.87% | `stop` | skipped (10 earlier, avg -0.80%) |
| 12 | 2026-11-24 07:00 | 2026-11-24 11:15 | 17 | 1.1997 | 1.1814 | -1.53% | -1.92% | `stop` | skipped (11 earlier, avg -0.95%) |
| 13 | 2026-11-25 18:15 | 2026-11-26 11:45 | 70 | 1.1492 | 1.1801 | +2.69% | +2.28% | `signal` | skipped (12 earlier, avg -1.00%) |
| 14 | 2026-11-26 14:45 | 2026-11-26 15:00 | 1 | 1.1903 | 1.1766 | -1.15% | -1.54% | `stop` | skipped (13 earlier, avg -0.72%) |
| 15 | 2026-11-26 22:15 | 2026-11-27 15:00 | 67 | 1.2090 | 1.1941 | -1.24% | -1.63% | `stop` | skipped (14 earlier, avg -0.75%) |
| 16 | 2026-11-28 15:15 | 2026-11-28 18:30 | 13 | 1.2224 | 1.2091 | -1.09% | -1.48% | `signal` | skipped (15 earlier, avg -0.78%) |
| 17 | 2026-11-29 15:15 | 2026-11-30 15:45 | 98 | 1.1940 | 1.2264 | +2.71% | +2.30% | `signal` | skipped (16 earlier, avg -0.80%) |
| 18 | 2026-12-01 00:15 | 2026-12-02 01:15 | 100 | 1.2370 | 1.2248 | -0.99% | -1.38% | `signal` | skipped (17 earlier, avg -0.59%) |
| 19 | 2026-12-02 04:45 | 2026-12-02 10:00 | 21 | 1.2557 | 1.2372 | -1.48% | -1.87% | `stop` | skipped (18 earlier, avg -0.61%) |
| 20 | 2026-12-02 13:15 | 2026-12-03 00:30 | 45 | 1.2551 | 1.2575 | +0.19% | -0.21% | `signal` | skipped (19 earlier, avg -0.66%) |
| 21 | 2026-12-03 15:00 | 2026-12-03 18:00 | 12 | 1.2475 | 1.2121 | -2.84% | -3.23% | `stop` | skipped (20 earlier, avg -0.62%) |
| 22 | 2026-12-03 23:00 | 2026-12-04 02:45 | 15 | 1.2250 | 1.1954 | -2.41% | -2.80% | `stop` | skipped (21 earlier, avg -0.72%) |
| 23 | 2026-12-05 18:15 | 2026-12-06 23:30 | 117 | 1.0324 | 1.0905 | +5.63% | +5.21% | `signal` | skipped (22 earlier, avg -0.80%) |
| 24 | 2026-12-07 09:15 | 2026-12-07 12:30 | 13 | 1.1018 | 1.0849 | -1.53% | -1.93% | `stop` | skipped (23 earlier, avg -0.52%) |
| 25 | 2026-12-08 10:15 | 2026-12-08 14:00 | 15 | 1.0689 | 1.0538 | -1.42% | -1.81% | `stop` | skipped (24 earlier, avg -0.56%) |
| 26 | 2026-12-09 08:15 | 2026-12-09 17:30 | 37 | 1.0408 | 1.0260 | -1.41% | -1.81% | `stop` | skipped (25 earlier, avg -0.60%) |
| 27 | 2026-12-10 05:15 | 2026-12-10 08:00 | 11 | 1.0403 | 1.0243 | -1.54% | -1.93% | `stop` | skipped (26 earlier, avg -0.63%) |
| 28 | 2026-12-11 01:45 | 2026-12-11 03:00 | 5 | 1.0097 | 0.99534 | -1.42% | -1.82% | `stop` | skipped (27 earlier, avg -0.66%) |
| 29 | 2026-12-11 05:00 | 2026-12-11 06:45 | 7 | 1.0038 | 0.99355 | -1.02% | -1.42% | `signal` | skipped (28 earlier, avg -0.69%) |

### POPCAT: POPCAT / SOL on Raydium

Pool `FRhB8L7Y9Qq41qZXYLtC2nw8An1RJfLLxRF2x9RwLLMo`. Window 2026-11-08 22:45 to 2026-12-11 12:30 UTC, 3000 candles. 30 trades, win rate 20%, average gross -0.29%, rule net -19.2%, buy-and-hold -27.4% in the proof table, largest drawdown 19.2%.

| # | Entry, UTC | Exit, UTC | Held | Entry price | Exit price | Gross | Net | Exit | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 11:00 | 2026-11-10 05:30 | 74 | 0.034263 | 0.033842 | -1.23% | -1.63% | `stop` | skipped (0 earlier, avg +0.00%) |
| 2 | 2026-11-10 07:30 | 2026-11-10 10:30 | 12 | 0.034417 | 0.034304 | -0.33% | -0.73% | `signal` | skipped (1 earlier, avg -1.23%) |
| 3 | 2026-11-10 15:30 | 2026-11-10 15:45 | 1 | 0.034599 | 0.033967 | -1.82% | -2.22% | `stop` | skipped (2 earlier, avg -0.78%) |
| 4 | 2026-11-11 16:45 | 2026-11-11 18:00 | 5 | 0.034153 | 0.033721 | -1.26% | -1.66% | `stop` | skipped (3 earlier, avg -1.13%) |
| 5 | 2026-11-13 08:15 | 2026-11-14 08:45 | 98 | 0.031509 | 0.031665 | +0.49% | +0.09% | `signal` | skipped (4 earlier, avg -1.16%) |
| 6 | 2026-11-15 03:45 | 2026-11-15 18:15 | 58 | 0.028429 | 0.028251 | -0.63% | -1.02% | `signal` | skipped (5 earlier, avg -0.83%) |
| 7 | 2026-11-16 17:30 | 2026-11-17 18:00 | 98 | 0.028000 | 0.027968 | -0.11% | -0.51% | `signal` | skipped (6 earlier, avg -0.80%) |
| 8 | 2026-11-17 22:00 | 2026-11-18 03:15 | 21 | 0.028394 | 0.028172 | -0.78% | -1.18% | `signal` | skipped (7 earlier, avg -0.70%) |
| 9 | 2026-11-20 09:00 | 2026-11-20 09:30 | 2 | 0.026730 | 0.026386 | -1.29% | -1.68% | `stop` | skipped (8 earlier, avg -0.71%) |
| 10 | 2026-11-21 14:30 | 2026-11-22 02:30 | 48 | 0.024852 | 0.024402 | -1.81% | -2.20% | `stop` | skipped (9 earlier, avg -0.77%) |
| 11 | 2026-11-22 10:15 | 2026-11-22 23:30 | 53 | 0.024671 | 0.024352 | -1.30% | -1.69% | `stop` | skipped (10 earlier, avg -0.88%) |
| 12 | 2026-11-23 05:15 | 2026-11-23 20:15 | 60 | 0.024536 | 0.025887 | +5.51% | +5.08% | `signal` | skipped (11 earlier, avg -0.92%) |
| 13 | 2026-11-25 07:00 | 2026-11-25 12:45 | 23 | 0.025329 | 0.024832 | -1.96% | -2.35% | `stop` | skipped (12 earlier, avg -0.38%) |
| 14 | 2026-11-25 18:30 | 2026-11-26 15:45 | 85 | 0.025410 | 0.027012 | +6.31% | +5.88% | `signal` | skipped (13 earlier, avg -0.50%) |
| 15 | 2026-11-26 18:45 | 2026-11-27 15:00 | 81 | 0.027285 | 0.026749 | -1.96% | -2.36% | `stop` | skipped (14 earlier, avg -0.02%) |
| 16 | 2026-11-27 21:45 | 2026-11-28 05:30 | 31 | 0.027667 | 0.027778 | +0.40% | +0.00% | `signal` | skipped (15 earlier, avg -0.15%) |
| 17 | 2026-11-29 00:30 | 2026-11-29 03:45 | 13 | 0.026816 | 0.026599 | -0.81% | -1.20% | `signal` | skipped (16 earlier, avg -0.11%) |
| 18 | 2026-11-29 14:15 | 2026-11-29 22:15 | 32 | 0.026997 | 0.026629 | -1.36% | -1.76% | `stop` | skipped (17 earlier, avg -0.15%) |
| 19 | 2026-11-30 01:15 | 2026-11-30 15:00 | 55 | 0.027075 | 0.027093 | +0.07% | -0.33% | `signal` | skipped (18 earlier, avg -0.22%) |
| 20 | 2026-11-30 23:00 | 2026-12-01 23:45 | 99 | 0.027302 | 0.027933 | +2.31% | +1.90% | `signal` | skipped (19 earlier, avg -0.20%) |
| 21 | 2026-12-02 05:30 | 2026-12-02 09:45 | 17 | 0.028278 | 0.027939 | -1.20% | -1.59% | `stop` | skipped (20 earlier, avg -0.08%) |
| 22 | 2026-12-02 13:15 | 2026-12-02 19:30 | 25 | 0.028162 | 0.028238 | +0.27% | -0.13% | `signal` | skipped (21 earlier, avg -0.13%) |
| 23 | 2026-12-03 03:30 | 2026-12-03 05:15 | 7 | 0.028336 | 0.027925 | -1.45% | -1.84% | `stop` | skipped (22 earlier, avg -0.11%) |
| 24 | 2026-12-03 15:00 | 2026-12-03 18:00 | 12 | 0.028468 | 0.027546 | -3.24% | -3.63% | `stop` | skipped (23 earlier, avg -0.17%) |
| 25 | 2026-12-03 23:00 | 2026-12-04 02:45 | 15 | 0.028393 | 0.027682 | -2.50% | -2.89% | `stop` | skipped (24 earlier, avg -0.30%) |
| 26 | 2026-12-06 03:45 | 2026-12-06 23:15 | 78 | 0.022854 | 0.023875 | +4.47% | +4.05% | `signal` | skipped (25 earlier, avg -0.39%) |
| 27 | 2026-12-07 06:00 | 2026-12-07 13:30 | 30 | 0.024159 | 0.024048 | -0.46% | -0.86% | `signal` | skipped (26 earlier, avg -0.20%) |
| 28 | 2026-12-08 10:00 | 2026-12-08 12:15 | 9 | 0.024772 | 0.024397 | -1.51% | -1.91% | `stop` | skipped (27 earlier, avg -0.21%) |
| 29 | 2026-12-08 19:00 | 2026-12-09 03:00 | 32 | 0.025084 | 0.025115 | +0.12% | -0.28% | `signal` | skipped (28 earlier, avg -0.26%) |
| 30 | 2026-12-09 14:30 | 2026-12-09 17:45 | 13 | 0.025133 | 0.024754 | -1.51% | -1.90% | `stop` | skipped (29 earlier, avg -0.24%) |

### RENDER: RENDER / SOL 0.25% on Raydium CLMM

Pool `FZ8MJvdTPbp8juhtFCCzb7LsKunhexgzShGQ59SUJkNL`. Window 2026-11-08 09:00 to 2026-12-11 12:30 UTC, 3000 candles. 25 trades, win rate 24%, average gross -0.73%, rule net -24.9%, buy-and-hold -30.3% in the proof table, largest drawdown 24.9%.

| # | Entry, UTC | Exit, UTC | Held | Entry price | Exit price | Gross | Net | Exit | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 09:45 | 2026-11-10 03:30 | 71 | 1.6023 | 1.5632 | -2.44% | -2.83% | `signal` | skipped (0 earlier, avg +0.00%) |
| 2 | 2026-11-10 22:30 | 2026-11-11 06:00 | 30 | 1.5907 | 1.5880 | -0.17% | -0.57% | `signal` | skipped (1 earlier, avg -2.44%) |
| 3 | 2026-11-12 19:30 | 2026-11-12 21:00 | 6 | 1.5130 | 1.4858 | -1.79% | -2.19% | `stop` | skipped (2 earlier, avg -1.31%) |
| 4 | 2026-11-13 07:45 | 2026-11-13 17:30 | 39 | 1.5126 | 1.5195 | +0.46% | +0.05% | `signal` | skipped (3 earlier, avg -1.47%) |
| 5 | 2026-11-15 03:45 | 2026-11-15 15:30 | 47 | 1.3845 | 1.3667 | -1.28% | -1.68% | `signal` | skipped (4 earlier, avg -0.99%) |
| 6 | 2026-11-16 00:15 | 2026-11-16 00:45 | 2 | 1.4000 | 1.3809 | -1.37% | -1.76% | `stop` | skipped (5 earlier, avg -1.05%) |
| 7 | 2026-11-17 22:00 | 2026-11-18 17:00 | 76 | 1.4097 | 1.4067 | -0.21% | -0.61% | `signal` | skipped (6 earlier, avg -1.10%) |
| 8 | 2026-11-19 05:00 | 2026-11-19 15:15 | 41 | 1.4325 | 1.4094 | -1.61% | -2.01% | `stop` | skipped (7 earlier, avg -0.97%) |
| 9 | 2026-11-20 08:00 | 2026-11-20 10:30 | 10 | 1.3657 | 1.3474 | -1.34% | -1.74% | `stop` | skipped (8 earlier, avg -1.05%) |
| 10 | 2026-11-21 02:45 | 2026-11-21 03:30 | 3 | 1.2630 | 1.2398 | -1.83% | -2.23% | `stop` | skipped (9 earlier, avg -1.08%) |
| 11 | 2026-11-21 14:15 | 2026-11-23 22:45 | 226 | 1.2865 | 1.3022 | +1.21% | +0.81% | `signal` | skipped (10 earlier, avg -1.16%) |
| 12 | 2026-11-25 18:15 | 2026-11-26 07:30 | 53 | 1.2672 | 1.3056 | +3.03% | +2.62% | `signal` | skipped (11 earlier, avg -0.94%) |
| 13 | 2026-11-26 13:15 | 2026-11-26 15:00 | 7 | 1.3185 | 1.3066 | -0.90% | -1.30% | `stop` | skipped (12 earlier, avg -0.61%) |
| 14 | 2026-11-26 20:45 | 2026-11-27 00:15 | 14 | 1.3397 | 1.3226 | -1.28% | -1.67% | `stop` | skipped (13 earlier, avg -0.63%) |
| 15 | 2026-11-27 03:30 | 2026-11-28 08:45 | 117 | 1.3525 | 1.3457 | -0.50% | -0.90% | `signal` | skipped (14 earlier, avg -0.68%) |
| 16 | 2026-11-29 14:15 | 2026-11-29 21:15 | 28 | 1.3180 | 1.3025 | -1.18% | -1.57% | `stop` | skipped (15 earlier, avg -0.67%) |
| 17 | 2026-11-30 23:00 | 2026-12-01 14:30 | 62 | 1.2989 | 1.3109 | +0.92% | +0.52% | `signal` | skipped (16 earlier, avg -0.70%) |
| 18 | 2026-12-03 15:00 | 2026-12-03 19:45 | 19 | 1.2396 | 1.2003 | -3.17% | -3.55% | `stop` | skipped (17 earlier, avg -0.61%) |
| 19 | 2026-12-03 23:00 | 2026-12-04 03:00 | 16 | 1.2490 | 1.2179 | -2.49% | -2.88% | `stop` | skipped (18 earlier, avg -0.75%) |
| 20 | 2026-12-05 18:15 | 2026-12-05 19:30 | 5 | 1.0145 | 0.98495 | -2.91% | -3.30% | `stop` | skipped (19 earlier, avg -0.84%) |
| 21 | 2026-12-06 09:00 | 2026-12-06 23:15 | 57 | 1.0162 | 1.0538 | +3.69% | +3.28% | `signal` | skipped (20 earlier, avg -0.94%) |
| 22 | 2026-12-07 07:30 | 2026-12-07 13:00 | 22 | 1.0878 | 1.0690 | -1.72% | -2.12% | `stop` | skipped (21 earlier, avg -0.72%) |
| 23 | 2026-12-08 10:00 | 2026-12-08 14:15 | 17 | 1.1044 | 1.0892 | -1.38% | -1.77% | `stop` | skipped (22 earlier, avg -0.77%) |
| 24 | 2026-12-09 14:00 | 2026-12-10 10:15 | 81 | 1.0895 | 1.1019 | +1.14% | +0.74% | `signal` | skipped (23 earlier, avg -0.79%) |
| 25 | 2026-12-11 10:45 | 2026-12-11 11:45 | 4 | 1.0785 | 1.0664 | -1.12% | -1.52% | `stop` | skipped (24 earlier, avg -0.71%) |

## Appendix B: One day of SOL, candle by candle

This is every 15-minute candle of SOL / USDC on 2026-12-05, the UTC day of SOL's best trade in the test (trade 20 in Appendix A). Each row shows the indicator values the engine computed from the full window, the colour they give, and the signal on that closed candle.

- **EMA 9** and **EMA 21** are the fast and slow exponential moving averages of the close.
- **MACD hist** is the MACD histogram (EMA 12 − EMA 26, minus its 9-period EMA).
- **Colour** is green when EMA 9 > EMA 21 and the histogram is positive and not falling, red in the mirror case, amber otherwise.
- **ADX** under 20 makes the signal HOLD whatever the colours are. **ATR** is the typical candle size used for the stop.
- **Signal** is the engine's answer on that closed candle, before the cost gate.

| Time | Open | High | Low | Close | EMA 9 | EMA 21 | MACD hist | ADX | ATR | Colour | Signal |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 00:00 | 57.5342 | 57.8159 | 56.2262 | 56.4884 | 58.0214 | 59.7575 | -0.2697 | 60.2 | 1.5427 | amber | HOLD |
| 00:15 | 56.4884 | 57.4974 | 56.2962 | 56.9342 | 57.8039 | 59.5008 | -0.2118 | 60.6 | 1.5183 | amber | HOLD |
| 00:30 | 56.9342 | 56.9387 | 56.3939 | 56.5880 | 57.5607 | 59.2360 | -0.1723 | 61.0 | 1.4488 | amber | HOLD |
| 00:45 | 56.5880 | 57.0339 | 55.9902 | 56.2656 | 57.3017 | 58.9660 | -0.1445 | 61.4 | 1.4198 | amber | HOLD |
| 01:00 | 56.2656 | 56.8198 | 55.6592 | 56.2873 | 57.0988 | 58.7225 | -0.1031 | 62.0 | 1.4013 | amber | HOLD |
| 01:15 | 56.2873 | 56.5154 | 55.5872 | 55.5872 | 56.7965 | 58.4374 | -0.1012 | 62.5 | 1.3675 | amber | HOLD |
| 01:30 | 55.5872 | 56.1469 | 54.8810 | 55.2679 | 56.4908 | 58.1493 | -0.0997 | 63.1 | 1.3603 | amber | HOLD |
| 01:45 | 55.2679 | 55.6227 | 54.6241 | 54.9265 | 56.1779 | 57.8563 | -0.0996 | 63.8 | 1.3344 | amber | HOLD |
| 02:00 | 54.9265 | 56.6704 | 54.9136 | 56.4547 | 56.2333 | 57.7289 | 0.0191 | 62.9 | 1.3646 | amber | HOLD |
| 02:15 | 56.4547 | 56.8415 | 55.7251 | 56.0699 | 56.2006 | 57.5781 | 0.0838 | 61.8 | 1.3469 | amber | HOLD |
| 02:30 | 56.0699 | 56.0699 | 55.1079 | 55.2480 | 56.0101 | 57.3662 | 0.0831 | 61.0 | 1.3194 | amber | HOLD |
| 02:45 | 55.2480 | 56.2381 | 55.2480 | 56.2115 | 56.0504 | 57.2613 | 0.1553 | 60.1 | 1.2959 | amber | HOLD |
| 03:00 | 56.2115 | 56.4900 | 55.7180 | 56.4210 | 56.1245 | 57.1849 | 0.2209 | 58.9 | 1.2584 | amber | HOLD |
| 03:15 | 56.4210 | 57.0648 | 56.2294 | 57.0223 | 56.3040 | 57.1701 | 0.3034 | 56.9 | 1.2282 | amber | HOLD |
| 03:30 | 57.0223 | 57.1607 | 56.5390 | 56.6530 | 56.3738 | 57.1231 | 0.3296 | 55.0 | 1.1849 | amber | HOLD |
| 03:45 | 56.6530 | 56.9190 | 56.1789 | 56.2755 | 56.3542 | 57.0460 | 0.3178 | 53.4 | 1.1531 | amber | HOLD |
| 04:00 | 56.2755 | 57.1082 | 56.1337 | 56.8231 | 56.4479 | 57.0258 | 0.3411 | 51.7 | 1.1404 | amber | HOLD |
| 04:15 | 56.8231 | 57.1538 | 56.5781 | 57.1518 | 56.5887 | 57.0372 | 0.3705 | 50.0 | 1.1000 | amber | HOLD |
| 04:30 | 57.1518 | 57.3302 | 56.8499 | 57.0496 | 56.6809 | 57.0383 | 0.3738 | 48.2 | 1.0558 | amber | HOLD |
| 04:45 | 57.0496 | 57.1986 | 56.7149 | 56.8870 | 56.7221 | 57.0246 | 0.3558 | 46.6 | 1.0149 | amber | HOLD |
| 05:00 | 56.8870 | 57.6220 | 56.6572 | 57.2103 | 56.8198 | 57.0415 | 0.3557 | 44.5 | 1.0113 | amber | HOLD |
| 05:15 | 57.2103 | 57.8672 | 57.1671 | 57.6524 | 56.9863 | 57.0970 | 0.3736 | 42.1 | 0.9891 | amber | HOLD |
| 05:30 | 57.6524 | 57.6865 | 57.2334 | 57.3290 | 57.0548 | 57.1181 | 0.3520 | 39.9 | 0.9508 | amber | HOLD |
| 05:45 | 57.3290 | 57.4848 | 56.8142 | 56.8768 | 57.0192 | 57.0962 | 0.2979 | 38.4 | 0.9308 | amber | HOLD |
| 06:00 | 56.8768 | 57.6532 | 56.8151 | 57.4942 | 57.1142 | 57.1323 | 0.2938 | 36.7 | 0.9242 | amber | HOLD |
| 06:15 | 57.4942 | 58.0115 | 57.4282 | 57.6956 | 57.2305 | 57.1836 | 0.2940 | 34.5 | 0.8998 | green | HOLD |
| 06:30 | 57.6956 | 57.8389 | 57.2468 | 57.3863 | 57.2617 | 57.2020 | 0.2637 | 32.7 | 0.8779 | amber | HOLD |
| 06:45 | 57.3863 | 57.8067 | 57.2408 | 57.6141 | 57.3322 | 57.2395 | 0.2494 | 31.1 | 0.8556 | amber | HOLD |
| 07:00 | 57.6141 | 57.6543 | 57.3500 | 57.6449 | 57.3947 | 57.2763 | 0.2329 | 29.6 | 0.8162 | amber | HOLD |
| 07:15 | 57.6449 | 57.9345 | 57.3123 | 57.7493 | 57.4656 | 57.3193 | 0.2200 | 27.6 | 0.8023 | amber | HOLD |
| 07:30 | 57.7493 | 58.0543 | 57.5471 | 57.6700 | 57.5065 | 57.3512 | 0.1977 | 25.7 | 0.7813 | amber | HOLD |
| 07:45 | 57.6700 | 57.8249 | 57.3723 | 57.6217 | 57.5295 | 57.3758 | 0.1724 | 24.1 | 0.7578 | amber | HOLD |
| 08:00 | 57.6217 | 57.6225 | 56.9613 | 57.4179 | 57.5072 | 57.3796 | 0.1361 | 23.4 | 0.7509 | amber | HOLD |
| 08:15 | 57.4179 | 57.7390 | 57.3202 | 57.4507 | 57.4959 | 57.3861 | 0.1096 | 22.5 | 0.7272 | amber | HOLD |
| 08:30 | 57.4507 | 57.7629 | 57.2997 | 57.6462 | 57.5260 | 57.4097 | 0.1008 | 21.5 | 0.7083 | amber | HOLD |
| 08:45 | 57.6462 | 57.9401 | 57.5266 | 57.6593 | 57.5526 | 57.4324 | 0.0917 | 20.3 | 0.6872 | amber | HOLD |
| 09:00 | 57.6593 | 57.7423 | 57.0731 | 57.1882 | 57.4797 | 57.4102 | 0.0517 | 20.0 | 0.6860 | amber | HOLD |
| 09:15 | 57.1882 | 57.1904 | 56.4755 | 56.8289 | 57.3496 | 57.3574 | 0.0016 | 20.6 | 0.6880 | amber | HOLD |
| 09:30 | 56.8289 | 57.0147 | 56.6118 | 57.0147 | 57.2826 | 57.3262 | -0.0176 | 21.1 | 0.6677 | red | HOLD |
| 09:45 | 57.0147 | 57.1574 | 56.7999 | 56.7999 | 57.1861 | 57.2784 | -0.0419 | 21.3 | 0.6455 | red | HOLD |
| 10:00 | 56.7999 | 57.3131 | 56.5517 | 57.1716 | 57.1832 | 57.2687 | -0.0305 | 21.8 | 0.6538 | amber | SELL |
| 10:15 | 57.1716 | 57.3166 | 56.6937 | 56.6937 | 57.0853 | 57.2164 | -0.0516 | 22.3 | 0.6516 | red | HOLD |
| 10:30 | 56.6937 | 57.6307 | 55.2073 | 57.0878 | 57.0858 | 57.2047 | -0.0361 | 24.4 | 0.7781 | amber | HOLD |
| 10:45 | 57.0878 | 57.2798 | 55.9806 | 56.6301 | 56.9946 | 57.1525 | -0.0528 | 26.4 | 0.8154 | red | HOLD |
| 11:00 | 56.6301 | 56.8929 | 56.2588 | 56.8928 | 56.9743 | 57.1288 | -0.0427 | 28.2 | 0.8024 | amber | HOLD |
| 11:15 | 56.8928 | 56.9287 | 56.5335 | 56.9287 | 56.9651 | 57.1107 | -0.0307 | 29.8 | 0.7733 | amber | HOLD |
| 11:30 | 56.9287 | 57.2691 | 56.6043 | 56.6046 | 56.8930 | 57.0646 | -0.0411 | 30.3 | 0.7656 | red | HOLD |
| 11:45 | 56.6046 | 56.8891 | 55.9125 | 56.3099 | 56.7764 | 56.9960 | -0.0629 | 31.5 | 0.7806 | red | HOLD |
| 12:00 | 56.3099 | 56.3176 | 55.7384 | 55.7384 | 56.5688 | 56.8817 | -0.1083 | 32.8 | 0.7663 | red | HOLD |
| 12:15 | 55.7384 | 55.8811 | 54.9808 | 55.1232 | 56.2797 | 56.7218 | -0.1687 | 34.6 | 0.7758 | red | HOLD |
| 12:30 | 55.1232 | 55.5007 | 54.8391 | 55.4145 | 56.1067 | 56.6030 | -0.1770 | 36.3 | 0.7677 | red | HOLD |
| 12:45 | 55.4145 | 55.5541 | 53.6674 | 53.7991 | 55.6451 | 56.3481 | -0.2736 | 38.6 | 0.8476 | red | HOLD |
| 13:00 | 53.7991 | 54.1814 | 53.1237 | 54.0768 | 55.3315 | 56.1416 | -0.2990 | 41.0 | 0.8626 | red | HOLD |
| 13:15 | 54.0768 | 54.5272 | 53.5994 | 54.2111 | 55.1074 | 55.9661 | -0.2868 | 42.4 | 0.8673 | amber | SELL |
| 13:30 | 54.2111 | 54.5076 | 53.6946 | 54.5072 | 54.9874 | 55.8335 | -0.2409 | 43.7 | 0.8634 | amber | HOLD |
| 13:45 | 54.5072 | 55.3155 | 54.5072 | 55.1769 | 55.0253 | 55.7738 | -0.1517 | 43.2 | 0.8595 | amber | HOLD |
| 14:00 | 55.1769 | 56.2326 | 54.9667 | 55.9422 | 55.2087 | 55.7891 | -0.0337 | 41.2 | 0.8885 | amber | HOLD |
| 14:15 | 55.9422 | 56.6880 | 55.8001 | 56.3209 | 55.4311 | 55.8375 | 0.0716 | 38.7 | 0.8884 | amber | HOLD |
| 14:30 | 56.3209 | 56.4630 | 55.7008 | 55.7728 | 55.4994 | 55.8316 | 0.1041 | 36.6 | 0.8794 | amber | HOLD |
| 14:45 | 55.7728 | 55.7737 | 55.1450 | 55.2592 | 55.4514 | 55.7795 | 0.0912 | 35.2 | 0.8615 | amber | HOLD |
| 15:00 | 55.2592 | 55.4024 | 54.6982 | 54.6982 | 55.3008 | 55.6812 | 0.0474 | 34.3 | 0.8503 | amber | HOLD |
| 15:15 | 54.6982 | 55.5937 | 54.5584 | 55.3121 | 55.3030 | 55.6477 | 0.0613 | 33.3 | 0.8635 | amber | HOLD |
| 15:30 | 55.3121 | 55.5896 | 54.5225 | 54.7966 | 55.2017 | 55.5703 | 0.0384 | 32.3 | 0.8780 | amber | HOLD |
| 15:45 | 54.7966 | 54.9990 | 54.1177 | 54.1318 | 54.9877 | 55.4395 | -0.0159 | 31.9 | 0.8783 | red | HOLD |
| 16:00 | 54.1318 | 54.2834 | 53.7128 | 54.1382 | 54.8178 | 55.3212 | -0.0442 | 31.8 | 0.8563 | red | HOLD |
| 16:15 | 54.1382 | 54.5437 | 53.8475 | 54.2455 | 54.7034 | 55.2234 | -0.0481 | 31.4 | 0.8449 | red | HOLD |
| 16:30 | 54.2455 | 55.0979 | 53.9849 | 54.8781 | 54.7383 | 55.1920 | -0.0030 | 30.0 | 0.8640 | amber | SELL |
| 16:45 | 54.8781 | 55.8058 | 54.7269 | 55.6605 | 54.9228 | 55.2346 | 0.0800 | 28.0 | 0.8794 | amber | HOLD |
| 17:00 | 55.6605 | 55.8417 | 55.1358 | 55.4131 | 55.0208 | 55.2509 | 0.1167 | 26.1 | 0.8670 | amber | HOLD |
| 17:15 | 55.4131 | 57.1344 | 54.9688 | 57.0381 | 55.4243 | 55.4133 | 0.2415 | 25.9 | 0.9597 | green | HOLD |
| 17:30 | 57.0381 | 57.1770 | 56.3253 | 56.8704 | 55.7135 | 55.5458 | 0.3000 | 25.7 | 0.9520 | green | HOLD |
| 17:45 | 56.8704 | 57.5705 | 56.7765 | 56.9046 | 55.9517 | 55.6693 | 0.3262 | 25.9 | 0.9407 | green | HOLD |
| 18:00 | 56.9046 | 57.2491 | 56.7129 | 56.8197 | 56.1253 | 55.7739 | 0.3224 | 26.0 | 0.9118 | amber | BUY |
| 18:15 | 56.8197 | 56.9938 | 56.5381 | 56.7552 | 56.2513 | 55.8631 | 0.3006 | 25.8 | 0.8792 | amber | HOLD |
| 18:30 | 56.7552 | 56.8972 | 55.9164 | 56.2033 | 56.2417 | 55.8940 | 0.2368 | 24.6 | 0.8865 | amber | HOLD |
| 18:45 | 56.2033 | 56.3454 | 55.7244 | 56.0147 | 56.1963 | 55.9050 | 0.1727 | 23.1 | 0.8675 | amber | HOLD |
| 19:00 | 56.0147 | 56.2960 | 55.7003 | 55.8829 | 56.1336 | 55.9030 | 0.1149 | 21.8 | 0.8481 | amber | HOLD |
| 19:15 | 55.8829 | 56.0483 | 55.4148 | 55.6899 | 56.0449 | 55.8836 | 0.0601 | 20.4 | 0.8328 | amber | HOLD |
| 19:30 | 55.6899 | 56.0136 | 55.4001 | 55.5837 | 55.9527 | 55.8564 | 0.0153 | 19.1 | 0.8171 | amber | HOLD |
| 19:45 | 55.5837 | 56.1723 | 55.5136 | 56.1628 | 55.9947 | 55.8842 | 0.0229 | 17.8 | 0.8058 | green | HOLD |
| 20:00 | 56.1628 | 56.5322 | 56.1130 | 56.4390 | 56.0836 | 55.9347 | 0.0436 | 17.2 | 0.7782 | green | HOLD |
| 20:15 | 56.4390 | 56.7040 | 56.2960 | 56.6995 | 56.2067 | 56.0042 | 0.0702 | 17.0 | 0.7517 | green | HOLD |
| 20:30 | 56.6995 | 56.7079 | 56.1277 | 56.3934 | 56.2441 | 56.0396 | 0.0628 | 16.4 | 0.7395 | amber | HOLD |
| 20:45 | 56.3934 | 56.5735 | 56.0372 | 56.4379 | 56.2828 | 56.0758 | 0.0568 | 15.6 | 0.7250 | amber | HOLD |
| 21:00 | 56.4379 | 56.9226 | 56.2995 | 56.5469 | 56.3356 | 56.1186 | 0.0560 | 15.5 | 0.7177 | amber | HOLD |
| 21:15 | 56.5469 | 57.0935 | 56.5378 | 56.9555 | 56.4596 | 56.1947 | 0.0773 | 15.7 | 0.7061 | green | HOLD |
| 21:30 | 56.9555 | 57.3056 | 56.6449 | 57.1780 | 56.6033 | 56.2841 | 0.0995 | 16.2 | 0.7029 | green | HOLD |
| 21:45 | 57.1780 | 57.3551 | 57.0300 | 57.1475 | 56.7121 | 56.3626 | 0.1046 | 16.8 | 0.6759 | green | HOLD |
| 22:00 | 57.1475 | 57.5977 | 56.9732 | 57.2574 | 56.8212 | 56.4439 | 0.1075 | 17.6 | 0.6722 | green | HOLD |
| 22:15 | 57.2574 | 57.2621 | 56.7431 | 57.0029 | 56.8575 | 56.4947 | 0.0853 | 17.8 | 0.6613 | amber | HOLD |
| 22:30 | 57.0029 | 57.5049 | 56.3991 | 56.4592 | 56.7779 | 56.4915 | 0.0300 | 17.2 | 0.6930 | amber | HOLD |
| 22:45 | 56.4592 | 56.7431 | 56.0249 | 56.1654 | 56.6554 | 56.4619 | -0.0274 | 16.1 | 0.6948 | amber | HOLD |
| 23:00 | 56.1654 | 56.2845 | 55.8104 | 56.2359 | 56.5715 | 56.4413 | -0.0597 | 15.5 | 0.6791 | amber | HOLD |
| 23:15 | 56.2359 | 56.3782 | 55.6878 | 56.0067 | 56.4585 | 56.4018 | -0.0937 | 15.1 | 0.6799 | amber | HOLD |
| 23:30 | 56.0067 | 56.2011 | 55.8361 | 56.1527 | 56.3974 | 56.3792 | -0.1026 | 14.8 | 0.6574 | amber | HOLD |
| 23:45 | 56.1527 | 56.6142 | 56.0448 | 56.5395 | 56.4258 | 56.3937 | -0.0799 | 13.9 | 0.6511 | amber | HOLD |

## Appendix C: How sensitive the result is

Each table below re-runs the backtest on the same candle windows as Appendix A with one setting changed and everything else at its default (0.2% cost per side, ADX threshold 20, stop at 2 ATR, gate off unless stated). Figures are the rule's net result over the window. They come from `data/ledger.json`, field `sensitivity`.

### Cost per side

Rule net without the gate, then the gated result with the number of trades the gate took. The gate needs past moves bigger than twice the cost, so higher costs make it sit out more.

| Token | 0.1% net | 0.2% net | 0.3% net | 0.5% net | 0.1% gated (taken) | 0.2% gated (taken) | 0.3% gated (taken) | 0.5% gated (taken) |
|---|---|---|---|---|---|---|---|---|
| SOL | -13.3% | -17.4% | -21.2% | -28.5% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| JUP | -4.4% | -9.5% | -14.2% | -23.1% | -2.1% (1) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| BONK | -12.4% | -16.5% | -20.4% | -27.7% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| WIF | -0.2% | -3.9% | -7.5% | -14.3% | -8.8% (8) | -7.7% (5) | -6.9% (4) | -3.0% (1) |
| JTO | -36.8% | -40.9% | -44.7% | -51.5% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| RAY | -7.6% | -12.8% | -17.8% | -26.8% | -5.0% (3) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| PYTH | -8.6% | -12.9% | -16.9% | -24.6% | -8.5% (9) | -5.4% (5) | -2.0% (3) | -1.8% (2) |
| ORCA | -23.6% | -28.0% | -32.0% | -39.5% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| POPCAT | -14.2% | -19.2% | -23.9% | -32.6% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| RENDER | -21.1% | -24.9% | -28.6% | -35.4% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |

### Flat-market threshold (ADX)

A higher threshold calls more of the market flat, so the rule trades less. The default is 20.

| Token | ADX 15: trades | ADX 20: trades | ADX 25: trades | ADX 30: trades | ADX 15: net | ADX 20: net | ADX 25: net | ADX 30: net |
|---|---|---|---|---|---|---|---|---|
| SOL | 38 | 24 | 17 | 10 | -30.7% | -17.4% | -16.6% | -9.1% |
| JUP | 40 | 27 | 16 | 10 | -16.5% | -9.5% | -12.0% | -14.2% |
| BONK | 42 | 24 | 14 | 9 | -30.1% | -16.5% | -11.4% | -8.1% |
| WIF | 39 | 19 | 13 | 7 | -20.3% | -3.9% | +0.9% | -3.8% |
| JTO | 43 | 33 | 20 | 9 | -41.6% | -40.9% | -25.8% | -13.7% |
| RAY | 38 | 29 | 19 | 10 | -18.2% | -12.8% | -2.7% | -6.9% |
| PYTH | 34 | 24 | 15 | 10 | -7.9% | -12.9% | -8.4% | -13.0% |
| ORCA | 41 | 29 | 16 | 9 | -37.4% | -28.0% | -11.2% | -14.1% |
| POPCAT | 40 | 30 | 24 | 15 | -22.5% | -19.2% | -25.3% | -18.2% |
| RENDER | 40 | 25 | 15 | 9 | -28.9% | -24.9% | -16.6% | -14.1% |

### Stop distance

The stop sits this many ATRs under the entry. 99 ATR is effectively no stop. The column in brackets is how many trades the stop closed.

| Token | 1 ATR | 1.5 ATR | 2 ATR | 3 ATR | no stop |
|---|---|---|---|---|---|
| SOL | -20.5% (24) | -21.8% (18) | -17.4% (12) | -12.3% (4) | -6.8% (0) |
| JUP | -20.7% (34) | -16.9% (23) | -9.5% (19) | -12.2% (13) | -11.2% (0) |
| BONK | -24.3% (29) | -24.0% (25) | -16.5% (17) | -19.0% (11) | -22.6% (0) |
| WIF | -13.6% (26) | -9.3% (17) | -3.9% (11) | -8.8% (9) | -19.6% (0) |
| JTO | -31.6% (32) | -35.0% (27) | -40.9% (25) | -44.9% (20) | -43.5% (0) |
| RAY | -23.0% (35) | -28.0% (30) | -12.8% (18) | -17.5% (13) | -25.6% (0) |
| PYTH | -9.2% (21) | -18.3% (20) | -12.9% (15) | -15.4% (10) | -12.4% (0) |
| ORCA | -26.4% (31) | -24.2% (25) | -28.0% (20) | -28.9% (10) | -29.0% (0) |
| POPCAT | -29.4% (37) | -20.7% (22) | -19.2% (15) | -20.4% (9) | -22.6% (0) |
| RENDER | -26.7% (27) | -21.9% (18) | -24.9% (14) | -22.4% (8) | -27.6% (0) |

### The three strategies

The builder's three strategies on the same windows, with and without the gate. Each cell is net result, then trades in brackets. In the gated runs, shadow trades keep the gate learning from the trades it skipped.

| Token | Three-candle | Three-candle, gated | Trend | Trend, gated | DCA | DCA, gated |
|---|---|---|---|---|---|---|
| SOL | -17.4% (24) | +0.0% (0) | -7.3% (29) | +0.0% (0) | -45.6% (20) | +0.0% (0) |
| JUP | -10.3% (27) | +0.0% (0) | -23.0% (40) | +0.0% (0) | -58.9% (22) | +0.0% (0) |
| BONK | -16.5% (24) | +0.0% (0) | -34.4% (35) | +0.0% (0) | -52.3% (22) | +0.0% (0) |
| WIF | -4.4% (19) | -8.1% (5) | -13.9% (27) | -14.0% (10) | -40.2% (15) | +0.0% (0) |
| JTO | -40.9% (33) | +0.0% (0) | -45.9% (44) | +0.0% (0) | -58.4% (33) | +0.0% (0) |
| RAY | -12.8% (29) | +0.0% (0) | -29.4% (39) | -1.4% (1) | -56.0% (21) | +0.0% (0) |
| PYTH | -12.9% (24) | -5.4% (5) | -33.2% (33) | -1.4% (1) | -54.4% (24) | +0.0% (0) |
| ORCA | -28.0% (29) | +0.0% (0) | -30.2% (37) | +0.0% (0) | -40.0% (19) | +0.0% (0) |
| POPCAT | -19.2% (30) | +0.0% (0) | -26.1% (43) | +0.0% (0) | -46.1% (20) | +0.0% (0) |
| RENDER | -24.9% (25) | +0.0% (0) | -33.2% (34) | +0.0% (0) | -51.2% (22) | +0.0% (0) |

## Appendix D: Countries and their starting languages

These are the 180 countries in `lib/geo.ts`, with the languages the site can start in for a visitor from there, most common first. The first language is used unless the visitor's browser asks for another language on the same list. A country that is not listed falls back to the browser's language, then English.

| Code | Country | Languages, in order |
|---|---|---|
| AF | Afghanistan | Pashto (`ps`), Persian (`fa`) |
| AL | Albania | Albanian (`sq`) |
| DZ | Algeria | Arabic (`ar`), French (`fr`) |
| AD | Andorra | Catalan (`ca`) |
| AO | Angola | Portuguese (`pt`) |
| AR | Argentina | Spanish (`es`) |
| AM | Armenia | Armenian (`hy`) |
| AU | Australia | English (`en`) |
| AT | Austria | German (`de`) |
| AZ | Azerbaijan | Azerbaijani (`az`) |
| BH | Bahrain | Arabic (`ar`) |
| BD | Bangladesh | Bengali (`bn`) |
| BY | Belarus | Belarusian (`be`), Russian (`ru`) |
| BE | Belgium | Dutch (`nl`), French (`fr`), German (`de`) |
| BZ | Belize | English (`en`), Spanish (`es`) |
| BJ | Benin | French (`fr`) |
| BT | Bhutan | Dzongkha (`dz`), English (`en`) |
| BO | Bolivia | Spanish (`es`), Quechua (`qu`), Aymara (`ay`) |
| BA | Bosnia & Herzegovina | Bosnian (`bs`) |
| BW | Botswana | English (`en`), Tswana (`tn`) |
| BR | Brazil | Portuguese (`pt`) |
| BN | Brunei | Malay (`ms`) |
| BG | Bulgaria | Bulgarian (`bg`) |
| BF | Burkina Faso | French (`fr`) |
| BI | Burundi | Rundi (`rn`), French (`fr`) |
| KH | Cambodia | Khmer (`km`) |
| CM | Cameroon | French (`fr`), English (`en`) |
| CA | Canada | English (`en`), French (Canada) (`fr-CA`) |
| CV | Cape Verde | Portuguese (`pt`) |
| CF | Central African Republic | French (`fr`), Sango (`sg`) |
| TD | Chad | French (`fr`), Arabic (`ar`) |
| CL | Chile | Spanish (`es`) |
| CN | China | Chinese (Simplified) (`zh-CN`) |
| CO | Colombia | Spanish (`es`) |
| CG | Congo - Brazzaville | French (`fr`), Lingala (`ln`) |
| CD | Congo - Kinshasa | French (`fr`), Lingala (`ln`) |
| CR | Costa Rica | Spanish (`es`) |
| CI | Côte d’Ivoire | French (`fr`) |
| HR | Croatia | Croatian (`hr`) |
| CU | Cuba | Spanish (`es`) |
| CY | Cyprus | Greek (`el`), Turkish (`tr`) |
| CZ | Czechia | Czech (`cs`) |
| DK | Denmark | Danish (`da`) |
| DJ | Djibouti | French (`fr`), Arabic (`ar`), Somali (`so`) |
| DO | Dominican Republic | Spanish (`es`) |
| EC | Ecuador | Spanish (`es`), Quechua (`qu`) |
| EG | Egypt | Arabic (`ar`) |
| SV | El Salvador | Spanish (`es`) |
| GQ | Equatorial Guinea | Spanish (`es`) |
| ER | Eritrea | Tigrinya (`ti`), Arabic (`ar`) |
| EE | Estonia | Estonian (`et`) |
| SZ | Eswatini | English (`en`) |
| ET | Ethiopia | Amharic (`am`), Oromo (`om`), Tigrinya (`ti`) |
| FO | Faroe Islands | Faroese (`fo`) |
| FJ | Fiji | English (`en`), Fijian (`fj`) |
| FI | Finland | Finnish (`fi`), Swedish (`sv`) |
| FR | France | French (`fr`) |
| GA | Gabon | French (`fr`) |
| GM | Gambia | English (`en`) |
| GE | Georgia | Georgian (`ka`) |
| DE | Germany | German (`de`) |
| GH | Ghana | English (`en`), Twi (`ak`), Ewe (`ee`) |
| GR | Greece | Greek (`el`) |
| GL | Greenland | Kalaallisut (`kl`) |
| GT | Guatemala | Spanish (`es`) |
| GN | Guinea | French (`fr`) |
| GW | Guinea-Bissau | Portuguese (`pt`) |
| HT | Haiti | Haitian Creole (`ht`), French (`fr`) |
| HN | Honduras | Spanish (`es`) |
| HK | Hong Kong SAR China | Chinese (Traditional) (`zh-TW`), English (`en`) |
| HU | Hungary | Hungarian (`hu`) |
| IS | Iceland | Icelandic (`is`) |
| IN | India | Hindi (`hi`), English (`en`), Bengali (`bn`), Telugu (`te`), Marathi (`mr`), Tamil (`ta`), Urdu (`ur`), Gujarati (`gu`), Kannada (`kn`), Malayalam (`ml`), Odia (`or`), Punjabi (`pa`), Assamese (`as`) |
| ID | Indonesia | Indonesian (`id`), Javanese (`jw`), Sundanese (`su`) |
| IR | Iran | Persian (`fa`) |
| IQ | Iraq | Arabic (`ar`), Kurdish (Sorani) (`ckb`) |
| IE | Ireland | English (`en`), Irish (`ga`) |
| IL | Israel | Hebrew (`iw`), Arabic (`ar`) |
| IT | Italy | Italian (`it`) |
| JM | Jamaica | English (`en`) |
| JP | Japan | Japanese (`ja`) |
| JO | Jordan | Arabic (`ar`) |
| KZ | Kazakhstan | Kazakh (`kk`), Russian (`ru`) |
| KE | Kenya | English (`en`), Swahili (`sw`) |
| KW | Kuwait | Arabic (`ar`) |
| KG | Kyrgyzstan | Kyrgyz (`ky`), Russian (`ru`) |
| LA | Laos | Lao (`lo`) |
| LV | Latvia | Latvian (`lv`) |
| LB | Lebanon | Arabic (`ar`), French (`fr`) |
| LS | Lesotho | Sesotho (`st`), English (`en`) |
| LR | Liberia | English (`en`) |
| LY | Libya | Arabic (`ar`) |
| LI | Liechtenstein | German (`de`) |
| LT | Lithuania | Lithuanian (`lt`) |
| LU | Luxembourg | Luxembourgish (`lb`), French (`fr`), German (`de`) |
| MO | Macao SAR China | Chinese (Traditional) (`zh-TW`), Portuguese (`pt`) |
| MG | Madagascar | Malagasy (`mg`), French (`fr`) |
| MW | Malawi | English (`en`), Chichewa (`ny`) |
| MY | Malaysia | Malay (`ms`), English (`en`) |
| MV | Maldives | Dhivehi (`dv`) |
| ML | Mali | French (`fr`), Bambara (`bm`) |
| MT | Malta | Maltese (`mt`), English (`en`) |
| MR | Mauritania | Arabic (`ar`) |
| MU | Mauritius | Mauritian Creole (`mfe`), English (`en`), French (`fr`) |
| MX | Mexico | Spanish (`es`) |
| MD | Moldova | Romanian (`ro`) |
| MC | Monaco | French (`fr`) |
| MN | Mongolia | Mongolian (`mn`) |
| ME | Montenegro | Serbian (`sr`) |
| MA | Morocco | Arabic (`ar`), French (`fr`) |
| MZ | Mozambique | Portuguese (`pt`) |
| MM | Myanmar (Burma) | Myanmar (Burmese) (`my`) |
| NA | Namibia | English (`en`), Afrikaans (`af`) |
| NP | Nepal | Nepali (`ne`) |
| NL | Netherlands | Dutch (`nl`) |
| NZ | New Zealand | English (`en`), Maori (`mi`) |
| NI | Nicaragua | Spanish (`es`) |
| NE | Niger | French (`fr`), Hausa (`ha`) |
| NG | Nigeria | English (`en`), Hausa (`ha`), Yoruba (`yo`), Igbo (`ig`) |
| KP | North Korea | Korean (`ko`) |
| MK | North Macedonia | Macedonian (`mk`) |
| NO | Norway | Norwegian (`no`) |
| OM | Oman | Arabic (`ar`) |
| PK | Pakistan | Urdu (`ur`), English (`en`), Punjabi (`pa`) |
| PS | Palestinian Territories | Arabic (`ar`) |
| PA | Panama | Spanish (`es`) |
| PG | Papua New Guinea | English (`en`), Tok Pisin (`tpi`) |
| PY | Paraguay | Spanish (`es`), Guarani (`gn`) |
| PE | Peru | Spanish (`es`), Quechua (`qu`) |
| PH | Philippines | English (`en`), Filipino (`tl`), Cebuano (`ceb`) |
| PL | Poland | Polish (`pl`) |
| PT | Portugal | Portuguese (`pt`) |
| PR | Puerto Rico | Spanish (`es`), English (`en`) |
| QA | Qatar | Arabic (`ar`) |
| RO | Romania | Romanian (`ro`) |
| RU | Russia | Russian (`ru`) |
| RW | Rwanda | Kinyarwanda (`rw`), English (`en`), French (`fr`) |
| WS | Samoa | Samoan (`sm`), English (`en`) |
| SA | Saudi Arabia | Arabic (`ar`) |
| SN | Senegal | French (`fr`), Wolof (`wo`) |
| RS | Serbia | Serbian (`sr`) |
| SL | Sierra Leone | English (`en`), Krio (`kri`) |
| SG | Singapore | English (`en`), Chinese (Simplified) (`zh-CN`), Malay (`ms`), Tamil (`ta`) |
| SK | Slovakia | Slovak (`sk`) |
| SI | Slovenia | Slovenian (`sl`) |
| SO | Somalia | Somali (`so`), Arabic (`ar`) |
| ZA | South Africa | English (`en`), Afrikaans (`af`), Zulu (`zu`), Xhosa (`xh`) |
| KR | South Korea | Korean (`ko`) |
| SS | South Sudan | English (`en`) |
| ES | Spain | Spanish (`es`), Catalan (`ca`), Basque (`eu`), Galician (`gl`) |
| LK | Sri Lanka | Sinhala (`si`), Tamil (`ta`) |
| SD | Sudan | Arabic (`ar`), English (`en`) |
| SR | Suriname | Dutch (`nl`) |
| SE | Sweden | Swedish (`sv`) |
| CH | Switzerland | German (`de`), French (`fr`), Italian (`it`) |
| SY | Syria | Arabic (`ar`) |
| TW | Taiwan | Chinese (Traditional) (`zh-TW`) |
| TJ | Tajikistan | Tajik (`tg`), Russian (`ru`) |
| TZ | Tanzania | Swahili (`sw`), English (`en`) |
| TH | Thailand | Thai (`th`) |
| TL | Timor-Leste | Tetum (`tet`), Portuguese (`pt`) |
| TG | Togo | French (`fr`), Ewe (`ee`) |
| TO | Tonga | Tongan (`to`), English (`en`) |
| TT | Trinidad & Tobago | English (`en`) |
| TN | Tunisia | Arabic (`ar`), French (`fr`) |
| TR | Türkiye | Turkish (`tr`) |
| TM | Turkmenistan | Turkmen (`tk`) |
| UG | Uganda | English (`en`), Swahili (`sw`), Luganda (`lg`) |
| UA | Ukraine | Ukrainian (`uk`) |
| AE | United Arab Emirates | Arabic (`ar`) |
| GB | United Kingdom | English (`en`), Welsh (`cy`), Scots Gaelic (`gd`) |
| US | United States | English (`en`), Spanish (`es`) |
| UY | Uruguay | Spanish (`es`) |
| UZ | Uzbekistan | Uzbek (`uz`) |
| VA | Vatican City | Italian (`it`) |
| VE | Venezuela | Spanish (`es`) |
| VN | Vietnam | Vietnamese (`vi`) |
| YE | Yemen | Arabic (`ar`) |
| ZM | Zambia | English (`en`) |
| ZW | Zimbabwe | English (`en`), Shona (`sn`) |

## Appendix E: The 241 languages

Every language in the menu, with its Google Translate code. The last column lists the countries where it is the first choice, so a visitor from there starts in it.

| # | Language | Code | First choice in |
|---|---|---|---|
| 1 | English | `en` | Australia, Belize, Botswana, Canada, Eswatini, Fiji, Gambia, Ghana, Ireland, Jamaica, Kenya, Liberia, Malawi, Namibia, New Zealand, Nigeria, Papua New Guinea, Philippines, Sierra Leone, Singapore, South Africa, South Sudan, Trinidad & Tobago, Uganda, United Kingdom, United States, Zambia, Zimbabwe |
| 2 | Afrikaans | `af` |  |
| 3 | Albanian | `sq` | Albania |
| 4 | Amharic | `am` | Ethiopia |
| 5 | Arabic | `ar` | Algeria, Bahrain, Egypt, Iraq, Jordan, Kuwait, Lebanon, Libya, Mauritania, Morocco, Oman, Palestinian Territories, Qatar, Saudi Arabia, Sudan, Syria, Tunisia, United Arab Emirates, Yemen |
| 6 | Armenian | `hy` | Armenia |
| 7 | Assamese | `as` |  |
| 8 | Aymara | `ay` |  |
| 9 | Azerbaijani | `az` | Azerbaijan |
| 10 | Bambara | `bm` |  |
| 11 | Basque | `eu` |  |
| 12 | Belarusian | `be` | Belarus |
| 13 | Bengali | `bn` | Bangladesh |
| 14 | Bhojpuri | `bho` |  |
| 15 | Bosnian | `bs` | Bosnia & Herzegovina |
| 16 | Bulgarian | `bg` | Bulgaria |
| 17 | Catalan | `ca` | Andorra |
| 18 | Cebuano | `ceb` |  |
| 19 | Chichewa | `ny` |  |
| 20 | Chinese (Simplified) | `zh-CN` | China |
| 21 | Chinese (Traditional) | `zh-TW` | Hong Kong SAR China, Macao SAR China, Taiwan |
| 22 | Corsican | `co` |  |
| 23 | Croatian | `hr` | Croatia |
| 24 | Czech | `cs` | Czechia |
| 25 | Danish | `da` | Denmark |
| 26 | Dhivehi | `dv` | Maldives |
| 27 | Dogri | `doi` |  |
| 28 | Dutch | `nl` | Belgium, Netherlands, Suriname |
| 29 | Esperanto | `eo` |  |
| 30 | Estonian | `et` | Estonia |
| 31 | Ewe | `ee` |  |
| 32 | Filipino | `tl` |  |
| 33 | Finnish | `fi` | Finland |
| 34 | French | `fr` | Benin, Burkina Faso, Cameroon, Central African Republic, Chad, Congo - Brazzaville, Congo - Kinshasa, Côte d’Ivoire, Djibouti, France, Gabon, Guinea, Mali, Monaco, Niger, Senegal, Togo |
| 35 | Frisian | `fy` |  |
| 36 | Galician | `gl` |  |
| 37 | Georgian | `ka` | Georgia |
| 38 | German | `de` | Austria, Germany, Liechtenstein, Switzerland |
| 39 | Greek | `el` | Cyprus, Greece |
| 40 | Guarani | `gn` |  |
| 41 | Gujarati | `gu` |  |
| 42 | Haitian Creole | `ht` | Haiti |
| 43 | Hausa | `ha` |  |
| 44 | Hawaiian | `haw` |  |
| 45 | Hebrew | `iw` | Israel |
| 46 | Hindi | `hi` | India |
| 47 | Hmong | `hmn` |  |
| 48 | Hungarian | `hu` | Hungary |
| 49 | Icelandic | `is` | Iceland |
| 50 | Igbo | `ig` |  |
| 51 | Ilocano | `ilo` |  |
| 52 | Indonesian | `id` | Indonesia |
| 53 | Irish | `ga` |  |
| 54 | Italian | `it` | Italy, Vatican City |
| 55 | Japanese | `ja` | Japan |
| 56 | Javanese | `jw` |  |
| 57 | Kannada | `kn` |  |
| 58 | Kazakh | `kk` | Kazakhstan |
| 59 | Khmer | `km` | Cambodia |
| 60 | Kinyarwanda | `rw` | Rwanda |
| 61 | Konkani | `gom` |  |
| 62 | Korean | `ko` | North Korea, South Korea |
| 63 | Krio | `kri` |  |
| 64 | Kurdish (Kurmanji) | `ku` |  |
| 65 | Kurdish (Sorani) | `ckb` |  |
| 66 | Kyrgyz | `ky` | Kyrgyzstan |
| 67 | Lao | `lo` | Laos |
| 68 | Latin | `la` |  |
| 69 | Latvian | `lv` | Latvia |
| 70 | Lingala | `ln` |  |
| 71 | Lithuanian | `lt` | Lithuania |
| 72 | Luganda | `lg` |  |
| 73 | Luxembourgish | `lb` | Luxembourg |
| 74 | Macedonian | `mk` | North Macedonia |
| 75 | Maithili | `mai` |  |
| 76 | Malagasy | `mg` | Madagascar |
| 77 | Malay | `ms` | Brunei, Malaysia |
| 78 | Malayalam | `ml` |  |
| 79 | Maltese | `mt` | Malta |
| 80 | Maori | `mi` |  |
| 81 | Marathi | `mr` |  |
| 82 | Meiteilon (Manipuri) | `mni-Mtei` |  |
| 83 | Mizo | `lus` |  |
| 84 | Mongolian | `mn` | Mongolia |
| 85 | Myanmar (Burmese) | `my` | Myanmar (Burma) |
| 86 | Nepali | `ne` | Nepal |
| 87 | Norwegian | `no` | Norway |
| 88 | Odia | `or` |  |
| 89 | Oromo | `om` |  |
| 90 | Pashto | `ps` | Afghanistan |
| 91 | Persian | `fa` | Iran |
| 92 | Polish | `pl` | Poland |
| 93 | Portuguese | `pt` | Angola, Brazil, Cape Verde, Guinea-Bissau, Mozambique, Portugal |
| 94 | Punjabi | `pa` |  |
| 95 | Quechua | `qu` |  |
| 96 | Romanian | `ro` | Moldova, Romania |
| 97 | Russian | `ru` | Russia |
| 98 | Samoan | `sm` | Samoa |
| 99 | Sanskrit | `sa` |  |
| 100 | Scots Gaelic | `gd` |  |
| 101 | Sepedi | `nso` |  |
| 102 | Serbian | `sr` | Montenegro, Serbia |
| 103 | Sesotho | `st` | Lesotho |
| 104 | Shona | `sn` |  |
| 105 | Sindhi | `sd` |  |
| 106 | Sinhala | `si` | Sri Lanka |
| 107 | Slovak | `sk` | Slovakia |
| 108 | Slovenian | `sl` | Slovenia |
| 109 | Somali | `so` | Somalia |
| 110 | Spanish | `es` | Argentina, Bolivia, Chile, Colombia, Costa Rica, Cuba, Dominican Republic, Ecuador, El Salvador, Equatorial Guinea, Guatemala, Honduras, Mexico, Nicaragua, Panama, Paraguay, Peru, Puerto Rico, Spain, Uruguay, Venezuela |
| 111 | Sundanese | `su` |  |
| 112 | Swahili | `sw` | Tanzania |
| 113 | Swedish | `sv` | Sweden |
| 114 | Tajik | `tg` | Tajikistan |
| 115 | Tamil | `ta` |  |
| 116 | Tatar | `tt` |  |
| 117 | Telugu | `te` |  |
| 118 | Thai | `th` | Thailand |
| 119 | Tigrinya | `ti` | Eritrea |
| 120 | Tsonga | `ts` |  |
| 121 | Turkish | `tr` | Türkiye |
| 122 | Turkmen | `tk` | Turkmenistan |
| 123 | Twi | `ak` |  |
| 124 | Ukrainian | `uk` | Ukraine |
| 125 | Urdu | `ur` | Pakistan |
| 126 | Uyghur | `ug` |  |
| 127 | Uzbek | `uz` | Uzbekistan |
| 128 | Vietnamese | `vi` | Vietnam |
| 129 | Welsh | `cy` |  |
| 130 | Xhosa | `xh` |  |
| 131 | Yiddish | `yi` |  |
| 132 | Yoruba | `yo` |  |
| 133 | Zulu | `zu` |  |
| 134 | Abkhaz | `ab` |  |
| 135 | Acehnese | `ace` |  |
| 136 | Acholi | `ach` |  |
| 137 | Afar | `aa` |  |
| 138 | Alur | `alz` |  |
| 139 | Avar | `av` |  |
| 140 | Awadhi | `awa` |  |
| 141 | Balinese | `ban` |  |
| 142 | Baluchi | `bal` |  |
| 143 | Baoule | `bci` |  |
| 144 | Bashkir | `ba` |  |
| 145 | Batak Karo | `btx` |  |
| 146 | Batak Simalungun | `bts` |  |
| 147 | Batak Toba | `bbc` |  |
| 148 | Bemba | `bem` |  |
| 149 | Betawi | `bew` |  |
| 150 | Bikol | `bik` |  |
| 151 | Breton | `br` |  |
| 152 | Buryat | `bua` |  |
| 153 | Cantonese | `yue` |  |
| 154 | Chamorro | `ch` |  |
| 155 | Chechen | `ce` |  |
| 156 | Chuukese | `chk` |  |
| 157 | Chuvash | `cv` |  |
| 158 | Crimean Tatar | `crh` |  |
| 159 | Dari | `fa-AF` |  |
| 160 | Dinka | `din` |  |
| 161 | Dyula | `dyu` |  |
| 162 | Dzongkha | `dz` | Bhutan |
| 163 | Faroese | `fo` | Faroe Islands |
| 164 | Fijian | `fj` |  |
| 165 | Fon | `fon` |  |
| 166 | French (Canada) | `fr-CA` |  |
| 167 | Friulian | `fur` |  |
| 168 | Fulani | `ff` |  |
| 169 | Ga | `gaa` |  |
| 170 | Hakha Chin | `cnh` |  |
| 171 | Hiligaynon | `hil` |  |
| 172 | Hunsrik | `hrx` |  |
| 173 | Iban | `iba` |  |
| 174 | Inuktut | `iu` |  |
| 175 | Jamaican Patois | `jam` |  |
| 176 | Jingpo | `kac` |  |
| 177 | Kalaallisut | `kl` | Greenland |
| 178 | Kanuri | `kr` |  |
| 179 | Kapampangan | `pam` |  |
| 180 | Khasi | `kha` |  |
| 181 | Kiga | `cgg` |  |
| 182 | Kikongo | `kg` |  |
| 183 | Kituba | `ktu` |  |
| 184 | Kokborok | `trp` |  |
| 185 | Komi | `kv` |  |
| 186 | Latgalian | `ltg` |  |
| 187 | Ligurian | `lij` |  |
| 188 | Limburgish | `li` |  |
| 189 | Lombard | `lmo` |  |
| 190 | Luo | `luo` |  |
| 191 | Madurese | `mad` |  |
| 192 | Makassar | `mak` |  |
| 193 | Malay (Jawi) | `ms-Arab` |  |
| 194 | Mam | `mam` |  |
| 195 | Manx | `gv` |  |
| 196 | Marshallese | `mh` |  |
| 197 | Marwadi | `mwr` |  |
| 198 | Mauritian Creole | `mfe` | Mauritius |
| 199 | Meadow Mari | `chm` |  |
| 200 | Minang | `min` |  |
| 201 | Nahuatl (Eastern Huasteca) | `nhe` |  |
| 202 | Ndau | `ndc-ZW` |  |
| 203 | Ndebele (South) | `nr` |  |
| 204 | Nepalbhasa (Newari) | `new` |  |
| 205 | NKo | `nqo` |  |
| 206 | Nuer | `nus` |  |
| 207 | Occitan | `oc` |  |
| 208 | Ossetian | `os` |  |
| 209 | Pangasinan | `pag` |  |
| 210 | Papiamento | `pap` |  |
| 211 | Punjabi (Shahmukhi) | `pa-Arab` |  |
| 212 | Q'eqchi' | `kek` |  |
| 213 | Romani | `rom` |  |
| 214 | Rundi | `rn` | Burundi |
| 215 | Sami (North) | `se` |  |
| 216 | Sango | `sg` |  |
| 217 | Santali | `sat` |  |
| 218 | Seychellois Creole | `crs` |  |
| 219 | Shan | `shn` |  |
| 220 | Sicilian | `scn` |  |
| 221 | Silesian | `szl` |  |
| 222 | Tibetan | `bo` |  |
| 223 | Tiv | `tiv` |  |
| 224 | Tok Pisin | `tpi` |  |
| 225 | Tongan | `to` | Tonga |
| 226 | Tswana | `tn` |  |
| 227 | Tulu | `tcy` |  |
| 228 | Tumbuka | `tum` |  |
| 229 | Tuvan | `tyv` |  |
| 230 | Udmurt | `udm` |  |
| 231 | Venda | `ve` |  |
| 232 | Venetian | `vec` |  |
| 233 | Waray | `war` |  |
| 234 | Wolof | `wo` |  |
| 235 | Yakut | `sah` |  |
| 236 | Yucatec Maya | `yua` |  |
| 237 | Zapotec | `zap` |  |
| 238 | Tamazight | `ber` |  |
| 239 | Tamazight (Tifinagh) | `zgh` |  |
| 240 | Tahitian | `ty` |  |
| 241 | Tetum | `tet` | Timor-Leste |

---

# Bahasa Indonesia

## Status

Semua yang ada dalam tabel ini telah diperiksa terhadap sistem yang berjalan pada 12 Desember 2026, bukan disalin dari rencana.

| Part | State | How it was checked |
|---|---|---|
| Website and dashboard | Live at https://ambertick.vercel.app, production deployment `READY` | HTTP 200 pada `/`, `/app`, `/api/status`, dan `/demo.mp4` |
| CoinGecko API | Key accepted on the server, 15‑minute on‑chain candles for 10 tokens | `GET /api/status` reports `CoinGecko API: key accepted` |
| Jupiter quote | Live quote for 250 USDC into each token, used as the swap cost | `GET /api/status` reports `1 USDC = 0.01715 SOL` at check time |
| Jupiter swap build and mainnet simulation | Unsigned transaction built for the connected wallet, simulated on mainnet RPC | `POST /api/swap` returns a base64 transaction and a simulation block |
| Solana mainnet RPC | Reachable | `GET /api/status` reports the current slot |
| Devnet receipts | 11 receipts: one per token for the 17:15 UTC candle of 11 December 2026, and a SOL SKIP for the 14:45 UTC candle of 12 December 2026 | Read back from devnet with `getSignaturesForAddress` and `getTransaction` |
| Plain‑English explanation | Groq `openai/gpt-oss-20b`, falls back to the engine's own reason | `GET /api/explain?symbol=SOL` returns `source: "groq"` |
| Tests | 17 of 17 pass: 11 engine, 6 starting‑language | `npm test` (Node's built‑in test runner) |
| Type check and lint | Clean | `tsc --noEmit`, `eslint app components lib launcher` |
| Production build | Compiles with Next.js 16.5.1 (Turbopack) | `next build` |
| Demo video | 1920 × 1080, 30 fps, 147.7 s, H.264 and AAC, 55 English captions | `ffprobe` and a full decode with `ffmpeg -f null` |
| Trading with real money | Only when you approve a swap in your own wallet. New bots default to paper. | By design: the server has no signing key for mainnet |

## Contents

- [The problem](#the-problem-1)
- [What Ambertick is, and what it is not](#what-ambertick-is-and-what-it-is-not-1)
- [Uji 31 hari](#uji-31-hari)
- [How a signal is made, every 15 minutes](#how-a-signal-is-made-every-15-minutes-1)
- [The engine, formula by formula](#the-engine-formula-by-formula-1)
- [The three strategies](#the-three-strategies-2)
- [How the backtests fill trades](#how-the-backtests-fill-trades-1)
- [How the CoinGecko API is used](#how-the-coingecko-api-is-used-1)
- [How Solana is used](#how-solana-is-used-1)
- [Devnet receipts: format and how to verify one](#devnet-receipts-format-dan-cara-memverifikasi-satu)
- [The website](#situs-web)
- [The dashboard, page by page](#dasbor-halaman-demi-halaman)
- [Bots: data, lifecycle and limits](#bots-data-lifecycle-and-limits-1)
- [Fees](#biaya)
- [HTTP API reference](#http-api-reference-1)
- [Running it on your own machine](#menjalankannya-di-mesin-anda-sendiri)
- [Environment variables](#environment-variables-1)
- [npm scripts](#npm-scripts-1)
- [The launcher](#the-launcher-1)
- [The paper loop](#the-paper-loop-1)
- [Tests](#tests-1)
- [Deploying your own copy](#deploying-your-own-copy-1)
- [Architecture](#architecture-1)
- [Repository layout](#repository-layout-1)
- [Languages](#languages-1)
- [Design and accessibility](#design-and-accessibility-1)
- [Security and trust model](#security-and-trust-model-1)
- [Limitations](#limitations-1)
- [Troubleshooting](#troubleshooting-1)
- [FAQ](#faq-1)
- [Glossary](#glossary-1)
- [Changelog](#changelog-1)
- [Credits and data sources](#credits-and-data-sources-1)
- [Disclaimer](#disclaimer-1)

---

## The problem

Bot perdagangan ritel biasanya melakukan BUY pada saat pola muncul. Pada chart 15‑menit kebiasaan ini mahal. Pergerakan yang ditangkap pola jangka pendek biasanya hanya beberapa persepuluh persen, dan swap pada DEX Solana memerlukan biaya pada saat masuk dan lagi pada saat keluar: dampak harga terhadap pool, slippage antara quote dan fill, serta fee pool itu sendiri. Ketika pergerakan lebih kecil daripada round‑trip, setiap sinyal yang “berhasil” tetap merugi.

Ambertick dibangun berdasarkan pengamatan itu. Selama sebulan dari 10 November hingga 11 Desember 2026, pada candle 15‑menit dari CoinGecko API untuk sepuluh token Solana yang likuid:

| Approach | Average result per token |
|---|---|
| Holding the token for the whole month | −33.2% |
| The raw three-candle rule, 0.2% cost per swap side | −18.6% |
| The same rule with Ambertick's cost check | −1.3% |

Aturan tersebut tidak menghasilkan uang pada bulan itu. Tidak ada strategi long‑only yang berhasil, karena kesepuluh token tersebut turun antara 24.8% dan 56.4%. Apa yang dilakukan cost check adalah menolak 254 dari 264 trade karena pergerakan sebelum mereka belum menutupi biaya swap, dan penolakan itu menyelamatkan sebagian besar kerugian yang diberikan aturan mentah. Halaman landing menyatakan dengan jelas: bulan lalu, tidak melakukan apa‑apa adalah trade yang menang.

Bagian yang menarik bagi trader bukanlah judulnya. Yang penting adalah pemeriksaan ini murah untuk dihitung, hanya menggunakan informasi yang ada pada saat setiap perdagangan, dan dapat ditampilkan di layar sebelum Anda mengklik apa pun: biaya round‑trip langsung dari quote Jupiter di samping pergerakan rata‑rata yang ditangkap pola pada pool tersebut.

## What Ambertick is, and what it is not

Ambertick adalah:

- Sebuah sinyal engine yang mewarnai setiap candle 15‑menit yang tertutup menjadi hijau, merah, atau amber dari dua moving average dan histogram MACD, mengabaikan pasar datar menggunakan ADX, dan membaca BUY atau SELL dari tiga warna terakhir.
- Sebuah cost check yang memberi harga swap dengan quote Jupiter langsung untuk 250 USDC dan membandingkannya dengan pergerakan rata‑rata yang ditangkap aturan yang sama pada pool yang sama selama sebulan terakhir.
- Sebuah dashboard dengan sepuluh token, pembuat bot dengan tiga strategi, backtests yang menjalankan strategi yang sama dengan dan tanpa cost check, jurnal perdagangan, batas risiko, dan halaman fee.
- Sebuah cara non‑custodial untuk menindaklanjuti sinyal: server membangun swap Jupiter nyata untuk alamat wallet Anda, mensimulasikannya di mainnet, dan mengirimkannya kembali tanpa tanda tangan. Wallet Anda meminta Anda untuk menyetujuinya, atau tidak.
- Sebuah catatan publik. Setiap sinyal dapat disegel di Solana devnet dengan program SPL Memo. Memo menyimpan token, candle, warna, aksi, harga, dan sidik jari SHA‑256 dari candle‑candle, serta waktu blok yang menunjukkan bahwa memo ditulis sebelum candle berikutnya ditutup.
- Sebuah peluncur lokal kecil yang menjalankan board dan loop mode paper di komputer Anda sendiri, tanpa ketergantungan tambahan.

Ambertick bukan:

- Custodial. Tidak ada deposit, tidak ada kunci API exchange, dan tidak ada kunci pribadi di server untuk mainnet. Satu‑satunya kunci yang dapat disimpan server adalah penandatangan devnet opsional untuk receipt.
- Auto‑trader dengan uang Anda. Bot dalam mode wallet‑approval hanya dapat meminta. Bot dalam mode paper tidak pernah menyentuh wallet.
- Janji profit. Pengujian 31‑hari di atas kehilangan uang pada setiap token dengan aturan mentah. Cost check mengurangi kerugian; tidak mengubahnya menjadi keuntungan.
- Sistem high‑frequency. Ia bertindak sekali per candle 15‑menit yang tertutup, setelah CoinGecko mengindeksnya.
- Nasihat investasi.

## Paper run: bot yang trading sendiri

Bot paper (`bot/paper.mjs`) berjalan di cloud lewat GitHub Actions, jadi tetap jalan walau tidak ada komputer yang menyala. Workflow `.github/workflows/paper.yml` dijadwalkan setiap 5 menit dan bekerja paling banyak sekali per candle 15 menit yang sudah ditutup. Setiap putaran, bot ini:

1. meminta `/api/signal` untuk kesepuluh token, yang membaca candle tertutup dari CoinGecko dan biaya swap dari quote Jupiter langsung;
2. menjalankan dua buku paper: **Ambertick** mengikuti pemeriksaan biaya, **Every signal** mengambil setiap buy hijau-hijau-amber;
3. mengisi buy pada harga langsung ditambah biaya per sisi dari quote, sell pada harga dikurangi biaya itu, dan stop 2 ATR di bawah harga masuk;
4. menyegel keputusan di Solana devnet lewat `POST /api/receipt`, sehingga setiap putaran punya block time on-chain;
5. meng-commit state baru ke branch `paper-data`, satu commit per putaran, sehingga riwayat setiap putaran terbuka untuk umum: https://github.com/VBryanKwandou/ambertick/commits/paper-data

Halaman dashboard **Paper run** (`/app/paper`) membaca branch itu langsung dan menampilkan kedua buku, setiap keputusan, dan tautan ke setiap receipt devnet di Solana Explorer. Setiap run job tercantum di https://github.com/VBryanKwandou/ambertick/actions/workflows/paper.yml. GitHub tidak menjanjikan menit yang tepat untuk pemicu `schedule`: antara 18 Desember 23:59 dan 19 Desember 10:35 UTC job ini mulai 17 kali, rata-rata berjarak 40 menit, jadi sebagian candle 15 menit tidak punya putaran. Untuk menjalankan loop yang sama di komputer sendiri, pakai `npm run paper`; skrip itu menulis `data/paper-run.json` dan `public/paper-run.json`.

Repositori pindah ke alamat sekarang pada 18 Desember 2026. File state ikut dipindahkan, jadi riwayat publik memuat putaran pertama tanggal 13 Desember lalu berlanjut sejak 18 Desember 23:59 UTC. Putaran di antara dua titik itu tidak ada di branch.

## Uji 31 hari

Angka di halaman landing, deck, video, dan README ini berasal dari satu jendela tetap: 3.000 candle 15 menit yang sudah tutup per token, berakhir 11 Desember 2026 12:45 UTC, pool yang tercantum di bawah, dan **biaya 0,2% per sisi (0,4% pulang-pergi)**. Aplikasi live mengembalikan angka yang sama: `GET https://ambertick.vercel.app/api/backtest` (sepuluh token dan rata-ratanya) atau `?symbol=WIF` untuk satu token. Siapa pun yang punya kunci API CoinGecko bisa membangunnya ulang dengan `npm run proof`, yang memakai jendela yang sama dan menulis `data/proof.json`.

### Method

| Choice | Value | Why |
|---|---|---|
| Tokens | SOL, JUP, BONK, WIF, JTO, RAY, PYTH, ORCA, POPCAT, RENDER | Sepuluh token Solana likuid meliputi mayor, DeFi, dan meme coin |
| Pool | Untuk setiap token, pool pertama dari CoinGecko's `tokens/{mint}/pools` yang token dasarnya adalah token itu sendiri; pool pertama secara keseluruhan jika tidak ada yang cocok | Pool terdalam adalah tempat swap ritel sebenarnya akan mengarahkan sebagian besar ukuran order |
| Candles | OHLCV 15‑menit dari endpoint on‑chain CoinGecko, `aggregate=15`, `currency=usd`, `token={mint}` | Perdagangan DEX di Solana, dipatok dalam USD untuk token, bukan untuk pasangnya |
| History | Halaman 1.000 candle dipaginasi mundur dari 11 Des 2026 12:45 UTC dengan `before_timestamp`, de-duplikasi berdasarkan timestamp, diurutkan, 3.000 candle tutup terakhir disimpan | 3.000 candle per token, sekitar 31 hari pada pool tanpa celah |
| Cost | 0.2% per sisi swap, tetap | Angka tetap membuat sepuluh token dapat dibandingkan; aplikasi live menggunakan biaya Jupiter yang terukur |
| Entry | Open candle setelah BUY | Tanpa look‑ahead: candle sinyal telah ditutup sebelum order ada |
| Exit | Open candle setelah SELL, atau stop | Aturan yang sama pada saat keluar |
| Stop | 2 × ATR(14) di bawah entry, terisi pada nilai yang lebih rendah antara stop dan open berikutnya | Gap melalui stop terisi pada open, bukan pada harga yang tidak pernah diperdagangkan |
| Fee | 0.5% dari profit baru di atas high-water mark | Termasuk dalam hasil aturan, sebagaimana yang dilihat pengguna berbayar |
| Cost check | Walk‑forward: BUY hanya diambil jika setidaknya 3 trade sebelumnya pada pool yang sama telah ditutup sebelumnya dan rata‑rata pergerakan sebelum biaya lebih besar daripada round trip, 0.4% | Tidak menggunakan informasi dari masa depan |
| Parameters | EMA 9 dan 21, MACD 12, 26 dan 9, ADX 14 dengan ambang datar 20, ATR 14 | Ditentukan sebelum backtest, tidak dicari untuk hasil terbaik |

Jendela berakhir 11 Desember 2026 pukul 12:45 UTC. Untuk sebagian besar pool jendela mulai 10 November 2026. CoinGecko menghilangkan interval 15 menit tanpa perdagangan, sehingga pada pool tipis 3.000 candle yang sama tersebar lebih banyak hari; pool JUP di Meteora mencakup 48.1 hari. Pada WIF cost check memperburuk hasil: −3,9% tanpa cek, −7,7% dengan cek.

### Results per token

"Rule alone" adalah aturan tiga‑candle dengan stop dan fee. "With check" adalah trade yang sama setelah difilter oleh walk‑forward cost check. "Skipped would have made" adalah hasil terkompaun hanya dari trade yang ditolak oleh check.

| Token | Pool (DEX) | Likuiditas (USD) | Hari | Perdagangan | win rate | Rule alone | Holding | Worst drop, rule | Average move before costs | Check: taken / skipped | With check | Skipped would have made |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| SOL | SOL / USDC (Orca) | 14,173,142 | 31.2 | 24 | 21% | −17.4% | −31.6% | 19.2% | −0.37% | 0 / 24 | 0.0% | −17.4% |
| JUP | JUP / SOL (Meteora) | 1,326,123 | 48.1 | 27 | 22% | −9.5% | −33.6% | 21.2% | +0.12% | 0 / 27 | 0.0% | −9.5% |
| BONK | Bonk / SOL (Orca) | 180,609 | 31.2 | 24 | 25% | −16.5% | −33.6% | 22.3% | −0.30% | 0 / 24 | 0.0% | −16.5% |
| WIF | $WIF / SOL (Raydium) | 3,244,557 | 34.7 | 19 | 26% | −3.9% | −28.7% | 13.7% | +0.25% | 5 / 14 | −7.7% | +4.1% |
| JTO | JTO / JitoSOL (Orca) | 457,293 | 34.9 | 33 | 15% | −40.9% | −56.4% | 41.4% | −1.18% | 0 / 33 | 0.0% | −40.9% |
| RAY | RAY / USDC (Raydium) | 5,228,351 | 32.6 | 29 | 28% | −12.8% | −31.4% | 18.7% | −0.01% | 0 / 29 | 0.0% | −12.8% |
| PYTH | PYTH / SOL 0.25% (Raydium CLMM) | 247,857 | 33.5 | 24 | 25% | −12.9% | −34.4% | 16.4% | −0.13% | 5 / 19 | −5.4% | −7.8% |
| ORCA | ORCA / SOL (Orca) | 342,625 | 31.5 | 29 | 14% | −28.0% | −24.8% | 28.0% | −0.70% | 0 / 29 | 0.0% | −28.0% |
| POPCAT | POPCAT / SOL (Raydium) | 1,940,191 | 32.6 | 30 | 20% | −19.2% | −27.4% | 19.2% | −0.29% | 0 / 30 | 0.0% | −19.2% |
| RENDER | RENDER / SOL 0.25% (Raydium CLMM) | 226,758 | 33.1 | 25 | 24% | −24.9% | −30.3% | 24.9% | −0.73% | 0 / 25 | 0.0% | −24.9% |
| **Average of 10** | | | | **26.4** | **22%** | **−18.6%** | **−33.2%** | **22.5%** | **−0.33%** | **10 / 254 in total** | **−1.3%** | |

Rata‑rata tersebut merupakan rata‑rata sederhana dari sepuluh token, bukan portofolio. Sebuah portofolio yang membagi uang secara merata ke sepuluh pool dan melakukan rebalancing akan menghasilkan angka yang sedikit berbeda.

### Membaca tabel token per token

- **SOL.** Pool terdalam dalam kumpulan ini, 14.2 juta USD di Orca. Aturan ini melakukan 24 trade dan menang di 21% di antaranya. Rata-rata pergerakan sebelum biaya adalah −0.37%, artinya pola ini menangkap pergerakan yang merugi bahkan sebelum ada yang membayar swap. Pemeriksaan melewati (SKIP) ke-24 trade itu.
- **JUP.** One of only two tokens where the average move before costs was positive, +0.12%. That is still far below a 0.4% round trip, so the check skipped all 27 trades and the rule's −9.5% never happened. The Meteora pool has gaps, which is why 3,000 candles cover 48.1 days.
- **BONK.** The thinnest pool of the ten, 181 thousand USD. On a pool this size the live Jupiter cost for 250 USDC is usually higher than the 0.2% used in the test, so the real result of trading it would have been worse than −16.5%.
- **WIF.** The month the check was wrong, and the page says so. Early WIF trades averaged more than the round trip, so the check let 5 trades through. Those 5 lost 7.7% together, while the raw rule over all 19 trades lost only 3.9%. The 14 trades it refused would have made +4.1%. The check is a filter on cost. It does not predict the next trade.
- **JTO.** The worst month in the set: holding lost 56.4%, the rule lost 40.9% over 33 trades with a 15% win rate and a 41.4% worst drop. The pool pairs JTO with JitoSOL, so part of the move on the chart is the price of staked SOL.
- **RAY.** An average move before costs of −0.01%. The pattern caught nothing at all, and each of the 29 round trips paid the swap cost for it.
- **PYTH.** The second token where the check took trades: 5 taken for −5.4%. Here the check still helped against the raw rule (−12.9%), and the 19 trades it refused would have lost 7.8% more.
- **ORCA.** The one token where the raw rule did worse than holding: −28.0% against −24.8%, with a 14% win rate. A rule that trades 29 times in a falling month adds its costs to the fall.
- **POPCAT.** 30 trades, 20% wins, −19.2% against −27.4% for holding.
- **RENDER.** −24.9% for the rule against −30.3% for holding, with an average move before costs of −0.73%.

### Apa yang tidak ditunjukkan oleh tes

- One month, one direction. Every token fell. A rising month would give the rule more winning trades and give holding a positive number, and the check would let more trades through.
- Long only. The rule never shorts. A SELL closes a position; it does not open one.
- A fixed cost. The live app measures the cost per token every minute. In the test, a thin pool like BONK pays the same 0.2% as SOL, which flatters the thin pools.
- No search for parameters. The indicator lengths were fixed before the run. That avoids fitting the past, and it also means nobody tuned the rule to look good.
- Ten tokens is a small sample. The script makes it easy to add more: add a mint to the `TOKENS` map in `scripts/proof.mjs`.

### Jalankan sendiri

```bash
git clone https://github.com/VBryanKwandou/ambertick
cd ambertick
npm install
echo "COINGECKO_API_KEY=your-key" > .env.local
npm run proof
```

Skrip mencetak tabel ke konsol dan menulis `data/proof.json`. Skrip melakukan 5 panggilan CoinGecko per token (satu pencarian pool, empat halaman candle), 50 panggilan untuk seluruh set, dan mencoba kembali dengan penundaan yang meningkat ketika API menjawab 429.

## How a signal is made, every 15 minutes

The same pipeline runs for the signal page, the overview watchlist, the bots, the paper loop and the receipts. It lives in `lib/market.ts` (network and caching) and `lib/engine.mjs` (pure maths, no network).

1. **Find the pool.** Ask CoinGecko for the token's pools and keep the first one whose base token is the token itself. The answer is cached for 6 hours per server instance.
2. **Load the candles.** The first request for a pool downloads 3 pages of 1,000 fifteen-minute candles, about 31 days. Every later request asks only for the newest 8 candles and merges them in by timestamp, keeping at most 3,000. The merged list is cached until the next 15-minute candle closes, plus 20 seconds for CoinGecko's indexer to catch up.
3. **Drop the candle that is still forming.** Only candles whose close time, `t + 900` seconds, is already in the past are used. A signal is never computed from a half-built candle.
4. **Colour every candle.** Green when the 9-period EMA is above the 21-period EMA and the MACD histogram is positive and not shrinking. Red when the EMA order is the other way and the histogram is negative and not rising. Amber for everything else: the trend is still there but momentum is fading. The first 34 candles stay uncoloured while the indicators warm up.
5. **Check for a flat market.** If ADX(14) on the last candle is below 20, the market has no direction. The signal is HOLD whatever the colours say, and the chart draws those candles faded.
6. **Read the pattern on the last three closed candles.** Green, green, amber is a BUY: two strong up candles, then the push paused, so the rule buys the pause inside an uptrend. Red, red, amber is a SELL: two strong down candles, then the drop paused, so the rule exits before the next leg down. Anything else is HOLD. With fewer than three candles the answer is WAIT.
7. **Price the swap.** Ask Jupiter for a quote of 250 USDC into the token with 0.5% slippage allowed. Compare the tokens Jupiter would deliver with the tokens the CoinGecko price says 250 USDC should buy. The shortfall, plus a 0.05% allowance, is the cost of one swap side, kept between 0.05% and 5%. The quote is cached for 60 seconds per token.
8. **Backtest the rule on this pool** over the cached month, with that live cost on both sides.
9. **Apply the cost check.** A BUY becomes SKIP when the pool has fewer than 3 past trades, or when the average move those trades caught before costs is not larger than the round trip, twice the cost per side. SELL and HOLD pass through unchanged.
10. **You decide.** The page shows the action, the reason in plain words, the cost check, and three ways to act: a paper trade, a real Jupiter swap that your wallet must approve, or a receipt sealed on devnet.

### A real example: SOL, 12 December 2026, the 14:30 UTC candle

This is the response the live app returned at 14:48:13 UTC, after the 14:30 to 14:45 candle had closed.

| Step | Apa yang dilihat engine |
|---|---|
| Pool | SOL / USDC di Orca, `Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE`, likuiditas 14.36 juta USD, 51.3 juta USD diperdagangkan dalam 24 jam |
| Candles | 3,000 diambil pada cold start ini, 2,998 dipertahankan setelah de‑duplikasi |
| 14:00 candle | EMA9 57.9716 di atas EMA21 57.9340, tetapi histogram MACD adalah −0.0035, jadi **amber** |
| 14:15 candle | EMA9 57.9969 di atas EMA21 57.9489, histogram +0.0029 dan naik, jadi **green** |
| 14:30 candle | EMA9 58.0259 di atas EMA21 57.9664, histogram +0.0091, lebih besar dari +0.0029, jadi **green** |
| ADX(14) | 28.33, di atas 20, sehingga pasar sedang tren dan pola dihitung |
| Pattern | amber, green, green: bukan green‑green‑amber maupun red‑red‑amber, jadi **HOLD** |
| Price | 58.12143 USD, penutupan candle CoinGecko terbaru |
| Expected for 250 USDC | 250 / 58.12143 = 4.301340 SOL |
| Jupiter quote | 4.298325 SOL melalui BisonFi, price impact 0.020% |
| Shortfall | 1 − 4.298325 / 4.301340 = 0.0701% |
| Cost per side | 0.0701% + 0.05% allowance = 0.1201% |
| Round trip | 0.2402% |
| Past trades on this pool | 23 dalam 31.2 hari, 21.7% menang, rata‑rata pergerakan sebelum biaya −0.365% |
| Cost check | Tidak diperlukan untuk HOLD. Jika candle berikutnya menjadi amber, BUY akan menjadi SKIP, karena −0.365% tidak lebih besar dari 0.240% |
| Next refresh | 727 detik kemudian, pada 15:00:20 UTC: penutupan berikutnya ditambah 20 detik |

Candle berikut berubah menjadi amber. Pada pukul 15:03 UTC candle 14:45 ditutup dengan warna hijau, hijau, amber, ADX sebesar 28.43, dan pola mentah mengatakan BUY. Jupiter kini mengutip 4.307427 SOL untuk 250 USDC, sehingga biaya sebesar 0.0964% per sisi dan 0.193% round trip. 23 perdagangan sebelumnya pada pool ini masih rata‑rata −0.365% sebelum biaya, yang tidak lebih besar dari 0.193%, sehingga papan menampilkan **SKIP** dengan alasan mesin:

Perdagangan sebelumnya menghasilkan -0.37% rata-rata sebelum biaya. Sebuah swap saat ini biaya sekitar 0.19% pulang‑pergi, sehingga perdagangan kemungkinan besar akan merugi.

SKIP itu disegel pada devnet pada 15:03:54 UTC. receipt dijelaskan dalam [Devnet receipts](#devnet-receipts-format-dan-cara-memverifikasi-satu).

## The engine, formula by formula

Semua kode indikator berada di `lib/engine.mjs`, sekitar 350 baris tanpa dependensi. Kode ini dibagikan oleh aplikasi web, loop mode paper, skrip bukti, dan pengujian, sehingga angka yang ditampilkan di layar dan angka dalam pengujian berasal dari fungsi yang sama. Sebuah candle adalah array yang dikembalikan oleh CoinGecko: `[timestampSeconds, open, high, low, close, volumeUsd]`, urutan dari yang paling lama.

### Parameter tetap

| Name | Value | Used for |
|---|---|---|
| `emaFast` | 9 | Rata‑rata bergerak cepat dari penutupan |
| `emaSlow` | 21 | Rata‑rata bergerak lambat dari penutupan |
| MACD | 12, 26, 9 | Tanda dan arah histogram |
| `adxPeriod` | 14 | Kekuatan tren dan ATR |
| `adxSideways` | 20 | Di bawah ADX ini pasar dianggap datar |
| `atrPeriod` | 14 | Rentang sebenarnya rata‑rata untuk stop |
| `stopAtr` | 2 | Jarak stop dalam ATR |
| `botFeeOnProfit` | 0.005 | 0.5% dari profit baru di atas high-water mark |

### Rata-rata bergerak eksponensial

```text
k       = 2 / (n + 1)                      n = 9 gives k = 0.2, n = 21 gives k = 0.0909
EMA[n-1] = average of the first n closes   (the seed)
EMA[t]   = close[t] * k + EMA[t-1] * (1 - k)
```

Sebelum indeks `n - 1` nilai tidak terdefinisi (`NaN`), sehingga tidak ada proses hilir yang dapat menggunakan rata‑rata setengah‑seed.

### MACD histogram

```text
line[t]      = EMA12(close)[t] - EMA26(close)[t]           valid from index 25
signal[t]    = EMA9 of line, seeded at the first valid line value   valid from index 33
histogram[t] = line[t] - signal[t]
```

### True range, pergerakan arah, ATR, dan ADX (Wilder)

```text
TR[t]  = max(high[t] - low[t], |high[t] - close[t-1]|, |low[t] - close[t-1]|)
up     = high[t] - high[t-1]
down   = low[t-1] - low[t]
+DM[t] = up   if up > down and up > 0,   else 0
-DM[t] = down if down > up and down > 0, else 0

Wilder sum S over n = 14:
S[14] = x[1] + x[2] + ... + x[14]
S[t]  = S[t-1] - S[t-1] / 14 + x[t]                 for t > 14

ATR[t] = S_TR[t] / 14
+DI[t] = 100 * S_+DM[t] / S_TR[t]
-DI[t] = 100 * S_-DM[t] / S_TR[t]
DX[t]  = 100 * |+DI - -DI| / (+DI + -DI)              0 when both are 0

ADX[27] = average of DX[14..27]
ADX[t]  = (ADX[t-1] * 13 + DX[t]) / 14              for t > 27
```

### Warna candle

```text
ready  = index > 0 and EMA9, EMA21, histogram[t], histogram[t-1] and ADX[t] are all defined
green  = ready and EMA9 > EMA21 and histogram[t] > 0 and histogram[t] >= histogram[t-1]
red    = ready and EMA9 < EMA21 and histogram[t] < 0 and histogram[t] <= histogram[t-1]
amber  = ready and neither of the above
none   = not ready (the first 34 candles)
flat   = ADX[t] < 20, drawn faded on the chart
```

### Sinyal pada candle tertutup terakhir `i`

```text
if i < 2                                  -> WAIT  "Not enough candles yet."
if flat[i]                                -> HOLD  "Market is flat: ADX x is under 20."
if colours[i-2..i] = green, green, amber  -> BUY
if colours[i-2..i] = red, red, amber      -> SELL
otherwise                                 -> HOLD
```

### Pemeriksaan biaya pada sinyal langsung

```text
roundTrip = 2 * costPerSide
if action is BUY and pastTrades < 3          -> SKIP  "Only N past trades on this pool. Too few to trust the pattern here."
if action is BUY and avgMoveBeforeCosts <= roundTrip
                                             -> SKIP  "Past trades made x% on average before costs. A swap right now costs about y% round trip, so the trade would most likely lose."
otherwise the action is unchanged
```

`avgMoveBeforeCosts` adalah rata‑rata `exit / entry - 1` untuk setiap trade yang ditutup oleh aturan pada pool ini dalam bulan yang di‑cache. Sinyal live muncul setelah semua trade tersebut, sehingga tidak menggunakan data masa depan.

### Biaya swap dari quote Jupiter

```text
expectedTokens = 250 / coingeckoClose
receivedTokens = quote.outAmount / 10^decimals
shortfall      = 1 - receivedTokens / expectedTokens
costPerSide    = min(5%, max(0.05%, shortfall + 0.05%))
```

The 0.05% allowance covers what a quote cannot see: the price moving between quote and fill, and the priority fee. The floor of 0.05% stops a stale CoinGecko close from producing a zero or negative cost when the quote happens to be better than the last candle.

## The three strategies

The signal page uses the three-candle rule. The bot builder and the Backtest page offer three strategies, all sharing the same coloured candles, the same stop and take-profit handling, the same cost check and the same fee.

| Strategy | Enters when | Exits when | Sits out when |
|---|---|---|---|
| **Three-candle signal** (`tricandle`) | The last three closed candles are green, green, amber | Red, red, amber; or the stop; or the take-profit | ADX is under 20 |
| **Trend follow** (`trend`) | The candle is green, the one before it was not, EMA9 is above EMA21 | The first red candle; or the stop; or the take-profit | ADX is under 20 |
| **Interval DCA** (`dca`) | Every N candles, if no position is open | Take-profit measured from the average entry, or the stop set when the first slice was bought; meanwhile it adds a slice every N candles up to the maximum | ADX is under 20 at the interval |

Settings each bot can change, with the values the form offers:

| Setting | Choices | Default |
|---|---|---|
| Token | SOL, JUP, BONK, WIF, JTO, RAY, PYTH, ORCA, POPCAT, RENDER | SOL |
| Budget (USD) | 10 or more, in steps of 10 | 250 |
| Take profit | Off, +1%, +2%, +3%, +5%, +8%, +12% | Off |
| Stop loss | Off, 1, 1.5, 2, 3 or 4 x ATR | 2 x ATR |
| Buy every (DCA only) | 1 h, 2 h, 4 h, 8 h, 24 h (4, 8, 16, 32 or 96 candles) | 4 h |
| Max slices (DCA only) | 2, 3, 4, 6, 8 | 4 |
| Cost check | On or off | On |
| Extra edge required on top of cost | None, +0.1%, +0.2%, +0.5% | None |
| Execution | Paper, or Wallet approval | Paper (changeable in Settings) |
| Daily loss cap | Off, 2%, 5% or 10% of budget | 5% |

## How the backtests fill trades

There are three backtest functions. They agree on the fill rules and differ in what they report.

| Function | Used by | What it adds |
|---|---|---|
| `backtest(rows, cost)` | Signal page, proof script, live cost check | The raw three-candle rule with a 2 x ATR stop and the fee |
| `backtestGated(rows, cost)` | Signal page, proof script | Replays the raw trades and keeps only those the walk-forward check would have taken |
| `runStrategy(rows, opts)` | Bot builder preview, Backtest page, `GET /api/backtest` | Any of the three strategies, take-profit, any stop, the extra-edge setting, an equity curve per candle |

Fill rules shared by all three:

- Sinyal pada candle `i` berlaku pada **open of candle `i + 1`**.
- **Stop:** jika low candle berikutnya mencapai stop, perdagangan keluar pada `min(stop, next open)`. Gap di bawah stop terisi pada open.
- **Take-profit:** jika high candle berikutnya mencapai `entry * (1 + takeProfit)`, perdagangan keluar pada `max(target, next open)`. Stop diperiksa terlebih dahulu, sehingga candle yang menyentuh keduanya dihitung sebagai stop. Itu adalah pilihan yang hati‑hati.
- **Cost on both sides:** `net = (1 - cost) * (1 + gross) * (1 - cost) - 1`, dimana `gross = exit / entry - 1`.
- **Fee:** setelah setiap perdagangan tertutup, bila saldo di atas saldo terbaiknya sejauh ini, 0.5% dari selisihnya diambil dan saldo terbaik naik.
- **Worst drop** diukur pada saldo setelah setiap candle, dari saldo tertinggi yang tercapai sebelumnya.
- **Holding** adalah `last close / first coloured close - 1` selama candle yang sama.

Bagaimana walk‑forward check memutuskan, dalam `backtestGated` dan `runStrategy`:

```text
for each entry at time T:
    prior = trades that closed at or before T on this pool
    take the entry if  count(prior) >= 3
                  and  average(prior.gross) > 2 * costPerSide + extraEdge
    otherwise skip it
```

Pada `runStrategy`, entri yang dilewati tetap diikuti hingga keluarannya sebagai **shadow trade**. Shadow trade bergabung dengan riwayat yang dipelajari oleh check tetapi tidak pernah menyentuh saldo. Tanpa shadow trade, sebuah check yang melewatkan semuanya akan berhenti belajar pada hari pertama.

Satu penyederhanaan yang perlu diketahui: pada `runStrategy` posisi DCA diperlakukan sebagai seluruh saldo ketika hasilnya diterapkan. Bot paper live lebih tepat dan mengalokasikan setiap potongan dengan anggaran dibagi oleh jumlah maksimum potongan.

## How the CoinGecko API is used

CoinGecko adalah satu‑satunya sumber harga dan candle di Ambertick. Setiap grafik, setiap warna, setiap backtest, dan setiap receipt dimulai dari data DEX on‑chain yang diindeks CoinGecko untuk Solana. Panggilan dilakukan dari server dengan URL basis Pro API dan header `x-cg-pro-api-key`. Kunci dibaca dari lingkungan server dan tidak pernah sampai ke browser.

### Endpoints

| Endpoint | Parameters Ambertick sends | Fields it reads | Cached for | Code |
|---|---|---|---|---|
| `GET /api/v3/onchain/networks/solana/tokens/{mint}/pools` | `page=1` | `attributes.address`, `attributes.name`, `attributes.reserve_in_usd`, `attributes.volume_usd.h24`, `relationships.base_token.data.id`, `relationships.dex.data.id` | 6 hours per token | `topPool()` in `lib/market.ts` |
| `GET /api/v3/onchain/networks/solana/pools/{pool}/ohlcv/minute` | `aggregate=15`, `limit=1000` for history or `limit=8` for refreshes, `currency=usd`, `token={mint}`, `before_timestamp` when paging back | `data.attributes.ohlcv_list`: `[t, open, high, low, close, volumeUsd]` | Until the next 15-minute close plus 20 seconds | `candles()` in `lib/market.ts` |
| `GET /api/v3/ping` | none | HTTP status only | 30 seconds at the CDN | `GET /api/status` |

Why these choices:

- **On-chain DEX candles, not exchange candles.** Ambertick bertindak dengan melakukan swap pada pool Solana. Harga yang menentukan apakah sebuah perdagangan dibayar adalah harga pool, sehingga candle berasal dari pool.
- **`token={mint}`.** Banyak pool terdalam mempair token dengan SOL alih‑alih USDC (JUP / SOL, Bonk / SOL, $WIF / SOL). Mengirimkan mint token membuat CoinGecko mengembalikan harga USD token tersebut untuk pool itu, sehingga grafik JUP menampilkan JUP dalam dolar, bukan SOL dalam JUP.
- **The pool whose base token is the token.** CoinGecko mencantumkan setiap pool yang berisi mint tersebut, termasuk pool di mana token berada di sisi quote. Ambertick lebih memilih pool pertama di mana token menjadi base, dan jika tidak ada, kembali ke pool pertama dari jenis apa pun.
- **`aggregate=15` on the minute endpoint.** Lima belas menit cukup lama bagi indikator untuk memiliki arti pada grafik DEX dan cukup singkat untuk bertindak selama satu hari.
- **20 seconds after the close.** Candle terbaru masih dapat berubah selama beberapa detik setelah akhir 15 menitnya, sementara indexer menangkap perdagangan terakhir. Menunggu 20 detik menjaga sinyal agar tidak dihitung pada candle yang belum lengkap.
- **Halaman sengaja tumpang tindih satu candle.** `before_timestamp` bersifat inklusif, jadi candle tertua di satu halaman juga candle terbaru di halaman berikutnya. Di dalam satu halaman, setiap candle dibuka di harga penutupan sebelumnya: 39.960 dari 39.960 pada pemeriksaan 19 Desember 2026 (sepuluh pool, masing-masing empat halaman). Candle tertua di sebuah halaman tidak punya candle sebelumnya di sana, jadi ia dibuka di harga perdagangan pertamanya, dan harga buka itu berbeda di 24 dari 30 tepi halaman, paling besar 0,98% (JTO). `mergePages()` di `lib/engine.mjs` memakai salinan dari halaman berikutnya.

### How many calls it makes

Sebuah instance server dingin membutuhkan 4 panggilan per token untuk memulai: satu pencarian pool dan tiga halaman riwayat. Setelah itu diperlukan satu panggilan per token setiap 15 menit, dan hanya saat seseorang melihat token tersebut atau bot sedang berjalan pada token itu.

| Situation | CoinGecko calls |
|---|---|
| First view of one token on a fresh server | 4 |
| Each new candle after that, per token being watched | 1 |
| All 10 tokens watched all day on one instance | at most 10 x 96 = 960 candle calls, plus 40 pool lookups |
| `npm run proof` for 10 tokens | 50 |
| Service check on `/api/status` | 1 ping, at most once per 30 seconds per edge location |

On top of the in-memory cache, `/api/signal` responses carry `Cache-Control: public, s-maxage=60, stale-while-revalidate=<seconds to the next candle>`, so many visitors looking at the same token share one server computation.

### Errors and rate limits

Every CoinGecko request is tried up to 3 times. On HTTP 429 the server waits 1.2 seconds, then 2.4, then 3.6 before giving up. Any other non-OK answer becomes an error like `502 from pro-api.coingecko.com`, which the API route returns as JSON with status 502. The page shows "Data unavailable right now" for that token and keeps the others working.

## How Solana is used

Ambertick touches Solana in four places: a Jupiter quote to price every signal, a Jupiter swap that your wallet can approve, a mainnet simulation of that swap before you see the approve button, and a devnet memo for receipts.

### Addresses and programs

| What | Address | Network |
|---|---|---|
| USDC mint (quote currency for costs and swaps) | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` | Mainnet |
| Wrapped SOL mint | `So11111111111111111111111111111111111111112` | Mainnet |
| Jupiter aggregator program, checked in simulation logs | `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4` | Mainnet |
| SPL Memo program, used for receipts | `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` | Devnet |
| Receipt signer of the public deployment | `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3` | Devnet |

Token mints used by the app:

| Symbol | Name | Mint | Decimals |
|---|---|---|---:|
| SOL | Solana | `So11111111111111111111111111111111111111112` | 9 |
| JUP | Jupiter | `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` | 6 |
| BONK | Bonk | `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | 5 |
| WIF | dogwifhat | `EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm` | 6 |
| JTO | Jito | `jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL` | 9 |
| RAY | Raydium | `4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R` | 6 |
| PYTH | Pyth Network | `HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3` | 6 |
| ORCA | Orca | `orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE` | 6 |
| POPCAT | Popcat | `7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr` | 9 |
| RENDER | Render | `rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof` | 8 |

### 1. Pricing a signal with a Jupiter quote

```text
GET https://lite-api.jup.ag/swap/v1/quote
    ?inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v   (USDC)
    &outputMint=<token mint>
    &amount=250000000                                        (250 USDC, 6 decimals)
    &slippageBps=50                                          (0.5%)
```

Quote tidak pernah dieksekusi. Ambertick hanya membandingkan `outAmount` dengan apa yang dikatakan harga CoinGecko bahwa 250 USDC seharusnya membeli, seperti yang ditunjukkan dalam rumus di atas. Jawaban disimpan dalam cache selama 60 detik per token, dan halaman menampilkan rute yang dipilih Jupiter (misalnya `BisonFi`, `Meteora DLMM` atau `Raydium CLMM`) serta dampak harga yang dilaporkan Jupiter.

### 2. Membangun swap untuk wallet Anda

Saat Anda memilih **Sign a swap** pada halaman sinyal dan menekan **Build and simulate on mainnet**, browser mengirimkan alamat publik Anda, token, sisi, dan jumlah ke `POST /api/swap`. Server kemudian:

1. Meminta quote baru dari Jupiter: USDC ke token untuk BUY (1 hingga 1,000 USD), atau jumlah token ke USDC untuk SELL, dengan slippage 0.5% diizinkan.
2. Mengirim quote ke `POST https://lite-api.jup.ag/swap/v1/swap` dengan `userPublicKey` diatur ke alamat Anda, `wrapAndUnwrapSol: true` dan `dynamicComputeUnitLimit: true`. Jupiter mengembalikan transaksi berversi, dienkode base64, dan belum ditandatangani.
3. Mensimulasikan transaksi tersebut pada RPC mainnet dengan `sigVerify: false`, `replaceRecentBlockhash: true` dan commitment `processed`.
4. Mengembalikan transaksi yang belum ditandatangani, ringkasan quote, dan hasil simulasi: apakah berhasil, error bila tidak, unit komputasi yang digunakan, apakah program Jupiter benar‑benar dijalankan, serta petunjuk sederhana bila gagal (tidak ada SOL untuk fee jaringan, token input tidak cukup, atau kegagalan umum).

Server tidak pernah menandatangani dan tidak pernah mengirim. Tombol approve hanya muncul ketika simulasi berhasil.

### 3. Menyetujui di wallet Anda

Browser menemukan wallet yang terpasang melalui Wallet Standard dan terhubung dengan `standard:connect`. Jendela koneksi menampilkan Phantom, Solflare, Backpack, Coinbase Wallet, Trust, dan Ledger, dengan tautan unduhan untuk yang belum terpasang. Setelah simulasi berhasil, **Approve in wallet and send on mainnet** menyerahkan transaksi ke wallet dengan `solana:signAndSendTransaction`. Wallet menampilkan transaksi kepada Anda, dan Anda menyetujui atau menolak di sana. Ketika transaksi dikirim, halaman menautkan tanda tangan pada Solscan.

Apa yang diminta Ambertick kepada wallet, secara lengkap:

- membagikan alamat publiknya saat Anda terhubung;
- menandatangani dan mengirim satu swap Jupiter yang baru saja Anda lihat disimulasikan.

Tidak ada hal lain: tidak ada persetujuan token, tidak ada otoritas delegasi, tidak ada deposit, tidak ada tanda tangan pesan.

### 4. Menyegel receipt di devnet

Dijelaskan secara detail pada bagian berikutnya. Singkatnya, server menandatangani transaksi satu‑instruksi untuk program SPL Memo di devnet dengan kunci devnet miliknya, dan teks memo adalah sinyal.

```mermaid
sequenceDiagram
    participant You as You (browser)
    participant App as Ambertick server
    participant CG as CoinGecko API
    participant Jup as Jupiter API
    participant Main as Solana mainnet RPC
    participant W as Your wallet
    participant Dev as Solana devnet
    You->>App: GET /api/signal?symbol=WIF
    App->>CG: pools, then 15-minute OHLCV
    App->>Jup: quote 250 USDC into WIF
    App-->>You: colours, signal, cost check, backtest
    You->>App: POST /api/swap (address, side, amount)
    App->>Jup: quote, then swap build for your address
    App->>Main: simulateTransaction
    App-->>You: unsigned transaction and simulation result
    You->>W: approve?
    W->>Main: signed transaction, only if you approved
    You->>App: POST /api/receipt (symbol)
    App->>CG: recompute the signal on the server
    App->>Dev: memo transaction signed by the devnet key
    App-->>You: signature, memo, fingerprint
```

## Devnet receipts: format dan cara memverifikasi satu

Sebuah receipt adalah bukti bahwa Ambertick menampilkan sinyal tertentu untuk candle tertentu sebelum candle berikutnya ditutup. Receipt ini merupakan transaksi Solana biasa pada devnet dengan satu instruksi untuk program SPL Memo.

### The memo

Ini adalah memo dari receipt nyata, disegel pada 12 Desember 2026 untuk candle SOL yang dibuka pada 14:45 UTC. Ini adalah momen contoh kerja di atas menunggu: candle ditutup amber setelah dua hijau, pola mengatakan BUY, dan pemeriksaan biaya mengubahnya menjadi SKIP.

```text
ambertick/v1|SOL|1797086700|SKIP|gga|58.0123|94644bf1228d9382872399c2dd1f492d
```

| Field | Contoh | Makna |
|---|---|---|
| Version | `ambertick/v1` | Versi format, sehingga format dapat berubah tanpa merusak receipt lama |
| Token | `SOL` | Simbol dari daftar sepuluh |
| Candle time | `1797086700` | Detik pembukaan candle 15‑menit dalam waktu Unix: 12 Desember 2026, 14:45:00 UTC |
| Action | `SKIP` | Aksi setelah pemeriksaan biaya: BUY, SELL, SKIP, HOLD, atau WAIT |
| Pattern | `gga` | Huruf pertama dari masing‑masing tiga warna terakhir: `g` hijau, `r` merah, `a` amber, `n` belum berwarna; `-` jika kosong |
| Price | `58.0123` | Penutupan candle terbaru, 6 digit signifikan |
| Fingerprint | `94644bf1228d9382872399c2dd1f492d` | 32 karakter hex pertama SHA‑256 atas payload JSON di bawah |

Payload di belakang fingerprint adalah salinan server sendiri dari sinyal, yang dikembalikan secara lengkap oleh `POST /api/receipt`. Ini adalah payload receipt tersebut, tidak diubah:

```json
{
  "symbol": "SOL",
  "pool": "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
  "candleTime": 1797086700,
  "action": "SKIP",
  "pattern": "gga",
  "price": 58.0123474203846,
  "costPerSide": 0.0009640946991800732,
  "rows": [
    [1797084900, 58.10508396721408, 58.190912942223406, 58.09436711000988, 58.097729374832504, "green"],
    [1797085800, 58.097729374832504, 58.317894119764595, 58.097729374832504, 58.14204970698443, "green"],
    [1797086700, 58.14204970698443, 58.143007229430694, 58.04788106603029, 58.08915955070266, "amber"]
  ]
}
```

Setiap baris merupakan salah satu dari tiga candle dalam pola: waktu buka, buka, tinggi, rendah, tutup, warna.

### Receipt SKIP tanggal 12 Desember 2026

| | |
|---|---|
| Signature | [3BqXXjxHjtVS8gNT67BrdNVvTxSSPug6cQg7ZurarAEpNCdPC3vmVctfo8Hxed2io3wPT4rAjhHfFHey9po59m9G](https://explorer.solana.com/tx/3BqXXjxHjtVS8gNT67BrdNVvTxSSPug6cQg7ZurarAEpNCdPC3vmVctfo8Hxed2io3wPT4rAjhHfFHey9po59m9G?cluster=devnet) |
| Network | Solana devnet |
| Slot | 532,301,814 |
| Block time | 2026-12-12 15:03:54 UTC |
| Candle | Dibuka 14:45:00, ditutup 15:00:00 UTC |
| Candle berikutnya ditutup | 15:15:00 UTC, sebelas menit setelah receipt |
| Signer | `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3` |
| Fee | 5,000 lamports |
| Compute | 28,899 dari 200,000 unit |
| Program log | `Memo (len 77): "ambertick/v1|SOL|1797086700|SKIP|gga|58.0123|94644bf1228d9382872399c2dd1f492d"` |
| Mengapa SKIP | Pola mengatakan BUY. 23 perdagangan sebelumnya pada pool ini rata‑rata −0.37% sebelum biaya, dan biaya swap sekitar 0.19% pulang‑pergi, sehingga perdagangan tersebut kemungkinan besar akan merugi. |
| Biaya swap pada saat itu | 250 USDC dikutip menjadi 4.307427 SOL melalui BisonFi, 0.0464% di bawah harga CoinGecko, sehingga 0.0964% per sisi |

### Aturan yang diikuti server

- **It recomputes the signal itself.** Browser hanya mengirimkan simbol token. Server membangun laporan dari CoinGecko dan Jupiter kembali dan menutupnya, sehingga halaman tidak dapat meminta receipt sinyal yang dibuat‑buat.
- **One receipt per token and candle.** Sebelum mengirim, server membaca 60 signature terakhir signer. Jika token dan candle tersebut sudah ditutup, server mengembalikan receipt yang ada dengan `"reused": true` dan tidak menulis apa‑apa.
- **Devnet only.** Kunci signer adalah kunci devnet. Receipt biaya 5,000 lamports SOL devnet masing‑masing, yang tidak memiliki nilai pasar.

### Receipt yang ditutup pada 11 Desember 2026

Untuk candle yang dibuka pada 17:15 UTC, satu receipt ditutup untuk masing‑masing dari sepuluh token antara 17:36:03 dan 17:37:04 UTC. Semua menampilkan HOLD: itu adalah candle yang tenang. Semua berada di devnet, ditandatangani oleh `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3`.

| Token | Action | Pattern | Price | Fingerprint | Slot | Block time (UTC) | Transaction |
|---|---|---|---:|---|---:|---|---|
| SOL | HOLD | aaa | 56.6894 | `dc62445b5879ff9af4fd03b301043e23` | 531979941 | 17:36:03 | [292z4Lad…ijcnHC](https://explorer.solana.com/tx/292z4LadYjvx19G1mVHmSYjhfT8PRSHqgQh5ejuV89D3P7CRSnmLiFP6A3G51Nn3hM2MFhXTX8zW46pnZ8jicnHC?cluster=devnet) |
| JUP | HOLD | aaa | 0.189458 | `ff9ab03bbaeb9bfa518b69724201349c` | 531979951 | 17:36:06 | [3tfBtgGQ…n3ZXXB](https://explorer.solana.com/tx/3tfBtgGQXUrQSHocDwq8hcrDeTrTWKdSUM2ajZZJrKAj1v9FF9y45XQFV8Wn6cHS4osKe3iUCGVbjuZWFcn3ZXXB?cluster=devnet) |
| BONK | HOLD | agg | 0.00000187529 | `4c349db4141c4858238ef7144ffd8751` | 531979970 | 17:36:10 | [56R73V4e…ihNGBVHKU](https://explorer.solana.com/tx/56R73V4eQJNQsGHn7GnC3n78xqMJqdR6CGgG2SE5k1E6WSeXrXKHxvGwq9PLfQ5NcrPdficqzeV69ruihNGBVHKU?cluster=devnet) |
| WIF | HOLD | rag | 0.116149 | `601933f71171b66be25d593efad183b0` | 531979986 | 17:36:14 | [2htVrSvC…RngV17NK](https://explorer.solana.com/tx/2htVrSvCPHKkJVHQmqx5CydNiRaTqPtu1mareiuxFwwGb6sK1jddRY9HUzhv255v4qoZ3u7y3JN5xLaoRngV17NK?cluster=devnet) |
| JTO | HOLD | agg | 0.156789 | `abcdda98f40f7115843a1a36716ea7bc` | 531980015 | 17:36:21 | [3tFtz6PQ…7Zx4zauj](https://explorer.solana.com/tx/3tFtz6PQWyj2nmi9YaTVF9bTDPBDSMp1uaG43M1nGAZLtNuEerL1Lqb547Cti9zPiATbmKsAFLD3ZPW67Zx4zauj?cluster=devnet) |
| RAY | HOLD | raa | 1.14550 | `3d4efda9952afa2df8fdcbc6b0b220e0` | 531980039 | 17:36:27 | [qb43Q4Jx…DV5h2b3Qh](https://explorer.solana.com/tx/qb43Q4JxUW8UQDQfj4Mhmd9uGy7B1YdxupA2ncdva9tcZmScgNCuGZFmV2ZbiE5ZbWWUniauFWo6ZsDV5h2b3Qh?cluster=devnet) |
| PYTH | HOLD | agg | 0.0416468 | `5104b2c9a11a7146ff169366d1e94693` | 531980064 | 17:36:33 | [3Xs7Zmtr…GeMuW2xLD](https://explorer.solana.com/tx/3Xs7ZmtrHDggerML6MqXB3y3htUdvmXvf6ZkF6R2zgtJsbX66e7gBjzCnnQUUX4e2vS7mGTDYT1XE9GeMuW2xLD?cluster=devnet) |
| ORCA | HOLD | rgg | 1.00966 | `c96251f02fb434e7a4f3df9f29ca5195` | 531980088 | 17:36:39 | [TG1ekJ1V…vzp8kGcg](https://explorer.solana.com/tx/TG1ekJ1VZ92neHt9ZiZ2s99puh7NAoLD2gDjqufDTYPtvJb3sCepX6hy6MGeZMdAsyR97AYJorGjZKSvzp1kGcg?cluster=devnet) |
| POPCAT | HOLD | aga | 0.0245609 | `63369c665e1adcd08612f65be017d920` | 531980120 | 17:36:46 | [2Gx2qEJW…Mn4docNgg](https://explorer.solana.com/tx/2Gx2qEJWieowRdxn6Qo4azxWFH8nsGXHsUaacxsPP7HfnGjAVa72UTvBEUi3mQWasKyLGCxkXM7CzfMNn4docNgg?cluster=devnet) |
| RENDER | HOLD | aaa | 1.05856 | `313cb1a482530849e0c9070a3dff7b18` | 531980197 | 17:37:04 | [4KA4Amim…L18vEJKPm](https://explorer.solana.com/tx/4KA4AmimjgqRrtyP3mGGTnTSev7zKR7suexk39Gbm3146AUTTYjmZ3vjkTo9Vkdn6W1EScNT3AtW45CL18vEJKPm?cluster=devnet) |

Resi SOL, dibaca kembali dari devnet: slot 531,979,941, block time 2026-12-11 17:36:03 UTC, fee 5,000 lamports, 28,899 compute units, status success.

### Verifikasi resi sendiri, langkah demi langkah

1. **Open it.** Klik tautan transaksi di atas, atau buka `https://explorer.solana.com/tx/<signature>?cluster=devnet`. Pastikan pemilih klaster menunjukkan Devnet.
2. **Check the signer.** Pembayar fee dan satu‑satunya signer harus `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3`, alamat halaman receipt Devnet dan `GET /api/receipt` publikasikan. Memo dari alamat lain bukan receipt Ambertick.
3. **Read the memo.** Di bawah instruksi untuk program Memo, atau di log program, Anda akan melihat teks memo. Pisahkan pada `|`.
4. **Convert the candle time.** `date -u -d @1797009300` mencetak `Fri Dec 11 17:15:00 UTC 2026`. Candle itu berjalan dari 17:15 hingga 17:30. Sinyal dihitung setelah 17:30, saat candle ditutup.
5. **Compare with the block time.** Waktu blok receipt, 17:36:03, berada sebelum 17:45:00, saat candle berikutnya ditutup. Sinyal dipublikasikan sebelum siapa pun dapat mengetahui bagaimana candle berikutnya berakhir.
6. **Check the fingerprint, if you kept the payload.** `POST /api/receipt` mengembalikan payload yang di‑hash. Hash kembali:

```js
// node verify.mjs payload.json
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const payload = JSON.parse(readFileSync(process.argv[2], "utf8"));
console.log(createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 32));
```

Output harus sama dengan bidang terakhir memo. Karena payload berisi candle itu sendiri, perubahan candle mengubah fingerprint.

Anda dapat melakukan pemeriksaan yang sama tanpa browser:

```bash
curl -s https://api.devnet.solana.com -H 'content-type: application/json' -d '{
  "jsonrpc": "2.0", "id": 1, "method": "getTransaction",
  "params": ["292z4LadYjvx19G1mVHmSYjhfT8PRSHqgQh5ejuV89D3P7CRSnmLiFP6A3G51Nn3hM2MFhXTX8zW46pnZ8jicnHC",
             {"encoding": "jsonParsed", "maxSupportedTransactionVersion": 0}]
}'
```

### Apa yang dibuktikan oleh receipt, dan apa yang tidak dibuktikan

Receipt membuktikan bahwa penandatangan ini menerbitkan sinyal untuk candle ini tidak lebih lambat dari waktu blok, dan bahwa catatan tersebut tidak berubah sejak itu. Receipt tidak membuktikan bahwa candle CoinGecko benar, dan tidak menghentikan operator untuk menutup hanya candle yang mereka sukai. Pada versi ini receipt disegel atas permintaan. Rekam jejak yang dimaksudkan untuk diaudit harus menyegel setiap candle untuk setiap token, yang merupakan perubahan kecil pada loop mode paper.

## Situs web

https://ambertick.vercel.app adalah satu halaman yang menjelaskan ide tersebut dan menampilkannya berfungsi. Halaman ini ditulis dalam bahasa Inggris dan terbuka dalam bahasa negara tempat pengunjung berselancar (lihat [Languages](#languages-1)). Setiap angka di dalamnya berasal dari API langsung atau dari `data/proof.json`.

[Screenshot: Website, dark theme](docs/img/landing-dark.png)

| Part | Apa yang ditampilkan | Dari mana data berasal |
|---|---|---|
| Header | Logo, tautan ke Dashboard, Proof, How it works, Receipts, Run it yourself, pemilih bahasa, saklar terang dan gelap, serta tombol wallet | Static |
| Hero | Judul utama "Most trade signals deserve a skip.", satu paragraf tentang apa yang dilakukan Ambertick, tombol **Open the dashboard** dan **See the 31-day test**, serta tiga angka: holding 10 tokens −33.2%, raw 3-candle rule −18.6%, rule with Ambertick's cost check −1.3% | `data/proof.json` |
| Live card | SOL saat ini: pool dan DEX, harga, hitung mundur ke candle berikutnya, grafik 56 candle terakhir dalam hijau, merah, dan amber, stempel verdict untuk candle tertutup terakhir, tiga titik pola, alasan, dan biaya round‑trip dari swap 250 USD dengan rute Jupiter | `GET /api/signal?symbol=SOL&view=56` |
| Ticker | Semua sepuluh token berputar: held, rule, Ambertick | `data/proof.json` |
| Proof (`#proof`) | "Last month, sitting out was the winning trade.": tabel lengkap untuk sepuluh token dan catatan tentang WIF, bulan ketika pengecekan salah | `data/proof.json` |
| How it works (`#how`) | Lima langkah yang dijalankan bot saat candle ditutup: membaca candle, memberi warna, mencocokkan pola, menghitung harga swap, Anda memutuskan | Static |
| Keys | "Your keys stay in your wallet.": apa itu wallet dan apa yang tidak diminta untuk dilakukan | Static |
| Receipts (`#receipts`) | "Signals you can't rewrite later.": receipt devnet terbaru dan tombol untuk menutup sinyal saat ini | `GET /api/receipt`, `POST /api/receipt` |
| Run it yourself (`#run`) | Tiga langkah untuk menjalankan launcher dan perintah untuk melakukannya secara manual | Static |
| Demo video | Walkthrough 2 menit 27 detik dengan poster frame, diputar dari `/demo.mp4` | `public/demo.mp4` |
| Footer | GitHub, Dashboard, Receipts, Run it yourself, dan kredit data ke API CoinGecko serta Jupiter | Static |

Tombol wallet membuka jendela koneksi yang menampilkan wallet yang terpasang di browser melalui Wallet Standard.

[Screenshot: Connect window](docs/img/wallet-modal-dark.png)

## Dasbor, halaman demi halaman

Dasbor berada di https://ambertick.vercel.app/app. Sebuah sidebar mengelompokkan halaman menjadi Trade, Research, Records, dan Account. Pada layar sempit sidebar akan beralih menjadi tombol **Menu**. Footer sidebar menampilkan berapa banyak bot yang sedang berjalan di tab ini, atau "All bots stopped" ketika kill switch aktif.

| Group | Page | Address | What it is for |
|---|---|---|---|
| Trade | Overview | `/app` | Totals, watchlist, activity, receipts and service health |
| Trade | My bots | `/app/bots` | Every bot as a card with start, pause and details |
| Trade | New bot | `/app/bots/new` | The bot builder with a live 31-day preview |
| Trade | Live signals | `/app/signals` | The full board for one token, with paper trades, real swaps and receipts |
| Research | Backtest | `/app/backtest` | Any strategy on any token, with and without the cost check |
| Records | Trades and journal | `/app/trades` | Every closed trade from bots and manual paper trades, with CSV export |
| Records | Devnet receipts | `/app/receipts` | All sealed signals and how to check them |
| Account | Connections | `/app/connections` | Wallet, data services and how to run the bot all day |
| Account | Risk controls | `/app/risk` | Kill switch, running-bot limit and per-bot limits |
| Account | Fees | `/app/fees` | The one fee, per bot, and how it is calculated |
| Account | Settings | `/app/settings` | Theme, language, notifications, default execution, export and reset |
| (Trade) | Bot detail | `/app/bots/{id}` | One bot's balance, position, activity, trades and settings |

Bot, pengaturan, dan jurnal paper disimpan di `localStorage` browser. Tidak ada informasi tentang bot Anda yang dikirim ke server. Dua konsekuensi muncul: bot yang sama tidak terlihat di perangkat lain, dan menghapus data situs akan menghapusnya. **Settings → Export** mengunduh semuanya sebagai JSON terlebih dahulu.

### Overview

[Screenshot: Overview](docs/img/app-dark.png)

- **Stop all bots / Resume all bots.** Saklar pematian. Selama aktif, tidak ada bot yang berjalan yang melakukan aksi pada candle, dan sidebar menampilkan hal tersebut.
- **New bot**, pintasan ke builder.
- **Four totals.** Saldo paper di seluruh bot dan apa yang mereka mulai dengan. Laba dan rugi setelah biaya swap dan fee. Bot yang berjalan, berapa banyak yang memegang posisi, dan berapa banyak pembelian yang dilewati karena biaya. Fee yang terutang, 0.5% dari profit bersih di atas high-water mark.
- **Watchlist.** Token yang diperdagangkan bot Anda ditambah SOL, JUP, WIF, dan BONK, hingga enam. Untuk masing‑masing: harga, tiga warna terakhir sebagai titik, sinyal setelah pemeriksaan biaya, biaya round‑trip langsung, dan edge masa lalu, rata‑rata pergerakan sebelum biaya pada pool tersebut, hijau ketika mengalahkan biaya dan amber ketika tidak. Token yang datanya tidak dapat dimuat menampilkan "Data unavailable right now" dan sisanya tetap dimuat.
- **Activity.** 40 acara terbaru dari semua bot, dalam UTC: buy, sell, skip, hold, info, dan approval, masing‑masing dengan kalimat bot sendiri.
- **Recent devnet receipts.** Receipt terbaru dengan tautan ke Solana Explorer.
- **Services.** Tanda centang atau silang untuk API CoinGecko, API quote Jupiter, RPC Solana mainnet, penandatangan receipt devnet, dan penjelasan Groq, masing‑masing dengan waktu responsnya.

### My bots

[Screenshot: My bots](docs/img/app-bots-dark.png)

Satu kartu per bot: nama, token, strategi, mode eksekusi, berjalan atau dijeda, saldo, untung‑rugi, jumlah perdagangan, dan apakah posisi terbuka ("Holding since 12-10 14:45 UTC at $57.232") atau acara terbaru bot. Setiap kartu memiliki **Pause** atau **Start** dan **Details**. Sebuah browser baru dimulai dengan satu bot contoh, "SOL three-candle", pada mode paper dengan 250 USD, sehingga halaman tidak pernah kosong.

Memulai bot ditolak ketika jumlah bot yang berjalan telah mencapai batas pada Risk controls; aktivitas bot kemudian menampilkan "Not started: 6 bots are already running (Risk controls)."

### New bot

[Screenshot: New bot](docs/img/app-bots-new-dark.png)

The builder on the left, a preview on the right.

- **Bot name**, hingga 40 karakter; menyarankan satu dari token dan strategi.
- **Token**, salah satu dari sepuluh.
- **Strategy**: Three-candle signal, Trend follow atau Interval DCA, dengan penjelasan satu baris di bawah pilihan.
- **Budget (USD)**, **Take profit**, **Stop loss**, dan untuk DCA **Buy every** serta **Max slices**.
- Saklar **Cost check** dan **Extra edge required on top of cost**.
- **Execution**: Paper ("Simulated fills at the live Jupiter cost.") atau Wallet approval ("Each signal asks you to approve a Jupiter swap in your wallet.").
- **Daily loss cap**: "The bot pauses itself for the day when hit."
- **Create and start bot.**

The preview runs the chosen settings over the last month of real candles for that token, through `GET /api/backtest`, as soon as a setting changes. It draws the bot's balance against holding the token, and lists: net result after costs and fee, holding the token instead, trades taken and skipped for cost, win rate, worst drop, the swap cost per side now, and the most recent simulated trades.

### Bot detail

[Screenshot: Bot detail](docs/img/app-bots-detail-dark.png)

- **Header:** nama, token, strategi, mode, dan tombol **Pause** atau **Start**, **Check now** ("Apply the last closed candle now"), serta **Delete**.
- **Figures:** saldo, profit dan loss yang direalisasikan, posisi terbuka dengan entry, stop, dan candle yang dipegang, serta waktu pemeriksaan berikutnya.
- **Tabs:** Activity (setiap peristiwa yang ditulis bot), Trades (trade tertutup dengan waktu penutupan dalam UTC, entry, exit, alasan penutupan, net setelah biaya dan fee), dan Settings (strategi, anggaran, take profit, stop loss, cost check, interval dan slices, daily loss cap, fees yang dibayar).
- **Edit settings** membuka builder yang sama. "Saving keeps the bot's balance and history."

### Live signals

[Screenshot: Live signals](docs/img/app-signals-dark.png)

The full board for one token at a time, chosen from a row of ten tabs.

- **Chart.** The last 120 closed candles, coloured. The legend explains the colours: green, trend up and strengthening; red, trend down and strengthening; amber, momentum fading; faded candles, flat market.
- **Verdict.** The action after the cost check, the three pattern dots, and the engine's reason.
- **In plain words.** A two or three sentence explanation written from the same numbers by a language model, or the engine's own sentence when the model is off or returns nothing usable. A line under it says which one you are reading: "Written by an LLM on Groq from the numbers above." or "From the signal engine."
- **Cost check.** "Live Jupiter quote for $250 against the past average move on this pool." A meter compares the two, and the line under it says either "Past moves beat the cost. Buy signals here pass." or "Past moves were smaller than the cost. Buy signals here become skips."
- **The month on this pool.** Held the token, rule alone, with cost check, trades and win rate, taken and skipped, worst drop of the rule alone, and the last six trades.
- **Act on it.** Two tabs:
  - **Paper trading**: **Paper buy** and **Paper sell** fill at the current price with the live cost on each side. A paper account shows the balance, the open position and every paper trade, with **Reset paper account**.
  - **Sign a swap**: choose BUY or SELL and an amount, press **Build and simulate on mainnet**, read the result ("Simulation passed: Jupiter ran, N compute units." or the reason it failed), then **Approve in wallet and send on mainnet**. A warning above the button says it plainly: "This is a real mainnet swap with your own funds. Your wallet shows the details before anything is sent."
- **Signal receipts on devnet.** The latest receipts and **Seal the current SOL signal** (the symbol follows the selected tab). If the candle was already sealed, the page says "This SOL candle was already sealed. Here is its receipt."

### Backtest

[Screenshot: Backtest](docs/img/app-backtest-dark.png)

Strategi yang sama dua kali pada candle yang sama: sekali dengan pemeriksaan biaya, sekali tanpa. Mengisi pada pembukaan candle berikutnya, biaya Jupiter langsung di kedua sisi, fee 0.5% pada profit baru. Pilih token, strategi, take-profit, stop‑loss dan, untuk DCA, interval pembelian. Dua panel hasil, **With cost check** dan **Without cost check**, masing‑masing menampilkan kurva ekuitas dibandingkan dengan holding, hasil bersih, jumlah trade, win rate, penurunan terburuk, dan daftar trade.

### Trades and journal

[Screenshot: Trades](docs/img/app-trades-dark.png)

"Bot trades and manual paper trades in one list, with costs and fees already taken out." Totals untuk perdagangan yang ditutup, jumlah pengembalian perdagangan dan fee, kemudian tabel dengan sumber, token, waktu dibuka dan ditutup dalam UTC, entry, exit, alasan penutupan, net dan fee. **Export CSV** mengunduh `ambertick-trades.csv`. Jika belum ada perdagangan, halaman menjelaskan mengapa: "Bots trade when their rule fires and the cost check passes, which in a falling market can take a while."

### Devnet receipts

[Screenshot: Receipts](docs/img/app-receipts-dark.png)

Receipt‑receipt di antara 40 transaksi terbaru penandatangan, urutan terbaru dulu, dengan token, aksi, pola, harga, sidik jari, waktu, dan tautan Explorer, serta panduan singkat: apa yang terkandung dalam memo, format tepat `ambertick/v1|token|candle time|action|pattern|price|fingerprint`, bahwa waktu candle adalah detik pembukaan candle dalam waktu Unix, bahwa server menghitung ulang setiap sinyal dan menolak receipt kedua untuk token dan candle yang sama, serta bahwa waktu blok membuktikan sinyal ada sebelum candle berikutnya.

### Connections

[Screenshot: Connections](docs/img/app-connections-dark.png)

"Ambertick terhubung ke wallet yang Anda kontrol dan ke layanan data publik. Ia tidak pernah meminta kunci API pertukaran atau kunci pribadi."

- **Wallet:** alamat yang terhubung dengan **Disconnect**, atau **Connect wallet**. "Bot dalam mode persetujuan wallet memerlukan satu; bot kertas tidak memerlukannya."
- **What the wallet is asked to do:** bagikan alamat publik Anda; tanda tangani dan kirim swap Jupiter yang telah Anda lihat simulasi terlebih dahulu; tidak ada hal lain, tidak ada persetujuan token, tidak ada otoritas delegasi, tidak ada deposit.
- **Data and execution services:** lima pemeriksaan yang sama seperti pada Overview dengan **Check again**.
- **Run the bot all day:** cara memulai peluncur, atau `npm run bot` langsung, dengan kunci disimpan di lokal `.env.local`.

### Risk controls

[Screenshot: Risk controls](docs/img/app-risk-dark.png)

"Batas yang berlaku untuk setiap bot, diperiksa sebelum setiap candle diproses."

| Control | Effect |
|---|---|
| Stop all bots | Membekukan semua bot secara langsung. Posisi paper yang terbuka tetap seperti semula. |
| Maximum running bots | 1, 3, 6, 10 atau 20. Memulai bot lain melebihi angka ini akan menjeda bot tersebut. Default 6. |
| Cost check on every bot | **Apply to all** mengaktifkan pemeriksaan biaya untuk semua bot sekaligus. |
| 2 x ATR stop on every bot | **Apply to all** menetapkan stop dua rentang rata‑rata candle di bawah entry pada setiap bot. |
| Per-bot limits | Tabel yang berisi stop, take profit, pemeriksaan biaya, dan batas harian setiap bot. |

### Biaya

[Screenshot: Fees](docs/img/app-fees-dark.png)

One fee: 0.5% of net profit, charged only above each bot's previous best balance. No subscription, no fee on losses, no fee on volume. A table per bot with start, best balance, now and total fees, and the four rules of the calculation, described in [Fees](#biaya) below. In this version the fee is calculated and shown, not collected. Paper bots never pay real money.

### Settings

[Screenshot: Settings](docs/img/app-settings-dark.png)

"Stored in this browser only. Nothing here is sent to a server."

| Setting | Choices |
|---|---|
| Theme | Light or dark |
| Language | Starts in the language of the visitor's country (a browser language spoken there wins); English is the original, other languages are machine translated; a pick made here is saved |
| Browser notifications | On or off. When on, the browser asks for permission and a notification appears when a bot buys, sells or needs your approval |
| Default execution for new bots | Paper or Wallet approval |
| Export | **Download JSON** saves bots and settings as `ambertick-bots.json` |
| Reset | **Reset dashboard** deletes every bot and starts again with one sample bot |

### Light theme and phones

Every page has a light theme, and the layout works on a 390-pixel-wide phone screen, the size the screenshots below were taken at.

| Light | Phone |
|---|---|
| [Screenshot: Overview, light](docs/img/app-light.png) | [Screenshot: Overview on a phone](docs/img/m-app.png) |
| [Screenshot: Signals, light](docs/img/app-signals-light.png) | [Screenshot: Signals on a phone](docs/img/m-app-signals.png) |

## Bots: data, lifecycle and limits

### What a bot is

A bot is a record in the browser. The full shape, from `lib/bots.ts`:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Random 8-character id |
| `name` | string | Your name for it |
| `symbol` | string | One of the ten tokens |
| `strategy` | `tricandle`, `trend` or `dca` | See [The three strategies](#the-three-strategies-2) |
| `budgetUsd` | number | Starting paper balance, and the size of a full position |
| `takeProfit` | fraction | 0 means off; 0.03 means +3% |
| `stopAtr` | number | 0 means off; 2 means two ATRs below entry |
| `useGate` | boolean | Cost check on or off |
| `minEdge` | fraction | Extra edge required above the round-trip cost |
| `dcaEvery`, `dcaMax` | numbers | DCA interval in candles and maximum slices |
| `mode` | `paper` or `sign` | Paper fills, or a request for your wallet's approval |
| `status` | `running` or `paused` | Whether it acts on new candles |
| `equity`, `highWater`, `fees` | numbers | Paper balance, best balance so far, fees charged |
| `position` | object or null | Entry time and price, slices, stop, candles held |
| `trades` | list | Up to 200 closed trades |
| `events` | list | Up to 120 events, newest first |
| `lastCandle` | number | Open time of the last candle this bot acted on, so no candle is used twice |
| `dailyLossCap` | fraction | 0 means off; 0.05 means 5% of budget |

### What happens when a candle closes

While the dashboard is open in a tab, a runner checks every 45 seconds whether a new candle has closed for any token a running bot trades. It fetches each token's signal once, then applies it to every running bot on that token, in this order:

1. **Kill switch.** Jika **Stop all bots** aktif, tidak ada yang terjadi.
2. **New candle only.** Bot mengabaikan candle yang sudah diprosesnya.
3. **Daily loss cap.** Jika kerugian realisasi hari ini (hari UTC) mencapai batas, bot menghentikan dirinya sendiri dan menulis "Paused: today's losses reached the 5% daily cap."
4. **Exits first.** Dengan posisi terbuka: stop, jika low candle mencapainya; kemudian take-profit, jika high candle mencapainya.
5. **The strategy's own entry or exit.** Untuk bot tiga‑candle: BUY pada hijau, hijau, amber tanpa posisi; SELL pada merah, merah, amber dengan posisi. Untuk trend follow: beli pada candle hijau kuat pertama dalam uptrend; jual pada merah pertama. Untuk DCA: pada interval, buka slice pertama atau tambahkan slice berikutnya hingga maksimum.
6. **The cost check, on every buy.** Jika gagal, bot menulis skip dengan kedua angka: "Skipped a SOL buy: past moves averaged -0.37%, a round trip costs 0.19%."
7. **Execution.** Bot mode paper mengisi pada harga saat ini ditambah biaya pada saat masuk dan dikurangi pada saat keluar. Bot persetujuan wallet menulis acara persetujuan sebagai gantinya ("Buy signal for SOL. Open Signals, choose Sign a swap and approve it in your wallet.") dan, jika notifikasi aktif, browser menampilkan notifikasi berjudul "Ambertick: SOL buy". Anda kemudian membangun, mensimulasikan, dan menyetujui swap sendiri.
8. **Otherwise HOLD,** dengan alasan engine.

Setiap langkah menulis acara bertanggal, yang merupakan apa yang Anda lihat di Activity.

### Running all day without the browser

Tab yang ditutup tidak berjalan. Untuk loop yang terus berjalan, gunakan launcher atau `npm run bot` di komputer Anda sendiri: lihat [The launcher](#the-launcher-1) dan [The paper loop](#the-paper-loop-1).

## Fees

Ambertick memiliki satu fee, dan dalam versi ini fee dihitung dan ditampilkan tetapi tidak pernah dipungut.

1. Sebuah trade ditutup. Hasilnya diukur setelah biaya swap Jupiter di kedua sisi.
2. Jika saldo bot kini di atas saldo terbaiknya sejauh ini, 0.5% dari selisih tersebut adalah fee.
3. Saldo terbaik naik ke saldo baru setelah fee.
4. Setelah kerugian tidak ada biaya hingga saldo naik melewati saldo terbaik lama lagi.

Contoh: sebuah bot memulai dengan 250 USD. Sebuah trade menaikkannya menjadi 260 USD: fee adalah 0.5% dari 10 = 0.05 USD, saldo menjadi 259.95 dan saldo terbaik 259.95. Trade berikutnya menurunkannya menjadi 255: tidak ada fee. Trade selanjutnya menaikkannya menjadi 262: fee adalah 0.5% dari 2.05 = 0.01025 USD.

Tidak ada langganan, tidak ada fee pada volume, tidak ada fee pada kerugian. Backtest mengenakan fee yang sama, sehingga hasil backtest adalah apa yang akan dipertahankan bot.

## HTTP API reference

Dashboard menggunakan tujuh endpoint yang sama yang dapat dipanggil siapa saja. Mereka adalah handler route Next.js pada runtime Node.js di bawah `app/api/`. Semua menjawab dalam JSON, tidak memerlukan login, dan tidak pernah mengembalikan kunci.

Base URL dari deployment publik: `https://ambertick.vercel.app`

| Method | Path | What it does | Edge cache |
|---|---|---|---|
| GET | `/api/signal` | Candles, colours, sinyal, cost check, month on this pool | 60 s, then stale until the next candle |
| GET | `/api/backtest` | Any strategy over the last month, with an equity curve | 120 s, stale for 600 s |
| GET | `/api/explain` | The current sinyal in two or three plain sentences | 300 s when written by the language model |
| GET | `/api/status` | Health of the five services the bot depends on | 30 s |
| GET | `/api/receipt` | Recent receipts sealed by the devnet signer | 20 s, stale for 60 s |
| POST | `/api/receipt` | Seal the current sinyal of a token on devnet | none |
| POST | `/api/swap` | Build a Jupiter swap for a wallet and simulate it on mainnet | none |

Conventions:

- Waktu candle (`t`, `candleTime`, `entryT`, `exitT`) adalah Unix **seconds**, detik pembuka candle. `updatedAt` dan `checkedAt` adalah Unix **milliseconds**.
- Returns, costs, dan rates adalah **fractions**: `0.0012` adalah 0.12%. Satu pengecualian adalah `priceImpactPct`, yang sudah berupa persentase, sebagaimana dilaporkan Jupiter.
- Simbol token tidak sensitif huruf besar/kecil dan harus salah satu dari SOL, JUP, BONK, WIF, JTO, RAY, PYTH, ORCA, POPCAT, atau RENDER.
- Error berupa JSON dengan satu field, `error`, dan status 400 untuk permintaan buruk, 502 ketika layanan hulu gagal, serta 503 ketika fitur dimatikan pada server tersebut.

### GET /api/signal

Endpoint utama. Semua yang ada di halaman sinyal diambil dari satu panggilan.

| Parameter | Default | Allowed | Meaning |
|---|---|---|---|
| `symbol` | `SOL` | the ten symbols | Token |
| `view` | `96` | 24 to 300 | How many of the newest closed candles to return in `rows` |

```bash
curl "https://ambertick.vercel.app/api/signal?symbol=SOL&view=24"
```

Bidang respons:

| Bidang | Makna |
|---|---|
| `token` | `symbol`, `name`, `mint`, `decimals` |
| `pool` | `address`, `name`, `dex`, `liquidityUsd`, `volume24hUsd` dari pool tempat candle berasal |
| `updatedAt` | Saat laporan ini dibuat, dalam milidetik |
| `nextRefreshInMs` | Milidetik hingga candle berikutnya ditutup, ditambah 20 detik |
| `candleCache` | `fromCache` (tidak diperlukan panggilan CoinGecko baru), `fetched` (candle diunduh untuk laporan ini), `held` (candle disimpan untuk pool ini) |
| `price` | Penutupan candle terbaru dari CoinGecko, dalam USD |
| `rows[]` | Candle yang ditutup, paling lama dulu: `t`, `o`, `h`, `l`, `c`, `v` (volume USD), `colour`, `emaFast`, `emaSlow`, `hist`, `adx`, `atr`, `sideways` |
| `signal` | Aksi setelah pemeriksaan biaya: `action`, `pattern` (tiga warna), `reason`, `gated` (true ketika pemeriksaan mengubah BUY menjadi SKIP) |
| `rawSignal` | Aksi dari pola saja, sebelum pemeriksaan biaya |
| `candleTime` | Waktu buka candle yang menjadi dasar sinyal |
| `backtest` | Bulan pada pool ini dengan biaya live: `days`, `count`, `winRate`, `netReturn`, `buyHold`, `maxDrawdown`, `avgGross`, `gated` (`taken`, `skipped`, `netReturn`, `maxDrawdown`, `skippedWouldHaveMade`) dan `lastTrades` (hingga enam: `entryT`, `exitT`, `net`, `exitReason`) |
| `cost` | Quote Jupiter di balik biaya: `inputMint`, `outputMint`, `inAmount`, `outAmount`, `priceImpactPct`, `route`, `costPerSide` |

Contoh, laporan SOL tanggal 12 Desember 2026 pukul 14:48 UTC dengan 22 dari 24 baris dihilangkan:

```json
{
  "token": { "symbol": "SOL", "name": "Solana", "mint": "So11111111111111111111111111111111111111112", "decimals": 9 },
  "pool": {
    "address": "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
    "name": "SOL / USDC",
    "dex": "orca",
    "liquidityUsd": 14364722.0919,
    "volume24hUsd": 51345954.6401491
  },
  "updatedAt": 1797086893451,
  "nextRefreshInMs": 727000,
  "candleCache": { "fromCache": false, "fetched": 3000, "held": 2998 },
  "price": 58.12142764683563,
  "rows": [
    { "t": 1797084900, "o": 58.10508, "h": 58.19091, "l": 58.09437, "c": 58.09773, "v": 794460.3,
      "colour": "green", "emaFast": 57.99686, "emaSlow": 57.94886, "hist": 0.002866417,
      "adx": 27.72124, "atr": 0.1580122, "sideways": false },
    { "t": 1797085800, "o": 58.09773, "h": 58.31789, "l": 58.09773, "c": 58.14205, "v": 282770.8,
      "colour": "green", "emaFast": 58.0259, "emaSlow": 57.96643, "hist": 0.009052397,
      "adx": 28.33383, "atr": 0.1624517, "sideways": false }
  ],
  "signal": {
    "action": "HOLD",
    "pattern": ["amber", "green", "green"],
    "reason": "No green-green-amber or red-red-amber pattern on the last three candles.",
    "gated": false
  },
  "rawSignal": {
    "action": "HOLD",
    "pattern": ["amber", "green", "green"],
    "reason": "No green-green-amber or red-red-amber pattern on the last three candles."
  },
  "candleTime": 1797085800,
  "backtest": {
    "days": 31.208333333333332,
    "count": 23,
    "winRate": 0.21739130434782608,
    "netReturn": -0.1354367750142742,
    "buyHold": -0.31780392056523665,
    "maxDrawdown": 0.16140195440570138,
    "avgGross": -0.0036526330741452205,
    "gated": { "taken": 0, "skipped": 23, "netReturn": 0, "maxDrawdown": 0, "skippedWouldHaveMade": -0.1354367750142742 },
    "lastTrades": [
      { "entryT": 1796817600, "exitT": 1796846400, "net": 0.015486838282675164, "exitReason": "signal" },
      { "entryT": 1796913900, "exitT": 1796914800, "net": -0.01774906884731331, "exitReason": "stop" }
    ]
  },
  "cost": {
    "inputMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "outputMint": "So11111111111111111111111111111111111111112",
    "inAmount": "250000000",
    "outAmount": "4298325373",
    "priceImpactPct": 0.02026032365765496,
    "route": ["BisonFi"],
    "costPerSide": 0.0012007713224909118
  }
}
```

Kesalahan:

```json
{ "error": "Unknown token. Pick one from the list." }
```

returned with status 400 for `?symbol=DOGE`, and status 502 with messages such as `COINGECKO_API_KEY is not set on the server.` or `Only 41 candles for X; not enough to read a pattern.` when the server cannot build a report.

### GET /api/backtest

Runs one strategy over the cached month for one token, with the live Jupiter cost.

| Parameter | Default | Allowed | Meaning |
|---|---|---|---|
| `symbol` | `SOL` | the ten symbols | Token |
| `strategy` | `tricandle` | `tricandle`, `trend`, `dca` | Strategy |
| `tp` | `0` | 0 to 0.5 | Take-profit as a fraction; 0 is off |
| `sl` | `2` | 0 to 10 | Stop in ATRs; 0 is off |
| `gate` | on | `0` turns it off | Cost check |
| `edge` | `0` | 0 to 0.05 | Extra edge required above the round trip |
| `every` | `16` | 1 to 96 | DCA interval in candles |
| `slices` | `4` | 1 to 20 | DCA maximum slices |

Values outside the range are clamped, not rejected.

```bash
curl "https://ambertick.vercel.app/api/backtest?symbol=SOL&strategy=tricandle&sl=2&gate=0"
```

Bidang respons: `token`, `pool`, `price`, `costPerSide`, `days`, `candles`, `result`, dan `hold`. `result` berisi opsi yang digunakan (`opts`), `count`, `skipped`, `winRate`, `netReturn`, `buyHold`, `maxDrawdown`, `botFees`, posisi terbuka bila ada (`open`), 60 perdagangan terbaru, dan `curve`, saldo setelah setiap candle yang dipadatkan menjadi sekitar 400 poin. `hold` adalah harga penutupan token pada poin yang sama, untuk menggambar garis hold.

Contoh, SOL dengan aturan tiga‑candle, stop 2 × ATR, dan pemeriksaan biaya dimatikan, pada 12 Desember 2026 (poin dari dua kurva dihilangkan):

```json
{
  "token": { "symbol": "SOL", "name": "Solana", "mint": "So11111111111111111111111111111111111111112", "decimals": 9 },
  "pool": { "address": "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE", "name": "SOL / USDC", "dex": "orca", "liquidityUsd": 14338300, "volume24hUsd": 50899600 },
  "price": 58.07,
  "costPerSide": 0.0005,
  "days": 31.2083,
  "candles": 2997,
  "result": {
    "opts": { "strategy": "tricandle", "takeProfit": 0, "stopAtr": 2, "costPerSide": 0.0005, "useGate": false, "minEdge": 0, "dcaEvery": 16, "dcaMax": 4 },
    "count": 23,
    "skipped": 0,
    "winRate": 0.217391,
    "netReturn": -0.107089,
    "buyHold": -0.317804,
    "maxDrawdown": 0.139958,
    "botFees": 0,
    "open": { "t": 1797032700, "entry": 57.2322, "stop": 56.5994, "slices": 1, "startI": 2936 },
    "trades": [
      { "entryT": 1796817600, "exitT": 1796846400, "entry": 60.6856, "exit": 61.7737, "gross": 0.01793, "net": 0.0169123, "exitReason": "signal", "fee": 0, "slices": 1 },
      { "entryT": 1796913900, "exitT": 1796914800, "entry": 60.1925, "exit": 59.2663, "gross": -0.0153859, "net": -0.0163703, "exitReason": "stop", "fee": 0, "slices": 1 }
    ],
    "curve": [[1794391200, 1], [1794397500, 1], [1797084900, 0.892911]]
  },
  "hold": [[1794389400, 83.0422], [1794395700, 83.4814], [1797085800, 58.142]]
}
```

The `costPerSide` of 0.0005 in this run is the floor: at that minute Jupiter's quote was slightly better than the last CoinGecko close, so the measured shortfall was below zero. With the cost check on, the same request returns `"count": 0, "skipped": 24`: the check refused every SOL entry of the month.

### GET /api/explain

Sinyal dalam kata‑kata sederhana, untuk panel "In plain words".

| Parameter | Default | Allowed | Meaning |
|---|---|---|---|
| `symbol` | `SOL` | the ten symbols | Token |
| `cost` | the live cost | 0.0005 to 0.05 | The cost per side the page is already showing, so the sentence uses the same number as the screen even if the quote has moved since |

How it answers:

1. Build the report for the token, using `cost` when given.
2. If a sentence was already written for this token, candle and cost, return it.
3. Send the model only the numbers: token, action, the engine's reason, the three colours, ADX, price, the round‑trip cost in percent, past trades, past win rate, the average move before costs, the holding return and the number of days. The instructions say what each action and number means, ask for two or three sentences, and forbid advice, predictions and hype.
4. Return `{ "text": ..., "source": "groq" }` when the model answered in full.
5. Return the engine's reason with `"source": "engine"` when no model key is set, the model call fails, the answer is empty, or the answer was cut off by the length limit. Engine answers are never cached, so the next request tries the model again.

```bash
curl "https://ambertick.vercel.app/api/explain?symbol=SOL"
```

Jawaban dari produksi pada 13 Desember 2026:

```json
{
  "text": "The rule has no green‑green‑amber or red‑red‑amber pattern on the last closed 15‑minute candle, so it does nothing. The ADX of 21.1 indicates a clear trend, but the rule’s past 24 trades over 31 days had only a 21 % win rate and an average move before costs of –0.36 %. Therefore the rule stays inactive.",
  "source": "groq"
}
```

### GET /api/status

Memeriksa, secara paralel, lima layanan yang menjadi dependensi sinyal. Jawaban tidak pernah berisi kunci; kunci yang hilang ditampilkan sebagai `ok: false` dengan `key not set`.

| Layanan | Pemeriksaan | `detail` saat sehat |
|---|---|---|
| CoinGecko API | `GET /api/v3/ping` dengan kunci | `key accepted` |
| Jupiter quote API | Kutip 1 USDC ke SOL | `1 USDC = 0.01715 SOL` |
| Solana mainnet RPC | `getSlot` | `slot 480639693` |
| Solana devnet receipts | `getBalance` dari penandatangan di devnet | `signer holds 0.2500 devnet SOL` |
| Groq explanations | Apakah kunci telah dikonfigurasi | `enabled` |

```bash
curl "https://ambertick.vercel.app/api/status"
```

Jawaban dari produksi pada 13 Desember 2026. `checkedAt` adalah milidetik sejak 1970 (UTC); `ms` adalah round trip untuk setiap pemeriksaan.

```json
{
  "checkedAt": 1797139738122,
  "services": [
    {
      "name": "CoinGecko API",
      "ok": true,
      "ms": 104,
      "detail": "key accepted"
    },
    {
      "name": "Jupiter quote API",
      "ok": true,
      "ms": 78,
      "detail": "1 USDC = 0.01714 SOL"
    },
    {
      "name": "Solana mainnet RPC",
      "ok": true,
      "ms": 80,
      "detail": "slot 480890575"
    },
    {
      "name": "Solana devnet receipts",
      "ok": true,
      "ms": 82,
      "detail": "signer holds 0.2499 devnet SOL"
    },
    {
      "name": "Groq explanations",
      "ok": true,
      "ms": 20,
      "detail": "enabled"
    }
  ]
}
```

### GET /api/receipt

Mendaftar receipt di antara 40 transaksi devnet terbaru penandatangan, urutan terbaru dulu. Transaksi tanpa memo `ambertick/v1` diabaikan.

```bash
curl "https://ambertick.vercel.app/api/receipt"
```

Jawaban dari produksi pada 13 Desember 2026. Itu berisi 11 receipt; dua pertama ditampilkan.

```json
{
  "address": "FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3",
  "cluster": "devnet",
  "receipts": [
    {
      "signature": "3BqXXjxHjtVS8gNT67BrdNVvTxSSPug6cQg7ZurarAEpNCdPC3vmVctfo8Hxed2io3wPT4rAjhHfFHey9po59m9G",
      "slot": 532301814,
      "blockTime": 1797087834,
      "symbol": "SOL",
      "candleTime": 1797086700,
      "action": "SKIP",
      "pattern": "gga",
      "price": "58.0123",
      "digest": "94644bf1228d9382872399c2dd1f492d"
    },
    {
      "signature": "4KA4AmimjgqRrtyP3mGGTnTSev7zKR7suexk39Gbm3146AUTTYjmZ3vjkTo9Vkdn6W1EScNT3AtW45CL18vEJKPm",
      "slot": 531980197,
      "blockTime": 1797010624,
      "symbol": "RENDER",
      "candleTime": 1797009300,
      "action": "HOLD",
      "pattern": "aaa",
      "price": "1.05856",
      "digest": "313cb1a482530849e0c9070a3dff7b18"
    }
  ]
}
```

Ketika server tidak memiliki signer yang dikonfigurasi, jawabannya adalah `{ "address": null, "receipts": [], "note": "Receipts are switched off on this server." }`. Ketika devnet tidak dapat dibaca, statusnya 502 dengan alamat, daftar kosong, dan error.

### POST /api/receipt

Menyegel sinyal saat ini untuk satu token pada devnet.

| Body field | Default | Meaning |
|---|---|---|
| `symbol` | `SOL` | Token |

```bash
curl -X POST "https://ambertick.vercel.app/api/receipt" \
  -H "content-type: application/json" \
  -d '{"symbol":"SOL"}'
```

Jawaban sebenarnya yang menutup SKIP pada 12 Desember 2026:

```json
{
  "reused": false,
  "receipt": {
    "signature": "3BqXXjxHjtVS8gNT67BrdNVvTxSSPug6cQg7ZurarAEpNCdPC3vmVctfo8Hxed2io3wPT4rAjhHfFHey9po59m9G",
    "symbol": "SOL",
    "candleTime": 1797086700,
    "action": "SKIP",
    "pattern": "gga",
    "price": "58.0123",
    "digest": "94644bf1228d9382872399c2dd1f492d"
  },
  "payload": {
    "symbol": "SOL",
    "pool": "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
    "candleTime": 1797086700,
    "action": "SKIP",
    "pattern": "gga",
    "price": 58.0123474203846,
    "costPerSide": 0.0009640946991800732,
    "rows": [
      [1797084900, 58.10508396721408, 58.190912942223406, 58.09436711000988, 58.097729374832504, "green"],
      [1797085800, 58.097729374832504, 58.317894119764595, 58.097729374832504, 58.14204970698443, "green"],
      [1797086700, 58.14204970698443, 58.143007229430694, 58.04788106603029, 58.08915955070266, "amber"]
    ]
  }
}
```

A second request for the same token during the same candle writes nothing and answers `{ "receipt": { ...the existing receipt with slot and blockTime... }, "reused": true }`. Other answers: 400 `Unknown token.`, 503 `Receipts are switched off on this server.` when no signer key is configured, 502 with the error when devnet or the data services fail.

### POST /api/swap

Builds a real Jupiter swap for a wallet address and simulates it on mainnet. The answer contains an unsigned transaction. Nothing is signed or sent by the server.

| Body field | Required | Allowed | Meaning |
|---|---|---|---|
| `symbol` | yes | the ten symbols | Token |
| `side` | no | `BUY` or `SELL`, default `BUY` | BUY spends USDC; SELL sells the token for USDC |
| `usd` | for BUY | 1 to 1,000, default 5 | USDC to spend |
| `amount` | for SELL | more than 0 | Tokens to sell, in whole tokens |
| `wallet` | yes | a base58 address, 32 to 44 characters | The wallet that will sign; it is also the fee payer |

```bash
curl -X POST "https://ambertick.vercel.app/api/swap" \
  -H "content-type: application/json" \
  -d '{"symbol":"SOL","side":"BUY","usd":5,"wallet":"FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3"}'
```

Jawaban dari produksi pada 13 Desember 2026. Field `transaction` adalah string base64 sepanjang 716 karakter, dipotong di sini setelah 48. Tanpa wallet jawaban adalah status 400 dengan `{"error":"Connect a Solana wallet first."}`.

```json
{
  "side": "BUY",
  "symbol": "SOL",
  "quote": {
    "inAmount": "5000000",
    "outAmount": "85735304",
    "priceImpactPct": 0,
    "route": [
      "BisonFi"
    ]
  },
  "transaction": "AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA…",
  "lastValidBlockHeight": 458897959,
  "simulation": {
    "ok": false,
    "error": "InvalidAccountForFee",
    "hint": "This wallet has no SOL on mainnet to pay the network fee.",
    "computeUnits": 0,
    "jupiterRan": false
  }
}
```

`simulation` fields: `ok` bernilai true ketika simulasi tidak menghasilkan error; `error` adalah error RPC ketika ada; `hint` adalah pembacaan sederhana dari error tersebut; `computeUnits` adalah apa yang digunakan simulasi; `jupiterRan` menunjukkan apakah program Jupiter muncul dalam log, yang membedakan "swap dijalankan dan gagal" dari "transaksi gagal sebelum swap".

Error dengan status 400: `Send JSON with symbol, side, usd and wallet.`, `Unknown token.`, `Connect a Solana wallet first.` (alamat tidak ada atau tidak valid), `Say how many tokens to sell.` Error dengan status 502: `Jupiter quote failed (429).` dan `Jupiter could not build the swap (400).`, dengan status upstream dalam kurung.

## Menjalankannya di mesin Anda sendiri

### Apa yang Anda butuhkan

- Node.js 22.18 atau lebih baru, dan npm. Next.js 16 sendiri membutuhkan 20.9 atau lebih baru; test runner mengimpor satu file TypeScript secara langsung, yang didukung Node tanpa flag mulai dari 22.18 dan 23.6. Pengembangan menggunakan Node 24.13.
- Kunci API CoinGecko dengan akses ke endpoint on-chain. Tanpa itu tidak ada candle, dan setiap endpoint sinyal menjawab 502.
- Opsional: kunci API Groq untuk kalimat plain-English, dan pasangan kunci devnet untuk receipt.
- Tidak memerlukan database, tidak Docker, tidak perlu ekstensi wallet untuk menjalankan board. Wallet hanya diperlukan untuk menandatangani swap nyata.

### Cara tercepat: launcher

```bash
git clone https://github.com/VBryanKwandou/ambertick
cd ambertick
npm run launcher
```

Panel kontrol terbuka pada `http://127.0.0.1:4170`. Tekan **Install**, tempel kunci CoinGecko dan tekan **Save**, lalu tekan **Start** di sebelah **Board** dan **Paper loop**. Board berjalan pada `http://localhost:3000`.

### Secara manual

```bash
git clone https://github.com/VBryanKwandou/ambertick
cd ambertick
cp .env.example .env.local      # then put your key after COINGECKO_API_KEY=
npm install
npm run dev                     # board at http://localhost:3000
npm run bot                     # in a second terminal: the 15-minute paper loop
```

Untuk build produksi di mesin Anda:

```bash
npm run build
npm start                       # serves the build on port 3000
```

## Environment variables

Letakkan mereka di `.env.local` untuk menjalankan secara lokal, atau di pengaturan lingkungan host Anda untuk deployment. `.env.local` diabaikan oleh git. Hanya nama yang dicantumkan di sini; jangan pernah meng‑commit nilai.

| Name | Required | Used by | Effect when missing |
|---|---|---|---|
| `COINGECKO_API_KEY` | Yes | Server: candles, pools, status; `npm run proof` | Tidak ada data. Endpoint sinyal, backtest, explain, dan receipt menjawab 502; status menampilkan `key not set` |
| `GROQ_API_KEY` | No | Server: `/api/explain` | Panel "In plain words" menampilkan alasan engine sendiri, berlabel "From the signal engine." |
| `GROQ_MODEL` | No | Server: `/api/explain` | Default ke `openai/gpt-oss-20b` |
| `DEVNET_STAMPER_SECRET` | No | Server: `POST /api/receipt` | Receipt dimatikan. `POST /api/receipt` menjawab 503 |
| `NEXT_PUBLIC_STAMPER_ADDRESS` | No | Browser and server: alamat untuk membaca receipt | Diambil dari `DEVNET_STAMPER_SECRET` bila disetel; jika tidak receipt dimatikan |
| `SOLANA_MAINNET_RPC` | No | Server: swap simulation and status | `https://api.mainnet-beta.solana.com` |
| `SOLANA_DEVNET_RPC` | No | Server: receipts and status | `https://api.devnet.solana.com` |
| `AMBERTICK_URL` | No | `npm run bot` | `http://localhost:3000` |
| `AMBERTICK_WATCH` | No | `npm run bot` | `SOL,JUP,WIF,BONK` |
| `LAUNCHER_PORT` | No | `npm run launcher` | `4170` |
| `LAUNCHER_NO_OPEN` | No | `npm run launcher` | Ketika disetel, peluncur tidak membuka tab browser |

`DEVNET_STAMPER_SECRET` adalah array JSON berisi 64 angka yang ditulis oleh `solana-keygen new --outfile key.json`. Gunakan kunci yang dibuat untuk tujuan ini, dan danai dengan sedikit SOL devnet dari wallet yang sudah Anda miliki, serta jangan pernah menggunakan kembali kunci mainnet. Setiap receipt memerlukan biaya 5,000 lamports.

Endpoint RPC publik dibatasi laju permintaannya. Untuk penggunaan berkelanjutan, arahkan `SOLANA_MAINNET_RPC` dan `SOLANA_DEVNET_RPC` ke penyedia RPC pilihan Anda.

## npm scripts

| Script | Runs | What it does |
|---|---|---|
| `npm run dev` | `next dev` | Situs web dan dashboard dengan hot reload pada port 3000 |
| `npm run build` | `next build` | Build produksi: 21 route, 6 route API dirender sesuai permintaan dan sisanya statis |
| `npm start` | `next start` | Menyajikan build produksi |
| `npm run lint` | `eslint` | ESLint dengan konfigurasi Next.js |
| `npm test` | `node --test tests/engine.test.mjs tests/geo.test.mjs` | 17 tes (11 engine, 6 language), tanpa jaringan |
| `npm run bot` | `node bot/loop.mjs` | Loop mode paper; tambahkan `-- --once` untuk satu kali putaran |
| `npm run proof` | `node scripts/proof.mjs` | Membangun ulang `data/proof.json` dari CoinGecko |
| `npm run ledger` | `node scripts/ledger.mjs` | Membangun ulang `data/ledger.json`: setiap trade di belakang tabel proof, diperiksa terhadapnya |
| `npm run launcher` | `node launcher/index.mjs` | Panel kontrol lokal |

## The launcher

`launcher/index.mjs` adalah server Node.js kecil tanpa dependensi, plus satu halaman HTML, `launcher/panel.html`. Server ini ada agar seseorang yang tidak menggunakan terminal dapat menjalankan board dan loop paper sepanjang hari di komputer mereka sendiri.

| Panel section | Button | Runs |
|---|---|---|
| Set up once | Install | `npm install` |
| Set up once | Save | Menulis `COINGECKO_API_KEY=...` ke dalam `.env.local`, membuatnya dari `.env.example` bila diperlukan |
| Run | Board, Start / Stop | `npm run dev` |
| Run | Paper loop, Start / Stop | `npm run bot` |
| Run | Tests, Run | `npm test` |
| Run | Proof table, Run | `npm run proof` |

Output dari setiap tugas disalurkan ke panel melalui server‑sent events, dengan 600 baris terakhir disimpan di memori.

Cara menjaga keamanan komputer Anda:

- Hanya mendengarkan pada `127.0.0.1`, tidak pernah pada jaringan Anda.
- Menjalankan daftar tetap lima skrip npm. Tidak ada yang diketik di halaman yang pernah dieksekusi.
- Permintaan POST dari asal selain panel sendiri ditolak dengan 403.
- Kolom kunci hanya menerima 8 hingga 80 huruf, digit, `_`, dan `-`. Kunci ditulis ke `.env.local` dan tidak pernah dikirim kembali ke halaman; panel hanya mengetahui apakah kunci ada.
- Menghentikan sebuah tugas mengakhiri seluruh pohon prosesnya (di Windows melalui `taskkill /T`), dan menutup peluncur menghentikan semua tugas yang dimulainya.

## The paper loop

`bot/loop.mjs` adalah versi sepanjang hari dari bot untuk mesin Anda sendiri. Bot ini tidak pernah mengirim transaksi.

- Pada awal, dan kemudian 25 detik setelah setiap penutupan 15‑menit, ia memanggil `GET /api/signal?symbol=X&view=3` pada board untuk setiap token di `AMBERTICK_WATCH`.
- Candle yang sudah pernah dilihat untuk sebuah token akan dilewati, sehingga restart tidak menghitung ganda.
- **BUY** setelah pemeriksaan biaya membuka posisi paper pada harga ditambah biaya. **SELL** menutupnya pada harga dikurangi biaya. SKIP dan HOLD dicatat dan tidak mengubah apa‑apa.
- Setiap posisi adalah 250 USD dari akun paper yang dimulai dengan 1,000 USD. Fee 0.5% pada profit baru di atas high-water mark diterapkan.
- Semua ditulis ke `data/journal.json`, yang diabaikan oleh git.

```json
{
  "start": 1000,
  "equity": 1000,
  "highWater": 1000,
  "fees": 0,
  "positions": { "WIF": { "entry": 0.1163, "at": "2026-12-12T14:45:00.000Z" } },
  "closed": [],
  "seen": { "SOL": 1797086700, "JUP": 1797086700, "WIF": 1797086700, "BONK": 1797086700 },
  "log": [
    { "at": "2026-12-12T14:45:00.000Z", "sym": "SOL", "action": "SKIP", "raw": "BUY", "price": 58.0123, "costPerSide": 0.00096 }
  ]
}
```

Bentuk di atas adalah apa yang ditulis oleh loop; posisi WIF di dalamnya menunjukkan ke mana posisi terbuka berada. Konsol mencetak satu baris per token dan candle, misalnya:

```text
2026-12-12T14:45:00.000Z SOL    SKIP (pattern said BUY) $58.0123474203846
paper equity $1000.00, open: none
```

## Tests

Both test files run on Node's built-in test runner. `tests/engine.test.mjs` uses synthetic candles and `tests/geo.test.mjs` uses the real language table, so neither needs a key or the network.

| Test | What it proves |
|---|---|
| ema of a constant series is the constant | The EMA seed and recursion are right |
| an uptrend is coloured green or amber, never red | The colour rule cannot call a steady rise a downtrend |
| ADX is high in a clean trend and the market is not flagged sideways | The Wilder maths and the flat threshold work together |
| green, green, amber gives BUY; red, red, amber gives SELL | The pattern table |
| a flat market overrides the pattern with HOLD | ADX below 20 wins over the colours |
| gate turns a BUY into SKIP when past moves are smaller than the cost | The cost check |
| backtest charges cost on both sides and never trades with no signals | No phantom trades, and costs on entry and exit |
| gated backtest only uses trades closed before each entry | No look-ahead in the walk-forward check |
| ATR is positive once warmed up | The stop distance is always defined after the warm-up |
| runStrategy returns a curve and respects the gate switch | The builder's backtest and the on/off switch |
| a visitor from the United States starts in English | `US` gives English even for an Indonesian browser |
| the country decides when the browser language is not spoken there | Germany gives German, China gives Simplified Chinese, Saudi Arabia gives Arabic, Japan gives Japanese, Indonesia gives Indonesian |
| a browser language wins where it is spoken in that country | A French browser in Canada gets French (Canada), a Tamil browser in India gets Tamil, a Spanish browser in the US gets Spanish |
| Google Translate spellings are used (Hebrew is iw) | ISO codes are mapped to the codes the translator expects |
| unknown or missing country falls back to the browser, then English | Local runs and blocked requests still get a sensible language |
| ?lang= values are normalized to offered codes | `?lang=he` becomes `iw`, `?lang=pt-BR` becomes `pt`, unknown values are ignored |

```text
$ npm test
ℹ tests 16
ℹ pass 16
ℹ fail 0
```

## Deploying your own copy

Ambertick adalah aplikasi Next.js standar tanpa basis data, sehingga host Node.js mana pun dapat digunakan.

Pada Vercel:

1. Impor fork repositori Anda sebagai proyek baru; kerangka kerja terdeteksi sebagai Next.js.
2. Tambahkan `COINGECKO_API_KEY` dan, bila Anda menginginkannya, variabel opsional di atas, untuk lingkungan Production.
3. Deploy. Rute API dijalankan sebagai fungsi Node.js dengan batas waktu 30 detik (20 detik untuk `/api/status`).

Pada host lain mana pun: `npm ci && npm run build && npm start`, dengan variabel-variabel di lingkungan.

Hal-hal yang perlu diketahui tentang deployment:

- Cache candle dan quote berada di memori setiap instance server. Instance baru atau yang didaur ulang memulai dalam keadaan dingin dan memerlukan 4 panggilan per token lagi. Header cache CDN melunakkan hal ini untuk token yang sibuk.
- Situs mengirim `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `X-Frame-Options: SAMEORIGIN` pada setiap respons dan tidak mengumumkan kerangka kerja.
- `public/demo.mp4` berukuran sekitar 21 MB. Hapus, atau host di tempat lain, jika paket Anda membatasi ukuran file statis.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    Site[Website /]
    Dash[Dashboard /app]
    Runner[Bot runner, every 45 s]
    Store[(localStorage: bots, settings, paper journal)]
    Wallet[Wallet Standard wallet]
  end
  subgraph Server[Next.js route handlers]
    Signal[/api/signal/]
    Backtest[/api/backtest/]
    Explain[/api/explain/]
    Status[/api/status/]
    Receipt[/api/receipt/]
    Swap[/api/swap/]
    Market[lib/market.ts: pools, candles, quotes, caches]
    Engine[lib/engine.mjs: colours, signal, gate, backtests]
  end
  subgraph Local[Your computer, optional]
    Launcher[Launcher 127.0.0.1:4170]
    Loop[Paper loop]
    Journal[(data/journal.json)]
  end
  CG[(CoinGecko API)]
  Jup[(Jupiter API)]
  Main[(Solana mainnet RPC)]
  Dev[(Solana devnet)]
  Groq[(Groq)]

  Site --> Signal
  Dash --> Signal & Backtest & Explain & Status & Receipt & Swap
  Runner --> Signal
  Runner --> Store
  Dash --> Store
  Dash --> Wallet
  Wallet --> Main
  Signal & Backtest & Explain & Receipt --> Market
  Market --> Engine
  Market --> CG
  Market --> Jup
  Swap --> Jup
  Swap --> Main
  Receipt --> Dev
  Explain --> Groq
  Status --> CG & Jup & Main & Dev
  Launcher --> Loop
  Loop --> Signal
  Loop --> Journal
```

Apa yang dijalankan dimana:

| Lapisan | Berjalan di | Menyimpan |
|---|---|---|
| Pages and components | Browser | Tidak ada yang rahasia. Bot, pengaturan, dan perdagangan paper di `localStorage` |
| Bot runner | Browser, selama tab dasbor terbuka | Pemeriksaan 45 detik dan mesin status per‑bot |
| API routes | Server (Node.js) | Kunci CoinGecko, kunci Groq opsional, penandatangan devnet opsional |
| Market layer | Server | Cache: pool 6 jam, candle sampai penutupan berikutnya + 20 detik, quote 60 detik, penjelasan per candle |
| Engine | Di mana saja: bundle browser, server, loop, tes | Tanpa status, tanpa jaringan |
| Launcher and paper loop | Komputer Anda | `.env.local`, `data/journal.json` |

Caching, dari dalam ke luar:

| Cache | Kunci | Umur | Mengapa |
|---|---|---|---|
| Pool lookup | token mint | 6 jam | Pool terdalam jarang berubah |
| Candle store | pool dan mint | Sampai penutupan berikutnya + 20 detik; riwayat disimpan dan diperpanjang | Satu panggilan CoinGecko per token per candle |
| Jupiter cost | mint dan ukuran | 60 detik | Biaya bergerak, tapi tidak setiap detik |
| Explanation | token, candle, dan cost | Sepanjang masa instance | Satu panggilan model per sinyal |
| CDN, `/api/signal` | URL | 60 detik, lalu usang sampai candle berikutnya | Banyak pengunjung, satu perhitungan |
| CDN, `/api/backtest` | URL | 120 detik, usang selama 600 detik | Backtest selama sebulan berubah perlahan |
| CDN, `/api/status` | URL | 30 detik | Pemeriksaan kesehatan murah tetapi tidak gratis |
| CDN, `/api/receipt` (GET) | URL | 20 detik, usang selama 60 detik | Receipt baru muncul dalam setengah menit |

## Repository layout

| Path | Apa itu |
|---|---|
| `app/page.tsx` | Situs web: hero, ticker, proof, cara kerja, kunci, receipt, jalankan sendiri, video demo |
| `app/layout.tsx` | Tata letak root: font, skrip tema, pengaturan pemilih bahasa, penyedia wallet, metadata |
| `app/globals.css` | Semua gaya: token untuk kedua tema, tata letak, tabel, chart, dashboard |
| `app/board/page.tsx` | Mengarahkan ulang alamat lama `/board` ke `/app/signals` |
| `app/app/layout.tsx` | Frame dashboard: sidebar, konten, bot runner |
| `app/app/page.tsx` | Overview |
| `app/app/bots/page.tsx` | My bots |
| `app/app/bots/new/page.tsx` | New bot |
| `app/app/bots/[id]/page.tsx` | Bot detail |
| `app/app/signals/page.tsx` | Live signals |
| `app/app/backtest/page.tsx` | Backtest |
| `app/app/trades/page.tsx` | Trades and journal, ekspor CSV |
| `app/app/receipts/page.tsx` | Devnet receipt |
| `app/app/connections/page.tsx` | Connections |
| `app/app/risk/page.tsx` | Kontrol risiko |
| `app/app/fees/page.tsx` | Fees |
| `app/app/settings/page.tsx` | Settings |
| `app/api/signal/route.ts` | `GET /api/signal` |
| `app/api/backtest/route.ts` | `GET /api/backtest` |
| `app/api/explain/route.ts` | `GET /api/explain` |
| `app/api/status/route.ts` | `GET /api/status` |
| `app/api/receipt/route.ts` | `GET` dan `POST /api/receipt` |
| `app/api/swap/route.ts` | `POST /api/swap` |
| `app/api/locale/route.ts` | `GET /api/locale` |
| `components/Board.tsx` | Papan sinyal: chart, verdict, penjelasan, pemeriksaan biaya, bulan, mode paper, swap, receipt |
| `components/BotRunner.tsx` | Mesin status bot per‑candle dan runner 45 detik |
| `components/CandleChart.tsx` | Chart candle berwarna dan titik pola |
| `components/Hero.tsx` | Kartu SOL live di situs web |
| `components/Receipts.tsx` | Daftar receipt dan tombol seal |
| `components/Wallet.tsx` | Penemuan Wallet Standard, jendela connect, penandatanganan |
| `components/LanguagePicker.tsx` | Deteksi bahasa awal (negara, lalu peramban) dan menu 241 bahasa |
| `components/ThemeToggle.tsx` | Light dan dark |
| `components/DemoVideo.tsx` | Video demo dengan posternya |
| `components/useSignal.ts` | Hook pengambilan data, refresh tiap candle, format harga |
| `components/dash/*` | Sidebar, formulir pembuat bot, line chart, ikon |
| `lib/engine.mjs` | Indikator, warna, sinyal, pemeriksaan biaya, tiga backtest |
| `lib/engine.d.mts` | Tipe untuk engine |
| `lib/market.ts` | Panggilan CoinGecko dan Jupiter, cache, pembuat laporan |
| `lib/bots.ts` | Tipe bot, toko browser, label strategi |
| `lib/tokens.ts` | Sepuluh token dan USDC |
| `lib/languages.ts` | 241 bahasa yang ditawarkan di pemilih (kode Google Translate) |
| `lib/geo.ts` | Tabel negara ke bahasa dan aturan yang memilih bahasa awal |
| `lib/useStored.ts` | Hook kecil `localStorage` |
| `bot/loop.mjs` | Loop mode paper |
| `launcher/index.mjs`, `launcher/panel.html` | Panel kontrol lokal |
| `scripts/proof.mjs` | Tes 31 hari |
| `data/proof.json` | Hasil terbaru, digunakan oleh situs web |
| `scripts/ledger.mjs` | Membangun kembali buku besar perdagangan di belakang `data/proof.json` dari jendela candle yang sama |
| `data/ledger.json` | Setiap perdagangan tes 31 hari dengan keputusan gate, plus hari per‑candle untuk SOL |
| `tests/engine.test.mjs` | Tes engine |
| `tests/geo.test.mjs` | Tes bahasa awal |
| `public/demo.mp4`, `public/demo-poster.jpg` | Video demo dan posternya |
| `public/wallets/*` | Logo wallet untuk jendela connect |
| `docs/img/*` | Screenshot yang digunakan dalam README ini |
| `.env.example` | Setiap nama variabel, tanpa nilai |

## Languages

Ambertick ditulis dalam bahasa Inggris, dan bahasa Inggris adalah teks asli setiap halaman. Menu bahasa menawarkan 241 entri: bahasa Inggris plus 240 terjemahan mesin yang dibuat di peramban oleh penerjemah situs Google. Tidak ada yang harus beralih secara manual: situs terbuka dalam bahasa negara pengunjung berselancar dari.

### How the starting language is picked

Aturan dijalankan dalam urutan ini, dan yang pertama memberikan jawaban yang menang.

| Step | Source | What happens |
|---|---|---|
| 1 | A pick in the language menu, or a link with `?lang=<code>` | That language is used and saved in the browser (`localStorage` key `ambertick.lang.pick`). This is the only choice that is ever saved. |
| 2 | The visitor's country | Vercel adds an `x-vercel-ip-country` header to every request. `GET /api/locale` returns only that two-letter code. `lib/geo.ts` maps 180 countries to the languages spoken there, most common first. If one of the browser's own languages is spoken in that country, it wins; otherwise the country's most common language is used. |
| 3 | The browser's language list | Used when the country is unknown: a local run, a blocked request, or a country that is not in the table. |
| 4 | English | When nothing above matches. |

Sebuah bahasa yang terdeteksi tidak pernah disimpan. Pengunjung yang bepergian, atau yang menyalakan atau mematikan VPN, mendapatkan bahasa yang tepat pada kunjungan berikutnya. Pengunjung yang VPN‑nya menunjukkan negara yang salah memilih bahasa sekali di menu, dan pilihan itu tetap.

Peralihan otomatis terjadi paling banyak sekali per tab peramban (`sessionStorage` key `ambertick.lang.auto`). Jika peramban memblokir cookie terjemahan, halaman tetap dalam bahasa Inggris alih‑alih memuat ulang berulang kali.

### Examples

Setiap baris di bawah ini diperiksa oleh `tests/geo.test.mjs` terhadap tabel bahasa yang sebenarnya.

| Country header | Browser languages | The page starts in |
|---|---|---|
| `US` | `en-US`, `en` | English |
| `US` | `id-ID` | English: Indonesian is not a language of the United States in the table |
| `US` | `es-MX` | Spanish: Spanish is spoken in the United States |
| `DE` | `en-US` | German |
| `CN` | `en-US` | Chinese (Simplified) |
| `SA` | `en-US` | Arabic |
| `JP` | none | Japanese |
| `ID` | `en-US` | Indonesian |
| `CA` | `fr-CA`, `en` | French (Canada) |
| `CA` | `fr-FR` | French (Canada) |
| `CH` | `fr-CH` | French |
| `IN` | `ta-IN`, `en` | Tamil |
| `HK` | `en-GB` | English |
| `IL` | `he-IL` | Hebrew, which Google's translator calls `iw` |
| unknown | `de-DE` | German, from the browser |
| unknown | `xx-YY` | English |

### Switching by hand

- Tombol globe di header setiap halaman membuka daftar yang dapat dicari. Ketik sebagian nama bahasa dalam bahasa Inggris atau kode bahasa tersebut.
- Menu yang sama ada di **Settings**, di bawah **Language**.
- Memilih **English** menghapus cookie terjemahan dan menampilkan teks asli.
- Tautan dapat membawa bahasa: `https://ambertick.vercel.app/?lang=en` selalu terbuka dalam bahasa Inggris, dan `?lang=ja` dalam bahasa Jepang. Nilai yang tidak dikenal diabaikan. `?lang=he` dipahami sebagai bahasa Ibrani, dan `?lang=pt-BR` sebagai bahasa Portugis.

### How the translation works

Skrip penerjemah dimuat dari `translate.google.com` dengan strategi `lazyOnload` milik Next.js, setelah halaman selesai dimuat, sehingga tidak pernah menunda paint pertama. Bahasa yang dipilih disimpan dalam cookie bernama `googtrans` dengan nilai `/en/<code>`, yang merupakan format yang dibaca skrip. Menu bahasa ditandai `translate="no"` sehingga nama bahasa tetap dapat dibaca dalam bahasa apa pun.

Terjemahan mesin dapat menghasilkan kata yang salah. Halaman bahasa Inggris adalah referensi untuk setiap angka, aturan, dan klaim. Ketika kalimat terjemahan terasa aneh, beralihlah ke bahasa Inggris.

### Privacy of the language check

`GET /api/locale` membaca satu header, `x-vercel-ip-country`, dan mengembalikan `{"country":"US"}` atau `{"country":null}` dengan `Cache-Control: private, no-store`. Ia tidak membaca, menyimpan, atau mengembalikan alamat IP, dan tidak memanggil layanan lain. Ketika bahasa selain bahasa Inggris aktif, penerjemah Google mengirimkan teks halaman ke Google untuk diterjemahkan. Begitulah cara kerja penerjemah situs web. Pengunjung bahasa Inggris tidak pernah memuat terjemahan.

## Design and accessibility

### The idea behind the look

Nama berasal dari satu candle yang menjadi target aturan. Setelah dua candle kuat, momentum memudar dan candle ketiga menjadi amber. jeda itu adalah tempat Ambertick membeli atau menjual, dan satu tick adalah satu candle 15‑menit. Antarmuka menggunakan logika ini:

- **Amber** adalah satu‑satunya warna aksen. Menandai candle tempat aturan berlaku, tombol utama pada setiap layar, dan verdict.
- **Green and red** muncul hanya dalam data: warna candle, keuntungan dan kerugian. Mereka tidak pernah digunakan sebagai dekorasi.
- Semua yang lain adalah palet navy tenang untuk meja perdagangan. Grafik, verdict, dan angka menonjol di atasnya.

### Typefaces

| Role | Typeface | Where |
|---|---|---|
| Headings, verdicts and large figures | Bricolage Grotesque | Hero, page titles, the BUY / SELL / HOLD / SKIP verdict, figures on the overview |
| Body text, tables, forms | Manrope | Everything else |

Kedua font dimuat dengan `next/font/google`, yang mengunduh berkas pada waktu build dan menyajikannya dari situs itu sendiri. Browser pengunjung tidak pernah menghubungi Google Fonts. Kedua jenis huruf menggunakan SIL Open Font License.

### Colour tokens

Semua warna adalah properti khusus CSS dalam `app/globals.css`. Setiap tema menetapkan nama yang sama, sehingga komponen tidak pernah meng‑hard‑code warna.

| Token | Dark theme | Light theme | Used for |
|---|---|---|---|
| `--bg` | `#0d1524` | `#edf1f6` | Latar belakang halaman |
| `--bg-2` | `#101a2c` | `#e4e9f1` | Garis band dan bagian bergantian |
| `--panel` | `#131e31` | `#ffffff` | Kartu, tabel, bingkai grafik |
| `--panel-2` | `#18263d` | `#f5f7fb` | Input, baris terpilih, hover |
| `--line` | `#22314a` | `#d3dbe6` | Garis batas dan grid |
| `--ink` | `#e8edf5` | `#142033` | Teks utama |
| `--ink-2` | `#b9c4d6` | `#2f3d55` | Teks sekunder |
| `--muted` | `#8a97ab` | `#5b6b82` | Label, keterangan, satuan |
| `--amber` | `#f2a93b` | `#9e5d00` | Candle yang sedang beraksi, tombol utama, verdict |
| `--amber-ink` | `#1d1406` | `#fff8ec` | Teks pada latar amber |
| `--green` | `#2fb67c` | `#0f7a4c` | Candle hijau, keuntungan |
| `--red` | `#f0595e` | `#c8323a` | Candle merah, kerugian, error |

### Contrast

Rasio kontras dihitung dengan rumus luminansi relatif WCAG 2.2 dari token di atas. 4.5:1 adalah minimum untuk teks tubuh (level AA), dan 3:1 adalah minimum untuk teks besar dan objek grafis.

| Pair | Tokens | Dark | Light |
|---|---|---|---|
| Teks utama pada halaman | `--ink` on `--bg` | 15.54:1 (AAA) | 14.42:1 (AAA) |
| Teks utama pada kartu | `--ink` on `--panel` | 14.20:1 (AAA) | 16.35:1 (AAA) |
| Teks sekunder pada kartu | `--ink-2` on `--panel` | 9.49:1 (AAA) | 10.94:1 (AAA) |
| Label pada halaman | `--muted` on `--bg` | 6.17:1 (AA) | 4.78:1 (AA) |
| Label pada kartu | `--muted` on `--panel` | 5.64:1 (AA) | 5.43:1 (AA) |
| Amber pada halaman | `--amber` on `--bg` | 9.14:1 (AAA) | 4.61:1 (AA) |
| Amber pada kartu | `--amber` on `--panel` | 8.36:1 (AAA) | 5.22:1 (AA) |
| Teks pada tombol amber | `--amber-ink` on `--amber` | 9.10:1 (AAA) | 4.95:1 (AA) |
| Hijau pada kartu | `--green` on `--panel` | 6.44:1 (AA) | 5.37:1 (AA) |
| Hijau pada baris terpilih | `--green` on `--panel-2` | 5.86:1 (AA) | 5.01:1 (AA) |
| Merah pada kartu | `--red` on `--panel` | 5.01:1 (AA) | 5.29:1 (AA) |
| Merah pada baris terpilih | `--red` on `--panel-2` | 4.55:1 (AA) | 4.93:1 (AA) |

Setiap pasangan memenuhi AA untuk teks tubuh, sehingga amber, hijau, dan merah dapat menampilkan teks kecil seperti keuntungan, kerugian, dan label pada kedua tema. Rasio terendah adalah 4.55:1. Tiga token diubah menjadi lebih gelap atau lebih terang pada 13 Desember 2026 setelah pemeriksaan ini menemukan empat pasangan di bawah 4.5:1: amber terang `#c77d0a` menjadi `#9e5d00`, hijau terang `#138a57` menjadi `#0f7a4c`, dan merah gelap `#e5484d` menjadi `#f0595e`.

### Motion

Situs ini menggunakan 17 animasi CSS bernama. Setiap animasi menunjukkan perubahan status, seperti candle terbentuk, receipt disegel, menu terbuka, atau baris muncul. Hanya empat yang berulang: cahaya amber pada candle yang beraksi, efek shimmer pemuatan, ticker harga, dan logo yang melayang.

| Animation | Where | What it shows |
|---|---|---|
| `candle-rise` | Badan candle pada grafik situs | Setiap candle tumbuh dari harga buka saat grafik pertama kali digambar |
| `wick-grow` | Sumbu candle pada grafik situs | Garis tinggi-ke-rendah memperpanjang setelah badan |
| `amber-breathe` | Candle amber terakhir pada grafik situs | Cahaya perlahan pada candle tempat aturan beraksi. Dimulai 1.6 s setelah grafik digambar dan berulang setiap 2.4 s |
| `stamp-in` | Verdict, dan badge hijau ketika wallet terhubung | Verdict muncul sekali seperti cap |
| `rise-in` | Panel papan, grafik candle, daftar receipt, daftar bot, bagian situs | Konten memudar naik sekali saat muncul |
| `sweep` | Garis ekuitas pada grafik bot dan backtest, cincin hijau ketika wallet terhubung | Garis digambar dari kiri ke kanan |
| `shimmer` | Placeholder pemuatan | Menunjukkan data sedang dalam perjalanan. Berulang sampai data tiba, lalu placeholder diganti |
| `marquee` | Ticker harga pada situs | Harga token bergulir, 48 s per putaran |
| `overlay-in` | Latar belakang jendela wallet | Halaman menjadi gelap ketika jendela koneksi terbuka |
| `sheet-in` | Jendela wallet, menu bahasa, menu dasbor pada ponsel | Panel meluncur masuk saat dibuka |
| `row-in` | Baris wallet di jendela koneksi, feed aktivitas | Setiap baris muncul secara berurutan |
| `orbit` | Jendela koneksi saat wallet diminta | Busur amber mengelilingi logo wallet sampai wallet menjawab |
| `check-draw` | Jendela koneksi setelah persetujuan | Tanda centang menggambar dirinya sendiri |
| `tick-pulse` | Logo wallet setelah persetujuan | Satu denyut pendek |
| `bar-fill` | Bar hasil dan biaya pada situs dan papan | Bar terisi hingga nilai masing‑masing |
| `print-out` | Setiap receipt dalam daftar receipt | Receipt meluncur keluar satu per satu, seperti slip tercetak |
| `float-y` | Logo animasi | Mengapung perlahan 6 pixel |

Ketika sistem operasi meminta gerakan berkurang (`prefers-reduced-motion: reduce`), setiap animasi dan transisi dipotong menjadi 0.001 ms dan dijalankan sekali, serta scrolling halus dimatikan. Halaman kemudian menampilkan keadaan akhir sekaligus.

### Themes

- Pada kunjungan pertama, tema mengikuti sistem operasi (`prefers-color-scheme`).
- Tombol matahari dan bulan mengganti tema. Pilihan disimpan di bawah kunci `localStorage` `ambertick-theme`.
- Skrip singkat inline mengatur tema sebelum paint pertama, sehingga halaman tidak pernah berkedip putih pada sistem gelap.
- Warna toolbar browser mengikuti tema sistem (`theme-color` adalah `#0d1524` untuk gelap dan `#edf1f6` untuk terang).

### Keyboard and screen readers

- **Skip to content** adalah elemen pertama yang dapat difokuskan pada setiap halaman dan melompat ke `<main id="main">`.
- Setiap elemen interaktif menampilkan cincin fokus yang terlihat melalui `:focus-visible`. Klik mouse tidak menampilkan cincin tersebut.
- Menu bahasa adalah tombol dengan `aria-haspopup="listbox"` dan `aria-expanded`. Daftarnya menggunakan `role="listbox"` dan `role="option"` dengan `aria-selected`. **Escape** menutupnya, dan klik di luar juga menutupnya.
- Tombol hanya ikon (tema, bahasa, tutup) memiliki label teks untuk pembaca layar.
- Warna tidak pernah menjadi satu‑satunya sinyal. Titik‑titik pola membawa label teks seperti "Last three candles: green, green, amber", dan setiap keputusan berupa kata (BUY, SELL, HOLD, SKIP, WAIT), bukan hanya warna.
- Bahasa halaman dideklarasikan sebagai `lang="en"`.

### Screen sizes

Tata letak telah diperiksa pada lebar 390 px (ponsel tipikal) dan pada 1440 px (laptop). Pada ponsel, sidebar dasbor melipat menjadi tombol menu yang menggeser menu masuk, dan bagian dua kolom ditumpuk menjadi satu kolom. Tangkapan layar kedua ukuran ada di [The dashboard, page by page](#dasbor-halaman-demi-halaman).

### Security headers

Setiap respons membawa `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `X-Frame-Options: SAMEORIGIN`. Header `X-Powered-By` dimatikan.

## Security and trust model

Ambertick menangani data pasar, transaksi swap, dan koneksi wallet, sehingga dibangun untuk memerlukan kepercayaan sekecil mungkin.

### What the server can and cannot do

| The server can | The server cannot |
|---|---|
| Read candles from CoinGecko with its own API key | Sign any mainnet transaction: it has no mainnet key |
| Ask Jupiter for a quote and an unsigned swap for the wallet address you send | Move, hold or freeze your tokens |
| Simulate that unsigned swap on a mainnet RPC node | Send a swap without your wallet's approval |
| Sign and send devnet memo transactions with its own devnet key | Write a receipt with text that you choose |
| Ask Groq for a plain-English sentence from computed numbers | See your bots, your journal or your settings: they live in your browser |

### Where each secret lives

| Secret | Where | Who can read it |
|---|---|---|
| `COINGECKO_API_KEY` | Server environment only. `lib/market.ts` imports `server-only`, so the build fails if a browser component ever imports it. | The API routes |
| `GROQ_API_KEY` | Server environment only | `/api/explain` |
| `DEVNET_STAMPER_SECRET` | Server environment only | `POST /api/receipt` |
| Your wallet's private key | Your wallet extension or app | Only your wallet. Ambertick never asks for it and never receives it. |

`.env.local` is listed in `.gitignore`. `.env.example` lists every variable name with an empty value. No key, secret or private address is in the repository or in this document.

### Swaps

1. Browser mengirim `POST /api/swap` dengan token, sisi, dan alamat wallet publik Anda.
2. Server meminta quote dari Jupiter dan transaksi swap yang dibangun untuk alamat tersebut. Transaksi kembali dalam keadaan tidak ditandatangani.
3. Server mensimulasikan transaksi pada node RPC mainnet dengan `sigVerify: false` dan `replaceRecentBlockhash: true`. Simulasi menunjukkan apa yang akan terjadi, tetapi tidak memindahkan apa pun.
4. Server mengembalikan transaksi yang tidak ditandatangani dan hasil simulasi.
5. Wallet Anda menampilkan transaksi. Tidak ada yang dikirim kecuali Anda menyetujuinya di sana, dan wallet Anda yang mengirimnya, bukan server.

Bot baru default ke mode paper. Bot beralih ke mode penandatanganan hanya ketika Anda memilihnya pada halaman bot, dan bahkan dalam hal itu setiap swap tetap memerlukan persetujuan Anda di wallet.

### Receipts

- `POST /api/receipt` hanya menerima simbol token. Server membangun kembali sinyal untuk candle tertutup terakhir token tersebut dan menulis memo sendiri, sehingga pemanggil tidak dapat menambahkan teks apa pun di chain.
- Simbol yang tidak dikenal ditolak dengan HTTP 400.
- Hanya ada satu receipt per token per candle. Sebelum menutup, server membaca 60 tanda tangan terakhir penandatangan dan mengembalikan receipt yang sudah ada jika sudah mencakup candle tersebut.
- Receipt hanya ke devnet. Memo memakan biaya jaringan 5,000 lamport dan tidak ada biaya lain, sehingga maksimum yang dapat dibelanjakan penandatangan adalah 10 token × 96 candle per hari × 5,000 lamport = 0.0048 devnet SOL per hari.
- Memo membawa 32 karakter hex pertama dari hash SHA-256 dari fakta sinyal lengkap. Siapa pun dapat membangun kembali fakta tersebut dan memeriksa hash-nya. Lihat [Devnet receipts](#devnet-receipts-format-dan-cara-memverifikasi-satu).

### The plain-English explanation

`/api/explain` mengirimkan Groq objek JSON berisi angka-angka yang sudah dihitung oleh engine, seperti aksi, pola, ADX, biaya, dan perdagangan sebelumnya, plus pesan sistem tetap. Tidak ada teks yang diketik pengguna yang pernah mencapai model, sehingga tidak ada yang dapat disuntikkan. Jika Groq tidak dapat dijangkau, lambat, atau terputus, endpoint mengembalikan alasan engine sendiri, berlabel `source: "engine"`.

### Input checks

| Input | Check |
|---|---|
| `symbol` pada setiap endpoint | Harus salah satu dari 10 token yang terdaftar. Jika tidak, HTTP 400 |
| Opsi strategi pada `/api/backtest` | Angka dibatasi: take-profit 0 hingga 50 %, stop 0 hingga 10 ATR, extra edge 0 hingga 5 %, interval DCA 1 hingga 96 candle, slice DCA 1 hingga 20. Strategi yang tidak dikenal kembali ke aturan tiga-candle |
| Alamat wallet pada `/api/swap` | Harus string base58 dengan panjang alamat Solana. Jika tidak, HTTP 400 dengan "Connect a Solana wallet first." |
| `?lang=` pada halaman mana pun | Harus cocok dengan salah satu dari 241 kode yang ditawarkan. Jika tidak, akan diabaikan |

### What the browser stores

| Key | Kind | Content |
|---|---|---|
| `ambertick-theme` | `localStorage` | `dark` atau `light` |
| `ambertick.lang.pick` | `localStorage` | `1` setelah pemilihan bahasa manual |
| `ambertick.lang.auto` | `sessionStorage` | Bahasa beralih secara otomatis di tab ini |
| `googtrans` | Cookie | `/en/<code>` saat terjemahan aktif |
| Bots, journal, risk and fee settings | `localStorage` | Bot Anda dan perdagangan paper‑nya. Mereka tidak pernah meninggalkan peramban. |

Tidak ada akun, tidak ada skrip analitik, dan tidak ada cookie pelacakan.

### Threats considered

| Threat | What limits it |
|---|---|
| The CoinGecko key leaks through the browser | Kunci hanya digunakan dalam kode server yang mengimpor `server-only` |
| Someone spams receipts to drain the devnet signer | Satu receipt per token per candle, konten dihitung oleh server, hanya devnet, maksimal 0.0048 SOL per hari |
| Someone writes a fake receipt | Teks memo dibangun oleh server; alamat signer bersifat publik, sehingga memo dari alamat lain bukan receipt Ambertick |
| A changed past is claimed later | Receipts berada di chain dengan waktu blok; hash mengikat harga, pola, dan aksi |
| A malicious swap is presented for signing | Transaksi dibangun oleh Jupiter untuk alamat yang Anda kirim, disimulasikan terlebih dahulu, dan ditampilkan secara lengkap oleh wallet Anda sebelum apa pun terjadi |
| Prompt injection into the explanation | Hanya angka yang dihitung yang dikirim ke model |
| Clickjacking | `X-Frame-Options: SAMEORIGIN` |
| MIME sniffing | `X-Content-Type-Options: nosniff` |

### Reporting a problem

Buka issue di repositori dengan langkah‑langkah untuk mereproduksi. Jangan menempelkan kunci, kunci rahasia, atau frasa benih ke dalam issue.

## Limitations

Ini adalah batasan yang diketahui dari versi saat ini. Mereka dituliskan agar tidak ada yang mengira MVP lebih dari apa adanya.

### The rule and the test

- **The rule lost money in the test window.** Selama 31 hari bukti, semua sepuluh token turun, antara 24.8% (ORCA) dan 56.4% (JTO). Aturan tiga‑candle kehilangan lebih sedikit daripada buy-and-hold pada setiap token kecuali ORCA, tetapi tetap kehilangan: antara 3.9% dan 40.9% sebelum gate. gate biaya membuat kerugian lebih kecil dengan tidak terlibat, dan pada SOL ia SKIP semua 24 trade. Ini adalah hasil yang jujur, dan ditampilkan di situs web.
- **One window is not a track record.** 31 hari candle 15‑menit kira‑kira 3,000 candle per token. Bulan yang berbeda, terutama yang naik, dapat memberikan angka yang berbeda. Tes dapat dijalankan kembali kapan saja dengan `npm run proof`.
- **Long only, spot only.** Aturan membeli dan menjual token itu sendiri. Ia tidak dapat menghasilkan profit dari pasar yang turun, hanya dapat menahan diri.
- **Fills are modelled.** Backtest mengisi pada open candle berikutnya. Pada data ini sebuah candle dibuka di harga penutupan sebelumnya, jadi harga isi itu sama dengan harga penutupan candle sinyal: tidak ada data masa depan, tetapi juga tidak ada jeda. Biaya 0,2% per sisi adalah satu-satunya cadangan untuk itu. Sebuah stop mengisi pada harga stop, atau pada open berikutnya jika pasar melompati harga tersebut. Urutan harga di dalam sebuah candle tidak diketahui, sehingga candle yang menyentuh baik stop maupun sinyal jual dihitung sebagai jual.
- **Cost is one number per token.** biaya live diukur dengan quote 250 USDC. Order yang lebih besar membayar dampak harga yang lebih tinggi. backtest menggunakan biaya yang sama pada setiap trade.

### Data

- **Candles come from one pool per token.** Ambertick menggunakan pool teratas token pada data on‑chain CoinGecko, dengan token sebagai token dasar. Pool lain dapat menghasilkan candle yang sedikit berbeda.
- **Thin pools have gaps.** Candle 15‑menit hanya ada jika ada perdagangan dalam 15 menit tersebut. Pool JUP membutuhkan 48.1 hari untuk mengisi 3,000 candle. Gap tidak memutus indikator, tetapi memperpanjang rentang waktu tiap candle.
- **Fresh data means waiting for the candle to close.** Candle di‑cache hingga candle berikutnya tutup ditambah 20 detik, sehingga sinyal dapat tertinggal hingga 20 detik dari penutupan.

### The product

- **Bots run where you run them.** Di browser, bot hanya beraksi saat tabnya terbuka. Runner memeriksa setiap 45 detik, dan browser memperlambat tab latar belakang. Untuk paper trading sepanjang hari, jalankan `npm run bot` di mesin Anda sendiri.
- **Bots live in one browser.** Tidak ada akun, sehingga bot dan jurnal tidak mengikuti Anda ke browser atau perangkat lain. Menghapus data situs akan menghapusnya. Ekspor jurnal sebagai CSV terlebih dahulu.
- **The 0.5% fee is computed, not charged.** Fee pada profit di atas high-water mark ditampilkan agar ekonominya terlihat. Tidak ada fee yang dikumpulkan di chain pada versi ini.
- **Swaps need SOL for fees.** Simulasi swap mainnet gagal dengan "This wallet has no SOL on mainnet to pay the network fee" ketika wallet tidak memiliki SOL.
- **Receipts prove timing, not trading.** Receipt membuktikan apa yang dikatakan engine dan kapan. Itu tidak membuktikan bahwa siapa pun melakukan trading berdasarkan itu.
- **The explanation can fall back.** Ketika Groq sibuk atau tidak dapat dijangkau, panel menampilkan kalimat engine sendiri sebagai gantinya.
- **Translations are machine-made.** Hanya bahasa Inggris yang ditulis secara manual.
- **Public RPC endpoints are rate-limited.** Untuk penggunaan berkelanjutan, atur `SOLANA_MAINNET_RPC` dan `SOLANA_DEVNET_RPC` ke penyedia pilihan Anda.

## Troubleshooting

Setiap entri memberikan gejala, penyebab biasanya, dan solusinya. Teks error dikutip persis seperti yang ditampilkan aplikasi.

### Running it locally

**`npm run dev` starts, but every signal says it could not load data.**
Server tidak memiliki kunci CoinGecko. Salin `.env.example` ke `.env.local`, atur `COINGECKO_API_KEY`, dan restart dev server: Next.js membaca `.env.local` hanya saat start-up. `GET /api/status` menampilkan `key not set` sampai kunci tersedia.

**`/api/status` says the CoinGecko key was refused.**
Kuncinya salah, kedaluwarsa, atau termasuk dalam paket yang tidak menyediakan endpoint on-chain. Ambertick memanggil `pro-api.coingecko.com` dengan header `x-cg-pro-api-key`, yang memerlukan kunci berbayar. Kunci demo tidak berfungsi pada host Pro.

**`npm test` fails with a syntax error in `lib/geo.ts`.**
Node.js Anda lebih lama dari 22.18. `tests/geo.test.mjs` mengimpor file TypeScript secara langsung, yang Node jalankan tanpa flag mulai dari 22.18 dan 23.6. Jalankan `node -v` dan tingkatkan versinya. Pengembangan menggunakan Node 24.13.

**`npm run launcher` says the port is in use.**
Program lain menggunakan port 4170. Jalankan dengan port lain: `LAUNCHER_PORT=4180 npm run launcher` (macOS, Linux) atau `set LAUNCHER_PORT=4180 && npm run launcher` (Windows Command Prompt).

**The launcher opens a browser tab every time.**
Atur `LAUNCHER_NO_OPEN=1` sebelum memulainya.

**`npm run proof` or `npm run ledger` stops with `rate limited`.**
CoinGecko menjawab HTTP 429 lima kali berturut‑turut. Kedua skrip sudah menunggu dan mencoba kembali. Tunggu satu menit lalu jalankan lagi, atau jalankan ketika tidak ada yang lain menggunakan kunci yang sama.

**`npm run ledger` prints `partial` for some tokens.**
Artinya ada angka hasil rekonstruksi yang tidak lagi sama dengan `data/proof.json`. Pada 19 Desember 2026 kesepuluh token mencetak `MATCH`. Kalau CoinGecko kelak mengindeks ulang candle lama, jalankan `npm run proof` dulu, lalu `npm run ledger`, supaya kedua file memakai data yang sama.

### Data and signals

**The verdict says WAIT.**
Engine membutuhkan setidaknya tiga candle, dan sebuah candle tidak memiliki warna sampai MACD 26‑periode dan ADX 14‑periode memiliki riwayat yang cukup. Setiap pool yang didukung memiliki riwayat berbulan‑bulan, sehingga WAIT hanya muncul untuk pool yang hampir tidak memiliki candle.

**The verdict says SKIP although the pattern is green, green, amber.**
Itu adalah pemeriksaan biaya yang berfungsi. Baris alasan menunjukkan aturan yang diterapkan:
- "Only N past trades on this pool. Too few to trust the pattern here." Ada kurang dari 3 trade sebelumnya.
- "Past trades made X% on average before costs. A swap right now costs about Y% round trip, so the trade would most likely lose." Rata‑rata pergerakan sebelumnya tidak lebih besar dari biaya round‑trip.

**The verdict says HOLD while candles look strong.**
Periksa alasannya. "Market is flat: ADX N is under 20." berarti filter tren menimpa pola. Selain itu tidak ada pola BUY atau SELL pada tiga candle terakhir.

**The board shows a candle that seems old.**
Candles are cached until the next candle closes plus 20 seconds. A 15‑minute candle that closed at 14:30 UTC appears on the board shortly after 14:30:20. Reload after that.

**Two tokens show the same time but different numbers of candles.**
Thin pools have gaps: a 15‑minute candle exists only if someone traded in that window. Indicators still work, but each candle can cover more time.

**The cost on the board differs from the cost in the backtest.**
The board prices a live Jupiter quote for 250 USDC at that moment. The proof table uses a fixed 0.2% per side so that tokens can be compared. Both numbers are labelled.

**"Unknown token. Pick one from the list."**
The `symbol` parameter is not one of the ten supported tokens. Use one of SOL, JUP, BONK, WIF, JTO, RAY, PYTH, ORCA, POPCAT or RENDER.

**A signal endpoint answers HTTP 502.**
An upstream service failed: CoinGecko, Jupiter or the RPC node. The JSON body names the failing call. The next request usually works; if not, check `GET /api/status`.

**The "In plain words" panel says "From the signal engine."**
Groq was not used for that request. Either `GROQ_API_KEY` is not set, Groq was slow or unreachable, or its answer was cut short. The engine's own sentence is shown instead, and nothing else changes.

### Wallet and swaps

**My wallet is not in the connect window.**
Ambertick lists wallets that announce themselves through the Wallet Standard. Install or enable the extension, unlock it, and reload the page. Well‑known wallets that are not installed are listed under "Other wallets" with their official icons and install pages. On a phone, open the site inside your wallet app's own browser.

**"Approve the request in your wallet." stays on screen.**
The wallet is waiting for you. Open the extension or app and approve or reject the connection.

**"The wallet returned no account."**
The wallet connected but shared no address. Unlock it, choose an account, and connect again.

**"Connect a Solana wallet first."**
The swap request had no wallet address, or the address was not valid. Connect a wallet on the board before building a swap.

**"This wallet has no SOL on mainnet to pay the network fee."**
The simulation failed because the wallet holds no SOL. Every Solana transaction pays a small fee in SOL. Add a little SOL, or keep the bot on paper.

**"This wallet does not hold enough of the input token."**
For a buy, the wallet has less USDC than the amount entered. For a sell, it has fewer tokens than the amount to sell.

**"The swap would fail right now. Try again on the next candle."**
The simulation failed for another reason, for example a route that changed between the quote and the simulation. Nothing was sent. Try again later.

**"Say how many tokens to sell."**
A sell needs an amount of tokens greater than zero.

**"The wallet did not send the swap."**
Anda menolak transaksi di wallet, atau wallet ditutup. Tidak ada yang dikirim.

### Receipts

**"Receipts are switched off on this server."**
`DEVNET_STAMPER_SECRET` tidak disetel, sehingga server tidak memiliki kunci devnet untuk menandatangani memo. Receipts bersifat opsional; semua hal lain berfungsi.

**Sealing returned an existing receipt instead of a new one.**
Candle tersebut sudah memiliki receipt untuk token itu. Hanya boleh ada satu per token per candle. Tunggu candle berikutnya.

**Sealing fails with HTTP 502.**
Node RPC devnet sedang sibuk, atau signer kehabisan SOL devnet. Setel `SOLANA_DEVNET_RPC` ke endpoint devnet lain, dan isi ulang signer dari wallet devnet yang sudah Anda miliki.

**The receipt does not show on Solana Explorer.**
Pastikan Explorer disetel ke **Devnet**. Receipts adalah transaksi devnet dan tidak ada di mainnet.

### Bots

**My bots are gone.**
Bot disimpan di `localStorage` browser ini. Browser lain, perangkat lain, jendela pribadi, atau membersihkan data situs akan menampilkan daftar kosong. Ekspor jurnal sebagai CSV sebelum membersihkan data.

**A bot did not act at the candle close.**
Di browser, bot berjalan hanya selama tabnya terbuka. Runner memeriksa setiap 45 detik, dan browser memperlambat tab latar belakang. Pertahankan tab terlihat, atau jalankan `npm run bot` untuk paper mode tanpa pengawasan.

**The CSV export is empty.**
Bot belum mencatat event apa pun. Bot baru menulis trade pertama hanya setelah candle menutup dengan sinyal yang dapat diproses.

**`npm run bot` cannot reach the site.**
Secara default ia memanggil `http://localhost:3000`. Mulai `npm run dev` terlebih dahulu, atau setel `AMBERTICK_URL` ke salinan yang telah dideploy, misalnya `AMBERTICK_URL=https://ambertick.vercel.app npm run bot`.

### Language and display

**The site opened in the wrong language.**
Bahasa awal diambil dari negara koneksi Anda. VPN atau jaringan perusahaan dapat menampilkan negara lain. Pilih bahasa Anda sekali di menu globe; pilihan itu disimpan dan dipertahankan selanjutnya. Untuk memaksa bahasa Inggris lewat tautan, tambahkan `?lang=en`.

**The page flickers once when it opens in another language.**
Google Translator mengganti teks Inggris setelah halaman dimuat. Kunjungan pertama dalam bahasa baru memuat ulang sekali untuk menerapkannya. Ini terjadi paling banyak sekali per tab.

**The theme does not match my system.**
Tema yang dipilih dengan tombol matahari dan bulan disimpan dan mengesampingkan pengaturan sistem. Pilih lagi untuk mengubahnya.

**Animations do not play.**
Sistem Anda meminta motion yang dikurangi. Situs kemudian menampilkan keadaan akhir tanpa animasi, dengan sengaja.

### Deploying

**The deployed site shows no data.**
Variabel lingkungan tidak disetel di host, atau disetel setelah proses build. Tambahkan di pengaturan host dan redeploy.

**Receipts work locally but not on the host.**
`DEVNET_STAMPER_SECRET` harus berupa array JSON lengkap berisi 64 angka, ditempelkan dalam satu baris.

## FAQ

### The product

**What does Ambertick do, in one sentence?**
Setiap 15 menit ia membaca candle terakhir dari sepuluh token Solana, memeriksa pola tiga‑candle, membandingkan pergerakan yang biasanya ditangkap pola tersebut dengan biaya swap saat ini, dan menyatakan BUY, SELL, HOLD atau SKIP.

**Who is it for?**
Orang yang memperdagangkan token Solana pada kerangka waktu pendek dan menginginkan opini kedua yang memperhitungkan biaya swap. Juga untuk siapa saja yang ingin memeriksa rekam jejak sinyal sebelum mempercayainya: setiap sinyal dapat disegel di devnet.

**Is it a trading bot or a signal service?**
Keduanya. Papan memberikan sinyal. Bot menindaklanjuti sinyal tersebut, secara default dalam mode paper, atau dengan meminta wallet Anda menyetujui setiap swap.

**Does Ambertick hold my money?**
Tidak. Server tidak memiliki kunci mainnet. Bot paper tidak pernah menyentuh uang. Bot penandatangan meminta wallet Anda menyetujui setiap swap, dan wallet Anda yang mengirimkannya.

**Do I need an account?**
Tidak. Tidak ada pendaftaran. Bot dan pengaturan tetap di browser Anda.

**Which tokens are supported?**
SOL, JUP, BONK, WIF, JTO, RAY, PYTH, ORCA, POPCAT, dan RENDER, masing‑masing melalui pool paling likuidnya pada data on‑chain CoinGecko.

**Why only ten tokens?**
Mereka cukup likuid sehingga swap 250 USDC hanya memakan sebagian kecil persen, dan mencakup kapitalisasi besar, token DeFi, serta memecoin. Daftar tersebut berada di `lib/tokens.ts` dan dapat diperluas.

**Why 15-minute candles?**
Cukup cepat untuk bertindak dalam satu hari, cukup lambat sehingga candle lebih dari sekadar noise, dan cukup panjang sehingga swap dapat selesai sebelum candle berikutnya.

**What does the name mean?**
Aturan bekerja pada candle amber: jeda setelah dua candle kuat. Satu tick adalah satu candle.

### Strategy and results

**What exactly is the rule?**
Setiap candle yang telah ditutup diwarnai hijau, merah, atau amber berdasarkan dua moving average dan histogram MACD. Dua hijau diikuti amber berarti BUY. Dua merah diikuti amber berarti SELL. Ketika ADX di bawah 20, pasar datar dan jawabannya HOLD. BUY menjadi SKIP ketika perdagangan sebelumnya pada pool tersebut tidak mengalahkan biaya round‑trip. Formula lengkap ada di [The engine, formula by formula](#the-engine-formula-by-formula-1).

**Why buy on amber instead of on green?**
Amber adalah tempat momentum berhenti di dalam tren. Membeli pada jeda tersebut alih‑alih pada candle hijau ketiga menghindari membayar puncak lonjakan. Apakah ini menguntungkan tergantung pada pasar, yang diukur oleh backtest dan pemeriksaan biaya.

**Did the rule make money in the test?**
Tidak. Dalam 31 hari pengujian, setiap token turun antara 24.8% hingga 56.4%. Aturan kehilangan lebih sedikit dibandingkan buy‑and‑hold pada sembilan dari sepuluh token, tetapi tetap merugi. Gate biaya membuat kerugian lebih kecil dengan tidak melakukan perdagangan. Semua ini ada di situs web dan di [Uji 31 hari](#uji-31-hari).

**Then why would anyone use it?**
Karena ia memberi tahu Anda kapan tidak harus berdagang. Sinyal yang mengetahui biaya sendiri akan melewatkan perdagangan yang akan kalah karena fee dan dampak harga. Pada bulan yang turun, hasil terbaik adalah kehilangan lebih sedikit, dan gate melakukan itu. Pada bulan yang naik, aturan yang sama membiarkan pola menguntungkan lewat.

**What is the cost gate, simply?**
Sebelum BUY diproses, Ambertick memeriksa apakah pola ini, pada pool ini, pernah bergerak lebih dari biaya swap. Jika tidak, BUY menjadi SKIP.

**Does the backtest look into the future?**
Tidak. Trade masuk dan keluar pada open candle berikutnya. Backtest yang digate hanya menggunakan trade yang ditutup sebelum setiap entry. Sebuah tes di `tests/engine.test.mjs` memeriksa hal ini.

**Why is there a stop at 2 ATR?**
Untuk membatasi kerugian pada trade yang berjalan salah. ATR mengukur seberapa banyak token biasanya bergerak dalam satu candle, sehingga stop menyesuaikan dengan volatilitas masing‑masing token. Tabel sensitivitas di lampiran menunjukkan efek 1, 1.5, 2, dan 3 ATR.

**Can I change the settings?**
Ya, di bot builder: strategy, take-profit, stop distance, extra edge over cost, cost gate on atau off, serta interval DCA dan slices. Halaman Backtest menampilkan efeknya pada bulan terakhir sebelum Anda menyimpan.

**What are the three strategies?**
Aturan tiga‑candle (default), trend follower yang membeli candle hijau pertama dalam uptrend dan menjual candle merah pertama, serta bot DCA yang membeli dalam slices dan menjual semuanya pada take-profit atau stop. Lihat [The three strategies](#the-three-strategies-2).

### Data

**Where does the data come from?**
Dari endpoint on‑chain API CoinGecko: pool token, kemudian candle OHLCV 15‑menit dari pool teratas, dalam USD. Biaya swap diambil dari quote Jupiter.

**How fresh is it?**
Sebuah candle muncul sekitar 20 detik setelah ditutup.

**How many CoinGecko calls does the site make?**
Sedikit, karena setiap candle di‑cache hingga candle berikutnya ditutup. Lihat [How many calls it makes](#how-many-calls-it-makes-1).

**Why does one pool show a gap?**
Tidak ada trade yang terjadi di pool tersebut selama 15 menit itu, sehingga tidak ada candle.

### Solana and wallets

**Which wallets work?**
Dompet apa saja yang mendukung Wallet Standard di Solana, misalnya Phantom, Solflare, dan Backpack. Jendela connect menampilkan dompet yang ada di browser Anda.

**What is simulated, and why?**
Sebelum Anda menandatangani, server meminta node RPC mainnet menjalankan transaksi tanpa mengirimnya. Anda dapat melihat apakah transaksi akan berhasil dan apa yang akan dilakukannya sebelum dompet Anda meminta persetujuan.

**Why is the swap on mainnet but the receipts on devnet?**
Swap memindahkan token nyata, sehingga terjadi di tempat token berada, dan hanya ketika Anda menyetujuinya. Receipt hanya memerlukan timestamp yang tidak dapat diubah, dan devnet menyediakan itu secara gratis tanpa menghabiskan SOL nyata.

**Can Ambertick sign a swap without me?**
Tidak. Ia tidak memiliki kunci untuk dompet Anda. Dompet Anda akan meminta persetujuan setiap kali.

### Receipts

**What is a receipt?**
Transaksi memo devnet yang mencatat token, waktu candle, aksi, pola, harga, dan hash dari fakta sinyal lengkap. Lihat [Devnet receipts](#devnet-receipts-format-dan-cara-memverifikasi-satu).

**What does a receipt prove?**
That the engine gave this signal for this candle no later than the block time of the transaction. Because the record is on chain, it cannot be rewritten later.

**Can someone fake a receipt?**
Anyone can write a memo, but only memos from the signer address `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3` are Ambertick receipts. The server writes the memo text itself and does not accept text from callers.

**Why not seal every signal automatically?**
Each receipt is a transaction. Sealing on demand keeps the signer's spending small and proves the same thing.

### Fees and money

**What does Ambertick charge?**
The model is 0.5% of profit above the high-water mark: no fee on losses, and no fee twice on the same gain. In this version the fee is computed and shown, not collected.

**What does a swap cost?**
The live cost is measured from a Jupiter quote: price impact, slippage and pool fees, plus a small allowance, clamped between 0.05% and 5% per side. The board shows it next to every signal.

**Is this financial advice?**
No. See the [Disclaimer](#disclaimer-1).

### Languages and access

**Why did the site open in my language?**
It reads the country of your connection from Vercel's edge, then picks the most common language there, or your browser's language if it is spoken there. See [Languages](#languages-1).

**How do I switch back to English?**
Choose **English** in the globe menu, or open any page with `?lang=en`.

**Does the site work on a phone?**
Yes. The website and the dashboard were checked at 390 px wide. To sign on a phone, open the site inside your wallet app's own browser.

**Does it work without JavaScript?**
The website text loads without it, but the board, bots and wallets need JavaScript.

### Running and building

**Can I run my own copy?**
Yes. Clone the repository, add a CoinGecko key to `.env.local`, and run `npm install` and `npm run dev`. The launcher (`npm run launcher`) does the same with buttons.

**What does it cost to host?**
The site uses Vercel's standard static hosting and functions, with no paid add-ons. The CoinGecko key needs a plan with on-chain endpoints. Jupiter's lite API and the public Solana RPC endpoints are free for light use, and Groq offers a free tier.

**Is there a database?**
No. Prices are cached in memory on the server, bots live in the browser, and receipts live on devnet.

## Glossary

| Term | Meaning in Ambertick |
|---|---|
| ADX | Average Directional Index (Wilder, 14 periods). Mengukur kekuatan tren dari 0 hingga 100, tanpa memperhatikan arah. Di bawah 20 berarti datar, dan sinyal menjadi HOLD |
| Amber candle | Candle di mana momentum memudar: baik kondisi hijau maupun merah tidak terpenuhi |
| ATR | Average True Range (Wilder, 14 periods). Ukuran tipikal pergerakan satu candle, digunakan untuk menempatkan stop |
| Backtest | Memutar ulang aturan pada candle masa lalu, dengan eksekusi pada open candle berikutnya dan biaya pada kedua sisi |
| Base token | Token yang dipatok dalam sebuah pool. Untuk pool SOL / USDC, SOL adalah base token |
| Board | Halaman sinyal live untuk satu token: chart, verdict, cost check, penjelasan, swaps, receipts |
| BUY | Dua candle hijau diikuti oleh satu amber, pada pasar yang tidak datar, setelah melewati cost check |
| Buy-and-hold | Membeli pada candle berwarna pertama dalam jendela dan menahan hingga yang terakhir. Benchmark untuk aturan |
| Candle | Harga open, high, low, dan close selama 15 menit, plus volume dalam USD |
| CoinGecko on-chain data | Endpoint API CoinGecko yang membaca pool dan trade langsung dari decentralized exchange |
| Cost gate | Pemeriksaan yang mengubah BUY menjadi SKIP ketika pergerakan sebelumnya pada pool tidak lebih besar dari biaya round‑trip |
| Cost per side | Bagian nilai trade yang hilang saat masuk atau keluar: price impact, slippage, dan fee |
| CSV | Comma-separated values. Format ekspor jurnal, dapat dibaca oleh spreadsheet apa pun |
| DCA | Dollar-cost averaging: membeli dalam potongan yang sama pada interval tetap |
| Devnet | Jaringan uji publik Solana. SOL‑nya tidak memiliki nilai moneter |
| Drawdown | Penurunan terbesar pada equity curve dari puncak sebelumnya, dalam persen |
| EMA | Exponential moving average. Ambertick menggunakan periode 9 dan 21 pada harga penutupan |
| Equity curve | Nilai 1 unit uang yang diperdagangkan oleh aturan, candle per candle |
| Explorer | Solana Explorer, situs publik yang menampilkan transaksi, termasuk receipts pada devnet |
| Fill | Harga di mana trade backtest masuk atau keluar |
| Gross return | Return trade sebelum biaya |
| Green candle | EMA cepat di atas EMA lambat, histogram MACD positif dan tidak turun |
| High-water mark | Equity tertinggi yang telah dicapai sejauh ini. Fee hanya berlaku pada profit di atasnya |
| HOLD | Tidak ada aksi: baik pasar datar atau tidak ada pola |
| Jupiter | Aggregator swap Solana. Ambertick menggunakan endpoint quote dan swap‑build‑nya |
| Lamport | Unit terkecil SOL: satu milyardth dari satu SOL |
| Live mode | Pengaturan bot di mana setiap swap dibangun untuk wallet Anda dan dikirim hanya setelah Anda menyetujuinya |
| localStorage | Penyimpanan browser yang menyimpan data pada satu perangkat dan satu browser |
| MACD histogram | Garis MACD (EMA 12 dikurangi EMA 26) dikurangi garis sinyalnya (EMA 9 dari garis MACD) |
| Mainnet | Jaringan utama Solana, di mana token memiliki nilai nyata |
| Memo | Transaksi yang menulis teks singkat di chain melalui program SPL Memo |
| Mint | Alamat yang mendefinisikan token pada Solana |
| Net return | Return trade setelah biaya pada kedua sisi |
| OHLCV | Open, high, low, close, volume |
| Paper mode | Pengaturan bot di mana trade hanya dicatat, tidak pernah dikirim |
| Pattern | Warna tiga candle tertutup terakhir, misalnya hijau, hijau, amber |
| Pool | Liquidity pool pada decentralized exchange, menyimpan dua token |
| Price impact | Seberapa banyak trade menggerakkan harga pool melawan trader |
| Quote | Jawaban Jupiter untuk "berapa banyak token B yang saya dapatkan untuk token A ini", lengkap dengan route dan price impact |
| Receipt | Memo devnet yang mencatat sinyal; lihat [Devnet receipts](#devnet-receipts-format-dan-cara-memverifikasi-satu) |
| Red candle | EMA cepat di bawah EMA lambat, histogram MACD negatif dan tidak naik |
| Round trip | Masuk dan keluar: dua swap, sehingga biaya per sisi menjadi dua kali lipat |
| RPC node | Server yang menjawab permintaan Solana, seperti membaca akun atau mensimulasikan transaksi |
| SELL | Dua candle merah diikuti oleh satu amber, pada pasar yang tidak datar |
| Shadow trade | Trade yang dilewati gate, tetap dilacak sehingga gate terus belajar dari apa yang seharusnya dilakukan |
| Signer | Kunci devnet yang digunakan server untuk menandatangani receipts. Alamatnya bersifat publik |
| Simulation | Menjalankan transaksi pada RPC node tanpa mengirimnya, untuk melihat hasilnya |
| SKIP | Pola BUY yang diblokir oleh cost gate |
| Slippage | Selisih antara harga yang dikutip dan harga yang Anda terima |
| SPL Memo program | Program Solana `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` yang mencatat teks memo |
| Stop | Harga di mana posisi merugi ditutup: entry minus 2 ATR |
| Take-profit | Harga opsional di mana posisi menguntungkan ditutup |
| Three-candle rule | Strategi default Ambertick: BUY pada hijau, hijau, amber dan SELL pada merah, merah, amber |
| Trend strategy | Membeli candle hijau pertama setelah yang bukan hijau sementara EMA cepat di atas EMA lambat, dan menjual pada candle merah pertama |
| Wallet Standard | Antarmuka bersama yang memungkinkan situs web menemukan dan berkomunikasi dengan wallet Solana yang terpasang |
| WAIT | Belum cukup candle untuk mewarnai pola |
| Walk-forward | Pengujian yang, pada setiap keputusan, hanya menggunakan data sebelum keputusan tersebut |
| Win rate | Proporsi trade dengan net return positif |

## Changelog
Dates are UTC.

### 13 December 2026

- Situs kini terbuka dalam bahasa pengunjung berdasarkan negara koneksi: `GET /api/locale` baru membaca header `x-vercel-ip-country` Vercel, dan `lib/geo.ts` memetakan 180 negara ke bahasa mereka. Bahasa peramban menang bila bahasa tersebut dipakai. Pilihan manual dan tautan `?lang=` disimpan; bahasa yang terdeteksi tidak.
- Enam tes baru untuk bahasa awal. `npm test` kini menjalankan 16 tes.
- `scripts/ledger.mjs` dan `data/ledger.json` baru: setiap trade di belakang tes 31‑hari, keputusan gate untuk masing‑masing, candle‑by‑candle hari SOL, dan run sensitivitas untuk cost, ambang ADX, jarak stop, dan strategi.
- Kontras warna diperbaiki di empat tempat setelah pemeriksaan WCAG: amber terang, hijau terang, dan merah gelap. Setiap pasangan teks kini memenuhi AA (4.5:1) di kedua tema.
- Animasi yang tidak terpakai dihapus; 17 tetap ada.
- Penjelasan bahasa‑biasa kini meminta model penalaran Groq untuk upaya penalaran rendah dengan ruang untuk 1,024 token penyelesaian, dan kembali ke kalimat engine bila jawaban terpotong.
- Simulasi swap kini memberi tahu wallet tanpa SOL bahwa ia tidak dapat membayar fee jaringan.
- Launcher tidak lagi meneruskan argumen ke shell pada Windows, yang menghilangkan peringatan deprecation Node 24.
- Atribusi CoinGecko dan Jupiter ditambahkan ke menu dashboard, sehingga muncul pada setiap halaman dashboard, bukan hanya di footer situs.
- Satu konstanta yang tidak terpakai dihapus dari `scripts/proof.mjs`; lint bersih.
- README ditulis ulang dalam English dan Bahasa Indonesia.

### 12 December 2026

- Deploy produksi di Vercel pada https://ambertick.vercel.app.
- Dashboard: Overview, My bots, New bot, Bot detail, Live signals, Backtest, Trades and journal, Devnet receipts, Connections, Risk controls, Fees and Settings.
- Tiga strategi dalam pembuat bot: aturan tiga‑candle, tren dan DCA, masing‑masing dengan cost gate aktif atau nonaktif.
- Jendela Connect dibangun pada Wallet Standard, dengan logo masing‑masing wallet dan urutan connect animasi.
- Tema terang dan gelap, serta menu 241 bahasa.
- Launcher (`npm run launcher`) dan loop mode paper (`npm run bot`).
- Receipt SOL SKIP disegel untuk candle 14:45 UTC: slot 532301814, block time 15:03:54 UTC.
- Video demo: 147.7 detik, 1920 × 1080, voice‑over English, musik dan 55 caption.

### 11 December 2026

- Jalur data terbukti end to end: candle 15‑menit CoinGecko on‑chain, quote Jupiter, swap unsigned yang dibangun untuk wallet, dan simulasi mainnet, tanpa dana dipindahkan.
- Engine: warna candle dari EMA 9 dan 21 serta histogram MACD, filter flat ADX, stop ATR, sinyal tiga‑candle, dan cost gate.
- Tes 31‑hari untuk sepuluh token dengan cost 0.2% per sisi, disimpan di `data/proof.json` pada 12:45 UTC.
- Receipt pertama pada devnet, satu per token untuk candle 17:15 UTC. Receipt SOL berada di slot 531979941, block time 17:36:03 UTC.

## Credits and data sources

| What | Source | Notes |
|---|---|---|
| Pools and 15-minute candles | [CoinGecko API](https://www.coingecko.com/en/api), on-chain endpoints | Setiap layar yang menampilkan data memuat "On-chain data provided by GeckoTerminal" dengan tautan ke https://www.geckoterminal.com dan "Powered by Coingecko API" dengan tautan ke https://www.coingecko.com/en/api/: footer situs, menu dasbor, tabel bukti di landing, dan setiap slide deck |
| Swap quotes, routes and transactions | [Jupiter](https://jup.ag), `lite-api.jup.ag/swap/v1` | Quotes price each signal; swaps are built for your wallet |
| Transaction simulation | Solana mainnet RPC | `https://api.mainnet-beta.solana.com` unless `SOLANA_MAINNET_RPC` is set |
| Receipts | Solana devnet and the SPL Memo program | `https://api.devnet.solana.com` unless `SOLANA_DEVNET_RPC` is set |
| Plain-English sentences | [Groq](https://groq.com), model `openai/gpt-oss-20b` | Optional; the engine's own sentence is the fallback |
| Translations | Google's website translator | Machine translation of the English original |
| Framework | Next.js 16.5, React 19.3, Tailwind CSS 4.3 | App Router, Node.js functions on Vercel |
| Solana client | `@solana/web3.js`, `@wallet-standard/app`, `@wallet-standard/base` | Wallet discovery, transactions, memo receipts |
| Typefaces | Bricolage Grotesque and Manrope | SIL Open Font License, self-hosted by `next/font` |
| Demo video voice | Microsoft Edge neural text-to-speech, voice "Andrew Multilingual" (en-US) | |
| Demo video music | "Motivational Day", Pixabay track 112790 | Pixabay Content License |
| Demo video rendering | Playwright (Chromium) for frames, FFmpeg for H.264, AAC and loudness | |
| Wallet logos | The wallets' own published icons | Trademarks of their owners, shown only to identify each wallet |

## Disclaimer

Ambertick adalah produk minimum viable. Ini bukan nasihat keuangan, tawaran, atau rekomendasi untuk BUY atau SELL token apa pun. Sinyal dihasilkan oleh aturan tetap dari harga masa lalu; hasil masa lalu, termasuk setiap backtest dalam dokumen ini, tidak memprediksi hasil di masa depan, dan aturan tersebut kehilangan uang dalam jendela pengujian yang ditampilkan di sini. Token kripto dapat kehilangan sebagian besar atau seluruh nilainya dengan cepat. mode paper adalah default. Jika Anda menyetujui swap di wallet Anda sendiri, Anda sendiri yang bertanggung jawab atasnya. receipt devnet tidak memiliki nilai moneter. CoinGecko, Jupiter, Groq, Google, Vercel, dan jaringan Solana adalah layanan pihak ketiga dengan syarat masing‑masing, dan ketersediaannya berada di luar kontrol proyek ini.

## Lampiran A: Semua trade dalam uji 31 hari

Lampiran ini memuat setiap trade di balik tabel bukti pada [Uji 31 hari](#uji-31-hari), sehingga setiap baris tabel itu bisa dicek manual terhadap grafik.

Daftar ini dibuat oleh `npm run ledger` (`scripts/ledger.mjs`). Skrip itu membangun ulang jendela candle tiap token dari CoinGecko (pool yang sama, 3.000 candle 15 menit tertutup yang sama, berakhir 11 Desember 2026 12:45 UTC), menjalankan backtest yang sama dengan biaya 0,2% per sisi, lalu menulis `data/ledger.json`. Untuk kesepuluh token, jumlah candle, jumlah trade, hasil bersih, buy-and-hold, dan drawdown sama dengan tabel proof dan `GET /api/backtest`. Terakhir dijalankan 19 Desember 2026.

Cara membaca kolom:

- **Masuk** dan **Keluar** adalah waktu buka (UTC) candle yang harga pembukaannya mengisi trade. Aturan memutuskan pada candle yang sudah tutup dan mengisi pada harga buka candle berikutnya.

- **Lama** adalah jumlah candle 15 menit antara masuk dan keluar.

- **Kotor** adalah perubahan harga dari masuk ke keluar. **Bersih** dikurangi biaya di kedua sisi: (1 − biaya) × (1 + kotor) × (1 − biaya) − 1.

- **Sebab keluar**: `signal` untuk pola merah, merah, amber, `stop` untuk stop 2 ATR.

- **Gate** adalah cek biaya walk-forward saat masuk. `taken` berarti minimal 3 trade sebelumnya sudah tutup dan rata-rata gerak kotornya lebih besar dari biaya pulang-pergi 0,4%. `skipped` berarti gate tidak ikut; angka dalam kurung adalah jumlah trade sebelumnya yang bisa dilihat gate dan rata-rata gerak kotornya.

| Token | Pool | Alamat pool | Jendela, UTC | Candle | Trade | Diambil gate | Bersih aturan | Cek |
|---|---|---|---|---|---|---|---|---|
| SOL | SOL / USDC, Orca | `Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE` | 2026-11-10 06:45 sampai 2026-12-11 12:30 | 3000 | 24 | 0 | -17.4% | kelima angka sama |
| JUP | JUP / SOL, Meteora | `C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg` | 2026-10-24 09:00 sampai 2026-12-11 12:30 | 3000 | 27 | 0 | -9.5% | kelima angka sama |
| BONK | Bonk / SOL, Orca | `5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9` | 2026-11-10 06:45 sampai 2026-12-11 12:30 | 3000 | 24 | 0 | -16.5% | kelima angka sama |
| WIF | $WIF / SOL, Raydium | `EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx` | 2026-11-06 20:30 sampai 2026-12-11 12:30 | 3000 | 19 | 5 | -3.9% | kelima angka sama |
| JTO | JTO / JitoSOL, Orca | `G2FiE1yn9N9ZJx5e1E2LxxMnHvb1H3hCuHLPfKJ98smA` | 2026-11-06 15:00 sampai 2026-12-11 12:30 | 3000 | 33 | 0 | -40.9% | kelima angka sama |
| RAY | RAY / USDC, Raydium | `6UmmUiYoBjSrhakAobJw8BvkmJtDVxaeBtbt7rxWo1mg` | 2026-11-08 23:15 sampai 2026-12-11 12:30 | 3000 | 29 | 0 | -12.8% | kelima angka sama |
| PYTH | PYTH / SOL 0.25%, Raydium CLMM | `9n3dSLrERZQp95dHXywft7xV8D8xnGFLaUHtEhQVaXaC` | 2026-11-08 00:15 sampai 2026-12-11 12:30 | 3000 | 24 | 5 | -12.9% | kelima angka sama |
| ORCA | ORCA / SOL, Orca | `Hxw77h9fEx598afiiZunwHaX3vYu9UskDk9EpPNZp1mG` | 2026-11-10 00:45 sampai 2026-12-11 12:30 | 3000 | 29 | 0 | -28.0% | kelima angka sama |
| POPCAT | POPCAT / SOL, Raydium | `FRhB8L7Y9Qq41qZXYLtC2nw8An1RJfLLxRF2x9RwLLMo` | 2026-11-08 22:45 sampai 2026-12-11 12:30 | 3000 | 30 | 0 | -19.2% | kelima angka sama |
| RENDER | RENDER / SOL 0.25%, Raydium CLMM | `FZ8MJvdTPbp8juhtFCCzb7LsKunhexgzShGQ59SUJkNL` | 2026-11-08 09:00 sampai 2026-12-11 12:30 | 3000 | 25 | 0 | -24.9% | kelima angka sama |

### SOL: SOL / USDC di Orca

Pool `Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE`. Jendela 2026-11-10 06:45 sampai 2026-12-11 12:30 UTC, 3000 candle. 24 trade, win rate 21%, rata-rata kotor -0.37%, bersih aturan -17.4%, buy-and-hold -31.6% di tabel proof, drawdown terbesar 19.2%.

| # | Masuk, UTC | Keluar, UTC | Lama | Harga masuk | Harga keluar | Kotor | Bersih | Sebab keluar | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-11 00:30 | 2026-11-11 23:45 | 93 | 83.2704 | 82.9073 | -0.44% | -0.83% | `signal` | skipped (0 sebelumnya, rata-rata +0.00%) |
| 2 | 2026-11-13 10:45 | 2026-11-13 15:30 | 19 | 80.3304 | 79.1061 | -1.52% | -1.92% | `stop` | skipped (1 sebelumnya, rata-rata -0.44%) |
| 3 | 2026-11-15 03:45 | 2026-11-15 07:15 | 14 | 71.6210 | 69.7530 | -2.61% | -3.00% | `stop` | skipped (2 sebelumnya, rata-rata -0.98%) |
| 4 | 2026-11-15 10:00 | 2026-11-15 15:45 | 23 | 71.7823 | 71.0359 | -1.04% | -1.44% | `signal` | skipped (3 sebelumnya, rata-rata -1.52%) |
| 5 | 2026-11-16 15:15 | 2026-11-17 17:15 | 104 | 70.3681 | 72.4315 | +2.93% | +2.52% | `signal` | skipped (4 sebelumnya, rata-rata -1.40%) |
| 6 | 2026-11-17 21:00 | 2026-11-18 17:00 | 80 | 72.8985 | 72.6041 | -0.40% | -0.80% | `signal` | skipped (5 sebelumnya, rata-rata -0.54%) |
| 7 | 2026-11-19 05:15 | 2026-11-19 16:00 | 43 | 74.5081 | 73.3268 | -1.59% | -1.98% | `stop` | skipped (6 sebelumnya, rata-rata -0.51%) |
| 8 | 2026-11-21 08:00 | 2026-11-21 23:15 | 61 | 67.4426 | 70.0734 | +3.90% | +3.49% | `signal` | skipped (7 sebelumnya, rata-rata -0.67%) |
| 9 | 2026-11-22 10:30 | 2026-11-22 20:15 | 39 | 70.5192 | 70.1014 | -0.59% | -0.99% | `signal` | skipped (8 sebelumnya, rata-rata -0.10%) |
| 10 | 2026-11-23 04:15 | 2026-11-24 03:00 | 91 | 71.2306 | 70.2054 | -1.44% | -1.83% | `stop` | skipped (9 sebelumnya, rata-rata -0.15%) |
| 11 | 2026-11-25 18:30 | 2026-11-26 07:15 | 51 | 69.5484 | 70.6658 | +1.61% | +1.20% | `signal` | skipped (10 sebelumnya, rata-rata -0.28%) |
| 12 | 2026-11-27 03:00 | 2026-11-27 14:30 | 46 | 72.4594 | 71.4006 | -1.46% | -1.85% | `stop` | skipped (11 sebelumnya, rata-rata -0.11%) |
| 13 | 2026-11-28 02:15 | 2026-11-28 02:30 | 1 | 72.0384 | 71.0659 | -1.35% | -1.74% | `stop` | skipped (12 sebelumnya, rata-rata -0.22%) |
| 14 | 2026-11-29 00:00 | 2026-11-29 01:45 | 7 | 70.5821 | 70.3643 | -0.31% | -0.71% | `signal` | skipped (13 sebelumnya, rata-rata -0.31%) |
| 15 | 2026-11-29 14:15 | 2026-11-29 21:30 | 29 | 71.6043 | 70.5104 | -1.53% | -1.92% | `stop` | skipped (14 sebelumnya, rata-rata -0.31%) |
| 16 | 2026-11-30 03:30 | 2026-11-30 12:00 | 34 | 71.9057 | 70.7910 | -1.55% | -1.94% | `stop` | skipped (15 sebelumnya, rata-rata -0.39%) |
| 17 | 2026-11-30 23:00 | 2026-12-02 23:00 | 192 | 71.8342 | 71.4487 | -0.54% | -0.93% | `signal` | skipped (16 sebelumnya, rata-rata -0.46%) |
| 18 | 2026-12-03 16:30 | 2026-12-03 18:15 | 7 | 68.5637 | 66.6683 | -2.76% | -3.15% | `stop` | skipped (17 sebelumnya, rata-rata -0.47%) |
| 19 | 2026-12-03 22:45 | 2026-12-04 02:15 | 14 | 70.3974 | 68.4995 | -2.70% | -3.08% | `stop` | skipped (18 sebelumnya, rata-rata -0.59%) |
| 20 | 2026-12-05 18:15 | 2026-12-06 23:15 | 116 | 56.8197 | 60.9059 | +7.19% | +6.76% | `signal` | skipped (19 sebelumnya, rata-rata -0.70%) |
| 21 | 2026-12-07 05:45 | 2026-12-07 14:15 | 34 | 61.6691 | 60.9573 | -1.15% | -1.55% | `signal` | skipped (20 sebelumnya, rata-rata -0.31%) |
| 22 | 2026-12-08 19:00 | 2026-12-08 21:00 | 8 | 60.8888 | 59.8269 | -1.74% | -2.14% | `stop` | skipped (21 sebelumnya, rata-rata -0.35%) |
| 23 | 2026-12-09 12:00 | 2026-12-09 20:00 | 32 | 60.6856 | 61.7737 | +1.79% | +1.39% | `signal` | skipped (22 sebelumnya, rata-rata -0.41%) |
| 24 | 2026-12-10 14:45 | 2026-12-10 15:00 | 1 | 60.1925 | 59.2663 | -1.54% | -1.93% | `stop` | skipped (23 sebelumnya, rata-rata -0.32%) |

### JUP: JUP / SOL di Meteora

Pool `C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg`. Jendela 2026-10-24 09:00 sampai 2026-12-11 12:30 UTC, 3000 candle. 27 trade, win rate 22%, rata-rata kotor +0.12%, bersih aturan -9.5%, buy-and-hold -33.6% di tabel proof, drawdown terbesar 21.2%.

| # | Masuk, UTC | Keluar, UTC | Lama | Harga masuk | Harga keluar | Kotor | Bersih | Sebab keluar | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-10-26 16:00 | 2026-10-26 16:30 | 2 | 0.28196 | 0.27749 | -1.59% | -1.98% | `stop` | skipped (0 sebelumnya, rata-rata +0.00%) |
| 2 | 2026-10-27 15:00 | 2026-10-29 02:00 | 140 | 0.27725 | 0.2715 | -2.07% | -2.47% | `stop` | skipped (1 sebelumnya, rata-rata -1.59%) |
| 3 | 2026-10-29 16:30 | 2026-10-29 17:30 | 4 | 0.28198 | 0.27595 | -2.14% | -2.53% | `stop` | skipped (2 sebelumnya, rata-rata -1.83%) |
| 4 | 2026-10-30 07:00 | 2026-11-02 15:45 | 323 | 0.25487 | 0.2477 | -2.81% | -3.20% | `stop` | skipped (3 sebelumnya, rata-rata -1.93%) |
| 5 | 2026-11-04 00:15 | 2026-11-04 00:30 | 1 | 0.24887 | 0.24495 | -1.58% | -1.97% | `stop` | skipped (4 sebelumnya, rata-rata -2.15%) |
| 6 | 2026-11-04 09:00 | 2026-11-04 12:00 | 12 | 0.25465 | 0.25042 | -1.66% | -2.05% | `stop` | skipped (5 sebelumnya, rata-rata -2.04%) |
| 7 | 2026-11-04 16:15 | 2026-11-05 14:30 | 89 | 0.25939 | 0.25353 | -2.26% | -2.65% | `stop` | skipped (6 sebelumnya, rata-rata -1.98%) |
| 8 | 2026-11-06 07:15 | 2026-11-06 20:45 | 54 | 0.2483 | 0.24319 | -2.06% | -2.45% | `stop` | skipped (7 sebelumnya, rata-rata -2.02%) |
| 9 | 2026-11-09 15:00 | 2026-11-11 21:30 | 218 | 0.2418 | 0.26109 | +7.98% | +7.55% | `signal` | skipped (8 sebelumnya, rata-rata -2.02%) |
| 10 | 2026-11-12 12:30 | 2026-11-12 13:00 | 2 | 0.25771 | 0.2526 | -1.98% | -2.37% | `stop` | skipped (9 sebelumnya, rata-rata -0.91%) |
| 11 | 2026-11-12 15:15 | 2026-11-13 03:45 | 50 | 0.25748 | 0.26055 | +1.19% | +0.79% | `signal` | skipped (10 sebelumnya, rata-rata -1.02%) |
| 12 | 2026-11-15 03:00 | 2026-11-15 18:30 | 62 | 0.26085 | 0.26015 | -0.27% | -0.67% | `signal` | skipped (11 sebelumnya, rata-rata -0.82%) |
| 13 | 2026-11-17 05:15 | 2026-11-18 16:30 | 141 | 0.24768 | 0.24225 | -2.19% | -2.58% | `stop` | skipped (12 sebelumnya, rata-rata -0.77%) |
| 14 | 2026-11-19 00:30 | 2026-11-19 16:30 | 64 | 0.26254 | 0.25991 | -1.00% | -1.40% | `signal` | skipped (13 sebelumnya, rata-rata -0.88%) |
| 15 | 2026-11-20 14:45 | 2026-11-20 15:15 | 2 | 0.22914 | 0.22392 | -2.27% | -2.66% | `stop` | skipped (14 sebelumnya, rata-rata -0.89%) |
| 16 | 2026-11-21 14:30 | 2026-11-21 15:15 | 3 | 0.21984 | 0.21532 | -2.06% | -2.45% | `stop` | skipped (15 sebelumnya, rata-rata -0.98%) |
| 17 | 2026-11-22 11:15 | 2026-11-23 19:45 | 130 | 0.22239 | 0.23977 | +7.81% | +7.38% | `signal` | skipped (16 sebelumnya, rata-rata -1.05%) |
| 18 | 2026-11-25 19:00 | 2026-11-27 16:45 | 183 | 0.22414 | 0.24537 | +9.47% | +9.03% | `signal` | skipped (17 sebelumnya, rata-rata -0.53%) |
| 19 | 2026-11-27 23:45 | 2026-11-28 05:15 | 22 | 0.24766 | 0.24352 | -1.67% | -2.07% | `stop` | skipped (18 sebelumnya, rata-rata +0.03%) |
| 20 | 2026-11-29 02:15 | 2026-11-29 03:30 | 5 | 0.23865 | 0.23573 | -1.22% | -1.62% | `stop` | skipped (19 sebelumnya, rata-rata -0.06%) |
| 21 | 2026-11-29 14:15 | 2026-11-30 13:45 | 94 | 0.24207 | 0.2376 | -1.85% | -2.24% | `stop` | skipped (20 sebelumnya, rata-rata -0.12%) |
| 22 | 2026-11-30 18:45 | 2026-12-01 22:30 | 111 | 0.24448 | 0.23961 | -1.99% | -2.38% | `stop` | skipped (21 sebelumnya, rata-rata -0.20%) |
| 23 | 2026-12-03 15:15 | 2026-12-04 08:45 | 70 | 0.22359 | 0.23151 | +3.54% | +3.13% | `signal` | skipped (22 sebelumnya, rata-rata -0.28%) |
| 24 | 2026-12-05 18:15 | 2026-12-05 19:45 | 6 | 0.18813 | 0.18179 | -3.37% | -3.75% | `stop` | skipped (23 sebelumnya, rata-rata -0.12%) |
| 25 | 2026-12-05 21:00 | 2026-12-07 01:45 | 115 | 0.18666 | 0.21043 | +12.73% | +12.28% | `signal` | skipped (24 sebelumnya, rata-rata -0.25%) |
| 26 | 2026-12-07 05:45 | 2026-12-07 13:00 | 29 | 0.21357 | 0.20953 | -1.89% | -2.29% | `stop` | skipped (25 sebelumnya, rata-rata +0.27%) |
| 27 | 2026-12-09 14:15 | 2026-12-09 17:15 | 12 | 0.20512 | 0.20169 | -1.67% | -2.07% | `stop` | skipped (26 sebelumnya, rata-rata +0.18%) |

### BONK: Bonk / SOL di Orca

Pool `5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9`. Jendela 2026-11-10 06:45 sampai 2026-12-11 12:30 UTC, 3000 candle. 24 trade, win rate 25%, rata-rata kotor -0.30%, bersih aturan -16.5%, buy-and-hold -33.6% di tabel proof, drawdown terbesar 22.3%.

| # | Masuk, UTC | Keluar, UTC | Lama | Harga masuk | Harga keluar | Kotor | Bersih | Sebab keluar | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-10 22:45 | 2026-11-11 20:00 | 85 | 0.0000028238 | 0.0000028085 | -0.54% | -0.94% | `signal` | skipped (0 sebelumnya, rata-rata +0.00%) |
| 2 | 2026-11-12 19:45 | 2026-11-13 03:15 | 30 | 0.0000026726 | 0.0000026244 | -1.80% | -2.20% | `stop` | skipped (1 sebelumnya, rata-rata -0.54%) |
| 3 | 2026-11-13 07:45 | 2026-11-14 02:15 | 74 | 0.0000026838 | 0.0000026273 | -2.10% | -2.49% | `stop` | skipped (2 sebelumnya, rata-rata -1.17%) |
| 4 | 2026-11-15 03:30 | 2026-11-15 15:15 | 47 | 0.0000023485 | 0.0000023713 | +0.97% | +0.57% | `signal` | skipped (3 sebelumnya, rata-rata -1.48%) |
| 5 | 2026-11-15 21:15 | 2026-11-16 00:15 | 12 | 0.0000023797 | 0.0000023416 | -1.60% | -1.99% | `stop` | skipped (4 sebelumnya, rata-rata -0.87%) |
| 6 | 2026-11-16 15:15 | 2026-11-17 11:15 | 80 | 0.0000023042 | 0.0000023519 | +2.07% | +1.66% | `signal` | skipped (5 sebelumnya, rata-rata -1.02%) |
| 7 | 2026-11-17 12:45 | 2026-11-17 15:30 | 11 | 0.0000023879 | 0.0000023482 | -1.66% | -2.05% | `stop` | skipped (6 sebelumnya, rata-rata -0.50%) |
| 8 | 2026-11-17 22:00 | 2026-11-18 15:30 | 70 | 0.0000023668 | 0.0000023239 | -1.82% | -2.21% | `stop` | skipped (7 sebelumnya, rata-rata -0.67%) |
| 9 | 2026-11-19 13:00 | 2026-11-19 15:15 | 9 | 0.000002384 | 0.000002346 | -1.59% | -1.99% | `stop` | skipped (8 sebelumnya, rata-rata -0.81%) |
| 10 | 2026-11-20 23:00 | 2026-11-21 03:00 | 16 | 0.0000021058 | 0.0000020561 | -2.36% | -2.75% | `stop` | skipped (9 sebelumnya, rata-rata -0.90%) |
| 11 | 2026-11-21 14:15 | 2026-11-22 05:15 | 60 | 0.0000020447 | 0.0000020013 | -2.12% | -2.52% | `stop` | skipped (10 sebelumnya, rata-rata -1.04%) |
| 12 | 2026-11-22 10:30 | 2026-11-22 18:30 | 32 | 0.0000020933 | 0.0000020556 | -1.80% | -2.19% | `stop` | skipped (11 sebelumnya, rata-rata -1.14%) |
| 13 | 2026-11-23 04:15 | 2026-11-23 23:15 | 76 | 0.0000020836 | 0.0000021595 | +3.64% | +3.23% | `signal` | skipped (12 sebelumnya, rata-rata -1.20%) |
| 14 | 2026-11-25 06:45 | 2026-11-25 07:30 | 3 | 0.0000020966 | 0.0000020628 | -1.61% | -2.00% | `stop` | skipped (13 sebelumnya, rata-rata -0.82%) |
| 15 | 2026-11-25 18:15 | 2026-11-26 13:30 | 77 | 0.0000021001 | 0.0000021873 | +4.15% | +3.74% | `signal` | skipped (14 sebelumnya, rata-rata -0.88%) |
| 16 | 2026-11-29 00:15 | 2026-11-29 05:30 | 21 | 0.0000020745 | 0.0000020492 | -1.22% | -1.62% | `stop` | skipped (15 sebelumnya, rata-rata -0.54%) |
| 17 | 2026-11-29 14:15 | 2026-11-29 21:30 | 29 | 0.0000020738 | 0.0000020418 | -1.54% | -1.94% | `stop` | skipped (16 sebelumnya, rata-rata -0.59%) |
| 18 | 2026-11-30 03:30 | 2026-12-01 23:15 | 175 | 0.0000020778 | 0.0000021297 | +2.50% | +2.09% | `signal` | skipped (17 sebelumnya, rata-rata -0.64%) |
| 19 | 2026-12-02 05:00 | 2026-12-02 23:15 | 73 | 0.0000021498 | 0.000002109 | -1.90% | -2.29% | `stop` | skipped (18 sebelumnya, rata-rata -0.47%) |
| 20 | 2026-12-03 15:00 | 2026-12-03 18:00 | 12 | 0.0000020797 | 0.0000020141 | -3.15% | -3.54% | `stop` | skipped (19 sebelumnya, rata-rata -0.54%) |
| 21 | 2026-12-03 22:15 | 2026-12-04 05:00 | 27 | 0.0000020693 | 0.0000020112 | -2.81% | -3.20% | `stop` | skipped (20 sebelumnya, rata-rata -0.67%) |
| 22 | 2026-12-05 18:15 | 2026-12-07 12:45 | 170 | 0.00000173 | 0.0000019451 | +12.43% | +11.98% | `signal` | skipped (21 sebelumnya, rata-rata -0.78%) |
| 23 | 2026-12-09 15:15 | 2026-12-09 17:30 | 9 | 0.0000019509 | 0.0000019175 | -1.71% | -2.10% | `stop` | skipped (22 sebelumnya, rata-rata -0.18%) |
| 24 | 2026-12-11 01:45 | 2026-12-11 03:00 | 5 | 0.0000018733 | 0.0000018443 | -1.55% | -1.94% | `stop` | skipped (23 sebelumnya, rata-rata -0.24%) |

### WIF: $WIF / SOL di Raydium

Pool `EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx`. Jendela 2026-11-06 20:30 sampai 2026-12-11 12:30 UTC, 3000 candle. 19 trade, win rate 26%, rata-rata kotor +0.25%, bersih aturan -3.9%, buy-and-hold -28.7% di tabel proof, drawdown terbesar 13.7%.

| # | Masuk, UTC | Keluar, UTC | Lama | Harga masuk | Harga keluar | Kotor | Bersih | Sebab keluar | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 10:45 | 2026-11-10 16:30 | 119 | 0.15593 | 0.15367 | -1.45% | -1.84% | `stop` | skipped (0 sebelumnya, rata-rata +0.00%) |
| 2 | 2026-11-12 21:45 | 2026-11-13 02:15 | 18 | 0.1527 | 0.15085 | -1.22% | -1.61% | `stop` | skipped (1 sebelumnya, rata-rata -1.45%) |
| 3 | 2026-11-13 08:00 | 2026-11-13 15:30 | 30 | 0.15063 | 0.14849 | -1.42% | -1.81% | `stop` | skipped (2 sebelumnya, rata-rata -1.33%) |
| 4 | 2026-11-15 03:45 | 2026-11-17 17:30 | 247 | 0.13116 | 0.13296 | +1.37% | +0.97% | `signal` | skipped (3 sebelumnya, rata-rata -1.36%) |
| 5 | 2026-11-17 21:30 | 2026-11-18 16:00 | 74 | 0.1341 | 0.13214 | -1.47% | -1.86% | `stop` | skipped (4 sebelumnya, rata-rata -0.68%) |
| 6 | 2026-11-20 23:45 | 2026-11-21 01:30 | 7 | 0.12238 | 0.12018 | -1.80% | -2.20% | `stop` | skipped (5 sebelumnya, rata-rata -0.84%) |
| 7 | 2026-11-21 14:45 | 2026-11-21 16:15 | 6 | 0.12043 | 0.11827 | -1.79% | -2.18% | `stop` | skipped (6 sebelumnya, rata-rata -1.00%) |
| 8 | 2026-11-22 09:30 | 2026-11-23 20:30 | 140 | 0.11791 | 0.12564 | +6.56% | +6.14% | `signal` | skipped (7 sebelumnya, rata-rata -1.11%) |
| 9 | 2026-11-25 18:15 | 2026-11-27 00:00 | 119 | 0.12149 | 0.13594 | +11.90% | +11.45% | `signal` | skipped (8 sebelumnya, rata-rata -0.15%) |
| 10 | 2026-11-27 03:45 | 2026-11-27 15:00 | 45 | 0.13766 | 0.13492 | -1.99% | -2.38% | `stop` | taken |
| 11 | 2026-11-29 15:00 | 2026-11-29 22:45 | 31 | 0.1368 | 0.13526 | -1.13% | -1.52% | `signal` | taken |
| 12 | 2026-11-30 23:15 | 2026-12-01 07:30 | 33 | 0.1398 | 0.13956 | -0.17% | -0.57% | `signal` | taken |
| 13 | 2026-12-01 19:15 | 2026-12-01 22:00 | 11 | 0.13989 | 0.13783 | -1.47% | -1.86% | `stop` | taken |
| 14 | 2026-12-02 13:00 | 2026-12-02 23:15 | 41 | 0.13878 | 0.13713 | -1.19% | -1.58% | `stop` | taken |
| 15 | 2026-12-03 15:00 | 2026-12-03 18:00 | 12 | 0.13643 | 0.13238 | -2.97% | -3.35% | `stop` | skipped (14 sebelumnya, rata-rata +0.34%) |
| 16 | 2026-12-03 22:00 | 2026-12-04 22:15 | 97 | 0.13544 | 0.13159 | -2.84% | -3.22% | `stop` | skipped (15 sebelumnya, rata-rata +0.12%) |
| 17 | 2026-12-05 18:15 | 2026-12-06 05:15 | 44 | 0.11464 | 0.11982 | +4.52% | +4.11% | `signal` | skipped (16 sebelumnya, rata-rata -0.07%) |
| 18 | 2026-12-06 07:45 | 2026-12-07 18:00 | 137 | 0.12129 | 0.12367 | +1.96% | +1.55% | `signal` | skipped (17 sebelumnya, rata-rata +0.20%) |
| 19 | 2026-12-10 05:30 | 2026-12-10 11:15 | 23 | 0.11809 | 0.11739 | -0.60% | -0.99% | `signal` | skipped (18 sebelumnya, rata-rata +0.30%) |

### JTO: JTO / JitoSOL di Orca

Pool `G2FiE1yn9N9ZJx5e1E2LxxMnHvb1H3hCuHLPfKJ98smA`. Jendela 2026-11-06 15:00 sampai 2026-12-11 12:30 UTC, 3000 candle. 33 trade, win rate 15%, rata-rata kotor -1.18%, bersih aturan -40.9%, buy-and-hold -56.4% di tabel proof, drawdown terbesar 41.4%.

| # | Masuk, UTC | Keluar, UTC | Lama | Harga masuk | Harga keluar | Kotor | Bersih | Sebab keluar | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 13:15 | 2026-11-10 03:30 | 57 | 0.3307 | 0.33472 | +1.22% | +0.81% | `signal` | skipped (0 sebelumnya, rata-rata +0.00%) |
| 2 | 2026-11-10 05:45 | 2026-11-10 13:30 | 31 | 0.338 | 0.33518 | -0.83% | -1.23% | `stop` | skipped (1 sebelumnya, rata-rata +1.22%) |
| 3 | 2026-11-12 19:15 | 2026-11-13 03:15 | 32 | 0.31688 | 0.31195 | -1.56% | -1.95% | `stop` | skipped (2 sebelumnya, rata-rata +0.19%) |
| 4 | 2026-11-13 08:15 | 2026-11-13 09:30 | 5 | 0.31962 | 0.31471 | -1.53% | -1.93% | `stop` | skipped (3 sebelumnya, rata-rata -0.39%) |
| 5 | 2026-11-15 03:30 | 2026-11-15 08:00 | 18 | 0.27305 | 0.26693 | -2.24% | -2.63% | `stop` | skipped (4 sebelumnya, rata-rata -0.68%) |
| 6 | 2026-11-16 15:15 | 2026-11-17 01:00 | 39 | 0.26573 | 0.26127 | -1.68% | -2.07% | `stop` | skipped (5 sebelumnya, rata-rata -0.99%) |
| 7 | 2026-11-17 22:15 | 2026-11-18 21:00 | 91 | 0.25799 | 0.25424 | -1.45% | -1.85% | `stop` | skipped (6 sebelumnya, rata-rata -1.10%) |
| 8 | 2026-11-19 07:00 | 2026-11-19 07:45 | 3 | 0.25932 | 0.25642 | -1.12% | -1.51% | `stop` | skipped (7 sebelumnya, rata-rata -1.15%) |
| 9 | 2026-11-20 01:15 | 2026-11-20 01:45 | 2 | 0.2493 | 0.24567 | -1.46% | -1.85% | `stop` | skipped (8 sebelumnya, rata-rata -1.15%) |
| 10 | 2026-11-21 14:45 | 2026-11-21 16:30 | 7 | 0.22535 | 0.22197 | -1.50% | -1.89% | `stop` | skipped (9 sebelumnya, rata-rata -1.18%) |
| 11 | 2026-11-22 09:00 | 2026-11-22 18:00 | 36 | 0.22856 | 0.23412 | +2.43% | +2.02% | `signal` | skipped (10 sebelumnya, rata-rata -1.22%) |
| 12 | 2026-11-23 06:30 | 2026-11-23 23:00 | 66 | 0.23748 | 0.23544 | -0.86% | -1.26% | `signal` | skipped (11 sebelumnya, rata-rata -0.88%) |
| 13 | 2026-11-25 18:45 | 2026-11-27 02:15 | 126 | 0.22543 | 0.23215 | +2.98% | +2.57% | `signal` | skipped (12 sebelumnya, rata-rata -0.88%) |
| 14 | 2026-11-27 03:30 | 2026-11-27 14:30 | 44 | 0.2361 | 0.23299 | -1.32% | -1.71% | `stop` | skipped (13 sebelumnya, rata-rata -0.59%) |
| 15 | 2026-11-27 23:30 | 2026-11-28 03:30 | 16 | 0.239 | 0.23524 | -1.58% | -1.97% | `stop` | skipped (14 sebelumnya, rata-rata -0.64%) |
| 16 | 2026-11-29 14:00 | 2026-11-29 21:30 | 30 | 0.22374 | 0.21977 | -1.77% | -2.16% | `stop` | skipped (15 sebelumnya, rata-rata -0.70%) |
| 17 | 2026-11-30 01:45 | 2026-11-30 14:45 | 52 | 0.22488 | 0.22595 | +0.48% | +0.08% | `signal` | skipped (16 sebelumnya, rata-rata -0.77%) |
| 18 | 2026-11-30 23:45 | 2026-12-01 00:15 | 2 | 0.23777 | 0.23461 | -1.33% | -1.72% | `stop` | skipped (17 sebelumnya, rata-rata -0.69%) |
| 19 | 2026-12-01 03:30 | 2026-12-01 07:00 | 14 | 0.24104 | 0.23758 | -1.43% | -1.83% | `stop` | skipped (18 sebelumnya, rata-rata -0.73%) |
| 20 | 2026-12-01 19:45 | 2026-12-01 21:30 | 7 | 0.23909 | 0.23547 | -1.51% | -1.91% | `stop` | skipped (19 sebelumnya, rata-rata -0.77%) |
| 21 | 2026-12-02 18:15 | 2026-12-02 19:45 | 6 | 0.22972 | 0.23064 | +0.40% | +0.00% | `signal` | skipped (20 sebelumnya, rata-rata -0.80%) |
| 22 | 2026-12-02 21:00 | 2026-12-02 21:15 | 1 | 0.23283 | 0.22905 | -1.62% | -2.02% | `stop` | skipped (21 sebelumnya, rata-rata -0.75%) |
| 23 | 2026-12-02 22:45 | 2026-12-02 23:15 | 2 | 0.23328 | 0.22922 | -1.74% | -2.13% | `stop` | skipped (22 sebelumnya, rata-rata -0.79%) |
| 24 | 2026-12-03 15:00 | 2026-12-03 18:00 | 12 | 0.22115 | 0.21389 | -3.28% | -3.67% | `stop` | skipped (23 sebelumnya, rata-rata -0.83%) |
| 25 | 2026-12-03 23:00 | 2026-12-04 01:15 | 9 | 0.21537 | 0.2085 | -3.19% | -3.57% | `stop` | skipped (24 sebelumnya, rata-rata -0.93%) |
| 26 | 2026-12-05 09:15 | 2026-12-05 10:30 | 5 | 0.16209 | 0.15757 | -2.79% | -3.18% | `stop` | skipped (25 sebelumnya, rata-rata -1.02%) |
| 27 | 2026-12-05 18:15 | 2026-12-05 19:45 | 6 | 0.15597 | 0.15073 | -3.35% | -3.74% | `stop` | skipped (26 sebelumnya, rata-rata -1.09%) |
| 28 | 2026-12-06 13:30 | 2026-12-07 00:30 | 44 | 0.16301 | 0.15957 | -2.11% | -2.51% | `stop` | skipped (27 sebelumnya, rata-rata -1.17%) |
| 29 | 2026-12-08 03:15 | 2026-12-08 15:00 | 47 | 0.15962 | 0.15744 | -1.36% | -1.76% | `stop` | skipped (28 sebelumnya, rata-rata -1.21%) |
| 30 | 2026-12-09 08:30 | 2026-12-09 12:00 | 14 | 0.15329 | 0.15115 | -1.40% | -1.79% | `stop` | skipped (29 sebelumnya, rata-rata -1.21%) |
| 31 | 2026-12-09 14:00 | 2026-12-09 17:30 | 14 | 0.15378 | 0.15074 | -1.98% | -2.37% | `stop` | skipped (30 sebelumnya, rata-rata -1.22%) |
| 32 | 2026-12-10 05:45 | 2026-12-10 11:00 | 21 | 0.15589 | 0.15567 | -0.14% | -0.54% | `signal` | skipped (31 sebelumnya, rata-rata -1.24%) |
| 33 | 2026-12-10 13:00 | 2026-12-10 18:45 | 23 | 0.15974 | 0.15952 | -0.14% | -0.54% | `signal` | skipped (32 sebelumnya, rata-rata -1.21%) |

### RAY: RAY / USDC di Raydium

Pool `6UmmUiYoBjSrhakAobJw8BvkmJtDVxaeBtbt7rxWo1mg`. Jendela 2026-11-08 23:15 sampai 2026-12-11 12:30 UTC, 3000 candle. 29 trade, win rate 28%, rata-rata kotor -0.01%, bersih aturan -12.8%, buy-and-hold -31.4% di tabel proof, drawdown terbesar 18.7%.

| # | Masuk, UTC | Keluar, UTC | Lama | Harga masuk | Harga keluar | Kotor | Bersih | Sebab keluar | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 10:00 | 2026-11-10 01:30 | 62 | 1.7113 | 1.7472 | +2.10% | +1.69% | `signal` | skipped (0 sebelumnya, rata-rata +0.00%) |
| 2 | 2026-11-11 03:30 | 2026-11-11 06:15 | 11 | 1.6450 | 1.6156 | -1.78% | -2.17% | `stop` | skipped (1 sebelumnya, rata-rata +2.10%) |
| 3 | 2026-11-11 17:00 | 2026-11-11 22:30 | 22 | 1.6494 | 1.6242 | -1.52% | -1.92% | `stop` | skipped (2 sebelumnya, rata-rata +0.16%) |
| 4 | 2026-11-12 20:15 | 2026-11-13 03:15 | 28 | 1.5896 | 1.5629 | -1.68% | -2.07% | `stop` | skipped (3 sebelumnya, rata-rata -0.40%) |
| 5 | 2026-11-15 03:30 | 2026-11-17 16:15 | 243 | 1.3934 | 1.4237 | +2.17% | +1.76% | `signal` | skipped (4 sebelumnya, rata-rata -0.72%) |
| 6 | 2026-11-17 23:00 | 2026-11-18 07:15 | 33 | 1.4429 | 1.4423 | -0.05% | -0.45% | `signal` | skipped (5 sebelumnya, rata-rata -0.14%) |
| 7 | 2026-11-19 01:15 | 2026-11-19 13:00 | 47 | 1.3966 | 1.4134 | +1.20% | +0.80% | `signal` | skipped (6 sebelumnya, rata-rata -0.13%) |
| 8 | 2026-11-20 01:45 | 2026-11-20 04:00 | 9 | 1.4102 | 1.3839 | -1.86% | -2.26% | `stop` | skipped (7 sebelumnya, rata-rata +0.06%) |
| 9 | 2026-11-20 08:15 | 2026-11-20 11:30 | 13 | 1.4022 | 1.3813 | -1.49% | -1.88% | `stop` | skipped (8 sebelumnya, rata-rata -0.18%) |
| 10 | 2026-11-21 07:45 | 2026-11-22 03:45 | 80 | 1.2630 | 1.3027 | +3.14% | +2.73% | `signal` | skipped (9 sebelumnya, rata-rata -0.32%) |
| 11 | 2026-11-22 11:15 | 2026-11-22 12:15 | 4 | 1.3213 | 1.3029 | -1.39% | -1.79% | `stop` | skipped (10 sebelumnya, rata-rata +0.02%) |
| 12 | 2026-11-22 18:00 | 2026-11-22 18:15 | 1 | 1.3241 | 1.3089 | -1.14% | -1.54% | `stop` | skipped (11 sebelumnya, rata-rata -0.11%) |
| 13 | 2026-11-23 10:00 | 2026-11-23 18:30 | 34 | 1.3185 | 1.3488 | +2.30% | +1.89% | `signal` | skipped (12 sebelumnya, rata-rata -0.19%) |
| 14 | 2026-11-25 18:15 | 2026-11-26 07:30 | 53 | 1.2678 | 1.3142 | +3.67% | +3.25% | `signal` | skipped (13 sebelumnya, rata-rata -0.00%) |
| 15 | 2026-11-27 02:45 | 2026-11-27 14:30 | 47 | 1.3419 | 1.3194 | -1.68% | -2.07% | `stop` | skipped (14 sebelumnya, rata-rata +0.26%) |
| 16 | 2026-11-29 14:15 | 2026-11-29 22:45 | 34 | 1.2727 | 1.2598 | -1.02% | -1.41% | `signal` | skipped (15 sebelumnya, rata-rata +0.13%) |
| 17 | 2026-11-30 01:30 | 2026-11-30 14:45 | 53 | 1.2907 | 1.3027 | +0.93% | +0.53% | `signal` | skipped (16 sebelumnya, rata-rata +0.06%) |
| 18 | 2026-11-30 22:45 | 2026-12-01 07:00 | 33 | 1.3322 | 1.3280 | -0.31% | -0.71% | `signal` | skipped (17 sebelumnya, rata-rata +0.11%) |
| 19 | 2026-12-01 11:45 | 2026-12-01 14:30 | 11 | 1.3608 | 1.3406 | -1.49% | -1.88% | `stop` | skipped (18 sebelumnya, rata-rata +0.09%) |
| 20 | 2026-12-02 05:30 | 2026-12-02 19:00 | 54 | 1.3511 | 1.3288 | -1.65% | -2.05% | `stop` | skipped (19 sebelumnya, rata-rata +0.01%) |
| 21 | 2026-12-03 15:00 | 2026-12-03 18:15 | 13 | 1.3004 | 1.2572 | -3.32% | -3.71% | `stop` | skipped (20 sebelumnya, rata-rata -0.08%) |
| 22 | 2026-12-03 22:45 | 2026-12-04 02:15 | 14 | 1.3272 | 1.2920 | -2.65% | -3.04% | `stop` | skipped (21 sebelumnya, rata-rata -0.23%) |
| 23 | 2026-12-04 13:00 | 2026-12-04 14:30 | 6 | 1.2724 | 1.2489 | -1.85% | -2.24% | `stop` | skipped (22 sebelumnya, rata-rata -0.34%) |
| 24 | 2026-12-05 18:30 | 2026-12-06 23:30 | 116 | 1.0599 | 1.2360 | +16.62% | +16.16% | `signal` | skipped (23 sebelumnya, rata-rata -0.41%) |
| 25 | 2026-12-07 07:00 | 2026-12-07 11:15 | 17 | 1.2392 | 1.2187 | -1.66% | -2.05% | `stop` | skipped (24 sebelumnya, rata-rata +0.30%) |
| 26 | 2026-12-08 12:00 | 2026-12-08 13:30 | 6 | 1.2212 | 1.2070 | -1.16% | -1.56% | `stop` | skipped (25 sebelumnya, rata-rata +0.22%) |
| 27 | 2026-12-08 19:00 | 2026-12-09 01:15 | 25 | 1.2048 | 1.1870 | -1.48% | -1.88% | `stop` | skipped (26 sebelumnya, rata-rata +0.17%) |
| 28 | 2026-12-09 14:00 | 2026-12-09 19:00 | 20 | 1.2008 | 1.1794 | -1.78% | -2.18% | `stop` | skipped (27 sebelumnya, rata-rata +0.11%) |
| 29 | 2026-12-10 07:30 | 2026-12-10 09:00 | 6 | 1.2034 | 1.1848 | -1.54% | -1.93% | `stop` | skipped (28 sebelumnya, rata-rata +0.04%) |

### PYTH: PYTH / SOL 0.25% di Raydium CLMM

Pool `9n3dSLrERZQp95dHXywft7xV8D8xnGFLaUHtEhQVaXaC`. Jendela 2026-11-08 00:15 sampai 2026-12-11 12:30 UTC, 3000 candle. 24 trade, win rate 25%, rata-rata kotor -0.13%, bersih aturan -12.9%, buy-and-hold -34.4% di tabel proof, drawdown terbesar 16.4%.

| # | Masuk, UTC | Keluar, UTC | Lama | Harga masuk | Harga keluar | Kotor | Bersih | Sebab keluar | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 02:45 | 2026-11-09 05:00 | 9 | 0.061821 | 0.060683 | -1.84% | -2.23% | `stop` | skipped (0 sebelumnya, rata-rata +0.00%) |
| 2 | 2026-11-09 10:00 | 2026-11-10 01:45 | 63 | 0.061263 | 0.064696 | +5.60% | +5.18% | `signal` | skipped (1 sebelumnya, rata-rata -1.84%) |
| 3 | 2026-11-11 02:00 | 2026-11-11 20:00 | 72 | 0.06686 | 0.066632 | -0.34% | -0.74% | `signal` | skipped (2 sebelumnya, rata-rata +1.88%) |
| 4 | 2026-11-12 16:45 | 2026-11-13 03:00 | 41 | 0.064039 | 0.065657 | +2.53% | +2.12% | `signal` | taken |
| 5 | 2026-11-13 07:45 | 2026-11-13 10:00 | 9 | 0.066964 | 0.065409 | -2.32% | -2.71% | `stop` | taken |
| 6 | 2026-11-15 03:15 | 2026-11-15 15:45 | 50 | 0.056228 | 0.056016 | -0.38% | -0.77% | `signal` | taken |
| 7 | 2026-11-17 04:00 | 2026-11-17 10:30 | 26 | 0.054915 | 0.053953 | -1.75% | -2.14% | `stop` | taken |
| 8 | 2026-11-17 13:30 | 2026-11-17 15:45 | 9 | 0.054564 | 0.053819 | -1.36% | -1.76% | `stop` | skipped (7 sebelumnya, rata-rata +0.21%) |
| 9 | 2026-11-18 14:45 | 2026-11-18 15:45 | 4 | 0.05405 | 0.053193 | -1.59% | -1.98% | `stop` | skipped (8 sebelumnya, rata-rata +0.02%) |
| 10 | 2026-11-19 04:45 | 2026-11-19 17:45 | 52 | 0.055152 | 0.054085 | -1.93% | -2.33% | `stop` | skipped (9 sebelumnya, rata-rata -0.16%) |
| 11 | 2026-11-21 13:30 | 2026-11-22 04:00 | 58 | 0.046951 | 0.047712 | +1.62% | +1.21% | `signal` | skipped (10 sebelumnya, rata-rata -0.34%) |
| 12 | 2026-11-22 09:45 | 2026-11-23 19:15 | 134 | 0.048244 | 0.051598 | +6.95% | +6.53% | `signal` | skipped (11 sebelumnya, rata-rata -0.16%) |
| 13 | 2026-11-24 06:15 | 2026-11-24 09:00 | 11 | 0.051721 | 0.050911 | -1.57% | -1.96% | `stop` | taken |
| 14 | 2026-11-25 18:00 | 2026-11-27 15:45 | 183 | 0.047941 | 0.048437 | +1.04% | +0.63% | `signal` | skipped (13 sebelumnya, rata-rata +0.28%) |
| 15 | 2026-11-29 14:15 | 2026-11-29 22:30 | 33 | 0.045612 | 0.044894 | -1.57% | -1.97% | `stop` | skipped (14 sebelumnya, rata-rata +0.33%) |
| 16 | 2026-11-30 23:30 | 2026-12-01 00:30 | 4 | 0.046433 | 0.045701 | -1.58% | -1.97% | `stop` | skipped (15 sebelumnya, rata-rata +0.21%) |
| 17 | 2026-12-01 03:30 | 2026-12-01 14:30 | 44 | 0.047785 | 0.047876 | +0.19% | -0.21% | `signal` | skipped (16 sebelumnya, rata-rata +0.09%) |
| 18 | 2026-12-03 15:15 | 2026-12-03 18:00 | 11 | 0.046877 | 0.045171 | -3.64% | -4.02% | `stop` | skipped (17 sebelumnya, rata-rata +0.10%) |
| 19 | 2026-12-03 23:00 | 2026-12-04 02:45 | 15 | 0.046699 | 0.04536 | -2.87% | -3.26% | `stop` | skipped (18 sebelumnya, rata-rata -0.11%) |
| 20 | 2026-12-05 18:15 | 2026-12-06 19:30 | 101 | 0.039121 | 0.042096 | +7.61% | +7.18% | `signal` | skipped (19 sebelumnya, rata-rata -0.25%) |
| 21 | 2026-12-08 09:45 | 2026-12-08 15:00 | 21 | 0.04187 | 0.041299 | -1.36% | -1.76% | `stop` | skipped (20 sebelumnya, rata-rata +0.14%) |
| 22 | 2026-12-09 08:30 | 2026-12-09 10:15 | 7 | 0.040827 | 0.040333 | -1.21% | -1.61% | `stop` | skipped (21 sebelumnya, rata-rata +0.07%) |
| 23 | 2026-12-09 14:00 | 2026-12-09 17:30 | 14 | 0.041868 | 0.0412 | -1.60% | -1.99% | `stop` | skipped (22 sebelumnya, rata-rata +0.01%) |
| 24 | 2026-12-10 13:45 | 2026-12-10 15:30 | 7 | 0.043445 | 0.042684 | -1.75% | -2.15% | `stop` | skipped (23 sebelumnya, rata-rata -0.06%) |

### ORCA: ORCA / SOL di Orca

Pool `Hxw77h9fEx598afiiZunwHaX3vYu9UskDk9EpPNZp1mG`. Jendela 2026-11-10 00:45 sampai 2026-12-11 12:30 UTC, 3000 candle. 29 trade, win rate 14%, rata-rata kotor -0.70%, bersih aturan -28.0%, buy-and-hold -24.8% di tabel proof, drawdown terbesar 28.0%.

| # | Masuk, UTC | Keluar, UTC | Lama | Harga masuk | Harga keluar | Kotor | Bersih | Sebab keluar | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-12 11:30 | 2026-11-12 12:15 | 3 | 1.2464 | 1.2315 | -1.19% | -1.59% | `stop` | skipped (0 sebelumnya, rata-rata +0.00%) |
| 2 | 2026-11-12 20:15 | 2026-11-13 02:30 | 25 | 1.2337 | 1.2149 | -1.52% | -1.92% | `stop` | skipped (1 sebelumnya, rata-rata -1.19%) |
| 3 | 2026-11-13 08:00 | 2026-11-13 08:45 | 3 | 1.2726 | 1.2450 | -2.17% | -2.56% | `stop` | skipped (2 sebelumnya, rata-rata -1.36%) |
| 4 | 2026-11-13 11:00 | 2026-11-13 13:00 | 8 | 1.2886 | 1.2610 | -2.14% | -2.53% | `stop` | skipped (3 sebelumnya, rata-rata -1.63%) |
| 5 | 2026-11-15 03:45 | 2026-11-16 06:30 | 107 | 1.1693 | 1.1725 | +0.27% | -0.13% | `signal` | skipped (4 sebelumnya, rata-rata -1.76%) |
| 6 | 2026-11-17 22:00 | 2026-11-18 02:45 | 19 | 1.1876 | 1.1708 | -1.41% | -1.80% | `stop` | skipped (5 sebelumnya, rata-rata -1.35%) |
| 7 | 2026-11-20 22:30 | 2026-11-21 04:00 | 22 | 1.0874 | 1.0620 | -2.34% | -2.73% | `stop` | skipped (6 sebelumnya, rata-rata -1.36%) |
| 8 | 2026-11-21 07:45 | 2026-11-22 03:00 | 77 | 1.1018 | 1.1821 | +7.29% | +6.87% | `signal` | skipped (7 sebelumnya, rata-rata -1.50%) |
| 9 | 2026-11-22 06:30 | 2026-11-22 09:45 | 13 | 1.2137 | 1.1793 | -2.83% | -3.22% | `stop` | skipped (8 sebelumnya, rata-rata -0.40%) |
| 10 | 2026-11-23 02:30 | 2026-11-23 08:15 | 23 | 1.2072 | 1.1834 | -1.97% | -2.36% | `stop` | skipped (9 sebelumnya, rata-rata -0.67%) |
| 11 | 2026-11-23 15:00 | 2026-11-23 17:45 | 11 | 1.2221 | 1.1918 | -2.48% | -2.87% | `stop` | skipped (10 sebelumnya, rata-rata -0.80%) |
| 12 | 2026-11-24 07:00 | 2026-11-24 11:15 | 17 | 1.1997 | 1.1814 | -1.53% | -1.92% | `stop` | skipped (11 sebelumnya, rata-rata -0.95%) |
| 13 | 2026-11-25 18:15 | 2026-11-26 11:45 | 70 | 1.1492 | 1.1801 | +2.69% | +2.28% | `signal` | skipped (12 sebelumnya, rata-rata -1.00%) |
| 14 | 2026-11-26 14:45 | 2026-11-26 15:00 | 1 | 1.1903 | 1.1766 | -1.15% | -1.54% | `stop` | skipped (13 sebelumnya, rata-rata -0.72%) |
| 15 | 2026-11-26 22:15 | 2026-11-27 15:00 | 67 | 1.2090 | 1.1941 | -1.24% | -1.63% | `stop` | skipped (14 sebelumnya, rata-rata -0.75%) |
| 16 | 2026-11-28 15:15 | 2026-11-28 18:30 | 13 | 1.2224 | 1.2091 | -1.09% | -1.48% | `signal` | skipped (15 sebelumnya, rata-rata -0.78%) |
| 17 | 2026-11-29 15:15 | 2026-11-30 15:45 | 98 | 1.1940 | 1.2264 | +2.71% | +2.30% | `signal` | skipped (16 sebelumnya, rata-rata -0.80%) |
| 18 | 2026-12-01 00:15 | 2026-12-02 01:15 | 100 | 1.2370 | 1.2248 | -0.99% | -1.38% | `signal` | skipped (17 sebelumnya, rata-rata -0.59%) |
| 19 | 2026-12-02 04:45 | 2026-12-02 10:00 | 21 | 1.2557 | 1.2372 | -1.48% | -1.87% | `stop` | skipped (18 sebelumnya, rata-rata -0.61%) |
| 20 | 2026-12-02 13:15 | 2026-12-03 00:30 | 45 | 1.2551 | 1.2575 | +0.19% | -0.21% | `signal` | skipped (19 sebelumnya, rata-rata -0.66%) |
| 21 | 2026-12-03 15:00 | 2026-12-03 18:00 | 12 | 1.2475 | 1.2121 | -2.84% | -3.23% | `stop` | skipped (20 sebelumnya, rata-rata -0.62%) |
| 22 | 2026-12-03 23:00 | 2026-12-04 02:45 | 15 | 1.2250 | 1.1954 | -2.41% | -2.80% | `stop` | skipped (21 sebelumnya, rata-rata -0.72%) |
| 23 | 2026-12-05 18:15 | 2026-12-06 23:30 | 117 | 1.0324 | 1.0905 | +5.63% | +5.21% | `signal` | skipped (22 sebelumnya, rata-rata -0.80%) |
| 24 | 2026-12-07 09:15 | 2026-12-07 12:30 | 13 | 1.1018 | 1.0849 | -1.53% | -1.93% | `stop` | skipped (23 sebelumnya, rata-rata -0.52%) |
| 25 | 2026-12-08 10:15 | 2026-12-08 14:00 | 15 | 1.0689 | 1.0538 | -1.42% | -1.81% | `stop` | skipped (24 sebelumnya, rata-rata -0.56%) |
| 26 | 2026-12-09 08:15 | 2026-12-09 17:30 | 37 | 1.0408 | 1.0260 | -1.41% | -1.81% | `stop` | skipped (25 sebelumnya, rata-rata -0.60%) |
| 27 | 2026-12-10 05:15 | 2026-12-10 08:00 | 11 | 1.0403 | 1.0243 | -1.54% | -1.93% | `stop` | skipped (26 sebelumnya, rata-rata -0.63%) |
| 28 | 2026-12-11 01:45 | 2026-12-11 03:00 | 5 | 1.0097 | 0.99534 | -1.42% | -1.82% | `stop` | skipped (27 sebelumnya, rata-rata -0.66%) |
| 29 | 2026-12-11 05:00 | 2026-12-11 06:45 | 7 | 1.0038 | 0.99355 | -1.02% | -1.42% | `signal` | skipped (28 sebelumnya, rata-rata -0.69%) |

### POPCAT: POPCAT / SOL di Raydium

Pool `FRhB8L7Y9Qq41qZXYLtC2nw8An1RJfLLxRF2x9RwLLMo`. Jendela 2026-11-08 22:45 sampai 2026-12-11 12:30 UTC, 3000 candle. 30 trade, win rate 20%, rata-rata kotor -0.29%, bersih aturan -19.2%, buy-and-hold -27.4% di tabel proof, drawdown terbesar 19.2%.

| # | Masuk, UTC | Keluar, UTC | Lama | Harga masuk | Harga keluar | Kotor | Bersih | Sebab keluar | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 11:00 | 2026-11-10 05:30 | 74 | 0.034263 | 0.033842 | -1.23% | -1.63% | `stop` | skipped (0 sebelumnya, rata-rata +0.00%) |
| 2 | 2026-11-10 07:30 | 2026-11-10 10:30 | 12 | 0.034417 | 0.034304 | -0.33% | -0.73% | `signal` | skipped (1 sebelumnya, rata-rata -1.23%) |
| 3 | 2026-11-10 15:30 | 2026-11-10 15:45 | 1 | 0.034599 | 0.033967 | -1.82% | -2.22% | `stop` | skipped (2 sebelumnya, rata-rata -0.78%) |
| 4 | 2026-11-11 16:45 | 2026-11-11 18:00 | 5 | 0.034153 | 0.033721 | -1.26% | -1.66% | `stop` | skipped (3 sebelumnya, rata-rata -1.13%) |
| 5 | 2026-11-13 08:15 | 2026-11-14 08:45 | 98 | 0.031509 | 0.031665 | +0.49% | +0.09% | `signal` | skipped (4 sebelumnya, rata-rata -1.16%) |
| 6 | 2026-11-15 03:45 | 2026-11-15 18:15 | 58 | 0.028429 | 0.028251 | -0.63% | -1.02% | `signal` | skipped (5 sebelumnya, rata-rata -0.83%) |
| 7 | 2026-11-16 17:30 | 2026-11-17 18:00 | 98 | 0.028000 | 0.027968 | -0.11% | -0.51% | `signal` | skipped (6 sebelumnya, rata-rata -0.80%) |
| 8 | 2026-11-17 22:00 | 2026-11-18 03:15 | 21 | 0.028394 | 0.028172 | -0.78% | -1.18% | `signal` | skipped (7 sebelumnya, rata-rata -0.70%) |
| 9 | 2026-11-20 09:00 | 2026-11-20 09:30 | 2 | 0.026730 | 0.026386 | -1.29% | -1.68% | `stop` | skipped (8 sebelumnya, rata-rata -0.71%) |
| 10 | 2026-11-21 14:30 | 2026-11-22 02:30 | 48 | 0.024852 | 0.024402 | -1.81% | -2.20% | `stop` | skipped (9 sebelumnya, rata-rata -0.77%) |
| 11 | 2026-11-22 10:15 | 2026-11-22 23:30 | 53 | 0.024671 | 0.024352 | -1.30% | -1.69% | `stop` | skipped (10 sebelumnya, rata-rata -0.88%) |
| 12 | 2026-11-23 05:15 | 2026-11-23 20:15 | 60 | 0.024536 | 0.025887 | +5.51% | +5.08% | `signal` | skipped (11 sebelumnya, rata-rata -0.92%) |
| 13 | 2026-11-25 07:00 | 2026-11-25 12:45 | 23 | 0.025329 | 0.024832 | -1.96% | -2.35% | `stop` | skipped (12 sebelumnya, rata-rata -0.38%) |
| 14 | 2026-11-25 18:30 | 2026-11-26 15:45 | 85 | 0.025410 | 0.027012 | +6.31% | +5.88% | `signal` | skipped (13 sebelumnya, rata-rata -0.50%) |
| 15 | 2026-11-26 18:45 | 2026-11-27 15:00 | 81 | 0.027285 | 0.026749 | -1.96% | -2.36% | `stop` | skipped (14 sebelumnya, rata-rata -0.02%) |
| 16 | 2026-11-27 21:45 | 2026-11-28 05:30 | 31 | 0.027667 | 0.027778 | +0.40% | +0.00% | `signal` | skipped (15 sebelumnya, rata-rata -0.15%) |
| 17 | 2026-11-29 00:30 | 2026-11-29 03:45 | 13 | 0.026816 | 0.026599 | -0.81% | -1.20% | `signal` | skipped (16 sebelumnya, rata-rata -0.11%) |
| 18 | 2026-11-29 14:15 | 2026-11-29 22:15 | 32 | 0.026997 | 0.026629 | -1.36% | -1.76% | `stop` | skipped (17 sebelumnya, rata-rata -0.15%) |
| 19 | 2026-11-30 01:15 | 2026-11-30 15:00 | 55 | 0.027075 | 0.027093 | +0.07% | -0.33% | `signal` | skipped (18 sebelumnya, rata-rata -0.22%) |
| 20 | 2026-11-30 23:00 | 2026-12-01 23:45 | 99 | 0.027302 | 0.027933 | +2.31% | +1.90% | `signal` | skipped (19 sebelumnya, rata-rata -0.20%) |
| 21 | 2026-12-02 05:30 | 2026-12-02 09:45 | 17 | 0.028278 | 0.027939 | -1.20% | -1.59% | `stop` | skipped (20 sebelumnya, rata-rata -0.08%) |
| 22 | 2026-12-02 13:15 | 2026-12-02 19:30 | 25 | 0.028162 | 0.028238 | +0.27% | -0.13% | `signal` | skipped (21 sebelumnya, rata-rata -0.13%) |
| 23 | 2026-12-03 03:30 | 2026-12-03 05:15 | 7 | 0.028336 | 0.027925 | -1.45% | -1.84% | `stop` | skipped (22 sebelumnya, rata-rata -0.11%) |
| 24 | 2026-12-03 15:00 | 2026-12-03 18:00 | 12 | 0.028468 | 0.027546 | -3.24% | -3.63% | `stop` | skipped (23 sebelumnya, rata-rata -0.17%) |
| 25 | 2026-12-03 23:00 | 2026-12-04 02:45 | 15 | 0.028393 | 0.027682 | -2.50% | -2.89% | `stop` | skipped (24 sebelumnya, rata-rata -0.30%) |
| 26 | 2026-12-06 03:45 | 2026-12-06 23:15 | 78 | 0.022854 | 0.023875 | +4.47% | +4.05% | `signal` | skipped (25 sebelumnya, rata-rata -0.39%) |
| 27 | 2026-12-07 06:00 | 2026-12-07 13:30 | 30 | 0.024159 | 0.024048 | -0.46% | -0.86% | `signal` | skipped (26 sebelumnya, rata-rata -0.20%) |
| 28 | 2026-12-08 10:00 | 2026-12-08 12:15 | 9 | 0.024772 | 0.024397 | -1.51% | -1.91% | `stop` | skipped (27 sebelumnya, rata-rata -0.21%) |
| 29 | 2026-12-08 19:00 | 2026-12-09 03:00 | 32 | 0.025084 | 0.025115 | +0.12% | -0.28% | `signal` | skipped (28 sebelumnya, rata-rata -0.26%) |
| 30 | 2026-12-09 14:30 | 2026-12-09 17:45 | 13 | 0.025133 | 0.024754 | -1.51% | -1.90% | `stop` | skipped (29 sebelumnya, rata-rata -0.24%) |

### RENDER: RENDER / SOL 0.25% di Raydium CLMM

Pool `FZ8MJvdTPbp8juhtFCCzb7LsKunhexgzShGQ59SUJkNL`. Jendela 2026-11-08 09:00 sampai 2026-12-11 12:30 UTC, 3000 candle. 25 trade, win rate 24%, rata-rata kotor -0.73%, bersih aturan -24.9%, buy-and-hold -30.3% di tabel proof, drawdown terbesar 24.9%.

| # | Masuk, UTC | Keluar, UTC | Lama | Harga masuk | Harga keluar | Kotor | Bersih | Sebab keluar | Gate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-09 09:45 | 2026-11-10 03:30 | 71 | 1.6023 | 1.5632 | -2.44% | -2.83% | `signal` | skipped (0 sebelumnya, rata-rata +0.00%) |
| 2 | 2026-11-10 22:30 | 2026-11-11 06:00 | 30 | 1.5907 | 1.5880 | -0.17% | -0.57% | `signal` | skipped (1 sebelumnya, rata-rata -2.44%) |
| 3 | 2026-11-12 19:30 | 2026-11-12 21:00 | 6 | 1.5130 | 1.4858 | -1.79% | -2.19% | `stop` | skipped (2 sebelumnya, rata-rata -1.31%) |
| 4 | 2026-11-13 07:45 | 2026-11-13 17:30 | 39 | 1.5126 | 1.5195 | +0.46% | +0.05% | `signal` | skipped (3 sebelumnya, rata-rata -1.47%) |
| 5 | 2026-11-15 03:45 | 2026-11-15 15:30 | 47 | 1.3845 | 1.3667 | -1.28% | -1.68% | `signal` | skipped (4 sebelumnya, rata-rata -0.99%) |
| 6 | 2026-11-16 00:15 | 2026-11-16 00:45 | 2 | 1.4000 | 1.3809 | -1.37% | -1.76% | `stop` | skipped (5 sebelumnya, rata-rata -1.05%) |
| 7 | 2026-11-17 22:00 | 2026-11-18 17:00 | 76 | 1.4097 | 1.4067 | -0.21% | -0.61% | `signal` | skipped (6 sebelumnya, rata-rata -1.10%) |
| 8 | 2026-11-19 05:00 | 2026-11-19 15:15 | 41 | 1.4325 | 1.4094 | -1.61% | -2.01% | `stop` | skipped (7 sebelumnya, rata-rata -0.97%) |
| 9 | 2026-11-20 08:00 | 2026-11-20 10:30 | 10 | 1.3657 | 1.3474 | -1.34% | -1.74% | `stop` | skipped (8 sebelumnya, rata-rata -1.05%) |
| 10 | 2026-11-21 02:45 | 2026-11-21 03:30 | 3 | 1.2630 | 1.2398 | -1.83% | -2.23% | `stop` | skipped (9 sebelumnya, rata-rata -1.08%) |
| 11 | 2026-11-21 14:15 | 2026-11-23 22:45 | 226 | 1.2865 | 1.3022 | +1.21% | +0.81% | `signal` | skipped (10 sebelumnya, rata-rata -1.16%) |
| 12 | 2026-11-25 18:15 | 2026-11-26 07:30 | 53 | 1.2672 | 1.3056 | +3.03% | +2.62% | `signal` | skipped (11 sebelumnya, rata-rata -0.94%) |
| 13 | 2026-11-26 13:15 | 2026-11-26 15:00 | 7 | 1.3185 | 1.3066 | -0.90% | -1.30% | `stop` | skipped (12 sebelumnya, rata-rata -0.61%) |
| 14 | 2026-11-26 20:45 | 2026-11-27 00:15 | 14 | 1.3397 | 1.3226 | -1.28% | -1.67% | `stop` | skipped (13 sebelumnya, rata-rata -0.63%) |
| 15 | 2026-11-27 03:30 | 2026-11-28 08:45 | 117 | 1.3525 | 1.3457 | -0.50% | -0.90% | `signal` | skipped (14 sebelumnya, rata-rata -0.68%) |
| 16 | 2026-11-29 14:15 | 2026-11-29 21:15 | 28 | 1.3180 | 1.3025 | -1.18% | -1.57% | `stop` | skipped (15 sebelumnya, rata-rata -0.67%) |
| 17 | 2026-11-30 23:00 | 2026-12-01 14:30 | 62 | 1.2989 | 1.3109 | +0.92% | +0.52% | `signal` | skipped (16 sebelumnya, rata-rata -0.70%) |
| 18 | 2026-12-03 15:00 | 2026-12-03 19:45 | 19 | 1.2396 | 1.2003 | -3.17% | -3.55% | `stop` | skipped (17 sebelumnya, rata-rata -0.61%) |
| 19 | 2026-12-03 23:00 | 2026-12-04 03:00 | 16 | 1.2490 | 1.2179 | -2.49% | -2.88% | `stop` | skipped (18 sebelumnya, rata-rata -0.75%) |
| 20 | 2026-12-05 18:15 | 2026-12-05 19:30 | 5 | 1.0145 | 0.98495 | -2.91% | -3.30% | `stop` | skipped (19 sebelumnya, rata-rata -0.84%) |
| 21 | 2026-12-06 09:00 | 2026-12-06 23:15 | 57 | 1.0162 | 1.0538 | +3.69% | +3.28% | `signal` | skipped (20 sebelumnya, rata-rata -0.94%) |
| 22 | 2026-12-07 07:30 | 2026-12-07 13:00 | 22 | 1.0878 | 1.0690 | -1.72% | -2.12% | `stop` | skipped (21 sebelumnya, rata-rata -0.72%) |
| 23 | 2026-12-08 10:00 | 2026-12-08 14:15 | 17 | 1.1044 | 1.0892 | -1.38% | -1.77% | `stop` | skipped (22 sebelumnya, rata-rata -0.77%) |
| 24 | 2026-12-09 14:00 | 2026-12-10 10:15 | 81 | 1.0895 | 1.1019 | +1.14% | +0.74% | `signal` | skipped (23 sebelumnya, rata-rata -0.79%) |
| 25 | 2026-12-11 10:45 | 2026-12-11 11:45 | 4 | 1.0785 | 1.0664 | -1.12% | -1.52% | `stop` | skipped (24 sebelumnya, rata-rata -0.71%) |

## Lampiran B: Satu hari SOL, candle demi candle

Ini adalah setiap candle 15 menit SOL / USDC pada 2026-12-05, hari UTC tempat trade terbaik SOL dalam uji ini terjadi (trade 20 di Lampiran A). Setiap baris menunjukkan nilai indikator yang dihitung mesin dari jendela penuh, warna yang dihasilkan, dan sinyal pada candle yang sudah tutup itu.

- **EMA 9** dan **EMA 21** adalah rata-rata bergerak eksponensial cepat dan lambat dari harga tutup.
- **MACD hist** adalah histogram MACD (EMA 12 − EMA 26, dikurangi EMA 9 periodenya).
- **Warna** hijau jika EMA 9 > EMA 21 dan histogram positif serta tidak turun, merah untuk kebalikannya, amber selain itu.
- **ADX** di bawah 20 membuat sinyal menjadi HOLD apa pun warnanya. **ATR** adalah ukuran candle biasa yang dipakai untuk stop.
- **Sinyal** adalah jawaban mesin pada candle yang sudah tutup itu, sebelum cek biaya.

| Waktu | Buka | Tertinggi | Terendah | Tutup | EMA 9 | EMA 21 | MACD hist | ADX | ATR | Warna | Sinyal |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 00:00 | 57.5342 | 57.8159 | 56.2262 | 56.4884 | 58.0214 | 59.7575 | -0.2697 | 60.2 | 1.5427 | amber | HOLD |
| 00:15 | 56.4884 | 57.4974 | 56.2962 | 56.9342 | 57.8039 | 59.5008 | -0.2118 | 60.6 | 1.5183 | amber | HOLD |
| 00:30 | 56.9342 | 56.9387 | 56.3939 | 56.5880 | 57.5607 | 59.2360 | -0.1723 | 61.0 | 1.4488 | amber | HOLD |
| 00:45 | 56.5880 | 57.0339 | 55.9902 | 56.2656 | 57.3017 | 58.9660 | -0.1445 | 61.4 | 1.4198 | amber | HOLD |
| 01:00 | 56.2656 | 56.8198 | 55.6592 | 56.2873 | 57.0988 | 58.7225 | -0.1031 | 62.0 | 1.4013 | amber | HOLD |
| 01:15 | 56.2873 | 56.5154 | 55.5872 | 55.5872 | 56.7965 | 58.4374 | -0.1012 | 62.5 | 1.3675 | amber | HOLD |
| 01:30 | 55.5872 | 56.1469 | 54.8810 | 55.2679 | 56.4908 | 58.1493 | -0.0997 | 63.1 | 1.3603 | amber | HOLD |
| 01:45 | 55.2679 | 55.6227 | 54.6241 | 54.9265 | 56.1779 | 57.8563 | -0.0996 | 63.8 | 1.3344 | amber | HOLD |
| 02:00 | 54.9265 | 56.6704 | 54.9136 | 56.4547 | 56.2333 | 57.7289 | 0.0191 | 62.9 | 1.3646 | amber | HOLD |
| 02:15 | 56.4547 | 56.8415 | 55.7251 | 56.0699 | 56.2006 | 57.5781 | 0.0838 | 61.8 | 1.3469 | amber | HOLD |
| 02:30 | 56.0699 | 56.0699 | 55.1079 | 55.2480 | 56.0101 | 57.3662 | 0.0831 | 61.0 | 1.3194 | amber | HOLD |
| 02:45 | 55.2480 | 56.2381 | 55.2480 | 56.2115 | 56.0504 | 57.2613 | 0.1553 | 60.1 | 1.2959 | amber | HOLD |
| 03:00 | 56.2115 | 56.4900 | 55.7180 | 56.4210 | 56.1245 | 57.1849 | 0.2209 | 58.9 | 1.2584 | amber | HOLD |
| 03:15 | 56.4210 | 57.0648 | 56.2294 | 57.0223 | 56.3040 | 57.1701 | 0.3034 | 56.9 | 1.2282 | amber | HOLD |
| 03:30 | 57.0223 | 57.1607 | 56.5390 | 56.6530 | 56.3738 | 57.1231 | 0.3296 | 55.0 | 1.1849 | amber | HOLD |
| 03:45 | 56.6530 | 56.9190 | 56.1789 | 56.2755 | 56.3542 | 57.0460 | 0.3178 | 53.4 | 1.1531 | amber | HOLD |
| 04:00 | 56.2755 | 57.1082 | 56.1337 | 56.8231 | 56.4479 | 57.0258 | 0.3411 | 51.7 | 1.1404 | amber | HOLD |
| 04:15 | 56.8231 | 57.1538 | 56.5781 | 57.1518 | 56.5887 | 57.0372 | 0.3705 | 50.0 | 1.1000 | amber | HOLD |
| 04:30 | 57.1518 | 57.3302 | 56.8499 | 57.0496 | 56.6809 | 57.0383 | 0.3738 | 48.2 | 1.0558 | amber | HOLD |
| 04:45 | 57.0496 | 57.1986 | 56.7149 | 56.8870 | 56.7221 | 57.0246 | 0.3558 | 46.6 | 1.0149 | amber | HOLD |
| 05:00 | 56.8870 | 57.6220 | 56.6572 | 57.2103 | 56.8198 | 57.0415 | 0.3557 | 44.5 | 1.0113 | amber | HOLD |
| 05:15 | 57.2103 | 57.8672 | 57.1671 | 57.6524 | 56.9863 | 57.0970 | 0.3736 | 42.1 | 0.9891 | amber | HOLD |
| 05:30 | 57.6524 | 57.6865 | 57.2334 | 57.3290 | 57.0548 | 57.1181 | 0.3520 | 39.9 | 0.9508 | amber | HOLD |
| 05:45 | 57.3290 | 57.4848 | 56.8142 | 56.8768 | 57.0192 | 57.0962 | 0.2979 | 38.4 | 0.9308 | amber | HOLD |
| 06:00 | 56.8768 | 57.6532 | 56.8151 | 57.4942 | 57.1142 | 57.1323 | 0.2938 | 36.7 | 0.9242 | amber | HOLD |
| 06:15 | 57.4942 | 58.0115 | 57.4282 | 57.6956 | 57.2305 | 57.1836 | 0.2940 | 34.5 | 0.8998 | green | HOLD |
| 06:30 | 57.6956 | 57.8389 | 57.2468 | 57.3863 | 57.2617 | 57.2020 | 0.2637 | 32.7 | 0.8779 | amber | HOLD |
| 06:45 | 57.3863 | 57.8067 | 57.2408 | 57.6141 | 57.3322 | 57.2395 | 0.2494 | 31.1 | 0.8556 | amber | HOLD |
| 07:00 | 57.6141 | 57.6543 | 57.3500 | 57.6449 | 57.3947 | 57.2763 | 0.2329 | 29.6 | 0.8162 | amber | HOLD |
| 07:15 | 57.6449 | 57.9345 | 57.3123 | 57.7493 | 57.4656 | 57.3193 | 0.2200 | 27.6 | 0.8023 | amber | HOLD |
| 07:30 | 57.7493 | 58.0543 | 57.5471 | 57.6700 | 57.5065 | 57.3512 | 0.1977 | 25.7 | 0.7813 | amber | HOLD |
| 07:45 | 57.6700 | 57.8249 | 57.3723 | 57.6217 | 57.5295 | 57.3758 | 0.1724 | 24.1 | 0.7578 | amber | HOLD |
| 08:00 | 57.6217 | 57.6225 | 56.9613 | 57.4179 | 57.5072 | 57.3796 | 0.1361 | 23.4 | 0.7509 | amber | HOLD |
| 08:15 | 57.4179 | 57.7390 | 57.3202 | 57.4507 | 57.4959 | 57.3861 | 0.1096 | 22.5 | 0.7272 | amber | HOLD |
| 08:30 | 57.4507 | 57.7629 | 57.2997 | 57.6462 | 57.5260 | 57.4097 | 0.1008 | 21.5 | 0.7083 | amber | HOLD |
| 08:45 | 57.6462 | 57.9401 | 57.5266 | 57.6593 | 57.5526 | 57.4324 | 0.0917 | 20.3 | 0.6872 | amber | HOLD |
| 09:00 | 57.6593 | 57.7423 | 57.0731 | 57.1882 | 57.4797 | 57.4102 | 0.0517 | 20.0 | 0.6860 | amber | HOLD |
| 09:15 | 57.1882 | 57.1904 | 56.4755 | 56.8289 | 57.3496 | 57.3574 | 0.0016 | 20.6 | 0.6880 | amber | HOLD |
| 09:30 | 56.8289 | 57.0147 | 56.6118 | 57.0147 | 57.2826 | 57.3262 | -0.0176 | 21.1 | 0.6677 | red | HOLD |
| 09:45 | 57.0147 | 57.1574 | 56.7999 | 56.7999 | 57.1861 | 57.2784 | -0.0419 | 21.3 | 0.6455 | red | HOLD |
| 10:00 | 56.7999 | 57.3131 | 56.5517 | 57.1716 | 57.1832 | 57.2687 | -0.0305 | 21.8 | 0.6538 | amber | SELL |
| 10:15 | 57.1716 | 57.3166 | 56.6937 | 56.6937 | 57.0853 | 57.2164 | -0.0516 | 22.3 | 0.6516 | red | HOLD |
| 10:30 | 56.6937 | 57.6307 | 55.2073 | 57.0878 | 57.0858 | 57.2047 | -0.0361 | 24.4 | 0.7781 | amber | HOLD |
| 10:45 | 57.0878 | 57.2798 | 55.9806 | 56.6301 | 56.9946 | 57.1525 | -0.0528 | 26.4 | 0.8154 | red | HOLD |
| 11:00 | 56.6301 | 56.8929 | 56.2588 | 56.8928 | 56.9743 | 57.1288 | -0.0427 | 28.2 | 0.8024 | amber | HOLD |
| 11:15 | 56.8928 | 56.9287 | 56.5335 | 56.9287 | 56.9651 | 57.1107 | -0.0307 | 29.8 | 0.7733 | amber | HOLD |
| 11:30 | 56.9287 | 57.2691 | 56.6043 | 56.6046 | 56.8930 | 57.0646 | -0.0411 | 30.3 | 0.7656 | red | HOLD |
| 11:45 | 56.6046 | 56.8891 | 55.9125 | 56.3099 | 56.7764 | 56.9960 | -0.0629 | 31.5 | 0.7806 | red | HOLD |
| 12:00 | 56.3099 | 56.3176 | 55.7384 | 55.7384 | 56.5688 | 56.8817 | -0.1083 | 32.8 | 0.7663 | red | HOLD |
| 12:15 | 55.7384 | 55.8811 | 54.9808 | 55.1232 | 56.2797 | 56.7218 | -0.1687 | 34.6 | 0.7758 | red | HOLD |
| 12:30 | 55.1232 | 55.5007 | 54.8391 | 55.4145 | 56.1067 | 56.6030 | -0.1770 | 36.3 | 0.7677 | red | HOLD |
| 12:45 | 55.4145 | 55.5541 | 53.6674 | 53.7991 | 55.6451 | 56.3481 | -0.2736 | 38.6 | 0.8476 | red | HOLD |
| 13:00 | 53.7991 | 54.1814 | 53.1237 | 54.0768 | 55.3315 | 56.1416 | -0.2990 | 41.0 | 0.8626 | red | HOLD |
| 13:15 | 54.0768 | 54.5272 | 53.5994 | 54.2111 | 55.1074 | 55.9661 | -0.2868 | 42.4 | 0.8673 | amber | SELL |
| 13:30 | 54.2111 | 54.5076 | 53.6946 | 54.5072 | 54.9874 | 55.8335 | -0.2409 | 43.7 | 0.8634 | amber | HOLD |
| 13:45 | 54.5072 | 55.3155 | 54.5072 | 55.1769 | 55.0253 | 55.7738 | -0.1517 | 43.2 | 0.8595 | amber | HOLD |
| 14:00 | 55.1769 | 56.2326 | 54.9667 | 55.9422 | 55.2087 | 55.7891 | -0.0337 | 41.2 | 0.8885 | amber | HOLD |
| 14:15 | 55.9422 | 56.6880 | 55.8001 | 56.3209 | 55.4311 | 55.8375 | 0.0716 | 38.7 | 0.8884 | amber | HOLD |
| 14:30 | 56.3209 | 56.4630 | 55.7008 | 55.7728 | 55.4994 | 55.8316 | 0.1041 | 36.6 | 0.8794 | amber | HOLD |
| 14:45 | 55.7728 | 55.7737 | 55.1450 | 55.2592 | 55.4514 | 55.7795 | 0.0912 | 35.2 | 0.8615 | amber | HOLD |
| 15:00 | 55.2592 | 55.4024 | 54.6982 | 54.6982 | 55.3008 | 55.6812 | 0.0474 | 34.3 | 0.8503 | amber | HOLD |
| 15:15 | 54.6982 | 55.5937 | 54.5584 | 55.3121 | 55.3030 | 55.6477 | 0.0613 | 33.3 | 0.8635 | amber | HOLD |
| 15:30 | 55.3121 | 55.5896 | 54.5225 | 54.7966 | 55.2017 | 55.5703 | 0.0384 | 32.3 | 0.8780 | amber | HOLD |
| 15:45 | 54.7966 | 54.9990 | 54.1177 | 54.1318 | 54.9877 | 55.4395 | -0.0159 | 31.9 | 0.8783 | red | HOLD |
| 16:00 | 54.1318 | 54.2834 | 53.7128 | 54.1382 | 54.8178 | 55.3212 | -0.0442 | 31.8 | 0.8563 | red | HOLD |
| 16:15 | 54.1382 | 54.5437 | 53.8475 | 54.2455 | 54.7034 | 55.2234 | -0.0481 | 31.4 | 0.8449 | red | HOLD |
| 16:30 | 54.2455 | 55.0979 | 53.9849 | 54.8781 | 54.7383 | 55.1920 | -0.0030 | 30.0 | 0.8640 | amber | SELL |
| 16:45 | 54.8781 | 55.8058 | 54.7269 | 55.6605 | 54.9228 | 55.2346 | 0.0800 | 28.0 | 0.8794 | amber | HOLD |
| 17:00 | 55.6605 | 55.8417 | 55.1358 | 55.4131 | 55.0208 | 55.2509 | 0.1167 | 26.1 | 0.8670 | amber | HOLD |
| 17:15 | 55.4131 | 57.1344 | 54.9688 | 57.0381 | 55.4243 | 55.4133 | 0.2415 | 25.9 | 0.9597 | green | HOLD |
| 17:30 | 57.0381 | 57.1770 | 56.3253 | 56.8704 | 55.7135 | 55.5458 | 0.3000 | 25.7 | 0.9520 | green | HOLD |
| 17:45 | 56.8704 | 57.5705 | 56.7765 | 56.9046 | 55.9517 | 55.6693 | 0.3262 | 25.9 | 0.9407 | green | HOLD |
| 18:00 | 56.9046 | 57.2491 | 56.7129 | 56.8197 | 56.1253 | 55.7739 | 0.3224 | 26.0 | 0.9118 | amber | BUY |
| 18:15 | 56.8197 | 56.9938 | 56.5381 | 56.7552 | 56.2513 | 55.8631 | 0.3006 | 25.8 | 0.8792 | amber | HOLD |
| 18:30 | 56.7552 | 56.8972 | 55.9164 | 56.2033 | 56.2417 | 55.8940 | 0.2368 | 24.6 | 0.8865 | amber | HOLD |
| 18:45 | 56.2033 | 56.3454 | 55.7244 | 56.0147 | 56.1963 | 55.9050 | 0.1727 | 23.1 | 0.8675 | amber | HOLD |
| 19:00 | 56.0147 | 56.2960 | 55.7003 | 55.8829 | 56.1336 | 55.9030 | 0.1149 | 21.8 | 0.8481 | amber | HOLD |
| 19:15 | 55.8829 | 56.0483 | 55.4148 | 55.6899 | 56.0449 | 55.8836 | 0.0601 | 20.4 | 0.8328 | amber | HOLD |
| 19:30 | 55.6899 | 56.0136 | 55.4001 | 55.5837 | 55.9527 | 55.8564 | 0.0153 | 19.1 | 0.8171 | amber | HOLD |
| 19:45 | 55.5837 | 56.1723 | 55.5136 | 56.1628 | 55.9947 | 55.8842 | 0.0229 | 17.8 | 0.8058 | green | HOLD |
| 20:00 | 56.1628 | 56.5322 | 56.1130 | 56.4390 | 56.0836 | 55.9347 | 0.0436 | 17.2 | 0.7782 | green | HOLD |
| 20:15 | 56.4390 | 56.7040 | 56.2960 | 56.6995 | 56.2067 | 56.0042 | 0.0702 | 17.0 | 0.7517 | green | HOLD |
| 20:30 | 56.6995 | 56.7079 | 56.1277 | 56.3934 | 56.2441 | 56.0396 | 0.0628 | 16.4 | 0.7395 | amber | HOLD |
| 20:45 | 56.3934 | 56.5735 | 56.0372 | 56.4379 | 56.2828 | 56.0758 | 0.0568 | 15.6 | 0.7250 | amber | HOLD |
| 21:00 | 56.4379 | 56.9226 | 56.2995 | 56.5469 | 56.3356 | 56.1186 | 0.0560 | 15.5 | 0.7177 | amber | HOLD |
| 21:15 | 56.5469 | 57.0935 | 56.5378 | 56.9555 | 56.4596 | 56.1947 | 0.0773 | 15.7 | 0.7061 | green | HOLD |
| 21:30 | 56.9555 | 57.3056 | 56.6449 | 57.1780 | 56.6033 | 56.2841 | 0.0995 | 16.2 | 0.7029 | green | HOLD |
| 21:45 | 57.1780 | 57.3551 | 57.0300 | 57.1475 | 56.7121 | 56.3626 | 0.1046 | 16.8 | 0.6759 | green | HOLD |
| 22:00 | 57.1475 | 57.5977 | 56.9732 | 57.2574 | 56.8212 | 56.4439 | 0.1075 | 17.6 | 0.6722 | green | HOLD |
| 22:15 | 57.2574 | 57.2621 | 56.7431 | 57.0029 | 56.8575 | 56.4947 | 0.0853 | 17.8 | 0.6613 | amber | HOLD |
| 22:30 | 57.0029 | 57.5049 | 56.3991 | 56.4592 | 56.7779 | 56.4915 | 0.0300 | 17.2 | 0.6930 | amber | HOLD |
| 22:45 | 56.4592 | 56.7431 | 56.0249 | 56.1654 | 56.6554 | 56.4619 | -0.0274 | 16.1 | 0.6948 | amber | HOLD |
| 23:00 | 56.1654 | 56.2845 | 55.8104 | 56.2359 | 56.5715 | 56.4413 | -0.0597 | 15.5 | 0.6791 | amber | HOLD |
| 23:15 | 56.2359 | 56.3782 | 55.6878 | 56.0067 | 56.4585 | 56.4018 | -0.0937 | 15.1 | 0.6799 | amber | HOLD |
| 23:30 | 56.0067 | 56.2011 | 55.8361 | 56.1527 | 56.3974 | 56.3792 | -0.1026 | 14.8 | 0.6574 | amber | HOLD |
| 23:45 | 56.1527 | 56.6142 | 56.0448 | 56.5395 | 56.4258 | 56.3937 | -0.0799 | 13.9 | 0.6511 | amber | HOLD |

## Lampiran C: Seberapa peka hasilnya

Setiap tabel di bawah menjalankan ulang backtest pada jendela candle yang sama dengan Lampiran A, dengan satu pengaturan diubah dan sisanya di nilai bawaan (biaya 0,2% per sisi, ambang ADX 20, stop 2 ATR, gate mati kecuali disebutkan). Angkanya adalah hasil bersih aturan selama jendela. Sumbernya `data/ledger.json`, field `sensitivity`.

### Biaya per sisi

Hasil bersih aturan tanpa gate, lalu hasil dengan gate beserta jumlah trade yang diambil gate. Gate butuh gerak masa lalu yang lebih besar dari dua kali biaya, jadi biaya lebih tinggi membuatnya lebih sering tidak ikut.

| Token | bersih 0.1% | bersih 0.2% | bersih 0.3% | bersih 0.5% | dengan gate 0.1% (diambil) | dengan gate 0.2% (diambil) | dengan gate 0.3% (diambil) | dengan gate 0.5% (diambil) |
|---|---|---|---|---|---|---|---|---|
| SOL | -13.3% | -17.4% | -21.2% | -28.5% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| JUP | -4.4% | -9.5% | -14.2% | -23.1% | -2.1% (1) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| BONK | -12.4% | -16.5% | -20.4% | -27.7% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| WIF | -0.2% | -3.9% | -7.5% | -14.3% | -8.8% (8) | -7.7% (5) | -6.9% (4) | -3.0% (1) |
| JTO | -36.8% | -40.9% | -44.7% | -51.5% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| RAY | -7.6% | -12.8% | -17.8% | -26.8% | -5.0% (3) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| PYTH | -8.6% | -12.9% | -16.9% | -24.6% | -8.5% (9) | -5.4% (5) | -2.0% (3) | -1.8% (2) |
| ORCA | -23.6% | -28.0% | -32.0% | -39.5% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| POPCAT | -14.2% | -19.2% | -23.9% | -32.6% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |
| RENDER | -21.1% | -24.9% | -28.6% | -35.4% | +0.0% (0) | +0.0% (0) | +0.0% (0) | +0.0% (0) |

### Ambang pasar datar (ADX)

Ambang lebih tinggi menganggap lebih banyak waktu pasar sebagai datar, jadi aturan lebih jarang trade. Nilai bawaannya 20.

| Token | ADX 15: trade | ADX 20: trade | ADX 25: trade | ADX 30: trade | ADX 15: bersih | ADX 20: bersih | ADX 25: bersih | ADX 30: bersih |
|---|---|---|---|---|---|---|---|---|
| SOL | 38 | 24 | 17 | 10 | -30.7% | -17.4% | -16.6% | -9.1% |
| JUP | 40 | 27 | 16 | 10 | -16.5% | -9.5% | -12.0% | -14.2% |
| BONK | 42 | 24 | 14 | 9 | -30.1% | -16.5% | -11.4% | -8.1% |
| WIF | 39 | 19 | 13 | 7 | -20.3% | -3.9% | +0.9% | -3.8% |
| JTO | 43 | 33 | 20 | 9 | -41.6% | -40.9% | -25.8% | -13.7% |
| RAY | 38 | 29 | 19 | 10 | -18.2% | -12.8% | -2.7% | -6.9% |
| PYTH | 34 | 24 | 15 | 10 | -7.9% | -12.9% | -8.4% | -13.0% |
| ORCA | 41 | 29 | 16 | 9 | -37.4% | -28.0% | -11.2% | -14.1% |
| POPCAT | 40 | 30 | 24 | 15 | -22.5% | -19.2% | -25.3% | -18.2% |
| RENDER | 40 | 25 | 15 | 9 | -28.9% | -24.9% | -16.6% | -14.1% |

### Jarak stop

Stop diletakkan sejauh sekian ATR di bawah harga masuk. 99 ATR praktis berarti tanpa stop. Angka dalam kurung adalah jumlah trade yang ditutup oleh stop.

| Token | 1 ATR | 1.5 ATR | 2 ATR | 3 ATR | tanpa stop |
|---|---|---|---|---|---|
| SOL | -20.5% (24) | -21.8% (18) | -17.4% (12) | -12.3% (4) | -6.8% (0) |
| JUP | -20.7% (34) | -16.9% (23) | -9.5% (19) | -12.2% (13) | -11.2% (0) |
| BONK | -24.3% (29) | -24.0% (25) | -16.5% (17) | -19.0% (11) | -22.6% (0) |
| WIF | -13.6% (26) | -9.3% (17) | -3.9% (11) | -8.8% (9) | -19.6% (0) |
| JTO | -31.6% (32) | -35.0% (27) | -40.9% (25) | -44.9% (20) | -43.5% (0) |
| RAY | -23.0% (35) | -28.0% (30) | -12.8% (18) | -17.5% (13) | -25.6% (0) |
| PYTH | -9.2% (21) | -18.3% (20) | -12.9% (15) | -15.4% (10) | -12.4% (0) |
| ORCA | -26.4% (31) | -24.2% (25) | -28.0% (20) | -28.9% (10) | -29.0% (0) |
| POPCAT | -29.4% (37) | -20.7% (22) | -19.2% (15) | -20.4% (9) | -22.6% (0) |
| RENDER | -26.7% (27) | -21.9% (18) | -24.9% (14) | -22.4% (8) | -27.6% (0) |

### Tiga strategi

Tiga strategi di pembuat bot pada jendela yang sama, dengan dan tanpa gate. Setiap sel berisi hasil bersih, lalu jumlah trade dalam kurung. Pada uji dengan gate, shadow trade membuat gate tetap belajar dari trade yang dilewatinya.

| Token | Tiga candle | Tiga candle, gate | Tren | Tren, gate | DCA | DCA, gate |
|---|---|---|---|---|---|---|
| SOL | -17.4% (24) | +0.0% (0) | -7.3% (29) | +0.0% (0) | -45.6% (20) | +0.0% (0) |
| JUP | -10.3% (27) | +0.0% (0) | -23.0% (40) | +0.0% (0) | -58.9% (22) | +0.0% (0) |
| BONK | -16.5% (24) | +0.0% (0) | -34.4% (35) | +0.0% (0) | -52.3% (22) | +0.0% (0) |
| WIF | -4.4% (19) | -8.1% (5) | -13.9% (27) | -14.0% (10) | -40.2% (15) | +0.0% (0) |
| JTO | -40.9% (33) | +0.0% (0) | -45.9% (44) | +0.0% (0) | -58.4% (33) | +0.0% (0) |
| RAY | -12.8% (29) | +0.0% (0) | -29.4% (39) | -1.4% (1) | -56.0% (21) | +0.0% (0) |
| PYTH | -12.9% (24) | -5.4% (5) | -33.2% (33) | -1.4% (1) | -54.4% (24) | +0.0% (0) |
| ORCA | -28.0% (29) | +0.0% (0) | -30.2% (37) | +0.0% (0) | -40.0% (19) | +0.0% (0) |
| POPCAT | -19.2% (30) | +0.0% (0) | -26.1% (43) | +0.0% (0) | -46.1% (20) | +0.0% (0) |
| RENDER | -24.9% (25) | +0.0% (0) | -33.2% (34) | +0.0% (0) | -51.2% (22) | +0.0% (0) |

## Lampiran D: Negara dan bahasa awalnya

Inilah 180 negara di `lib/geo.ts`, beserta bahasa yang bisa dipakai situs sebagai bahasa awal bagi pengunjung dari negara itu, urut dari yang paling umum. Bahasa pertama dipakai, kecuali browser pengunjung meminta bahasa lain yang ada di daftar yang sama. Negara yang tidak terdaftar memakai bahasa browser, lalu bahasa Inggris.

| Kode | Negara | Bahasa, berurutan |
|---|---|---|
| AF | Afganistan | Pashto (`ps`), Persia (`fa`) |
| ZA | Afrika Selatan | Inggris (`en`), Afrikaans (`af`), Zulu (`zu`), Xhosa (`xh`) |
| AL | Albania | Albania (`sq`) |
| DZ | Aljazair | Arab (`ar`), Prancis (`fr`) |
| US | Amerika Serikat | Inggris (`en`), Spanyol (`es`) |
| AD | Andorra | Katalan (`ca`) |
| AO | Angola | Portugis (`pt`) |
| SA | Arab Saudi | Arab (`ar`) |
| AR | Argentina | Spanyol (`es`) |
| AM | Armenia | Armenia (`hy`) |
| AU | Australia | Inggris (`en`) |
| AT | Austria | Jerman (`de`) |
| AZ | Azerbaijan | Azerbaijani (`az`) |
| BH | Bahrain | Arab (`ar`) |
| BD | Bangladesh | Bengali (`bn`) |
| NL | Belanda | Belanda (`nl`) |
| BY | Belarus | Belarusia (`be`), Rusia (`ru`) |
| BE | Belgia | Belanda (`nl`), Prancis (`fr`), Jerman (`de`) |
| BZ | Belize | Inggris (`en`), Spanyol (`es`) |
| BJ | Benin | Prancis (`fr`) |
| BT | Bhutan | Dzongkha (`dz`), Inggris (`en`) |
| BO | Bolivia | Spanyol (`es`), Quechua (`qu`), Aymara (`ay`) |
| BA | Bosnia dan Herzegovina | Bosnia (`bs`) |
| BW | Botswana | Inggris (`en`), Tswana (`tn`) |
| BR | Brasil | Portugis (`pt`) |
| BN | Brunei | Melayu (`ms`) |
| BG | Bulgaria | Bulgaria (`bg`) |
| BF | Burkina Faso | Prancis (`fr`) |
| BI | Burundi | Rundi (`rn`), Prancis (`fr`) |
| CZ | Ceko | Ceko (`cs`) |
| TD | Chad | Prancis (`fr`), Arab (`ar`) |
| CL | Cile | Spanyol (`es`) |
| CI | Côte d’Ivoire | Prancis (`fr`) |
| DK | Denmark | Dansk (`da`) |
| EC | Ekuador | Spanyol (`es`), Quechua (`qu`) |
| SV | El Salvador | Spanyol (`es`) |
| ER | Eritrea | Tigrinya (`ti`), Arab (`ar`) |
| EE | Estonia | Estonia (`et`) |
| SZ | eSwatini | Inggris (`en`) |
| ET | Etiopia | Amharik (`am`), Oromo (`om`), Tigrinya (`ti`) |
| FJ | Fiji | Inggris (`en`), Fiji (`fj`) |
| PH | Filipina | Inggris (`en`), Filipino (`tl`), Cebuano (`ceb`) |
| FI | Finlandia | Suomi (`fi`), Swedia (`sv`) |
| GA | Gabon | Prancis (`fr`) |
| GM | Gambia | Inggris (`en`) |
| GE | Georgia | Georgia (`ka`) |
| GH | Ghana | Inggris (`en`), Akan (`ak`), Ewe (`ee`) |
| GL | Greenland | Kalaallisut (`kl`) |
| GT | Guatemala | Spanyol (`es`) |
| GN | Guinea | Prancis (`fr`) |
| GQ | Guinea Ekuatorial | Spanyol (`es`) |
| GW | Guinea-Bissau | Portugis (`pt`) |
| HT | Haiti | Kreol Haiti (`ht`), Prancis (`fr`) |
| HN | Honduras | Spanyol (`es`) |
| HK | Hong Kong DAK Tiongkok | Tionghoa (Taiwan) (`zh-TW`), Inggris (`en`) |
| HU | Hungaria | Hungaria (`hu`) |
| IN | India | Hindi (`hi`), Inggris (`en`), Bengali (`bn`), Telugu (`te`), Marathi (`mr`), Tamil (`ta`), Urdu (`ur`), Gujarat (`gu`), Kannada (`kn`), Malayalam (`ml`), Oriya (`or`), Punjabi (`pa`), Assam (`as`) |
| ID | Indonesia | Indonesia (`id`), Jawa (`jw`), Sunda (`su`) |
| GB | Inggris Raya | Inggris (`en`), Welsh (`cy`), Gaelik Skotlandia (`gd`) |
| IQ | Irak | Arab (`ar`), Kurdi Sorani (`ckb`) |
| IR | Iran | Persia (`fa`) |
| IE | Irlandia | Inggris (`en`), Irlandia (`ga`) |
| IS | Islandia | Islandia (`is`) |
| IL | Israel | Ibrani (`iw`), Arab (`ar`) |
| IT | Italia | Italia (`it`) |
| JM | Jamaika | Inggris (`en`) |
| JP | Jepang | Jepang (`ja`) |
| DE | Jerman | Jerman (`de`) |
| DJ | Jibuti | Prancis (`fr`), Arab (`ar`), Somalia (`so`) |
| KH | Kamboja | Khmer (`km`) |
| CM | Kamerun | Prancis (`fr`), Inggris (`en`) |
| CA | Kanada | Inggris (`en`), Prancis (Kanada) (`fr-CA`) |
| KZ | Kazakhstan | Kazakh (`kk`), Rusia (`ru`) |
| KE | Kenya | Inggris (`en`), Swahili (`sw`) |
| FO | Kepulauan Faroe | Faroe (`fo`) |
| KG | Kirgizstan | Kirgiz (`ky`), Rusia (`ru`) |
| CO | Kolombia | Spanyol (`es`) |
| CG | Kongo - Brazzaville | Prancis (`fr`), Lingala (`ln`) |
| CD | Kongo - Kinshasa | Prancis (`fr`), Lingala (`ln`) |
| KR | Korea Selatan | Korea (`ko`) |
| KP | Korea Utara | Korea (`ko`) |
| CR | Kosta Rika | Spanyol (`es`) |
| HR | Kroasia | Kroasia (`hr`) |
| CU | Kuba | Spanyol (`es`) |
| KW | Kuwait | Arab (`ar`) |
| LA | Laos | Lao (`lo`) |
| LV | Latvia | Latvia (`lv`) |
| LB | Lebanon | Arab (`ar`), Prancis (`fr`) |
| LS | Lesotho | Sotho Selatan (`st`), Inggris (`en`) |
| LR | Liberia | Inggris (`en`) |
| LY | Libya | Arab (`ar`) |
| LI | Liechtenstein | Jerman (`de`) |
| LT | Lituania | Lituania (`lt`) |
| LU | Luksemburg | Luksemburg (`lb`), Prancis (`fr`), Jerman (`de`) |
| MG | Madagaskar | Malagasi (`mg`), Prancis (`fr`) |
| MO | Makau DAK Tiongkok | Tionghoa (Taiwan) (`zh-TW`), Portugis (`pt`) |
| MK | Makedonia Utara | Makedonia (`mk`) |
| MV | Maladewa | Divehi (`dv`) |
| MW | Malawi | Inggris (`en`), Nyanja (`ny`) |
| MY | Malaysia | Melayu (`ms`), Inggris (`en`) |
| ML | Mali | Prancis (`fr`), Bambara (`bm`) |
| MT | Malta | Malta (`mt`), Inggris (`en`) |
| MA | Maroko | Arab (`ar`), Prancis (`fr`) |
| MR | Mauritania | Arab (`ar`) |
| MU | Mauritius | Morisien (`mfe`), Inggris (`en`), Prancis (`fr`) |
| MX | Meksiko | Spanyol (`es`) |
| EG | Mesir | Arab (`ar`) |
| MD | Moldova | Rumania (`ro`) |
| MC | Monako | Prancis (`fr`) |
| MN | Mongolia | Mongolia (`mn`) |
| ME | Montenegro | Serbia (`sr`) |
| MZ | Mozambik | Portugis (`pt`) |
| MM | Myanmar (Burma) | Burma (`my`) |
| NA | Namibia | Inggris (`en`), Afrikaans (`af`) |
| NP | Nepal | Nepali (`ne`) |
| NE | Niger | Prancis (`fr`), Hausa (`ha`) |
| NG | Nigeria | Inggris (`en`), Hausa (`ha`), Yoruba (`yo`), Igbo (`ig`) |
| NI | Nikaragua | Spanyol (`es`) |
| NO | Norwegia | Norwegia (`no`) |
| OM | Oman | Arab (`ar`) |
| PK | Pakistan | Urdu (`ur`), Inggris (`en`), Punjabi (`pa`) |
| PA | Panama | Spanyol (`es`) |
| PG | Papua Nugini | Inggris (`en`), Tok Pisin (`tpi`) |
| PY | Paraguay | Spanyol (`es`), Guarani (`gn`) |
| PE | Peru | Spanyol (`es`), Quechua (`qu`) |
| PL | Polandia | Polski (`pl`) |
| PT | Portugal | Portugis (`pt`) |
| FR | Prancis | Prancis (`fr`) |
| PR | Puerto Riko | Spanyol (`es`), Inggris (`en`) |
| QA | Qatar | Arab (`ar`) |
| CF | Republik Afrika Tengah | Prancis (`fr`), Sango (`sg`) |
| DO | Republik Dominika | Spanyol (`es`) |
| RO | Rumania | Rumania (`ro`) |
| RU | Rusia | Rusia (`ru`) |
| RW | Rwanda | Kinyarwanda (`rw`), Inggris (`en`), Prancis (`fr`) |
| WS | Samoa | Samoa (`sm`), Inggris (`en`) |
| NZ | Selandia Baru | Inggris (`en`), Maori (`mi`) |
| SN | Senegal | Prancis (`fr`), Wolof (`wo`) |
| RS | Serbia | Serbia (`sr`) |
| SL | Sierra Leone | Inggris (`en`), Krio (`kri`) |
| SG | Singapura | Inggris (`en`), Tionghoa (Tiongkok) (`zh-CN`), Melayu (`ms`), Tamil (`ta`) |
| CY | Siprus | Yunani (`el`), Turki (`tr`) |
| SK | Slovakia | Slovak (`sk`) |
| SI | Slovenia | Slovenia (`sl`) |
| SO | Somalia | Somalia (`so`), Arab (`ar`) |
| ES | Spanyol | Spanyol (`es`), Katalan (`ca`), Basque (`eu`), Galisia (`gl`) |
| LK | Sri Lanka | Sinhala (`si`), Tamil (`ta`) |
| SD | Sudan | Arab (`ar`), Inggris (`en`) |
| SS | Sudan Selatan | Inggris (`en`) |
| SY | Suriah | Arab (`ar`) |
| SR | Suriname | Belanda (`nl`) |
| SE | Swedia | Swedia (`sv`) |
| CH | Swiss | Jerman (`de`), Prancis (`fr`), Italia (`it`) |
| TW | Taiwan | Tionghoa (Taiwan) (`zh-TW`) |
| TJ | Tajikistan | Tajik (`tg`), Rusia (`ru`) |
| CV | Tanjung Verde | Portugis (`pt`) |
| TZ | Tanzania | Swahili (`sw`), Inggris (`en`) |
| TH | Thailand | Thai (`th`) |
| TL | Timor Leste | Tetun (`tet`), Portugis (`pt`) |
| CN | Tiongkok | Tionghoa (Tiongkok) (`zh-CN`) |
| TG | Togo | Prancis (`fr`), Ewe (`ee`) |
| TO | Tonga | Tonga (`to`), Inggris (`en`) |
| TT | Trinidad dan Tobago | Inggris (`en`) |
| TN | Tunisia | Arab (`ar`), Prancis (`fr`) |
| TR | Turki | Turki (`tr`) |
| TM | Turkmenistan | Turkmen (`tk`) |
| UG | Uganda | Inggris (`en`), Swahili (`sw`), Ganda (`lg`) |
| UA | Ukraina | Ukraina (`uk`) |
| AE | Uni Emirat Arab | Arab (`ar`) |
| UY | Uruguay | Spanyol (`es`) |
| UZ | Uzbekistan | Uzbek (`uz`) |
| VA | Vatikan | Italia (`it`) |
| VE | Venezuela | Spanyol (`es`) |
| VN | Vietnam | Vietnam (`vi`) |
| PS | Wilayah Palestina | Arab (`ar`) |
| YE | Yaman | Arab (`ar`) |
| JO | Yordania | Arab (`ar`) |
| GR | Yunani | Yunani (`el`) |
| ZM | Zambia | Inggris (`en`) |
| ZW | Zimbabwe | Inggris (`en`), Shona (`sn`) |

## Lampiran E: 241 bahasa

Semua bahasa di menu beserta kode Google Translate-nya. Kolom terakhir berisi negara tempat bahasa itu menjadi pilihan pertama, jadi pengunjung dari sana langsung memakai bahasa itu.

| # | Bahasa | Kode | Pilihan pertama di |
|---|---|---|---|
| 1 | Inggris | `en` | Afrika Selatan, Amerika Serikat, Australia, Belize, Botswana, eSwatini, Fiji, Filipina, Gambia, Ghana, Inggris Raya, Irlandia, Jamaika, Kanada, Kenya, Liberia, Malawi, Namibia, Nigeria, Papua Nugini, Selandia Baru, Sierra Leone, Singapura, Sudan Selatan, Trinidad dan Tobago, Uganda, Zambia, Zimbabwe |
| 2 | Afrikaans | `af` |  |
| 3 | Albania | `sq` | Albania |
| 4 | Amharik | `am` | Etiopia |
| 5 | Arab | `ar` | Aljazair, Arab Saudi, Bahrain, Irak, Kuwait, Lebanon, Libya, Maroko, Mauritania, Mesir, Oman, Qatar, Sudan, Suriah, Tunisia, Uni Emirat Arab, Wilayah Palestina, Yaman, Yordania |
| 6 | Armenia | `hy` | Armenia |
| 7 | Assam | `as` |  |
| 8 | Aymara | `ay` |  |
| 9 | Azerbaijani | `az` | Azerbaijan |
| 10 | Bambara | `bm` |  |
| 11 | Basque | `eu` |  |
| 12 | Belarusia | `be` | Belarus |
| 13 | Bengali | `bn` | Bangladesh |
| 14 | Bhojpuri | `bho` |  |
| 15 | Bosnia | `bs` | Bosnia dan Herzegovina |
| 16 | Bulgaria | `bg` | Bulgaria |
| 17 | Katalan | `ca` | Andorra |
| 18 | Cebuano | `ceb` |  |
| 19 | Nyanja | `ny` |  |
| 20 | Tionghoa (Tiongkok) | `zh-CN` | Tiongkok |
| 21 | Tionghoa (Taiwan) | `zh-TW` | Hong Kong DAK Tiongkok, Makau DAK Tiongkok, Taiwan |
| 22 | Korsika | `co` |  |
| 23 | Kroasia | `hr` | Kroasia |
| 24 | Ceko | `cs` | Ceko |
| 25 | Dansk | `da` | Denmark |
| 26 | Divehi | `dv` | Maladewa |
| 27 | Dogri | `doi` |  |
| 28 | Belanda | `nl` | Belanda, Belgia, Suriname |
| 29 | Esperanto | `eo` |  |
| 30 | Estonia | `et` | Estonia |
| 31 | Ewe | `ee` |  |
| 32 | Filipino | `tl` |  |
| 33 | Suomi | `fi` | Finlandia |
| 34 | Prancis | `fr` | Benin, Burkina Faso, Chad, Côte d’Ivoire, Gabon, Guinea, Jibuti, Kamerun, Kongo - Brazzaville, Kongo - Kinshasa, Mali, Monako, Niger, Prancis, Republik Afrika Tengah, Senegal, Togo |
| 35 | Frisia Barat | `fy` |  |
| 36 | Galisia | `gl` |  |
| 37 | Georgia | `ka` | Georgia |
| 38 | Jerman | `de` | Austria, Jerman, Liechtenstein, Swiss |
| 39 | Yunani | `el` | Siprus, Yunani |
| 40 | Guarani | `gn` |  |
| 41 | Gujarat | `gu` |  |
| 42 | Kreol Haiti | `ht` | Haiti |
| 43 | Hausa | `ha` |  |
| 44 | Hawaii | `haw` |  |
| 45 | Ibrani | `iw` | Israel |
| 46 | Hindi | `hi` | India |
| 47 | Hmong | `hmn` |  |
| 48 | Hungaria | `hu` | Hungaria |
| 49 | Islandia | `is` | Islandia |
| 50 | Igbo | `ig` |  |
| 51 | Iloko | `ilo` |  |
| 52 | Indonesia | `id` | Indonesia |
| 53 | Irlandia | `ga` |  |
| 54 | Italia | `it` | Italia, Vatikan |
| 55 | Jepang | `ja` | Jepang |
| 56 | Jawa | `jw` |  |
| 57 | Kannada | `kn` |  |
| 58 | Kazakh | `kk` | Kazakhstan |
| 59 | Khmer | `km` | Kamboja |
| 60 | Kinyarwanda | `rw` | Rwanda |
| 61 | Konkani | `gom` |  |
| 62 | Korea | `ko` | Korea Selatan, Korea Utara |
| 63 | Krio | `kri` |  |
| 64 | Kurdi | `ku` |  |
| 65 | Kurdi Sorani | `ckb` |  |
| 66 | Kirgiz | `ky` | Kirgizstan |
| 67 | Lao | `lo` | Laos |
| 68 | Latin | `la` |  |
| 69 | Latvia | `lv` | Latvia |
| 70 | Lingala | `ln` |  |
| 71 | Lituania | `lt` | Lituania |
| 72 | Ganda | `lg` |  |
| 73 | Luksemburg | `lb` | Luksemburg |
| 74 | Makedonia | `mk` | Makedonia Utara |
| 75 | Maithili | `mai` |  |
| 76 | Malagasi | `mg` | Madagaskar |
| 77 | Melayu | `ms` | Brunei, Malaysia |
| 78 | Malayalam | `ml` |  |
| 79 | Malta | `mt` | Malta |
| 80 | Maori | `mi` |  |
| 81 | Marathi | `mr` |  |
| 82 | Manipuri (Meitei Mayek) | `mni-Mtei` |  |
| 83 | Mizo | `lus` |  |
| 84 | Mongolia | `mn` | Mongolia |
| 85 | Burma | `my` | Myanmar (Burma) |
| 86 | Nepali | `ne` | Nepal |
| 87 | Norwegia | `no` | Norwegia |
| 88 | Oriya | `or` |  |
| 89 | Oromo | `om` |  |
| 90 | Pashto | `ps` | Afganistan |
| 91 | Persia | `fa` | Iran |
| 92 | Polski | `pl` | Polandia |
| 93 | Portugis | `pt` | Angola, Brasil, Guinea-Bissau, Mozambik, Portugal, Tanjung Verde |
| 94 | Punjabi | `pa` |  |
| 95 | Quechua | `qu` |  |
| 96 | Rumania | `ro` | Moldova, Rumania |
| 97 | Rusia | `ru` | Rusia |
| 98 | Samoa | `sm` | Samoa |
| 99 | Sanskerta | `sa` |  |
| 100 | Gaelik Skotlandia | `gd` |  |
| 101 | Sotho Utara | `nso` |  |
| 102 | Serbia | `sr` | Montenegro, Serbia |
| 103 | Sotho Selatan | `st` | Lesotho |
| 104 | Shona | `sn` |  |
| 105 | Sindhi | `sd` |  |
| 106 | Sinhala | `si` | Sri Lanka |
| 107 | Slovak | `sk` | Slovakia |
| 108 | Slovenia | `sl` | Slovenia |
| 109 | Somalia | `so` | Somalia |
| 110 | Spanyol | `es` | Argentina, Bolivia, Cile, Ekuador, El Salvador, Guatemala, Guinea Ekuatorial, Honduras, Kolombia, Kosta Rika, Kuba, Meksiko, Nikaragua, Panama, Paraguay, Peru, Puerto Riko, Republik Dominika, Spanyol, Uruguay, Venezuela |
| 111 | Sunda | `su` |  |
| 112 | Swahili | `sw` | Tanzania |
| 113 | Swedia | `sv` | Swedia |
| 114 | Tajik | `tg` | Tajikistan |
| 115 | Tamil | `ta` |  |
| 116 | Tatar | `tt` |  |
| 117 | Telugu | `te` |  |
| 118 | Thai | `th` | Thailand |
| 119 | Tigrinya | `ti` | Eritrea |
| 120 | Tsonga | `ts` |  |
| 121 | Turki | `tr` | Turki |
| 122 | Turkmen | `tk` | Turkmenistan |
| 123 | Akan | `ak` |  |
| 124 | Ukraina | `uk` | Ukraina |
| 125 | Urdu | `ur` | Pakistan |
| 126 | Uyghur | `ug` |  |
| 127 | Uzbek | `uz` | Uzbekistan |
| 128 | Vietnam | `vi` | Vietnam |
| 129 | Welsh | `cy` |  |
| 130 | Xhosa | `xh` |  |
| 131 | Yiddish | `yi` |  |
| 132 | Yoruba | `yo` |  |
| 133 | Zulu | `zu` |  |
| 134 | Abkhaz | `ab` |  |
| 135 | Aceh | `ace` |  |
| 136 | Acoli | `ach` |  |
| 137 | Afar | `aa` |  |
| 138 | Alur | `alz` |  |
| 139 | Avar | `av` |  |
| 140 | Awadhi | `awa` |  |
| 141 | Bali | `ban` |  |
| 142 | Baluchi | `bal` |  |
| 143 | Baoule | `bci` |  |
| 144 | Bashkir | `ba` |  |
| 145 | Batak Karo | `btx` |  |
| 146 | Batak Simalungun | `bts` |  |
| 147 | Batak Toba | `bbc` |  |
| 148 | Bemba | `bem` |  |
| 149 | Betawi | `bew` |  |
| 150 | Bikol | `bik` |  |
| 151 | Breton | `br` |  |
| 152 | Buriat | `bua` |  |
| 153 | Kanton | `yue` |  |
| 154 | Chamorro | `ch` |  |
| 155 | Chechen | `ce` |  |
| 156 | Chuuke | `chk` |  |
| 157 | Chuvash | `cv` |  |
| 158 | Tatar Krimea | `crh` |  |
| 159 | Persia Dari | `fa-AF` |  |
| 160 | Dinka | `din` |  |
| 161 | Dyula | `dyu` |  |
| 162 | Dzongkha | `dz` | Bhutan |
| 163 | Faroe | `fo` | Kepulauan Faroe |
| 164 | Fiji | `fj` |  |
| 165 | Fon | `fon` |  |
| 166 | Prancis (Kanada) | `fr-CA` |  |
| 167 | Friuli | `fur` |  |
| 168 | Fula | `ff` |  |
| 169 | Ga | `gaa` |  |
| 170 | Hakha Chin | `cnh` |  |
| 171 | Hiligaynon | `hil` |  |
| 172 | Hunsrik | `hrx` |  |
| 173 | Iban | `iba` |  |
| 174 | Inuktitut | `iu` |  |
| 175 | Jamaican Patois | `jam` |  |
| 176 | Kachin | `kac` |  |
| 177 | Kalaallisut | `kl` | Greenland |
| 178 | Kanuri | `kr` |  |
| 179 | Pampanga | `pam` |  |
| 180 | Khasi | `kha` |  |
| 181 | Kiga | `cgg` |  |
| 182 | Kongo | `kg` |  |
| 183 | Kituba | `ktu` |  |
| 184 | Kokborok | `trp` |  |
| 185 | Komi | `kv` |  |
| 186 | Latgalian | `ltg` |  |
| 187 | Liguria | `lij` |  |
| 188 | Limburgia | `li` |  |
| 189 | Lombard | `lmo` |  |
| 190 | Luo | `luo` |  |
| 191 | Madura | `mad` |  |
| 192 | Makasar | `mak` |  |
| 193 | Melayu (Arab) | `ms-Arab` |  |
| 194 | Mam | `mam` |  |
| 195 | Manx | `gv` |  |
| 196 | Marshall | `mh` |  |
| 197 | Marwari | `mwr` |  |
| 198 | Morisien | `mfe` | Mauritius |
| 199 | Mari | `chm` |  |
| 200 | Minangkabau | `min` |  |
| 201 | Nahuatl (Eastern Huasteca) | `nhe` |  |
| 202 | Ndc (Zimbabwe) | `ndc-ZW` |  |
| 203 | Ndebele Selatan | `nr` |  |
| 204 | Newari | `new` |  |
| 205 | N’Ko | `nqo` |  |
| 206 | Nuer | `nus` |  |
| 207 | Ositania | `oc` |  |
| 208 | Ossetia | `os` |  |
| 209 | Pangasina | `pag` |  |
| 210 | Papiamento | `pap` |  |
| 211 | Punjabi (Arab) | `pa-Arab` |  |
| 212 | Q'eqchi' | `kek` |  |
| 213 | Romani | `rom` |  |
| 214 | Rundi | `rn` | Burundi |
| 215 | Sami Utara | `se` |  |
| 216 | Sango | `sg` |  |
| 217 | Santali | `sat` |  |
| 218 | Seselwa Kreol Prancis | `crs` |  |
| 219 | Shan | `shn` |  |
| 220 | Sisilia | `scn` |  |
| 221 | Silesia | `szl` |  |
| 222 | Tibet | `bo` |  |
| 223 | Tiv | `tiv` |  |
| 224 | Tok Pisin | `tpi` |  |
| 225 | Tonga | `to` | Tonga |
| 226 | Tswana | `tn` |  |
| 227 | Tulu | `tcy` |  |
| 228 | Tumbuka | `tum` |  |
| 229 | Tuvinia | `tyv` |  |
| 230 | Udmurt | `udm` |  |
| 231 | Venda | `ve` |  |
| 232 | Venesia | `vec` |  |
| 233 | Warai | `war` |  |
| 234 | Wolof | `wo` |  |
| 235 | Sakha | `sah` |  |
| 236 | Yucatec Maya | `yua` |  |
| 237 | Zapotek | `zap` |  |
| 238 | Tamazight | `ber` |  |
| 239 | Tamazight Maroko Standar | `zgh` |  |
| 240 | Tahiti | `ty` |  |
| 241 | Tetun | `tet` | Timor Leste |
