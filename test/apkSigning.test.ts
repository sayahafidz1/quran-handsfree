import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const url = (path: string) => new URL(`../${path}`, import.meta.url);
const text = (path: string) => readFileSync(url(path), "utf8");
const workflow = text(".github/workflows/android-apk.yml");

const SECRETS = ["QHF_KEYSTORE_BASE64", "QHF_KEYSTORE_PASSWORD", "QHF_KEY_ALIAS", "QHF_KEY_PASSWORD"];

/** The steps of the job, each as its own block of text (steps start with "      - " in this file). */
const steps = workflow.slice(workflow.indexOf("    steps:")).split(/\n(?=      - )/).slice(1);
const step = (name: string): string => {
  const found = steps.find((block) => block.includes(`name: ${name}`));
  assert.ok(found, `step not found: ${name}`);
  return found;
};
const position = (name: string): number => steps.findIndex((block) => block.includes(`name: ${name}`));

test("signing is a choice that defaults to no, so a normal run still builds the debug APK", () => {
  assert.match(workflow, /sign:\n(?: {8}.*\n)*? {8}default: "no"\n {8}options:\n {10}- "no"\n {10}- "yes"/);
});

test("the debug steps run only without signing and the release steps only with it", () => {
  for (const name of ["Bangun APK debug", "Beri nama APK"]) assert.match(step(name), /if: inputs\.sign != 'yes'/, name);
  for (const name of ["Periksa rahasia tanda tangan", "Atur versi APK bertanda tangan", "Bangun APK release (belum bertanda tangan)", "Tanda tangani APK"]) {
    assert.match(step(name), /if: inputs\.sign == 'yes'/, name);
  }
  const uploads = steps.filter((block) => block.startsWith("      - uses: actions/upload-artifact@v4"));
  assert.equal(uploads.length, 2);
  assert.match(uploads[0]!, /if: inputs\.sign != 'yes'[\s\S]*quran-handsfree-\$\{\{ matrix\.tier \}\}\.apk/);
  assert.match(uploads[1]!, /if: inputs\.sign == 'yes'[\s\S]*quran-handsfree-\$\{\{ matrix\.tier \}\}-signed\.apk/);
});

test("order: project exists, secrets and version, icons, web copy, release build, sign, remove the key, upload", () => {
  const order = ["Buat proyek Android", "Periksa rahasia tanda tangan", "Atur versi APK bertanda tangan", "Pasang ikon aplikasi", "Salin web ke proyek Android", "Bangun APK release (belum bertanda tangan)", "Tanda tangani APK", "Hapus kunci sementara"].map(position);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.ok(order.every((index) => index >= 0));
  assert.equal(new Set(order).size, order.length);
  assert.ok(steps.length - 1 === steps.findIndex((block) => block.includes("-signed.apk") && block.startsWith("      - uses:")));
});

test("only the four QHF secrets are read, each only as an env entry of the same name, in two steps", () => {
  const lines = workflow.split("\n").filter((line) => line.includes("secrets."));
  assert.equal(lines.length, SECRETS.length * 2);
  for (const line of lines) {
    const match = line.match(/^ {10}(QHF_[A-Z0-9_]+): \$\{\{ secrets\.(QHF_[A-Z0-9_]+) \}\}$/);
    assert.ok(match, line);
    assert.equal(match[1], match[2]);
    assert.ok(SECRETS.includes(match[1]!), line);
  }
  assert.deepEqual(workflow.match(/secrets\.[A-Za-z0-9_]+/g)!.map((name) => name.slice(8)).sort(), [...SECRETS, ...SECRETS].sort());
  for (const name of ["Periksa rahasia tanda tangan", "Tanda tangani APK"]) for (const secret of SECRETS) assert.ok(step(name).includes(`${secret}: \${{ secrets.${secret} }}`), `${name} ${secret}`);
});

test("passwords are passed by environment variable, never on the command line, and nothing is traced", () => {
  const sign = step("Tanda tangani APK");
  assert.match(sign, /--ks-pass env:QHF_KEYSTORE_PASSWORD/);
  assert.match(sign, /--key-pass env:QHF_KEY_PASSWORD/);
  assert.doesNotMatch(workflow, /(?:ks-pass|key-pass) (?:pass|file|stdin):/);
  assert.doesNotMatch(workflow, /set -[a-z]*x|bash -x|ACTIONS_STEP_DEBUG/);
  assert.doesNotMatch(workflow, /echo[^\n]*\$\{?QHF_(?:KEYSTORE_PASSWORD|KEY_PASSWORD|KEY_ALIAS)/);
  assert.doesNotMatch(workflow, /\$\{\{ secrets\.[A-Za-z0-9_]+ \}\}[^\n]*(?:run|echo)/);
});

test("zipalign comes before apksigner, the result is verified, and the SHA-256 is printed to compare", () => {
  const sign = step("Tanda tangani APK");
  const align = sign.indexOf("zipalign");
  const signing = sign.indexOf('apksigner" sign');
  const verify = sign.indexOf('apksigner" verify');
  assert.ok(align > 0 && signing > align && verify > signing);
  assert.match(sign, /certificate SHA-256 digest/);
  assert.match(sign, /set -euo pipefail/);
});

test("the key file lives outside the project, is removed even when the build fails, and is never uploaded", () => {
  assert.match(step("Tanda tangani APK"), /KEYSTORE="\$RUNNER_TEMP\/qhf\.jks"/);
  const remove = step("Hapus kunci sementara");
  assert.match(remove, /if: always\(\) && inputs\.sign == 'yes'/);
  assert.match(remove, /rm -f "\$RUNNER_TEMP\/qhf\.jks"/);
  for (const line of workflow.split("\n").filter((entry) => /^\s+path:/.test(entry))) assert.doesNotMatch(line, /jks|keystore|RUNNER_TEMP/);
});

test("a missing secret stops the build with a clear message", () => {
  const check = step("Periksa rahasia tanda tangan");
  for (const secret of SECRETS) assert.ok(check.includes(secret), secret);
  assert.match(check, /\[ -z "\$\{!name\}" \]/);
  assert.match(check, /exit 1/);
});

test("the version code grows with every run and only the signed build changes it", () => {
  const version = step("Atur versi APK bertanda tangan");
  assert.match(version, /s\/versionCode 1\$\/versionCode \$\{\{ github\.run_number \}\}\//);
  assert.match(version, /versionName "1\.0\.\$\{\{ github\.run_number \}\}"/);
  assert.match(version, /exit 1/);
  assert.equal(workflow.split("github.run_number").length - 1, 2);
});

test("the permissions of the workflow stay read-only", () => {
  assert.match(workflow, /permissions:\n {2}contents: read/);
});

test("key files are ignored by Git and none is tracked", () => {
  const ignore = text(".gitignore").split("\n");
  assert.ok(ignore.includes("*.jks"));
  assert.ok(ignore.includes("*.keystore"));
  let tracked: string[];
  try {
    tracked = execFileSync("git", ["ls-files"], { cwd: fileURLToPath(url("")), encoding: "utf8" }).split("\n");
  } catch {
    return; // no git or not a checkout: the ignore rules above still apply
  }
  assert.deepEqual(tracked.filter((file) => /\.(jks|keystore|p12|pfx)$/i.test(file)), []);
});
