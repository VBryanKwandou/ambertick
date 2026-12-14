"use client";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { LANGUAGES } from "@/lib/languages";
import { browserLanguage, languageFor, normalizeLang } from "@/lib/geo";

const CODES = LANGUAGES.map((l) => l.code);

function currentCode(): string {
  const m = document.cookie.match(/(?:^|; )googtrans=\/[^/]+\/([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "en";
}

// "1" only after a pick in the menu or a ?lang= link. Detected languages are never saved,
// so a visitor who travels or turns a VPN off gets the right language on the next visit.
const PICK_KEY = "ambertick.lang.pick";
const LOOP_KEY = "ambertick.lang.auto";
let detecting = false;

// Order: saved pick -> country from /api/locale (a browser language wins only where it is
// spoken in that country) -> the browser's own language list -> English.
async function detectLanguage(): Promise<string> {
  const browser = navigator.languages?.length ? navigator.languages : [navigator.language];
  let country: string | null = null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 2500);
  try {
    const r = await fetch("/api/locale", { cache: "no-store", signal: stop.signal });
    if (r.ok) country = ((await r.json()) as { country?: string | null }).country ?? null;
  } catch {}
  clearTimeout(timer);
  return languageFor(country, browser, CODES) ?? browserLanguage(browser, CODES);
}

function setLanguage(code: string, save = true) {
  try {
    if (save) localStorage.setItem(PICK_KEY, "1");
  } catch {}
  const host = location.hostname;
  const expire = "expires=Thu, 01 Jan 1970 00:00:00 GMT";
  for (const d of ["", `; domain=${host}`, `; domain=.${host}`]) document.cookie = `googtrans=; ${expire}; path=/${d}`;
  if (code !== "en") {
    document.cookie = `googtrans=/en/${code}; path=/`;
    document.cookie = `googtrans=/en/${code}; path=/; domain=${host}`;
  }
  location.reload();
}

const noChange = () => () => {};

export function LanguagePicker() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const code = useSyncExternalStore(noChange, currentCode, () => "en");
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (detecting) return;
    detecting = true;
    try {
      const asked = normalizeLang(new URLSearchParams(location.search).get("lang"), CODES);
      if (asked) {
        if (asked !== currentCode()) setLanguage(asked);
        else localStorage.setItem(PICK_KEY, "1");
        return;
      }
      if (localStorage.getItem(PICK_KEY) === "1") return;
    } catch {
      return;
    }
    detectLanguage().then((want) => {
      if (want === currentCode()) return;
      try {
        // One automatic switch per tab session, so a blocked cookie can never cause a reload loop.
        if (sessionStorage.getItem(LOOP_KEY) === want) return;
        sessionStorage.setItem(LOOP_KEY, want);
      } catch {
        return;
      }
      setLanguage(want, false);
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? LANGUAGES.filter((l) => l.name.toLowerCase().includes(s) || l.code.toLowerCase().startsWith(s)) : LANGUAGES;
  }, [q]);
  const label = LANGUAGES.find((l) => l.code === code)?.name ?? "English";

  return (
    <div ref={box} style={{ position: "relative" }} className="notranslate" translate="no">
      <button type="button" className="chip" style={{ cursor: "pointer" }} aria-haspopup="listbox" aria-expanded={open} aria-label={`Language: ${label}`} onClick={() => setOpen((v) => !v)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" />
        </svg>
        <span className="lang-label" style={{ maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
      </button>
      {open && (
        <div className="panel" style={{ position: "absolute", right: 0, top: "calc(100% + 8px)", width: 280, padding: 10, zIndex: 60, boxShadow: "var(--shadow)", animation: "sheet-in .22s ease both" }}>
          <input
            ref={input}
            id="ambertick-lang-search"
            name="lang-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${LANGUAGES.length} languages`}
            aria-label="Search languages"
            style={{ width: "100%", padding: "9px 12px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--panel-2)", color: "var(--ink)", font: "inherit", fontSize: 14 }}
          />
          <ul role="listbox" style={{ listStyle: "none", margin: "8px 0 0", padding: 0, maxHeight: 300, overflowY: "auto" }}>
            {list.map((l) => (
              <li key={l.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={l.code === code}
                  onClick={() => setLanguage(l.code)}
                  style={{ width: "100%", textAlign: "left", padding: "7px 10px", borderRadius: 8, border: 0, background: l.code === code ? "var(--panel-2)" : "transparent", color: "var(--ink)", font: "inherit", fontSize: 14, cursor: "pointer", display: "flex", justifyContent: "space-between" }}
                >
                  <span>{l.name}</span>
                  <span className="muted" style={{ fontSize: 12 }}>{l.code}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="muted" style={{ padding: 10, fontSize: 14 }}>No language matches “{q}”.</li>}
          </ul>
          <p className="muted" style={{ fontSize: 12, margin: "8px 4px 2px" }}>Starts in the language of the country you browse from. English is the original; other languages are machine translated by Google. A language picked here stays picked.</p>
        </div>
      )}
    </div>
  );
}
