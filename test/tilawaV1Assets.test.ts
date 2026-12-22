import test from "node:test";
import assert from "node:assert/strict";
import {
  chooseStartTier,
  createMemoryStorage,
  fallbackTier,
  isLegacyModelKey,
  localAssetBase,
  MODEL_CACHE_NAME,
  parseAssetMode,
  parseProviders,
  resolveTier
} from "../src/recognition/tilawa/v1Assets.ts";

test("asset mode is remote unless explicitly local", () => {
  assert.equal(parseAssetMode(undefined), "remote");
  assert.equal(parseAssetMode(""), "remote");
  assert.equal(parseAssetMode("LOCAL"), "remote");
  assert.equal(parseAssetMode("remote"), "remote");
  assert.equal(parseAssetMode("local"), "local");
});

test("tier: explicit full/lite wins; otherwise local means full and remote means auto", () => {
  assert.equal(resolveTier("local", undefined), "full");
  assert.equal(resolveTier("local", "auto"), "full");
  assert.equal(resolveTier("remote", undefined), "auto");
  assert.equal(resolveTier("remote", "auto"), "auto");
  assert.equal(resolveTier("local", "lite"), "lite");
  assert.equal(resolveTier("remote", "full"), "full");
});

test("fallback tier: remote retries with lite unless already lite; local has no fallback", () => {
  assert.equal(fallbackTier("remote", "full"), "lite");
  assert.equal(fallbackTier("remote", "auto"), "lite");
  assert.equal(fallbackTier("remote", "lite"), null);
  assert.equal(fallbackTier("local", "full"), null);
  assert.equal(fallbackTier("local", "lite"), null);
});

test("start tier: a remembered lite preference wins in remote mode only", () => {
  assert.equal(chooseStartTier("remote", "full", true), "lite");
  assert.equal(chooseStartTier("remote", "auto", true), "lite");
  assert.equal(chooseStartTier("remote", "full", false), "full");
  assert.equal(chooseStartTier("remote", "lite", false), "lite");
  assert.equal(chooseStartTier("local", "full", true), "full");
});

test("providers keep only known values in order, or fall back to the SDK default", () => {
  assert.equal(parseProviders(undefined), undefined);
  assert.equal(parseProviders("cuda"), undefined);
  assert.deepEqual(parseProviders("wasm"), ["wasm"]);
  assert.deepEqual(parseProviders(" webgpu , wasm "), ["webgpu", "wasm"]);
  assert.deepEqual(parseProviders("webgpu,cuda"), ["webgpu"]);
});

test("local asset base is absolute, ends with a slash, and respects the Vite base", () => {
  assert.equal(localAssetBase("https://app.test", "/"), "https://app.test/tilawa-v1/");
  assert.equal(localAssetBase("http://localhost:5173", "/app/"), "http://localhost:5173/app/tilawa-v1/");
  assert.equal(localAssetBase("https://app.test", "app"), "https://app.test/app/tilawa-v1/");
});

test("memory storage stores, lists, replaces and deletes bytes", async () => {
  const storage = createMemoryStorage();
  assert.equal(await storage.get("a"), null);
  await storage.put("a", new Uint8Array([1, 2]));
  await storage.put("b", new Uint8Array([3]));
  assert.deepEqual([...(await storage.get("a")) ?? []], [1, 2]);
  assert.deepEqual((await storage.keys()).sort(), ["a", "b"]);
  await storage.put("a", new Uint8Array([9]));
  assert.deepEqual([...(await storage.get("a")) ?? []], [9]);
  await storage.delete("a");
  assert.equal(await storage.get("a"), null);
  assert.deepEqual(await storage.keys(), ["b"]);
});

test("legacy model keys: only the Tilawa 1.0 model files are cleaned from the model cache", () => {
  assert.equal(MODEL_CACHE_NAME, "tilawa-models");
  assert.equal(isLegacyModelKey("spliced-clean@1-int8/model.onnx"), true);
  assert.equal(isLegacyModelKey("spliced-clean-lite@1-int8/model.onnx"), true);
  assert.equal(isLegacyModelKey("tilawa-v2-full-c16-l128-int8@1/model.onnx"), true);
  assert.equal(isLegacyModelKey("tilawa-v2-lite-c16-l128-int8@1/model.onnx"), true);
  assert.equal(isLegacyModelKey("tilawa-v3-full-c16-l256-int8@1/model.onnx"), false);
  assert.equal(isLegacyModelKey("tilawa-v3-lite-c16-l256-int8@1/model.onnx"), false);
  assert.equal(isLegacyModelKey("reference/ref-v3.json"), false);
  assert.equal(isLegacyModelKey(""), false);
});
