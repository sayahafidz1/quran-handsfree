import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the tilawa-v1 alias is pinned to an exact @tilawa/core 2.x version", () => {
  const dependencies = JSON.parse(read("package.json")).dependencies as Record<string, string>;
  assert.match(dependencies["tilawa-v1"] ?? "", /^npm:@tilawa\/core@2\.\d+\.\d+$/);
});

test("the setup script downloads the Tilawa 2 models from /v2/ with a size and SHA-256 for each tier", () => {
  const script = read("scripts/setup-tilawa-v1.mjs");
  assert.match(script, /const SOURCE = "https:\/\/tilawa\.dev\/v2\/";/);
  for (const tier of ["full", "lite"]) {
    const block = script.match(new RegExp(`${tier}: \\{([^}]*)\\}`))?.[1] ?? "";
    assert.match(block, new RegExp(`path: "models/tilawa-v2-${tier}-c16-l128-int8/1/model\\.onnx"`), tier);
    assert.match(block, /bytes: \d{7,9},/, tier);
    assert.match(block, /sha256: "[0-9a-f]{64}",/, tier);
  }
  assert.doesNotMatch(script, /spliced-clean/);
});

test("the worker loads the ref-v3 reference that matches the Tilawa 2 models", () => {
  const worker = read("src/workers/recognition.v1.worker.ts");
  assert.match(worker, /tilawa-v1\/assets\/ref-v3\.json\?url/);
  assert.doesNotMatch(worker, /ref-v2/);
});
