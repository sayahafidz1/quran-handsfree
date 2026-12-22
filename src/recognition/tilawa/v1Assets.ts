/**
 * Pure helpers for where the Tilawa files come from. No browser or package
 * imports, so they can be unit-tested with plain Node. The names keep "v1" (the
 * alias `tilawa-v1`); since 2026-12 the alias points to @tilawa/core 2.x (2.5 with the v3 models).
 *
 * - "remote" (default): the SDK downloads the model from tilawa.dev and the
 *   onnxruntime-web files from jsDelivr (needs internet).
 * - "local": everything is read from this app's own origin (`/tilawa-v1/`,
 *   filled by `npm run setup:v1`), with no request to another site.
 */
export type V1AssetMode = "local" | "remote";
export type V1Tier = "auto" | "full" | "lite";
export type V1Provider = "webgpu" | "wasm";

export function parseAssetMode(value: string | undefined): V1AssetMode {
  return value === "local" ? "local" : "remote";
}

/** Local mode only ships the tier that `setup:v1` downloaded, so it never lets the SDK pick ("auto"). */
export function resolveTier(mode: V1AssetMode, value: string | undefined): V1Tier {
  if (value === "full" || value === "lite") return value;
  return mode === "local" ? "full" : "auto";
}

/**
 * Tier to retry with when loading the model failed (for example, not enough memory on a weak phone for the
 * 68 MB "full" model). Only remote mode has a fallback: local mode ships just the tier `setup:v1` downloaded.
 * Returns null when there is nothing lighter to try.
 */
export function fallbackTier(mode: V1AssetMode, tier: V1Tier): V1Tier | null {
  if (mode !== "remote") return null;
  return tier === "lite" ? null : "lite";
}

/**
 * Tier to try first. In remote mode, a device that already had to fall back to "lite" starts with "lite"
 * from then on, so it does not retry the full model (and fail again) at every launch. Local mode is unchanged.
 */
export function chooseStartTier(mode: V1AssetMode, tier: V1Tier, preferLite: boolean): V1Tier {
  return mode === "remote" && preferLite ? "lite" : tier;
}

/** Name of the SDK's browser cache for model files (`DEFAULTS.cacheName` in @tilawa/core). */
export const MODEL_CACHE_NAME = "tilawa-models";

/**
 * True for a model-cache key of an older model: Tilawa 1.0 (`spliced-clean@1-int8/model.onnx`,
 * `spliced-clean-lite@1-int8/model.onnx`) or the Tilawa 2.0 set (`tilawa-v2-...@1/model.onnx`). The v3 models use
 * other ids (`tilawa-v3-...@1/model.onnx`) and the SDK only replaces older versions of the same id, so those files
 * (about 68 MB or 25 MB each) would stay in the browser for good; the worker deletes them once.
 */
export function isLegacyModelKey(key: string): boolean {
  return key.startsWith("spliced-clean@") || key.startsWith("spliced-clean-lite@") || key.startsWith("tilawa-v2-");
}

export function parseProviders(value: string | undefined): V1Provider[] | undefined {
  if (!value) return undefined;
  const list = value
    .split(",")
    .map((item) => item.trim())
    .filter((item): item is V1Provider => item === "webgpu" || item === "wasm");
  return list.length > 0 ? list : undefined;
}

/** Absolute URL prefix (with trailing slash) of the self-hosted tree, e.g. `https://app.example/tilawa-v1/`. */
export function localAssetBase(origin: string, baseUrl: string): string {
  const withLeading = baseUrl.startsWith("/") ? baseUrl : `/${baseUrl}`;
  const withTrailing = withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
  return `${origin}${withTrailing}tilawa-v1/`;
}

/** Same shape as the SDK's `ModelStorage`. */
export interface BytesStorage {
  get(key: string): Promise<Uint8Array | null>;
  put(key: string, bytes: Uint8Array): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

/**
 * Keeps downloaded model bytes only in memory, so nothing is written to the
 * browser's Cache API and an incognito window behaves like a normal one.
 */
export function createMemoryStorage(): BytesStorage {
  const store = new Map<string, Uint8Array>();
  return {
    async get(key) {
      return store.get(key) ?? null;
    },
    async put(key, bytes) {
      store.set(key, bytes);
    },
    async delete(key) {
      store.delete(key);
    },
    async keys() {
      return [...store.keys()];
    }
  };
}
