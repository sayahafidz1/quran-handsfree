import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { toWords } from "../src/quran/content/provider.ts";
import { getSignHighlight, getWordHighlight } from "../src/ui/wordHighlight.ts";

// Signs are written as code points; the Arabic words come from public/quran/content.json, never typed here.
const HIZB = "۞";
const WAQF_SAD_LAM = "ۖ";
const WAQF_JEEM = "ۚ";

interface ContentAsset { surahs: Array<{ number: number; ayahs: Array<{ ayah: number; text: string }> }> }
const content = JSON.parse(readFileSync(new URL("../public/quran/content.json", import.meta.url), "utf8")) as ContentAsset;
const ayahText = (surah: number, ayah: number) => content.surahs.find((s) => s.number === surah)!.ayahs.find((a) => a.ayah === ayah)!.text;

test("a sign gets no number: only words with a letter are numbered, in order", () => {
  const words = toWords(`${HIZB} aaa bbb ${WAQF_SAD_LAM} ccc ${WAQF_JEEM} ddd`);
  assert.deepEqual(words, [
    { index: -1, text: HIZB, sign: true },
    { index: 0, text: "aaa" },
    { index: 1, text: "bbb" },
    { index: -1, text: WAQF_SAD_LAM, sign: true },
    { index: 2, text: "ccc" },
    { index: -1, text: WAQF_JEEM, sign: true },
    { index: 3, text: "ddd" }
  ]);
  assert.deepEqual(toWords("   "), []);
});

test("14:10 has 36 shown tokens, 3 of them signs, and 33 numbered words like the engine (log 2026-12-07)", () => {
  const words = toWords(ayahText(14, 10));
  assert.equal(words.length, 36);
  assert.equal(words.filter((word) => word.sign).length, 3);
  const numbered = words.filter((word) => !word.sign);
  assert.equal(numbered.length, 33);
  assert.deepEqual(numbered.map((word) => word.index), Array.from({ length: 33 }, (_, index) => index));
  assert.deepEqual(words.map((word) => word.sign === true).map((isSign, position) => (isSign ? position : -1)).filter((position) => position >= 0), [0, 9, 19]);
});

test("engine cursor 9 (the 10th word) lands on that word, not on the waqf sign before it", () => {
  const words = toWords(ayahText(14, 10));
  const progress = { surah: 14, ayah: 10, wordIndex: 9, totalWords: 33, matchedIndices: [9] };
  const current = words.filter((word) => !word.sign && getWordHighlight(word, progress) === "current");
  assert.equal(current.length, 1);
  assert.equal(current[0]!.index, 9);
  // shown tokens before it: the hizb mark, nine words and one waqf sign (position 11 in the shown list)
  assert.equal(words.indexOf(current[0]!), 11);
  assert.equal(words[9]!.sign, true);
});

test("before any progress the place to start is the first word, not the hizb mark", () => {
  const words = toWords(ayahText(14, 10));
  const next = words.filter((word) => !word.sign && getWordHighlight(word, null, [], true) === "next");
  assert.equal(next.length, 1);
  assert.equal(words.indexOf(next[0]!), 1);
});

test("a sign follows the word before it: muted once that word is passed, plain otherwise, never marked", () => {
  assert.equal(getSignHighlight(null), "upcoming");
  assert.equal(getSignHighlight("passed"), "passed");
  assert.equal(getSignHighlight("current"), "upcoming");
  assert.equal(getSignHighlight("upcoming"), "upcoming");
  assert.equal(getSignHighlight("skipped"), "upcoming");
  assert.equal(getSignHighlight("next"), "upcoming");
});

test("every ayah: signs have no letter, words are numbered 0..n-1 without gaps", () => {
  let withSigns = 0;
  for (const surah of content.surahs) {
    for (const ayah of surah.ayahs) {
      const words = toWords(ayah.text.replace(/^﻿/, ""));
      const numbered = words.filter((word) => !word.sign);
      assert.deepEqual(numbered.map((word) => word.index), numbered.map((_, index) => index), `${surah.number}:${ayah.ayah}`);
      for (const word of words) if (word.sign) assert.ok(!/\p{L}/u.test(word.text), `${surah.number}:${ayah.ayah}`);
      if (words.length !== numbered.length) withSigns += 1;
    }
  }
  assert.ok(withSigns > 2000, `ayahs with signs: ${withSigns}`);
});

// Needs the engine's reference (npm install). Where it is missing the test is skipped.
const REFERENCE_PATH = new URL("../node_modules/tilawa-v1/assets/ref-v3.json", import.meta.url);
test("every ayah: the number of numbered words equals the engine's word count (ref-v3)", { skip: !existsSync(REFERENCE_PATH) && "node_modules/tilawa-v1 is not installed" }, () => {
  const reference = JSON.parse(readFileSync(REFERENCE_PATH, "utf8")) as { ayahs: Array<{ s: number; a: number; w: string[] }> };
  const engine = new Map(reference.ayahs.map((ayah) => [`${ayah.s}:${ayah.a}`, ayah.w.length]));
  const different: string[] = [];
  for (const surah of content.surahs) {
    for (const ayah of surah.ayahs) {
      const mine = toWords(ayah.text.replace(/^﻿/, "")).filter((word) => !word.sign).length;
      const theirs = engine.get(`${surah.number}:${ayah.ayah}`);
      if (theirs !== undefined && theirs !== mine) different.push(`${surah.number}:${ayah.ayah} (${mine} vs ${theirs})`);
    }
  }
  assert.deepEqual(different.slice(0, 20), [], `${different.length} ayahs differ`);
});
