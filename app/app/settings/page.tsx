"use client";
import { botStore, useBots } from "@/lib/bots";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LanguagePicker } from "@/components/LanguagePicker";

export default function SettingsPage() {
  const { settings, bots } = useBots();
  async function toggleNotify() {
    if (!settings.notify && typeof Notification !== "undefined" && Notification.permission !== "granted") {
      const p = await Notification.requestPermission();
      if (p !== "granted") return;
    }
    botStore.settings({ notify: !settings.notify });
  }
  function exportBots() {
    const blob = new Blob([JSON.stringify(botStore.get(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ambertick-bots.json";
    a.click();
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Settings</h1>
          <p>Stored in this browser only. Nothing here is sent to a server.</p>
        </div>
      </div>
      <div className="panel card-pad" style={{ maxWidth: 760 }}>
        <div className="row-line">
          <div><b>Theme</b><p className="muted" style={{ margin: 0, fontSize: 13 }}>Light or dark.</p></div>
          <ThemeToggle />
        </div>
        <div className="row-line">
          <div><b>Language</b><p className="muted" style={{ margin: 0, fontSize: 13 }}>Starts in the language of the country you browse from; your browser language wins where it is spoken there. English is the original; other languages are machine translated. A language picked here stays picked.</p></div>
          <LanguagePicker />
        </div>
        <div className="row-line">
          <div><b>Browser notifications</b><p className="muted" style={{ margin: 0, fontSize: 13 }}>Get a notification when a bot buys, sells or needs your approval.</p></div>
          <button type="button" role="switch" aria-checked={settings.notify} aria-label="Notifications" className="switch" onClick={toggleNotify} />
        </div>
        <div className="row-line">
          <div><b>Default execution for new bots</b></div>
          <div className="seg" role="group" style={{ width: 260 }}>
            <button type="button" aria-pressed={settings.defaultMode === "paper"} onClick={() => botStore.settings({ defaultMode: "paper" })}>Paper</button>
            <button type="button" aria-pressed={settings.defaultMode === "sign"} onClick={() => botStore.settings({ defaultMode: "sign" })}>Wallet approval</button>
          </div>
        </div>
        <div className="row-line">
          <div><b>Export</b><p className="muted" style={{ margin: 0, fontSize: 13 }}>Download your {bots.length} bots, trades and settings as JSON.</p></div>
          <button type="button" className="btn btn-ghost" onClick={exportBots}>Download JSON</button>
        </div>
        <div className="row-line">
          <div><b>Reset</b><p className="muted" style={{ margin: 0, fontSize: 13 }}>Delete every bot and start again with one sample bot.</p></div>
          <button type="button" className="btn btn-ghost" style={{ color: "var(--red)" }} onClick={() => botStore.reset()}>Reset dashboard</button>
        </div>
      </div>
    </>
  );
}
