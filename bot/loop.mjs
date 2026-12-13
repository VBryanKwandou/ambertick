// Ambertick paper loop: every time a 15-minute candle closes, ask the board for each watched
// token's signal and record what the rule would do. Never sends a transaction.
// Run: npm run bot   (the board must be running, e.g. npm run dev)
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.AMBERTICK_URL || "http://localhost:3000";
const WATCH = (process.env.AMBERTICK_WATCH || "SOL,JUP,WIF,BONK").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
const FILE = path.resolve("data/journal.json");
const SLICE = 250;
const FEE = 0.005;
const ONCE = process.argv.includes("--once");

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return { start: 1000, equity: 1000, highWater: 1000, fees: 0, positions: {}, closed: [], seen: {}, log: [] };
  }
}
function save(j) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(j, null, 2));
}

async function tick() {
  const j = load();
  for (const sym of WATCH) {
    try {
      const r = await fetch(`${BASE}/api/signal?symbol=${sym}&view=3`);
      const s = await r.json();
      if (!r.ok) throw new Error(s.error);
      if (j.seen[sym] === s.candleTime) continue;
      j.seen[sym] = s.candleTime;
      const at = new Date(s.candleTime * 1000).toISOString();
      const line = { at, sym, action: s.signal.action, raw: s.rawSignal.action, price: s.price, costPerSide: s.cost.costPerSide };
      j.log.push(line);
      if (s.signal.action === "BUY" && !j.positions[sym]) {
        j.positions[sym] = { entry: s.price * (1 + s.cost.costPerSide), at };
      } else if (s.signal.action === "SELL" && j.positions[sym]) {
        const p = j.positions[sym];
        const exit = s.price * (1 - s.cost.costPerSide);
        const net = exit / p.entry - 1;
        j.equity += SLICE * net;
        let fee = 0;
        if (j.equity > j.highWater) {
          fee = (j.equity - j.highWater) * FEE;
          j.equity -= fee;
          j.highWater = j.equity;
        }
        j.fees += fee;
        j.closed.push({ sym, entry: p.entry, exit, net, fee, opened: p.at, closed: at });
        delete j.positions[sym];
      }
      console.log(`${at} ${sym.padEnd(6)} ${s.signal.action.padEnd(4)} (pattern said ${s.rawSignal.action}) $${s.price}`);
    } catch (e) {
      console.error(`${sym}: ${e.message}`);
    }
  }
  j.log = j.log.slice(-2000);
  save(j);
  console.log(`paper equity $${j.equity.toFixed(2)}, open: ${Object.keys(j.positions).join(", ") || "none"}`);
}

function msToNextCandle() {
  const s = Math.floor(Date.now() / 1000);
  return ((900 - (s % 900)) % 900) * 1000 + 25_000;
}

async function main() {
  console.log(`Ambertick paper loop: ${WATCH.join(", ")} via ${BASE}`);
  await tick();
  if (ONCE) return;
  const loop = async () => {
    await tick();
    setTimeout(loop, msToNextCandle());
  };
  setTimeout(loop, msToNextCandle());
}
main();
