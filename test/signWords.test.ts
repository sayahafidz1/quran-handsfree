import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { OfflineQuranContentProvider, toWords } from "../src/quran/content/provider.ts";
import { getSignHighlight, getWordHighlight } from "../src/ui/wordHighlight.ts";

// Signs are written as code points; the Arabic words come from public/quran/content.json, never typed here.
const HIZB = "۞";
const WAQF_SAD_LAM = "ۖ";
const WAQF_JEEM = "ۚ";

interface ContentAsset { surahs: Array<{ number: number; ayahs: Array<{ ayah: number; text: string }> }> }
const content = JSON.parse(readFileSync(new URL("../public/quran/content.json", import.meta.url), "utf8")) as ContentAsset;
const ayahText = (surah: number, ayah: number) => content.surahs.find((s) => s.number === surah)!.ayahs.find((a) => a.ayah === ayah)!.text;

// The numbering the app really uses (with the surah and ayah known).
const provider = new OfflineQuranContentProvider(content);
const engineWords = (words: ReadonlyArray<{ sign?: true; span?: number }>) =>
  words.reduce((total, word) => total + (word.sign ? 0 : word.span ?? 1), 0);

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
      const words = provider.getWords({ surah: surah.number, ayah: ayah.ayah });
      const basmalah = ayah.ayah === 1 && surah.number !== 1 && surah.number !== 9 ? 4 : 0;
      let expected = 0;
      words.forEach((word, position) => {
        if (word.sign) {
          assert.ok(position < basmalah || !/\p{L}/u.test(word.text), `${surah.number}:${ayah.ayah}`);
          return;
        }
        assert.equal(word.index, expected, `${surah.number}:${ayah.ayah}`);
        expected += word.span ?? 1;
      });
      if (words.some((word, position) => word.sign && position >= basmalah)) withSigns += 1;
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
      const mine = engineWords(provider.getWords({ surah: surah.number, ayah: ayah.ayah }));
      const theirs = engine.get(`${surah.number}:${ayah.ayah}`);
      if (theirs !== undefined && theirs !== mine) different.push(`${surah.number}:${ayah.ayah} (${mine} vs ${theirs})`);
    }
  }
  assert.deepEqual(different.slice(0, 20), [], `${different.length} ayahs differ`);
});

// Engine word counts printed by this file's ref-v3 test on the owner's PC (2026-12-08).
const ENGINE_COUNTS: Array<[number, number, number]> = [
  [2, 1, 1], [2, 181, 14], [3, 1, 1], [4, 1, 28], [5, 1, 23], [6, 1, 14], [7, 1, 1], [8, 1, 18], [8, 6, 12], [10, 1, 5],
  [11, 1, 10], [12, 1, 5], [13, 1, 15], [13, 37, 20], [14, 1, 16], [15, 1, 6], [16, 1, 9], [17, 1, 21], [18, 1, 11], [19, 1, 1]
];

test("the ayahs that differed from the engine now have the engine's word count", () => {
  for (const [surah, ayah, count] of ENGINE_COUNTS) {
    assert.equal(engineWords(provider.getWords({ surah, ayah })), count, `${surah}:${ayah}`);
  }
});

test("the basmalah in front of ayah 1 is shown but not numbered; surah 1 keeps it, surah 9 has none", () => {
  const words = provider.getWords({ surah: 14, ayah: 1 });
  assert.deepEqual(words.slice(0, 4).map((word) => [word.index, word.sign]), [[-1, true], [-1, true], [-1, true], [-1, true]]);
  assert.equal(words[4]!.index, 0);
  assert.deepEqual(provider.getWords({ surah: 1, ayah: 1 }).map((word) => word.index), [0, 1, 2, 3]);
  assert.equal(provider.getWords({ surah: 9, ayah: 1 })[0]!.index, 0);
});

test("a token the engine counts as two words follows both of them", () => {
  const words = provider.getWords({ surah: 8, ayah: 6 });
  const double = words[3]!;
  assert.equal(double.span, 2);
  assert.equal(double.index, 3);
  assert.equal(words[4]!.index, 5);
  const at = (wordIndex: number) => ({ surah: 8, ayah: 6, wordIndex, totalWords: 12, matchedIndices: [] as number[] });
  assert.equal(getWordHighlight(double, at(2)), "upcoming");
  assert.equal(getWordHighlight(double, at(3)), "current");
  assert.equal(getWordHighlight(double, at(4)), "current");
  assert.equal(getWordHighlight(double, at(5)), "passed");
  assert.equal(getWordHighlight(double, at(2), [4]), "skipped");
  assert.equal(getWordHighlight(words[4]!, at(5)), "current");
});
