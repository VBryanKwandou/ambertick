"use client";
import { useEffect, useState } from "react";

type Decision = {
  at: string; sym: string; pool: string; dex: string; action: string; pattern: string; reason: string;
  price: number; costPerSide: number; ambertick: string | null; every: string | null; receipt: string | null;
};
type Closed = { sym: string; entry: number; exit: number; net: number; reason: string; openedAt: string; closedAt: string };
type Book = { cash: number; open: Record<string, { entry: number; stop: number; openedAt: string }>; closed: Closed[] };
type Run = {
  startedAt: string; updatedAt: string; source: string; slice: number; ticks: number; runner?: string;
  totals?: { decisions: number; sealed: number }; decisions: Decision[]; books: { ambertick: Book; every: Book };
};

// The scheduled GitHub Actions job commits each round to the paper-data branch; the copy bundled with
// the site is only a fallback.
const LIVE = "https://raw.githubusercontent.com/VBryanKwandou/ambertick/paper-data/paper-run.json";
const WORKFLOW = "https://github.com/VBryanKwandou/ambertick/actions/workflows/paper.yml";
const HISTORY = "https://github.com/VBryanKwandou/ambertick/commits/paper-data";

const fmt = (iso: string) => new Date(iso).toISOString().slice(5, 16).replace("T", " ");
const px = (n: number) => (n < 0.01 ? n.toPrecision(4) : n.toFixed(n < 1 ? 5 : 3));
const pct = (n: number) => `${n >= 0 ? "+" : ""}${(n * 100).toFixed(2)}%`;
const explorer = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;

function BookCard({ title, note, book, slice }: { title: string; note: string; book: Book; slice: number }) {
  const open = Object.entries(book.open);
  return (
    <div className="panel card-pad">
      <h2 className="card-title">{title}</h2>
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>{note}</p>
      <dl className="dk-figs">
        <div><dt>Closed trades</dt><dd>{book.closed.length}</dd></div>
        <div><dt>Open positions</dt><dd>{open.length}</dd></div>
        <div><dt>Paper result on ${slice} per trade</dt><dd style={{ color: book.cash < 0 ? "var(--red)" : undefined }}>{book.cash >= 0 ? "+" : "−"}${Math.abs(book.cash).toFixed(2)}</dd></div>
      </dl>
      {open.length > 0 && (
        <p style={{ fontSize: 14, color: "var(--ink-2)" }}>
          Open: {open.map(([s, p]) => `${s} from $${px(p.entry)}, stop $${px(p.stop)}`).join("; ")}
        </p>
      )}
      {book.closed.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table className="proof-table" style={{ fontSize: 14 }}>
            <thead><tr><th>Token</th><th>Opened</th><th>Closed</th><th>Entry</th><th>Exit</th><th>Net</th><th>Exit by</th></tr></thead>
            <tbody>
              {book.closed.slice().reverse().map((c, k) => (
                <tr key={k}><td>{c.sym}</td><td>{fmt(c.openedAt)}</td><td>{fmt(c.closedAt)}</td><td>{px(c.entry)}</td><td>{px(c.exit)}</td>
                  <td style={{ color: c.net < 0 ? "var(--red)" : "var(--green)" }}>{pct(c.net)}</td><td>{c.reason}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function PaperPage() {
  const [run, setRun] = useState<Run | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const get = (url: string) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<Run>) : Promise.reject(new Error(String(r.status)))));
    get(LIVE)
      .catch(() => get("/paper-run.json"))
      .then(setRun)
      .catch(() => setFailed(true));
  }, []);

  const total = run?.totals?.decisions ?? run?.decisions.length ?? 0;
  const sealed = run?.totals?.sealed ?? run?.decisions.filter((d) => d.receipt).length ?? 0;
  const tokens = run ? new Set(run.decisions.map((d) => d.sym)).size : 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Paper run</h1>
          <p>
            The bot runs by itself on GitHub Actions, with no computer switched on. Each round reads the latest closed 15-minute candle for every token, fills
            paper trades at the live price moved by the cost Jupiter quoted for that swap, seals the decision on Solana devnet, and commits the round to the{" "}
            <a href={HISTORY} target="_blank" rel="noreferrer">paper-data branch</a>. No mainnet transaction is sent.{" "}
            <a href={WORKFLOW} target="_blank" rel="noreferrer">See every run</a>. GitHub starts the job about every 40
            minutes, so some candles have no round, and there are no rounds between 13 December 08:08 and 18 December 23:59 UTC.
          </p>
        </div>
      </div>

      {failed && <div className="panel card-pad">The paper run file could not be loaded. Reload the page; if it stays empty, run <code>npm run paper</code> locally to create one.</div>}
      {!run && !failed && <div className="panel card-pad skeleton" style={{ height: 220 }} aria-label="Loading the paper run" />}

      {run && (
        <>
          <dl className="dk-figs panel card-pad" style={{ marginBottom: 20 }}>
            <div><dt>Running since</dt><dd>{fmt(run.startedAt)} UTC</dd></div>
            <div><dt>Last update</dt><dd>{fmt(run.updatedAt)} UTC</dd></div>
            <div><dt>Rounds, tokens</dt><dd>{run.ticks}, {tokens}</dd></div>
            <div><dt>Decisions sealed on devnet</dt><dd>{sealed} of {total}</dd></div>
            <div><dt>Last round ran on</dt><dd>{run.runner ?? "local machine"}</dd></div>
          </dl>
          <div className="grid-2" style={{ marginBottom: 20 }}>
            <BookCard title="Ambertick, cost check on" note="Buys only when past moves of the pattern on this pool beat twice the swap cost." book={run.books.ambertick} slice={run.slice} />
            <BookCard title="Every signal" note="Takes every green-green-amber buy, to show what the cost check saves." book={run.books.every} slice={run.slice} />
          </div>
          <div className="panel card-pad">
            <h2 className="card-title">Every decision, newest first</h2>
            <div style={{ overflowX: "auto" }}>
              <table className="proof-table" style={{ fontSize: 14 }}>
                <thead><tr><th>Candle (UTC)</th><th>Token</th><th>Pool</th><th>Action</th><th>Pattern said</th><th>Price</th><th>Cost per side</th><th>Paper fill</th><th>Devnet receipt</th></tr></thead>
                <tbody>
                  {run.decisions.slice().reverse().slice(0, 400).map((d, k) => (
                    <tr key={k} title={d.reason}>
                      <td>{fmt(d.at)}</td><td>{d.sym}</td><td>{d.pool} ({d.dex})</td><td>{d.action}</td><td>{d.pattern}</td>
                      <td>{px(d.price)}</td><td>{(d.costPerSide * 100).toFixed(2)}%</td>
                      <td>{[d.ambertick && `ambertick ${d.ambertick}`, d.every && `every ${d.every}`].filter(Boolean).join(", ") || "none"}</td>
                      <td>{d.receipt ? <a href={explorer(d.receipt)} target="_blank" rel="noreferrer">{d.receipt.slice(0, 8)}…</a> : "not sealed"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
