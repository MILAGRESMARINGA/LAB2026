import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url));
const manifest = JSON.parse(read("public/manifest.webmanifest"));
function pngSize(src) {
  assert.match(src, /^\/icons\/[a-z0-9-]+\.png$/);
  const png = read(`public${src}`);
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.subarray(12, 16).toString(), "IHDR");
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
}

test("PWA retains its identity and separate regular and Android maskable PNGs", () => {
  assert.deepEqual([manifest.id, manifest.start_url, manifest.scope, manifest.display], ["/", "/", "/", "standalone"]);
  const expected = new Set(["any:192x192", "any:512x512", "maskable:512x512"]);
  assert.equal(new Set(manifest.icons.map(({src}) => src)).size, 3);
  for (const {src, type, sizes, purpose} of manifest.icons) {
    assert.equal(type, "image/png");
    assert.equal(pngSize(src), sizes);
    assert.ok(expected.delete(`${purpose}:${sizes}`));
  }
  assert.equal(expected.size, 0);
});

test("Safari receives a dedicated 180px Apple touch icon", () => {
  const touch = read("index.html").toString().match(/rel="apple-touch-icon" sizes="180x180" href="([^"]+)"/);
  assert.ok(touch);
  assert.equal(pngSize(touch[1]), "180x180");
});
