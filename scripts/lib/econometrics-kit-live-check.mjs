import { createHash } from "node:crypto";

const SITE = "https://ihelfrich.github.io";
const ASSETS = [
  "assets/css/console.css",
  "assets/js/console.js",
  "assets/css/method-lab.css",
  "assets/js/method-lab.js",
];
const PAGES = [
  ["", /<html\b/i],
  ["Console/", /id="console-results"/],
  ["Labs/", /id="labs-main"/],
  ["MethodLab/", /id="method-preview"/],
];
const decoder = new TextDecoder();
const stampOf = (html) => /console\.js\?v=([a-z0-9]+)/.exec(html)?.[1] ?? null;
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
// The Kit's package-site step removes source-map pointers from public JS.
// Match that precise transformation before comparing a deployed asset with
// the committed source. The source-map files themselves are not published.
const packaged = (path, bytes) =>
  path.endsWith(".js")
    ? Buffer.from(decoder.decode(bytes).replace(/\n?\/\/# sourceMappingURL=.*(?:\n|$)/g, "\n"))
    : bytes;

async function bytesAt(fetcher, url) {
  const response = await fetcher(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length) throw new Error(`${url}: empty HTTP 200 response`);
  return bytes;
}

export async function expectedKitRelease(pin, fetcher = fetch) {
  const source = `https://raw.githubusercontent.com/${pin.repository}/${pin.commit}/`;
  const html = decoder.decode(await bytesAt(fetcher, source + "Console/index.html"));
  const stamp = stampOf(html);
  if (!stamp) throw new Error("The pinned Console has no script version stamp.");
  const assets = Object.fromEntries(
    await Promise.all(
      ASSETS.map(async (path) => [path, digest(packaged(path, await bytesAt(fetcher, source + path)))]),
    ),
  );
  return { stamp, assets };
}

export async function probeKitSite({ pin, expected, site = SITE, fetcher = fetch }) {
  const base = pin.base.replace(/\/$/, "") + "/";
  const url = (path) => `${site}${base}${path}?check=${Date.now()}`;
  const release = JSON.parse(decoder.decode(await bytesAt(fetcher, url("site-release.json"))));
  if (release.commit !== pin.commit || release.source !== pin.repository || release.base !== pin.base)
    throw new Error(`release receipt differs from pin: ${release.commit ?? "missing commit"}`);

  await Promise.all(
    PAGES.map(async ([path, marker]) => {
      const html = decoder.decode(await bytesAt(fetcher, url(path)));
      if (html.length < 1000 || !/<html\b/i.test(html) || !marker.test(html))
        throw new Error(`${path || "home"}: missing page content`);
      if (path === "Console/" && stampOf(html) !== expected.stamp)
        throw new Error(`Console script stamp differs from pin: ${stampOf(html)}`);
    }),
  );
  await Promise.all(
    ASSETS.map(async (path) => {
      const actual = digest(await bytesAt(fetcher, url(path)));
      if (actual !== expected.assets[path])
        throw new Error(`${path}: bytes differ from the pinned source`);
    }),
  );
  return { commit: release.commit, stamp: expected.stamp, pages: PAGES.length, assets: ASSETS.length };
}

export async function verifyKitSite({
  pin,
  expected,
  site = SITE,
  fetcher = fetch,
  tries = 40,
  wait = 30,
  stable = 3,
  minimumObservationMs = 300_000,
  now = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  report = () => {},
}) {
  let consecutive = 0;
  let lastError;
  const started = now();
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const result = await probeKitSite({ pin, expected, site, fetcher });
      consecutive++;
      report(`try ${attempt}: ${result.commit.slice(0, 7)}, ${result.pages} pages and ${result.assets} assets match (${consecutive}/${stable} stable)`);
      if (consecutive >= stable && now() - started >= minimumObservationMs)
        return result;
    } catch (error) {
      consecutive = 0;
      lastError = error;
      report(`try ${attempt}: ${error.message}`);
    }
    if (attempt < tries) await sleep(wait * 1000);
  }
  throw new Error(`Public Econometrics Kit verification did not stabilize after ${tries} tries: ${lastError?.message ?? "observation period or consecutive matches incomplete"}`);
}
