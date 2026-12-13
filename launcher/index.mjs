#!/usr/bin/env node
// Ambertick launcher: a one-page control panel for running the board and the 15-minute
// paper loop on your own machine. No dependencies. Listens on 127.0.0.1 only and runs
// a fixed list of npm scripts; it never runs anything typed into the page.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.LAUNCHER_PORT || 4170);
const NPM = process.platform === "win32" ? "npm.cmd" : "npm";
const ENV = join(ROOT, ".env.local");

const TASKS = {
  install: { label: "Install", args: ["install"] },
  test: { label: "Tests", args: ["test"] },
  proof: { label: "Proof table", args: ["run", "proof"] },
  board: { label: "Board", args: ["run", "dev"], long: true },
  bot: { label: "Paper loop", args: ["run", "bot"], long: true },
};

const running = new Map(); // task -> child
const log = []; // { t, task, line }
const clients = new Set();

function push(task, line) {
  const entry = { t: Date.now(), task, line: String(line).replace(/\x1b\[[0-9;]*m/g, "").slice(0, 400) };
  log.push(entry);
  if (log.length > 600) log.shift();
  for (const res of clients) res.write(`data: ${JSON.stringify(entry)}\n\n`);
}

function state() {
  const env = existsSync(ENV) ? readFileSync(ENV, "utf8") : "";
  return {
    installed: existsSync(join(ROOT, "node_modules", "next")),
    envFile: existsSync(ENV),
    coingeckoKey: /^COINGECKO_API_KEY=\S+/m.test(env),
    running: [...running.keys()],
  };
}

function start(name) {
  const task = TASKS[name];
  if (!task || running.has(name)) return;
  push(name, `> npm ${task.args.join(" ")}`);
  // npm.cmd needs a shell on Windows. The arguments come from the fixed TASKS table above,
  // so the command line is built here once instead of passing an args array to a shell.
  const child = process.platform === "win32"
    ? spawn(`${NPM} ${task.args.join(" ")}`, { cwd: ROOT, shell: true, env: process.env })
    : spawn(NPM, task.args, { cwd: ROOT, env: process.env });
  running.set(name, child);
  const onData = (buf) => buf.toString().split(/\r?\n/).filter(Boolean).forEach((l) => push(name, l));
  child.stdout.on("data", onData);
  child.stderr.on("data", onData);
  child.on("close", (code) => {
    running.delete(name);
    push(name, `finished with code ${code}`);
  });
}

function stop(name) {
  const child = running.get(name);
  if (!child) return;
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
  else child.kill("SIGTERM");
}

function saveKey(key) {
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return false;
  if (!existsSync(ENV) && existsSync(join(ROOT, ".env.example"))) copyFileSync(join(ROOT, ".env.example"), ENV);
  let env = existsSync(ENV) ? readFileSync(ENV, "utf8") : "";
  env = /^COINGECKO_API_KEY=.*$/m.test(env) ? env.replace(/^COINGECKO_API_KEY=.*$/m, `COINGECKO_API_KEY=${key}`) : `${env}\nCOINGECKO_API_KEY=${key}\n`;
  writeFileSync(ENV, env);
  return true;
}

const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "panel.html"), "utf8");

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(page);
  }
  if (req.method === "GET" && url.pathname === "/state") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(state()));
  }
  if (req.method === "GET" && url.pathname === "/events") {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
    log.slice(-200).forEach((e) => res.write(`data: ${JSON.stringify(e)}\n\n`));
    clients.add(res);
    return req.on("close", () => clients.delete(res));
  }
  if (req.method === "POST") {
    // Same-origin only: the panel is the only page allowed to press these buttons.
    const origin = req.headers.origin;
    if (origin && origin !== `http://127.0.0.1:${PORT}` && origin !== `http://localhost:${PORT}`) {
      res.writeHead(403);
      return res.end();
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    let data = {};
    try {
      data = JSON.parse(body || "{}");
    } catch {}
    if (url.pathname === "/start" && TASKS[data.task]) start(data.task);
    else if (url.pathname === "/stop" && TASKS[data.task]) stop(data.task);
    else if (url.pathname === "/key") {
      const ok = saveKey(String(data.key || "").trim());
      push("setup", ok ? "CoinGecko key saved to .env.local" : "That does not look like an API key.");
    }
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(state()));
  }
  res.writeHead(404);
  res.end();
});

server.listen(PORT, "127.0.0.1", () => {
  const link = `http://127.0.0.1:${PORT}`;
  console.log(`Ambertick launcher on ${link}`);
  if (!process.env.LAUNCHER_NO_OPEN) {
    const opener = process.platform === "win32" ? ["cmd", ["/c", "start", "", link]] : process.platform === "darwin" ? ["open", [link]] : ["xdg-open", [link]];
    try {
      spawn(opener[0], opener[1], { stdio: "ignore", detached: true }).unref();
    } catch {}
  }
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    for (const name of running.keys()) stop(name);
    setTimeout(() => process.exit(0), 400);
  });
}
