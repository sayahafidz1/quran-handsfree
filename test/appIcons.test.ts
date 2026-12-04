import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const url = (path: string) => new URL(`../${path}`, import.meta.url);
const text = (path: string) => readFileSync(url(path), "utf8");

/** Width and height from a PNG header (signature, then the IHDR chunk). */
function pngSize(path: string): { width: number; height: number } {
  const bytes = readFileSync(url(path));
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${path} is not a PNG`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

const manifest = JSON.parse(text("public/manifest.webmanifest")) as {
  theme_color: string;
  icons: { src: string; sizes: string; type: string; purpose: string }[];
};

test("every manifest icon exists with the size it declares, and a maskable icon is offered", () => {
  assert.ok(manifest.icons.length >= 3);
  for (const icon of manifest.icons) {
    const path = `public${icon.src}`;
    assert.ok(existsSync(url(path)), `${path} is missing`);
    const [width, height] = icon.sizes.split("x").map(Number);
    assert.deepEqual(pngSize(path), { width, height }, path);
    assert.equal(icon.type, "image/png");
  }
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
  assert.ok(manifest.icons.some((icon) => icon.purpose === "any" && icon.sizes === "512x512"));
});

test("index.html links the favicon and the apple-touch-icon, and the files exist", () => {
  const html = text("index.html");
  for (const [href, size] of [["/icons/favicon-32.png", 32], ["/icons/apple-touch-icon.png", 180]] as const) {
    assert.ok(html.includes(`href="${href}"`), href);
    assert.deepEqual(pngSize(`public${href}`), { width: size, height: size }, href);
  }
});

test("the icons are part of the offline app shell and the cache version moved on", () => {
  const worker = text("public/sw.js");
  const shell = worker.match(/const APP_SHELL = \[([^\]]*)\]/)?.[1] ?? "";
  for (const src of [...manifest.icons.map((icon) => icon.src), "/icons/apple-touch-icon.png", "/icons/favicon-32.png"]) {
    assert.ok(shell.includes(`"${src}"`), `${src} is not in APP_SHELL`);
  }
  assert.match(worker, /const CACHE = "quran-handsfree-v(?:[8-9]|\d{2,})";/);
});

test("the Android launcher icons exist in every density at the right size", () => {
  const densities = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] } as const;
  for (const [density, [launcher, layer]] of Object.entries(densities)) {
    const dir = `assets/android-res/mipmap-${density}`;
    for (const name of ["ic_launcher.png", "ic_launcher_round.png"]) {
      assert.deepEqual(pngSize(`${dir}/${name}`), { width: launcher, height: launcher }, `${dir}/${name}`);
    }
    assert.deepEqual(pngSize(`${dir}/qhf_foreground.png`), { width: layer, height: layer }, `${dir}/qhf_foreground.png`);
  }
});

test("the adaptive icon uses our own layers and the background colour equals the theme colour", () => {
  for (const name of ["ic_launcher.xml", "ic_launcher_round.xml"]) {
    const xml = text(`assets/android-res/mipmap-anydpi-v26/${name}`);
    assert.match(xml, /@mipmap\/qhf_foreground/);
    assert.match(xml, /@color\/qhf_background/);
  }
  const colour = text("assets/android-res/values/qhf_colors.xml").match(/name="qhf_background">(#[0-9a-fA-F]{6})</)?.[1];
  assert.equal(colour?.toLowerCase(), manifest.theme_color.toLowerCase());
});

test("the original logo is kept and the 1024 px sources exist", () => {
  assert.deepEqual(pngSize("assets/logo-original.png"), { width: 1080, height: 1080 });
  assert.deepEqual(pngSize("assets/icon-only.png"), { width: 1024, height: 1024 });
  assert.deepEqual(pngSize("assets/icon-foreground.png"), { width: 1024, height: 1024 });
});

test("the APK workflow installs the icons after the Android project exists and before the web copy", () => {
  const workflow = text(".github/workflows/android-apk.yml");
  const created = workflow.indexOf("name: Buat proyek Android");
  const icons = workflow.indexOf("name: Pasang ikon aplikasi");
  const synced = workflow.indexOf("name: Salin web ke proyek Android");
  assert.ok(created > 0 && icons > created && synced > icons);
  assert.match(workflow, /cp -r assets\/android-res\/\. "\$RES\/"/);
});
