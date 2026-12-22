import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the tilawa-v1 alias is pinned to an exact @tilawa/core 2.5.x version", () => {
  const dependencies = JSON.parse(read("package.json")).dependencies as Record<string, string>;
  assert.match(dependencies["tilawa-v1"] ?? "", /^npm:@tilawa\/core@2\.5\.\d+$/);
});

test("the setup script downloads the Tilawa v3 models from /v3/ with a size and SHA-256 for each tier", () => {
  const script = read("scripts/setup-tilawa-v1.mjs");
  assert.match(script, /const SOURCE = "https:\/\/tilawa\.dev\/v3\/";/);
  for (const tier of ["full", "lite"]) {
    const block = script.match(new RegExp(`${tier}: \\{([^}]*)\\}`))?.[1] ?? "";
    assert.match(block, new RegExp(`path: "models/tilawa-v3-${tier}-c16-l256-int8/1/model\\.onnx"`), tier);
    assert.match(block, /bytes: \d{7,9},/, tier);
    assert.match(block, /sha256: "[0-9a-f]{64}",/, tier);
  }
  assert.doesNotMatch(script, /spliced-clean/);
});

test("the worker loads the ref-v3 reference that matches the v3 models", () => {
  const worker = read("src/workers/recognition.v1.worker.ts");
  assert.match(worker, /tilawa-v1\/assets\/ref-v3\.json\?url/);
  assert.doesNotMatch(worker, /ref-v2/);
});

test("the worker pins the v3 model set in both asset modes", () => {
  const worker = read("src/workers/recognition.v1.worker.ts");
  assert.match(worker, /const TILAWA_MODEL_SET: ModelSet = "v3";/);
  assert.equal(worker.match(/models: TILAWA_MODEL_SET/g)?.length, 2);
});
