/// <reference lib="webworker" />
// Worker for the Tilawa engine behind the alias `tilawa-v1` (now @tilawa/core 2.5, v3 models and ref-v3).
// The 0.4.0 worker is untouched.
import * as ort from "onnxruntime-web/all";
import { createTilawa } from "tilawa-v1/web";
import { SessionEndedError } from "tilawa-v1";
import type { EngineEvent, ModelSet, ReferenceAssetV3, Tilawa, TilawaSession } from "tilawa-v1";
import referenceUrl from "tilawa-v1/assets/ref-v3.json?url";
import type { RecognitionEvent } from "../recognition/types";
import type { TilawaWorkerCommand } from "../recognition/tilawa/types";
import { V1PositionMapper, type V1Event } from "../recognition/tilawa/v1Mapper";
import { recognitionDebugEnabled } from "../recognition/debug";
import {
  chooseStartTier,
  createMemoryStorage,
  fallbackTier,
  isLegacyModelKey,
  localAssetBase,
  MODEL_CACHE_NAME,
  parseAssetMode,
  parseProviders,
  resolveTier,
  type V1Tier
} from "../recognition/tilawa/v1Assets";

// Pin the model set: the package default is "v3" today, but an explicit value keeps a library update from swapping models under the reference.
const TILAWA_MODEL_SET: ModelSet = "v3";
const SAMPLE_RATE = 16000;

let tilawa: Tilawa | null = null;
let session: TilawaSession | null = null;
let mapper: V1PositionMapper | null = null;

const post = (event: RecognitionEvent) => self.postMessage(event);

// "This device needs the lite model" marker, kept in the Cache API (a separate cache from the model files, and
// not touched by the service worker). Clearing the site data in the browser removes it.
const PREFERENCE_CACHE = "tilawa-v1-prefs";
const PREFER_LITE_KEY = "/__tilawa-v1/prefer-lite";

async function readLitePreference(): Promise<boolean> {
  try {
    if (typeof caches === "undefined") return false;
    const cache = await caches.open(PREFERENCE_CACHE);
    return Boolean(await cache.match(PREFER_LITE_KEY));
  } catch {
    return false;
  }
}

async function saveLitePreference(): Promise<void> {
  try {
    if (typeof caches === "undefined") return;
    const cache = await caches.open(PREFERENCE_CACHE);
    await cache.put(PREFER_LITE_KEY, new Response("lite"));
  } catch {
    // The preference is only an optimization; ignore storage failures.
  }
}

/**
 * The v3 models use other ids than Tilawa 1.0 and the 2.0 set, and the SDK only replaces older versions of the same
 * id, so a browser that ran an older build still holds that model (68 MB or 25 MB) in the model cache. Delete
 * those files; the v3 files and anything else in the cache stay.
 */
async function removeLegacyModels(): Promise<void> {
  try {
    if (typeof caches === "undefined") return;
    const cache = await caches.open(MODEL_CACHE_NAME);
    for (const request of await cache.keys()) {
      if (isLegacyModelKey(new URL(request.url).pathname.slice(1))) await cache.delete(request);
    }
  } catch {
    // Only a clean-up of old files; ignore storage failures.
  }
}

function reportProgress(progress: { stage: string; fraction: number; fromCache: boolean }): void {
  if (progress.stage !== "model") return;
  const percent = Math.round(progress.fraction * 100);
  post({ type: "loading_status", message: `Model Tilawa: ${percent}%${progress.fromCache ? " (dari cache)" : ""}` });
}

