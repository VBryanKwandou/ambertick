import fs from "node:fs";
import path from "node:path";

export function DemoVideo() {
  const has = fs.existsSync(path.join(process.cwd(), "public", "demo.mp4"));
  if (!has) return null;
  return (
    <section id="demo" className="section paper">
      <div className="wrap">
        <h2 className="display">Watch it run</h2>
        <p className="lede measure">Two and a half minutes: the live board, a skipped signal, a simulated Jupiter swap and a receipt sealed on devnet.</p>
        <video src="/demo.mp4" poster="/demo-poster.jpg" controls preload="metadata" playsInline style={{ width: "100%", borderRadius: 20, border: "1px solid var(--line)", background: "#000" }} />
      </div>
    </section>
  );
}
