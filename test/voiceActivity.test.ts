import test from "node:test";
import assert from "node:assert/strict";
import { createVoiceTracker, rootMeanSquare, VOICE_RMS_THRESHOLD, VOICE_SILENCE_MS } from "../src/audio/voiceActivity.ts";

const LOUD = VOICE_RMS_THRESHOLD * 4;
const QUIET = VOICE_RMS_THRESHOLD / 10;

test("root mean square of silence, a constant and an empty chunk", () => {
  assert.equal(rootMeanSquare(new Float32Array(100)), 0);
  assert.ok(Math.abs(rootMeanSquare(new Float32Array(100).fill(0.5)) - 0.5) < 1e-6);
  assert.equal(rootMeanSquare(new Float32Array(0)), 0);
});

test("start is reported once, at the beginning of the first loud chunk", () => {
  const tracker = createVoiceTracker();
  assert.equal(tracker.feed(QUIET, 1000, 90), null);
  assert.deepEqual(tracker.feed(LOUD, 1090, 90), { kind: "start", at: 1000, level: LOUD });
  assert.equal(tracker.feed(LOUD, 1180, 90), null);
});

test("stop is reported after enough quiet and carries the end of the last loud chunk", () => {
  const tracker = createVoiceTracker();
  tracker.feed(LOUD, 1090, 90);
  tracker.feed(LOUD, 1180, 90);
  let change = null;
  for (let now = 1270; now < 1180 + VOICE_SILENCE_MS; now += 90) {
    change = tracker.feed(QUIET, now, 90);
    assert.equal(change, null);
  }
  change = tracker.feed(QUIET, 1180 + VOICE_SILENCE_MS + 10, 90);
  assert.deepEqual(change, { kind: "stop", at: 1180, peak: LOUD });
  assert.equal(tracker.feed(QUIET, 2000, 90), null);
});

test("a short gap between words stays one voice", () => {
  const tracker = createVoiceTracker();
  tracker.feed(LOUD, 1090, 90);
  assert.equal(tracker.feed(QUIET, 1180, 90), null);
  assert.equal(tracker.feed(QUIET, 1270, 90), null);
  assert.equal(tracker.feed(LOUD, 1360, 90), null);
});

test("a new start is reported after a stop, and reset forgets the current voice", () => {
  const tracker = createVoiceTracker();
  tracker.feed(LOUD, 1090, 90);
  tracker.feed(QUIET, 1090 + VOICE_SILENCE_MS, 90);
  assert.deepEqual(tracker.feed(LOUD, 5090, 90), { kind: "start", at: 5000, level: LOUD });
  tracker.reset();
  assert.equal(tracker.feed(QUIET, 9000, 90), null);
  assert.deepEqual(tracker.feed(LOUD, 9090, 90), { kind: "start", at: 9000, level: LOUD });
});

test("the threshold is low enough for a quiet voice and the stop reports the loudest chunk of that voice", () => {
  assert.equal(VOICE_RMS_THRESHOLD, 0.004);
  const tracker = createVoiceTracker();
  assert.deepEqual(tracker.feed(0.005, 1090, 90), { kind: "start", at: 1000, level: 0.005 });
  tracker.feed(0.04, 1180, 90);
  tracker.feed(0.01, 1270, 90);
  const stop = tracker.feed(0.001, 1270 + VOICE_SILENCE_MS + 10, 90);
  assert.deepEqual(stop, { kind: "stop", at: 1270, peak: 0.04 });
});

test("the peak of one voice does not leak into the next voice", () => {
  const tracker = createVoiceTracker();
  tracker.feed(0.2, 1090, 90);
  tracker.feed(0.001, 1090 + VOICE_SILENCE_MS, 90);
  tracker.feed(0.01, 5090, 90);
  const stop = tracker.feed(0.001, 5090 + VOICE_SILENCE_MS, 90);
  assert.deepEqual(stop, { kind: "stop", at: 5090, peak: 0.01 });
});