async function initialize(): Promise<void> {
  post({ type: "loading_status", message: "Memuat referensi Al-Qur'an Tilawa…" });
  const response = await fetch(referenceUrl);
  if (!response.ok) throw new Error(`Referensi Tilawa gagal dimuat (${response.status}).`);
  const reference = (await response.json()) as ReferenceAssetV3;

  // Words per ayah (Uthmani, from the same reference the engine uses), for total_words and verse_text.
  const wordsByAyah = new Map<string, readonly string[]>();
  for (const ayah of reference.ayahs) wordsByAyah.set(`${ayah.s}:${ayah.a}`, ayah.w);
  mapper = new V1PositionMapper((surah, ayah) => wordsByAyah.get(`${surah}:${ayah}`));

  const mode = parseAssetMode(import.meta.env.VITE_TILAWA_V1_ASSETS);
  const tier = resolveTier(mode, import.meta.env.VITE_TILAWA_V1_TIER);
  const providers = parseProviders(import.meta.env.VITE_TILAWA_V1_PROVIDERS);

  try {
    if (mode === "local") {
      // Self-hosted: model and onnxruntime-web files come from this app's own origin (`npm run setup:v1`),
      // the reference is bundled, and nothing is kept in the browser cache.
      post({ type: "loading_status", message: "Memuat model Tilawa dari aplikasi (tanpa internet)…" });
      tilawa = await createTilawa({
        tier,
        models: TILAWA_MODEL_SET,
        reference,
        providers,
        assetBase: localAssetBase(self.location.origin, import.meta.env.BASE_URL),
        storage: createMemoryStorage(),
        onProgress: reportProgress
      });
    } else {
      // Remote: Tilawa loads onnxruntime-web files from tilawa.dev for one specific version (1.30.0). Our
      // installed onnxruntime-web may differ, so point the loader at the files of the version we actually have.
      const ortVersion = (ort.env as { versions?: { web?: string } }).versions?.web;
      const wasmPaths = ortVersion ? `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ortVersion}/dist/` : undefined;
      await removeLegacyModels();
      post({ type: "loading_status", message: "Memuat model Tilawa (unduhan pertama bisa besar)…" });
      const load = (useTier: V1Tier) =>
        createTilawa({ tier: useTier, models: TILAWA_MODEL_SET, reference, providers, wasmPaths, onProgress: reportProgress });
      // A device that already fell back to the lite model keeps using it (no failing full attempt at every launch).
      const startTier = chooseStartTier(mode, tier, await readLitePreference());
      try {
        tilawa = await load(startTier);
      } catch (firstError) {
        // A weak phone may not have the memory for the full model; try the smaller one automatically.
        const fallback = fallbackTier(mode, startTier);
        if (!fallback) throw firstError;
        const firstDetail = firstError instanceof Error ? firstError.message : String(firstError);
        if (recognitionDebugEnabled) {
          console.debug("[TILAWA_V1]", { event: "tier_fallback", from: startTier, to: fallback, message: firstDetail });
        }
        post({
          type: "loading_status",
          message: "Model penuh gagal dimuat (kemungkinan memori perangkat kurang). Memakai model ringan; ketepatan bisa lebih rendah…"
        });
        try {
          tilawa = await load(fallback);
          await saveLitePreference();
        } catch (secondError) {
          const secondDetail = secondError instanceof Error ? secondError.message : String(secondError);
          throw new Error(`${firstDetail} | Model ringan juga gagal: ${secondDetail}`);
        }
      }
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      mode === "local"
        ? `${detail} (Mode lokal: jalankan "npm run setup:v1" lalu muat ulang.)`
        : detail
    );
  }
  if (recognitionDebugEnabled) {
    console.debug("[TILAWA_V1]", { event: "ready", model: tilawa.model });
  }
  startSession();
  post({ type: "ready" });
}

/** Tilawa sessions are one-shot, so "reset" ends the old session and starts a fresh one. */
function startSession(): void {
  if (!tilawa || !mapper) return;
  session?.dispose();
  mapper.reset();
  const activeMapper = mapper;
  session = tilawa.startFreeRecitation();
  session.subscribe((event: EngineEvent) => {
    const mapped = activeMapper.map(event as V1Event);
    if (recognitionDebugEnabled && (event.type !== "capabilities")) {
      console.debug("[TILAWA_V1]", { engineEvent: event, recognitionEvents: mapped });
    }
    for (const item of mapped) post(item);
  });
}

let commandQueue = Promise.resolve();

async function handleCommand(data: TilawaWorkerCommand): Promise<void> {
  try {
    if (data.type === "init") await initialize();
    if (data.type === "reset") startSession();
    if (data.type === "audio" && session) {
      await session.pushAudio(data.samples, SAMPLE_RATE);
    }
  } catch (error) {
    // A reset can end the session while audio is still queued; that is expected.
    if (error instanceof SessionEndedError) return;
    if (recognitionDebugEnabled) {
      console.debug("[TILAWA_V1]", {
        event: "worker_error",
        command: data.type,
        message: error instanceof Error ? error.message : String(error)
      });
    }
    post({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
}

self.onmessage = ({ data }: MessageEvent<TilawaWorkerCommand>) => {
  commandQueue = commandQueue.then(() => handleCommand(data));
};
