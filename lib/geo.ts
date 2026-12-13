// Picks the starting language for a visitor. The country comes from Vercel's
// x-vercel-ip-country header (see app/api/locale), so no IP address is stored
// and no third-party lookup is made. A language picked in the menu always wins.

// Country (ISO 3166-1 alpha-2) -> languages spoken there, most common first.
const C: Record<string, string> = {
  AD: "ca", AE: "ar", AF: "ps fa", AL: "sq", AM: "hy", AO: "pt", AR: "es", AT: "de", AU: "en", AZ: "az",
  BA: "bs", BD: "bn", BE: "nl fr de", BF: "fr", BG: "bg", BH: "ar", BI: "rn fr", BJ: "fr", BN: "ms", BO: "es qu ay",
  BR: "pt", BT: "dz en", BW: "en tn", BY: "be ru", BZ: "en es", CA: "en fr-CA", CD: "fr ln", CF: "fr sg", CG: "fr ln", CH: "de fr it",
  CI: "fr", CL: "es", CM: "fr en", CN: "zh-CN", CO: "es", CR: "es", CU: "es", CV: "pt", CY: "el tr", CZ: "cs",
  DE: "de", DJ: "fr ar so", DK: "da", DO: "es", DZ: "ar fr", EC: "es qu", EE: "et", EG: "ar", ER: "ti ar", ES: "es ca eu gl",
  ET: "am om ti", FI: "fi sv", FJ: "en fj", FO: "fo", FR: "fr", GA: "fr", GB: "en cy gd", GE: "ka", GH: "en ak ee", GL: "kl",
  GM: "en", GN: "fr", GQ: "es", GR: "el", GT: "es", GW: "pt", HK: "zh-TW en", HN: "es", HR: "hr", HT: "ht fr",
  HU: "hu", ID: "id jv su", IE: "en ga", IL: "he ar", IN: "hi en bn te mr ta ur gu kn ml or pa as", IQ: "ar ckb", IR: "fa", IS: "is", IT: "it", JM: "en",
  JO: "ar", JP: "ja", KE: "en sw", KG: "ky ru", KH: "km", KP: "ko", KR: "ko", KW: "ar", KZ: "kk ru", LA: "lo",
  LB: "ar fr", LI: "de", LK: "si ta", LR: "en", LS: "st en", LT: "lt", LU: "lb fr de", LV: "lv", LY: "ar", MA: "ar fr",
  MC: "fr", MD: "ro", ME: "sr", MG: "mg fr", MK: "mk", ML: "fr bm", MM: "my", MN: "mn", MO: "zh-TW pt", MR: "ar",
  MT: "mt en", MU: "mfe en fr", MV: "dv", MW: "en ny", MX: "es", MY: "ms en", MZ: "pt", NA: "en af", NE: "fr ha", NG: "en ha yo ig",
  NI: "es", NL: "nl", NO: "no", NP: "ne", NZ: "en mi", OM: "ar", PA: "es", PE: "es qu", PG: "en tpi", PH: "en tl ceb",
  PK: "ur en pa", PL: "pl", PR: "es en", PS: "ar", PT: "pt", PY: "es gn", QA: "ar", RO: "ro", RS: "sr", RU: "ru",
  RW: "rw en fr", SA: "ar", SD: "ar en", SE: "sv", SG: "en zh-CN ms ta", SI: "sl", SK: "sk", SL: "en kri", SN: "fr wo", SO: "so ar",
  SR: "nl", SS: "en", SV: "es", SY: "ar", SZ: "en", TD: "fr ar", TG: "fr ee", TH: "th", TJ: "tg ru", TL: "tet pt",
  TM: "tk", TN: "ar fr", TO: "to en", TR: "tr", TT: "en", TW: "zh-TW", TZ: "sw en", UA: "uk", UG: "en sw lg", US: "en es",
  UY: "es", UZ: "uz", VA: "it", VE: "es", VN: "vi", WS: "sm en", YE: "ar", ZA: "en af zu xh", ZM: "en", ZW: "en sn",
};

// ISO 639 codes that Google Translate spells differently.
const ALIAS: Record<string, string> = { he: "iw", jv: "jw", fil: "tl", nb: "no", nn: "no" };

function google(tag: string): string {
  const [base, ...rest] = tag.split("-");
  const b = ALIAS[base.toLowerCase()] ?? base.toLowerCase();
  return rest.length ? `${b}-${rest.join("-")}` : b;
}

function match(tag: string, codes: readonly string[]): string | null {
  const t = google(tag).toLowerCase();
  if (t === "zh-tw" || t === "zh-hk" || t === "zh-mo" || t.startsWith("zh-hant")) return codes.includes("zh-TW") ? "zh-TW" : null;
  if (t.startsWith("zh")) return codes.includes("zh-CN") ? "zh-CN" : null;
  const exact = codes.find((c) => c.toLowerCase() === t);
  if (exact) return exact;
  const base = t.split("-")[0];
  return codes.find((c) => c.toLowerCase() === base) ?? codes.find((c) => c.toLowerCase().split("-")[0] === base) ?? null;
}

/** Languages spoken in a country, as Google Translate codes that the site offers. */
export function spokenIn(country: string | null | undefined, codes: readonly string[]): string[] {
  if (!country) return [];
  return (C[country.toUpperCase()] ?? "").split(" ").filter(Boolean).map(google).filter((c) => codes.includes(c));
}

/**
 * Starting language for a visitor from `country`. A browser language wins only
 * when it is spoken in that country (a French browser in Canada gets French, an
 * English browser in Germany gets German). Null when the country is unknown.
 */
export function languageFor(country: string | null | undefined, browser: readonly string[], codes: readonly string[]): string | null {
  const spoken = spokenIn(country, codes);
  if (!spoken.length) return null;
  for (const b of browser) {
    if (!b) continue;
    const hit = match(b, spoken);
    if (hit) return hit;
  }
  return spoken[0];
}

/** Fallback when the country is unknown (local run, blocked request): the browser's own list, else English. */
export function browserLanguage(browser: readonly string[], codes: readonly string[]): string {
  for (const b of browser) {
    if (!b) continue;
    if (b.toLowerCase().startsWith("en")) return "en";
    const hit = match(b, codes);
    if (hit) return hit;
  }
  return "en";
}

/** Normalizes a ?lang= value to a code the site offers, or null. */
export function normalizeLang(value: string | null | undefined, codes: readonly string[]): string | null {
  if (!value) return null;
  return match(value.trim(), codes);
}
