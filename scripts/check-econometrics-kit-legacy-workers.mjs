import assert from "node:assert/strict";
import fs from "node:fs/promises";

const routes = [
  ["dist/learn/stata/service-worker.js", "/learn/stata/"],
  ["dist/STATAverse/service-worker.js", "/STATAverse/"],
];
const currentWorker = await fs.readFile(
  "dist/learn/econometrics-kit/service-worker.js",
  "utf8",
);

for (const [file, scope] of routes) {
  const source = await fs.readFile(file, "utf8");
  assert.equal(source, currentWorker);
  assert.match(source, /const LEGACY_BASE = \["\/STATAverse\/", "\/learn\/stata\/"\]/);
  assert.match(source, /url\.pathname\.slice\(LEGACY_BASE\.length\)/);
  assert.match(source, /\/learn\/econometrics-kit\//);
  assert.ok(source.includes(scope), `${file} must recognize its own registration scope`);
  assert.deepEqual(
    (await fs.readdir(file.slice(0, file.lastIndexOf("/")))).sort(),
    ["service-worker.js"],
    `${file} must not republish the retired app`,
  );
}

console.log(
  "Legacy workers are present at both retired mounts and forward into the canonical route.",
);
