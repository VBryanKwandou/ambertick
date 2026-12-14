# Ambertick

**Most trade signals deserve a skip.**

Ambertick is a 15-minute signal bot for Solana tokens that turns a buy signal into a **SKIP** whenever the historical average move before costs is smaller than the live round-trip swap cost measured from Jupiter. It reads closed 15-minute on-chain DEX candles from the CoinGecko Pro API, never holds mainnet keys or funds, builds unsigned simulated swaps for user wallet approval, and optionally seals signal receipts on Solana devnet via the SPL Memo program.

Read the complete 6,500-line bilingual reference, API schema, formula walkthrough, and token-by-token 31-day study in [docs/README-full.md](docs/README-full.md).

| Item | Link / Value |
|---|---|
| Live app | https://ambertick.vercel.app |
| Dashboard | https://ambertick.vercel.app/app |
| Autonomous paper run | https://ambertick.vercel.app/app/paper |
| Demo video (2:27) | https://x.com/nayrbryanGaming/status/2132007381366345894 · [MP4](https://ambertick.vercel.app/demo.mp4) |
| Public GitHub repo | https://github.com/bryankwandou/ambertick |
| Published backtest API | https://ambertick.vercel.app/api/backtest |
| Devnet receipt signer | `FFpKfsdGUBBMeHoxBAuAupNeCfqYVxcBdy7JB4MsaAa3` |

## Screenshots

| Website overview | Live signals & cost check |
|---|---|
| ![Ambertick landing page](docs/img/landing-dark.png) | ![Live signals dashboard](docs/img/app-signals-dark.png) |
| **Backtest comparison** | **Devnet receipts** |
| ![Strategy backtest with vs without cost check](docs/img/app-backtest-dark.png) | ![Devnet memo receipts](docs/img/app-receipts-dark.png) |

## How CoinGecko API is used

CoinGecko Pro API (`https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key` kept strictly on the server) is the sole source of pools and price candles:

| Endpoint | Purpose | Code |
|---|---|---|
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Select the primary Solana pool where the token is the base asset (cached 6h) | `topPool()` in `lib/market.ts` |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/minute` | Pull `aggregate=15`, `currency=usd`, `token={mint}` candles (~31 days, 3,000 closed candles; incremental 8-candle refreshes) | `candles()` in `lib/market.ts` |
| `GET /ping` | Health check reported in `/api/status` | `app/api/status/route.ts` |

Attribution: every data view renders **"On-chain data provided by GeckoTerminal"** (linked to `https://www.geckoterminal.com`) and **"Powered by CoinGecko API"** (linked to `https://www.coingecko.com/en/api/`).

## How Solana is used

1. **Swap cost pricing (Jupiter + Solana mainnet):** `GET https://lite-api.jup.ag/swap/v1/quote` prices a 250 USDC swap into each token (`SOL`, `JUP`, `BONK`, `WIF`, `JTO`, `RAY`, `PYTH`, `ORCA`, `POPCAT`, `RENDER`) and measures shortfall vs the last closed CoinGecko candle plus a 0.05% execution buffer.
2. **Non-custodial transaction build & simulation (`POST /api/swap`):** Builds an unsigned Jupiter versioned transaction for the user's connected wallet (`standard:connect` / `solana:signAndSendTransaction` across Phantom, Solflare, Backpack, Coinbase Wallet, Trust, Ledger, and any Wallet Standard provider) and simulates it on Solana mainnet RPC (`sigVerify: false`, `replaceRecentBlockhash: true`) before presenting **Approve in wallet and send on mainnet**.
3. **Verifiable devnet receipts (`POST /api/receipt`):** Recomputes the signal server-side and writes a 1-instruction SPL Memo (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) on Solana devnet in format `ambertick/v1|<symbol>|<candleTime>|<action>|<pattern>|<price>|<sha256[:32]>`, proving the signal existed before the next 15-minute candle closed.

## 31-Day Benchmark Summary

Across 3,000 closed 15-minute candles per token ending `2026-12-11T12:45:00Z` with a fixed 0.2% cost per side (0.4% round trip):

| Strategy | 10-token mean return | Notes |
|---|---:|---|
| Holding the token | -33.2% | All 10 tokens declined during the sample window |
| Raw 3-candle rule (no cost gate) | -18.6% | 26.4 avg trades/token, 22% win rate |
| With walk-forward cost check | -1.3% | Skipped 254 of 264 BUY signals whose historical edge did not cover fees |

Note on autonomous paper trading (`bot/paper.mjs`, `.github/workflows/paper.yml`): the workflow triggers via GitHub Actions `schedule: cron: "*/5 * * * *"` and writes to the `paper-data` branch (`https://ambertick.vercel.app/app/paper`). Due to GitHub Actions scheduler queue jitter, individual workflow runs can fire at irregular intervals rather than strict 5- or 15-minute boundaries.

## Setup & Run

```bash
git clone https://github.com/bryankwandou/ambertick.git
cd ambertick
npm install
cp .env.example .env.local   # set COINGECKO_API_KEY (and optional GROQ_API_KEY / DEVNET_STAMPER_SECRET)
npm run dev                  # starts board + dashboard at http://localhost:3000
```

See [`.env.example`](.env.example) for all variables (zero real keys are committed).

Useful scripts:
- `npm test` — unit tests (`tests/engine.test.mjs`, `tests/geo.test.mjs`)
- `npm run lint` — ESLint check
- `npm run build` — production Next.js build
- `npm run proof` — recompute the 10-token 31-day benchmark against CoinGecko (`data/proof.json`)
- `npm run paper` — run one local paper loop round (`bot/paper.mjs`)

## Built during the hackathon

Ambertick was built from 1 December 2026 onwards for the Long Tail hackathon Trading & Financial Markets track on Solana. All code, tests, benchmark scripts, and documentation are in this repository.

## Risks & Limits

- **Not investment advice.** Signals, backtests, and paper runs are analytical tools only; past edge does not predict future returns (for example, on WIF in the benchmark window the cost check lost -7.7% vs -3.9% for the raw rule).
- **Single-month falling regime & long-only:** The 31-day benchmark covers one downtrending month across 10 liquid Solana tokens.
- **No custody:** Mainnet swaps require explicit per-transaction wallet approval after simulation.

Full documentation (bilingual English & Bahasa Indonesia): [docs/README-full.md](docs/README-full.md).
