"use client";
import Link from "next/link";
import { CandleChart, PatternDots } from "./CandleChart";
import { GeckoAttribution } from "./GeckoAttribution";
import { VerdictStamp } from "./Verdict";
import { fmtPrice, useCountdown, useSignal } from "./useSignal";

export function Hero() {
  const { data, error } = useSignal("SOL", 56);
  const nextAt = data ? data.updatedAt + data.nextRefreshInMs : null;
  const { text: countdown } = useCountdown(nextAt);

  return (
    <section className="paper" style={{ borderBottom: "1px solid var(--line)" }}>
      <div className="wrap hero-grid">
        <div>
          <h1 className="display rise" style={{ fontSize: "clamp(44px, 6.4vw, 82px)", fontWeight: 800, margin: "0 0 22px" }}>
            Most trade signals deserve a skip.
          </h1>
          <p className="rise measure" style={{ fontSize: 19, color: "var(--ink-2)", margin: "0 0 30px", animationDelay: ".12s" }}>
            Ambertick reads 15-minute Solana candles from CoinGecko, prices the swap on Jupiter, and only says buy when the move has been bigger than what
            the trade costs. It never holds your keys or your money.
          </p>
          <div className="rise" style={{ display: "flex", gap: 12, flexWrap: "wrap", animationDelay: ".22s" }}>
            <Link href="/app" className="btn btn-amber">
              Open the dashboard
            </Link>
            <a href="#proof" className="btn btn-ghost">
              See the 31-day test
            </a>
          </div>
          <dl className="rise hero-facts" style={{ animationDelay: ".32s" }}>
            <div>
              <dt>Holding 10 tokens</dt>
              <dd className="down">−33.2%</dd>
            </div>
            <div>
              <dt>Raw 3-candle rule</dt>
              <dd className="down">−18.6%</dd>
            </div>
            <div>
              <dt>Rule with Ambertick&apos;s cost check</dt>
              <dd className="amber">−1.3%</dd>
            </div>
          </dl>
          <p className="muted rise" style={{ fontSize: 13, margin: "10px 0 0", animationDelay: ".36s" }}>
            Average over 10 Solana tokens, 3,000 candles each to Dec 11, 2026. Cost assumption: 0.2% per side, 0.4% round trip. One falling month. The same figures come back from GET /api/backtest.
          </p>
        </div>

        <div className="panel live-card rise" style={{ animationDelay: ".18s" }} aria-live="polite">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
            <div>
              <p style={{ margin: 0, fontWeight: 800, fontSize: 20 }} className="display">
                SOL, live
              </p>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {data ? `${data.pool.name} pool on ${data.pool.dex}` : "Loading the pool"}
              </p>
            </div>
            <div style={{ textAlign: "right" }}>
              <p className="display" style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>
                {data ? `$${fmtPrice(data.price)}` : <span className="skeleton" style={{ display: "inline-block", width: 90, height: 26 }} />}
              </p>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                Next candle in <span className="notranslate">{data ? countdown : "--:--"}</span>
              </p>
            </div>
          </div>

          <div style={{ margin: "14px -6px 10px" }}>
            {data ? <CandleChart rows={data.rows} height={230} /> : <div className="skeleton" style={{ height: 230 }} />}
          </div>

          {error && <p className="down" style={{ fontSize: 14 }}>{error}</p>}

          <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
            {data ? <VerdictStamp action={data.signal.action} stampKey={data.candleTime} /> : <span className="skeleton" style={{ width: 120, height: 58, display: "inline-block" }} />}
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                <PatternDots pattern={data?.signal.pattern} />
                <span className="muted" style={{ fontSize: 13 }}>last three closed candles</span>
              </div>
              <p style={{ margin: 0, fontSize: 14.5, color: "var(--ink-2)" }}>{data ? data.signal.reason : "Reading candles from CoinGecko"}</p>
            </div>
          </div>

          {data && (
            <p className="muted" style={{ fontSize: 12.5, margin: "14px 0 0", borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              A $250 swap costs about {(data.cost.costPerSide * 200).toFixed(2)}% round trip right now via {data.cost.route.join(", ")}.{" "}
              {data.candleCache.fromCache ? `${data.candleCache.held} candles served from cache.` : `Fetched ${data.candleCache.fetched} new candles.`}
            </p>
          )}
          <GeckoAttribution compact className="hero-cg" />
        </div>
      </div>
    </section>
  );
}
