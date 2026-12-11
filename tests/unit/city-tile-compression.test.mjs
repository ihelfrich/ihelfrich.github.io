import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { compressCityTiles } from "../../scripts/compress-city-tiles.mjs";
import { installCompressedCityJsonFetch } from "../../src/scripts/city/compressed-json-fetch.mjs";

test("built tile compression rewrites existing manifest URLs and preserves the source payload", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "city-tile-compression-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const tilePath = join(root, "parcels", "tiles", "0_0.json");
  const manifestPath = join(root, "parcels", "manifest.json");
  await mkdir(join(root, "parcels", "tiles"), { recursive: true });
  const original = JSON.stringify({ type: "FeatureCollection", features: Array.from({ length: 80 }, (_, i) => ({ id: `parcel-${i}`, value: "a repeated tile attribute" })) });
  await writeFile(tilePath, original);
  await writeFile(manifestPath, JSON.stringify({ tiles: [{ url: "/st-louis/parcels/tiles/0_0.json", bytes: Buffer.byteLength(original), sha256: "raw-content-hash" }] }));

  const result = await compressCityTiles({ distRoot: root });
  assert.equal(result.tiles, 1);
  assert.equal(result.rewrittenManifests, 1);
  assert.ok(result.savedBytes > 0);
  await assert.rejects(readFile(tilePath));
  assert.equal(gunzipSync(await readFile(`${tilePath}.gz`)).toString(), original);
  assert.deepEqual(JSON.parse(await readFile(manifestPath, "utf8")), {
    tiles: [{ url: "/st-louis/parcels/tiles/0_0.json.gz", bytes: Buffer.byteLength(original), sha256: "raw-content-hash" }],
  });
});

test("fetch wrapper exposes gzip JSON as a normal same-origin JSON response", async () => {
  const payload = { records: [1, 2, 3] };
  const target = {
    location: { href: "https://ihelfrich.github.io/st-louis/" },
    fetch: async () => new Response(gzipSync(Buffer.from(JSON.stringify(payload))), {
      headers: { "content-type": "application/gzip", "content-length": "99" },
    }),
  };
  installCompressedCityJsonFetch(target);
  const response = await target.fetch("/st-louis/parcels/tiles/0_0.json.gz");
  assert.deepEqual(await response.json(), payload);
  assert.equal(response.headers.get("content-type"), "application/json; charset=utf-8");
  assert.equal(response.headers.get("content-length"), null);
});

test("fetch wrapper leaves ordinary and off-site responses unchanged", async () => {
  const ordinary = new Response("{}", { headers: { "content-type": "application/json" } });
  const calls = [];
  const target = { location: { href: "https://ihelfrich.github.io/st-louis/" }, fetch: async (url) => { calls.push(url); return ordinary; } };
  installCompressedCityJsonFetch(target);
  assert.equal(await target.fetch("/st-louis/parcels/manifest.json"), ordinary);
  assert.equal(await target.fetch("https://example.org/st-louis/tiles/0.json.gz"), ordinary);
  assert.deepEqual(calls, ["/st-louis/parcels/manifest.json", "https://example.org/st-louis/tiles/0.json.gz"]);
});

test("fetch wrapper accepts a server that already decoded gzip content encoding", async () => {
  const payload = { records: [4, 5] };
  const target = {
    location: { href: "https://ihelfrich.github.io/st-louis/" },
    fetch: async () => new Response(JSON.stringify(payload), {
      headers: { "content-type": "application/gzip", "content-encoding": "gzip", "content-length": "15" },
    }),
  };
  installCompressedCityJsonFetch(target);
  const response = await target.fetch("/st-louis/parcels/tiles/0_0.json.gz");
  assert.deepEqual(await response.json(), payload);
  assert.equal(response.headers.get("content-type"), "application/json; charset=utf-8");
  assert.equal(response.headers.get("content-encoding"), null);
});
