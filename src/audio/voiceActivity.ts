/**
 * Voice activity marker for diagnosis only (measures the delay between the reader's voice and the engine's
 * reports). Pure: time is passed in. It never changes the audio and nothing here feeds the reading rules.
 * Only a loudness number is kept per chunk; no audio is stored.
 */

/**
 * Chunk loudness (root mean square, 0..1) from which a chunk counts as voice. Still a guess: 0.015 produced no voice
 * lines on the owner's phone (2026-12), so it was lowered to 0.004; the log now shows the level (start) and the peak
 * (stop) so it can be tuned from real numbers.
 */
export const VOICE_RMS_THRESHOLD = 0.004;
/** Quiet for this long after the last loud chunk ends the voice. Shorter gaps (between words) stay one voice. */
export const VOICE_SILENCE_MS = 400;

export interface VoiceChange {
  kind: "start" | "stop";
  /** When the voice really began (start of the first loud chunk) or ended (end of the last loud chunk). */
  at: number;
  /** Loudness 0..1 of the first loud chunk; only for "start". */
  level?: number;
  /** Loudest chunk (0..1) of the voice that just ended; only for "stop". */
  peak?: number;
}

export interface VoiceTracker {
  /** One chunk of audio: its loudness, the time its last sample arrived, and its length. Returns a change, if any. */
  feed(rms: number, now: number, chunkMs: number): VoiceChange | null;
  /** Forget the current voice (microphone restarted). */
  reset(): void;
}

export function rootMeanSquare(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index] ?? 0;
    sum += value * value;
  }
  return Math.sqrt(sum / samples.length);
}

export function createVoiceTracker(
  threshold: number = VOICE_RMS_THRESHOLD,
  silenceMs: number = VOICE_SILENCE_MS
): VoiceTracker {
  let speaking = false;
  let lastLoudEnd = 0;
  let peak = 0;
  return {
    feed(rms, now, chunkMs) {
      if (rms >= threshold) {
        lastLoudEnd = now;
        if (speaking) {
          peak = Math.max(peak, rms);
          return null;
        }
        speaking = true;
        peak = rms;
        return { kind: "start", at: now - chunkMs, level: rms };
      }
      if (speaking && now - lastLoudEnd >= silenceMs) {
        speaking = false;
        return { kind: "stop", at: lastLoudEnd, peak };
      }
      return null;
    },
    reset() {
      speaking = false;
      lastLoudEnd = 0;
      peak = 0;
    }
  };
}
