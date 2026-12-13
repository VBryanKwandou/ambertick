import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { languageFor, browserLanguage, normalizeLang, spokenIn } from "../lib/geo.ts";

const raw = readFileSync(new URL("../lib/languages.ts", import.meta.url), "utf8").match(/const RAW = `([^`]+)`/)[1];
const CODES = raw.split("|").map((p) => p.slice(0, p.indexOf(":")));

test("a visitor from the United States starts in English", () => {
  assert.equal(languageFor("US", ["en-US", "en"], CODES), "en");
  assert.equal(languageFor("US", ["id-ID"], CODES), "en");
});

test("the country decides when the browser language is not spoken there", () => {
  assert.equal(languageFor("DE", ["en-US"], CODES), "de");
  assert.equal(languageFor("CN", ["en-US"], CODES), "zh-CN");
  assert.equal(languageFor("SA", ["en-US"], CODES), "ar");
  assert.equal(languageFor("JP", [], CODES), "ja");
  assert.equal(languageFor("ID", ["en-US"], CODES), "id");
});

test("a browser language wins where it is spoken in that country", () => {
  assert.equal(languageFor("CA", ["fr-CA", "en"], CODES), "fr-CA");
  assert.equal(languageFor("CA", ["fr-FR"], CODES), "fr-CA");
  assert.equal(languageFor("CH", ["fr-CH"], CODES), "fr");
  assert.equal(languageFor("US", ["es-MX"], CODES), "es");
  assert.equal(languageFor("IN", ["ta-IN", "en"], CODES), "ta");
  assert.equal(languageFor("HK", ["en-GB"], CODES), "en");
});

test("Google Translate spellings are used (Hebrew is iw)", () => {
  assert.equal(languageFor("IL", ["he-IL"], CODES), "iw");
  assert.deepEqual(spokenIn("IL", CODES), ["iw", "ar"]);
});

test("unknown or missing country falls back to the browser, then English", () => {
  assert.equal(languageFor(null, ["de-DE"], CODES), null);
  assert.equal(languageFor("ZZ", ["de-DE"], CODES), null);
  assert.equal(browserLanguage(["de-DE"], CODES), "de");
  assert.equal(browserLanguage(["zh-TW"], CODES), "zh-TW");
  assert.equal(browserLanguage(["zh-Hans-CN"], CODES), "zh-CN");
  assert.equal(browserLanguage(["xx-YY"], CODES), "en");
  assert.equal(browserLanguage([], CODES), "en");
});

test("?lang= values are normalized to offered codes", () => {
  assert.equal(normalizeLang("en", CODES), "en");
  assert.equal(normalizeLang("DE", CODES), "de");
  assert.equal(normalizeLang("he", CODES), "iw");
  assert.equal(normalizeLang("pt-BR", CODES), "pt");
  assert.equal(normalizeLang("klingon", CODES), null);
  assert.equal(normalizeLang("", CODES), null);
});
