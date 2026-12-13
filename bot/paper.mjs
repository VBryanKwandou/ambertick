// Ambertick paper run: runs by itself every time a 15-minute candle closes.
// For each token it reads the live signal, fills paper trades at the live price adjusted by the
// cost Jupiter quoted for that swap, and seals the decision on Solana devnet as a memo receipt.
// Two books are kept side by side: "ambertick" follows the cost gate, "every signal" takes every
// pattern buy. No mainnet transaction is ever sent.
// Run: npm run paper            (uses the live site)
//      AMBERTICK_URL=http://localhost:3000 npm run paper
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.AMBERTICK_URL || "https://ambertick.vercel.app";
const TOKENS = (process.env.AMBERTICK_WATCH || "SOL,JUP,BONK,WIF,JTO,RAY,PYTH,ORCA,POPCAT,RENDER").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
// PAPER_FILE moves the state to one file, e.g. the paper-data branch checked out by GitHub Actions.
const FILES = process.env.PAPER_FILE ? [path.resolve(process.env.PAPER_FILE)] : [path.resolve("data/paper-run.json"), path.resolve("public/paper-run.json")];
const SLICE = 100; // paper USD per trade
const SEAL = !process.argv.includes("--no-seal");
const ONCE = process.argv.includes("--once");
const RUNNER = process.env.GITHUB_ACTIONS ? "GitHub Actions" : "local machine";

const blankBook = () => ({ cash: 0, open: {}, closed: [] });
function load() {
  try {
    const run = JSON.parse(fs.readFileSync(FILES[0], "utf8"));
    // Older files kept no per-token marker or totals; rebuild them from the decision list.
    if (!run.seen) {
      run.seen = {};
      for (const d of run.decisions) run.seen[d.sym] = Math.max(run.seen[d.sym] || 0, d.candleTime);
    }
    run.totals ??= { decisions: run.decisions.length, sealed: run.decisions.filter((d) => d.receipt).length };
    return run;
  } catch {
    return { startedAt: new Date().toISOString(), source: BASE, slice: SLICE, ticks: 0, seen: {}, totals: { decisions: 0, sealed: 0 }, decisions: [], books: { ambertick: blankBook(), every: blankBook() } };
  }
}
function save(run) {
  run.updatedAt = new Date().toISOString();
  for (const f of FILES) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(run, null, 1));
  }
}

async function seal(sym) {
  if (!SEAL) return null;
  try {
    const r = await fetch(`${BASE}/api/receipt`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol: sym }) });
    const j = await r.json();
    return j.receipt?.signature ?? null;
  } catch {
    return null;
  }
}

/** Walk one book through one decision. Fills: buy at price x (1 + cost), sell at price x (1 - cost). */
function step(book, sym, action, s, last, at) {
  const cost = s.cost.costPerSide;
  const pos = book.open[sym];
  if (pos && last.l <= pos.stop) {
    const exit = Math.min(pos.stop, last.o) * (1 - cost);
    close(book, sym, exit, "stop", at);
    return "stop";
  }
  if (action === "BUY" && !pos) {
    const entry = s.price * (1 + cost);
    book.open[sym] = { entry, stop: s.price - 2 * last.atr, openedAt: at, costPerSide: cost };
    return "open";
  }
  if (action === "SELL" && pos) {
    close(book, sym, s.price * (1 - cost), "signal", at);
    return "close";
  }
  return null;
}
function close(book, sym, exit, reason, at) {
  const p = book.open[sym];
  const net = exit / p.entry - 1;
  book.cash += SLICE * net;
  book.closed.push({ sym, entry: p.entry, exit, net, reason, openedAt: p.openedAt, closedAt: at });
  delete book.open[sym];
}

async function tick() {
  const run = load();
  // A scheduled runner may wake up several times per candle; only work once per closed candle.
  const lastClose = Math.floor(Date.now() / 900_000) * 900_000;
  if (ONCE && run.lastTickAt && run.lastTickAt >= lastClose + 30_000) {
    console.log(`No candle has closed since the last round at ${new Date(run.lastTickAt).toISOString()}; nothing to do.`);
    return false;
  }
  let fresh = 0;
  for (const sym of TOKENS) {
    try {
      const r = await fetch(`${BASE}/api/signal?symbol=${sym}&view=3`);
      const s = await r.json();
      if (!r.ok) throw new Error(s.error || `HTTP ${r.status}`);
      if ((run.seen[sym] || 0) >= s.candleTime) continue;
      run.seen[sym] = s.candleTime;
      const last = s.rows[s.rows.length - 1];
      const at = new Date(s.candleTime * 1000).toISOString();
      const a = step(run.books.ambertick, sym, s.signal.action, s, last, at);
      const e = step(run.books.every, sym, s.rawSignal.action, s, last, at);
      const signature = await seal(sym);
      run.decisions.push({
        at, candleTime: s.candleTime, sym, pool: s.pool.name, dex: s.pool.dex,
        action: s.signal.action, pattern: s.rawSignal.action, reason: s.signal.reason,
        price: s.price, costPerSide: s.cost.costPerSide, ambertick: a, every: e, receipt: signature, by: RUNNER,
      });
      fresh++;
      run.totals.decisions++;
      if (signature) run.totals.sealed++;
      console.log(`${at} ${sym.padEnd(6)} ${s.signal.action.padEnd(4)} pattern ${s.rawSignal.action.padEnd(4)} $${s.price.toPrecision(6)} cost ${(s.cost.costPerSide * 100).toFixed(2)}%${a ? ` ambertick:${a}` : ""}${e ? ` every:${e}` : ""}${signature ? ` sealed ${signature.slice(0, 10)}…` : ""}`);
    } catch (err) {
      console.error(`${sym}: ${err.message}`);
    }
  }
  if (!fresh) {
    console.log("No new closed candle yet; the next round will try again.");
    return false;
  }
  // Only a round that found a new candle counts, so a late candle is retried on the next wake-up.
  run.ticks += 1;
  run.lastTickAt = Date.now();
  run.runner = RUNNER;
  run.decisions = run.decisions.slice(-2000); // the file stays small; totals keep the full count
  save(run);
  const b = run.books;
  console.log(`tick ${run.ticks}: ${fresh} new decisions; ambertick ${b.ambertick.closed.length} closed, ${Object.keys(b.ambertick.open).length} open, $${b.ambertick.cash.toFixed(2)}; every signal ${b.every.closed.length} closed, ${Object.keys(b.every.open).length} open, $${b.every.cash.toFixed(2)}`);
  return true;
}

const msToNextCandle = () => {
  const s = Math.floor(Date.now() / 1000);
  return ((900 - (s % 900)) % 900) * 1000 + 40_000;
};

console.log(`Ambertick paper run: ${TOKENS.join(", ")} via ${BASE}${SEAL ? ", sealing on devnet" : ""}`);
await tick();
if (!ONCE) {
  const loop = async () => {
    await tick();
    setTimeout(loop, msToNextCandle());
  };
  setTimeout(loop, msToNextCandle());
}
