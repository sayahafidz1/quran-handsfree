import test from "node:test";
import assert from "node:assert/strict";
import { createReadingLog, describeRecognitionEvent, describeSessionChange, describeVoiceChange, READING_LOG_MAX } from "../src/app/readingLog.ts";
import type { RecognitionEvent } from "../src/recognition/types.ts";

test("keeps only the newest entries and prints seconds relative to the first kept entry", () => {
  const log = createReadingLog(3);
  [1000, 2500, 4000, 9000].forEach((t, i) => log.add(t, `e${i}`));
  assert.equal(log.size(), 3);
  assert.equal(log.toText(), "+0.0s e1\n+1.5s e2\n+6.5s e3");
});

test("header comes first and clear empties the log", () => {
  const log = createReadingLog();
  log.add(5, "a");
  assert.equal(log.toText("HEAD"), "HEAD\n+0.0s a");
  log.clear();
  assert.equal(log.size(), 0);
  assert.equal(log.toText(), "");
});

test("describes verse matches and word progress with the verdict of the session", () => {
  const match = { type: "verse_match", surah: 11, ayah: 12, verse_text: "", confidence: 0.874, basmala: true } as RecognitionEvent;
  assert.equal(describeRecognitionEvent(match), "verse_match 11:12 keyakinan=87% basmalah");
  const progress = {
    type: "word_progress", surah: 11, ayah: 12, word_index: 4, total_words: 10, matched_indices: [0, 1, 2, 3, 4]
  } as RecognitionEvent;
  assert.equal(
    describeRecognitionEvent(progress, true),
    "word_progress 11:12 kursor=kata 5/10 cocok=[0,1,2,3,4] diterima"
  );
  assert.match(describeRecognitionEvent(progress, false)!, /diabaikan$/);
  assert.equal(describeRecognitionEvent({ type: "ready" } as RecognitionEvent), null);
});

test("describes a session change only when the state or the active verse changed", () => {
  const tracking = { state: "tracking", currentVerse: { surah: 11, ayah: 12 }, expectedNextVerse: null } as const;
  const waiting = { state: "expecting_next", currentVerse: { surah: 11, ayah: 12 }, expectedNextVerse: { surah: 11, ayah: 13 } } as const;
  assert.equal(describeSessionChange(tracking, tracking), null);
  assert.equal(
    describeSessionChange(tracking, waiting),
    "sesi tracking -> expecting_next aktif=11:12 berikutnya=11:13"
  );
  assert.equal(describeSessionChange(null, tracking), "sesi - -> tracking aktif=11:12 berikutnya=-");
});

test("keeps the newest 400 entries by default", () => {
  assert.equal(READING_LOG_MAX, 400);
  const log = createReadingLog();
  for (let i = 0; i < 450; i += 1) log.add(i, `e${i}`);
  assert.equal(log.size(), 400);
  assert.match(log.toText(), /^\+0\.0s e50\n/);
});

test("an entry with an earlier time (a voice stop noticed late) is placed in time order", () => {
  const log = createReadingLog();
  log.add(1000, "a");
  log.add(2000, "c");
  log.add(1500, "b");
  log.add(2000, "d");
  assert.equal(log.toText(), "+0.0s a\n+0.5s b\n+1.0s c\n+1.0s d");
});

test("describes the start and the stop of the voice", () => {
  assert.equal(describeVoiceChange({ kind: "start", at: 0, level: 0.0314 }), "suara mulai tingkat=3.1%");
  assert.equal(describeVoiceChange({ kind: "start", at: 0, level: 0.0042 }), "suara mulai tingkat=0.4%");
  assert.equal(describeVoiceChange({ kind: "stop", at: 0 }), "suara berhenti");
  assert.equal(describeVoiceChange({ kind: "stop", at: 0, peak: 0.0875 }), "suara berhenti puncak=8.8%");
});
