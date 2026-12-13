import test from "node:test";
import assert from "node:assert/strict";
import {
  expectedKitRelease,
  probeKitSite,
  verifyKitSite,
} from "../../scripts/lib/econometrics-kit-live-check.mjs";

const pin = {
  repository: "example/kit",
  commit: "a".repeat(40),
  base: "/learn/econometrics-kit/",
};
const source = `https://raw.githubusercontent.com/${pin.repository}/${pin.commit}/`;
const live = `https://example.test${pin.base}`;
const html = (marker) => `<html><body>${marker}${" ".repeat(1100)}</body></html>`;
const files = new Map([
  [source + "Console/index.html", html('<script src="console.js?v=abc123"></script>')],
  [live + "site-release.json", JSON.stringify({ source: pin.repository, commit: pin.commit, base: pin.base })],
  [live, html("Econometrics Kit")],
  [live + "Console/", html('id="console-results" <script src="console.js?v=abc123"></script>')],
  [live + "Labs/", html('id="labs-main"')],
  [live + "MethodLab/", html('id="method-preview"')],
]);
for (const path of [
  "assets/css/console.css",
  "assets/js/console.js",
  "assets/css/method-lab.css",
  "assets/js/method-lab.js",
]) {
  files.set(source + path, `pinned bytes for ${path}${path.endsWith(".js") ? "\n//# sourceMappingURL=private.map\n" : ""}`);
  files.set(live + path, `pinned bytes for ${path}${path.endsWith(".js") ? "\n" : ""}`);
}
const fetcher = (url) =>
  Promise.resolve(new Response(files.get(url.split("?")[0]) ?? "", {
    status: files.has(url.split("?")[0]) ? 200 : 404,
  }));

test("checks public pages and exact asset bytes against the pinned source", async () => {
  const expected = await expectedKitRelease(pin, fetcher);
  assert.deepEqual(
    await probeKitSite({ pin, expected, site: "https://example.test", fetcher }),
    { commit: pin.commit, stamp: "abc123", pages: 4, assets: 4 },
  );
});

test("empty HTTP 200 responses prevent a release-ready claim", async () => {
  const expected = await expectedKitRelease(pin, fetcher);
  const emptyConsole = (url, options) =>
    url.split("?")[0] === live + "Console/"
      ? Promise.resolve(new Response("", { status: 200 }))
      : fetcher(url, options);
  await assert.rejects(
    probeKitSite({ pin, expected, site: "https://example.test", fetcher: emptyConsole }),
    /Console\/.*empty HTTP 200 response/,
  );
});

test("a stale or altered asset prevents a release-ready claim", async () => {
  const expected = await expectedKitRelease(pin, fetcher);
  const altered = (url, options) =>
    url.split("?")[0] === live + "assets/js/console.js"
      ? Promise.resolve(new Response("different"))
      : fetcher(url, options);
  await assert.rejects(
    probeKitSite({ pin, expected, site: "https://example.test", fetcher: altered }),
    /console\.js: bytes differ/,
  );
});

test("requires consecutive complete probes after a transient empty response", async () => {
  const expected = await expectedKitRelease(pin, fetcher);
  let consoleCalls = 0;
  const transition = (url, options) => {
    if (url.split("?")[0] === live + "Console/" && ++consoleCalls === 1)
      return Promise.resolve(new Response(""));
    return fetcher(url, options);
  };
  const messages = [];
  await verifyKitSite({
    pin,
    expected,
    site: "https://example.test",
    fetcher: transition,
    tries: 3,
    wait: 0,
    stable: 2,
    minimumObservationMs: 0,
    sleep: async () => {},
    report: (message) => messages.push(message),
  });
  assert.equal(consoleCalls, 3);
  assert.match(messages[0], /empty HTTP 200 response/);
  assert.match(messages[2], /2\/2 stable/);
});

test("early successes do not certify a release before the observation window", async () => {
  const expected = await expectedKitRelease(pin, fetcher);
  let elapsed = 0;
  const messages = [];
  await verifyKitSite({
    pin,
    expected,
    site: "https://example.test",
    fetcher,
    tries: 4,
    wait: 1,
    stable: 2,
    minimumObservationMs: 3000,
    now: () => elapsed,
    sleep: async (ms) => { elapsed += ms; },
    report: (message) => messages.push(message),
  });
  assert.equal(messages.length, 4);
  assert.equal(elapsed, 3000);
});
