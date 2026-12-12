import { catalogs, catalogPages } from "./lib/econometrics-kit-directory.mjs";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PRIMARY, BOOK, CONTACT, withSlash } from "../src/data/navigation.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
const release = JSON.parse(
  await fs.readFile(
    new URL("../config/econometrics-kit.json", import.meta.url),
    "utf8",
  ),
);
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function integrateHtml(html, relative, entries = []) {
  // Older project addresses forward to the canonical Econometrics Kit route.
  html = html.replace(
    /<script src="[^"]*assets\/js\/legacy-location\.js"><\/script>\s*/g,
    "",
  );
  // Chrome decides cross-document transition eligibility before the mounted app's stylesheet loads.
  html = html.replace(
    "<head>",
    "<head><style>@view-transition{navigation:auto}@media(prefers-reduced-motion:reduce){@view-transition{navigation:none}}</style>",
  );
  const route = release.base + relative.replace(/index\.html$/, "");
  const url = new URL(route, "https://ihelfrich.github.io");
  const links = [
    ...PRIMARY,
    { label: "Probability Flubber", href: "/teaching/flubber" },
    { label: "All pages", href: "/field/#all-pages" },
    { label: "Site map", href: "/field" },
    { label: "Search website", href: "/search" },
    BOOK,
    CONTACT,
  ];
  const menu = links
    .map(
      ({ label, href }) =>
        `<a href="${escape(withSlash(href))}">${escape(label)}</a>`,
    )
    .join("");
  const nav = `<nav class="sv-site-nav" aria-label="Ian Helfrich website" data-pagefind-ignore><a class="sv-site-name" href="/">Ian Helfrich</a><a href="/teaching/">Teaching</a><span aria-hidden="true">/</span><a class="sv-kit-link" href="${release.base}"><img src="${release.base}assets/img/econometrics-kit-mark.svg" alt="">Econometrics Kit</a><details class="sv-site-menu"><summary>Site navigation</summary><div>${menu}</div></details></nav>`;
  html = html.replace(/<link\b[^>]*rel=["']canonical["'][^>]*>\s*/gi, "");
  html = html.replace(
    /<link\b[^>]*rel=["'](?:shortcut )?icon["'][^>]*>\s*/gi,
    "",
  );
  html = html.replace(/href="([^"#][^"]*)"/g, (match, href) => {
    if (/^(?:[a-z]+:|\/)/i.test(href)) return match;
    const resolved = new URL(href.replaceAll("&amp;", "&"), url);
    return `href="${escape(resolved.pathname + resolved.search + resolved.hash)}"`;
  });
  html = html.replace(
    "</head>",
    `<link rel="canonical" href="${url.href}"><link rel="icon" type="image/svg+xml" href="${release.base}assets/img/econometrics-kit-mark.svg"><link rel="stylesheet" href="${release.base}assets/css/website-navigation.css"></head>`,
  );
  // Keep a skip link before the added navigation. No JavaScript or iframe wrapper.
  const skip =
    /(<body\b[^>]*>\s*<a\b[^>]*class="skip-link"[^>]*>[\s\S]*?<\/a>)/i;
  html = skip.test(html)
    ? html.replace(skip, `$1\n${nav}`)
    : html.replace(/<body\b[^>]*>/i, `$&\n${nav}`);
  const catalog = catalogs.find(
    (c) => c.index === relative || c.template === relative,
  );
  if (catalog && entries.length) {
    const list = entries
      .map(
        (e) => `<li><a href="${escape(e.route)}">${escape(e.title)}</a></li>`,
      )
      .join("");
    html = html.replace(
      "</main>",
      `<details class="sv-directory"><summary>${catalog.label}</summary><ul>${list}</ul></details></main>`,
    );
    if (relative === catalog.template) {
      html = html.replace(/<link rel="canonical"[^>]+>/, "").replace(
        "</body>",
        `<script type="module">
        const id = new URLSearchParams(location.search).get("id");
        const list = document.querySelector(".sv-directory");
        if (!id) {
          document.querySelector("[data-concept-page]")?.removeAttribute("data-concept-page");
          document.querySelector("[data-script-page]")?.removeAttribute("data-script-page");
          document.querySelector("main .lesson")?.remove();
          const h = document.createElement("h1"); h.textContent = ${JSON.stringify(catalog.label)};
          list.before(h); list.open = true;
        }
        const entry = Array.from(list.querySelectorAll("a")).find(a => new URL(a.href).searchParams.get("id") === id);
        const canonical = document.createElement("link"); canonical.rel = "canonical"; canonical.href = entry?.href || location.origin + location.pathname; document.head.append(canonical);
        document.title = (entry?.textContent || ${JSON.stringify(catalog.label)}) + " · Econometrics Kit";
      </script></body>`,
      );
    }
  }
  const experiments = {
    "index.html": "first",
    "Labs/index.html": "identification",
    "Labs/IV/index.html": "wald",
    "Labs/Regression/index.html": "least-squares",
    "Labs/Inference/index.html": "coverage",
    "Labs/Data/index.html": "missingness",
  };
  if (experiments[relative]) {
    const target = experiments[relative],
      key = ["first", "identification"].includes(target) ? "trail" : "lab";
    html = html.replace(
      "</main>",
      `<p class="sv-directory"><a href="/teaching/flubber/?${key}=${target}#fl-studio">Try this in Probability Flubber →</a></p></main>`,
    );
  }
  if (relative === "Console/index.html")
    html = html.replace(
      "</body>",
      `<script type="module" src="${release.base}assets/js/flubber-import.js"></script><script type="module" src="/causal-practice-import.js"></script></body>`,
    );
  return html;
}
export async function validatePackage({ packageDir, allowDirty = false } = {}) {
  packageDir ??=
    process.env.ECONOMETRICS_KIT_PACKAGE_DIR ||
    path.join(root, ".sources/econometrics-kit/dist");
  let manifest;
  try {
    manifest = JSON.parse(
      await fs.readFile(path.join(packageDir, "site-package.json"), "utf8"),
    );
  } catch {
    throw new Error(
      "Econometrics Kit package missing. Build the pinned source with npm run package:site; set ECONOMETRICS_KIT_PACKAGE_DIR to its dist directory. See docs/econometrics-kit-integration.md.",
    );
  }
  if (
    manifest.version !== 1 ||
    typeof manifest.dirty !== "boolean" ||
    !Array.isArray(manifest.files) ||
    manifest.files.length > 2000 ||
    manifest.sourceCommit !== release.commit
  )
    throw new Error(
      "Econometrics Kit package does not match the pinned release.",
    );
  if (manifest.dirty && !(allowDirty && !process.env.CI))
    throw new Error(
      "The public site requires a clean Econometrics Kit source package.",
    );
  if (release.base !== "/learn/econometrics-kit/")
    throw new Error("Unexpected Econometrics Kit mount.");
  const seen = new Set(),
    verified = [];
  let total = 0;
  for (const entry of manifest.files) {
    if (
      typeof entry.path !== "string" ||
      !/^[A-Za-z0-9_@./-]+$/.test(entry.path) ||
      entry.path.startsWith("/") ||
      entry.path.split("/").some((p) => !p || p === "." || p === "..") ||
      seen.has(entry.path)
    )
      throw new Error("Unsafe or repeated Econometrics Kit package path.");
    if (
      /\.(?:map|smcl|log)$/.test(entry.path) ||
      /^(?:src|tests|docs|node_modules)\//.test(entry.path)
    )
      throw new Error("Non-public file in Econometrics Kit package.");
    seen.add(entry.path);
    const file = path.join(packageDir, entry.path);
    const resolved = await fs.realpath(file),
      packageRoot = await fs.realpath(packageDir);
    if (!resolved.startsWith(packageRoot + path.sep))
      throw new Error("Econometrics Kit package link escapes its directory.");
    const bytes = await fs.readFile(file);
    total += bytes.length;
    if (
      bytes.length !== entry.bytes ||
      createHash("sha256").update(bytes).digest("hex") !== entry.sha256 ||
      total > 40_000_000
    )
      throw new Error(
        `Econometrics Kit package failed integrity or size checks: ${entry.path}`,
      );
    verified.push([entry.path, bytes]);
  }
  for (const file of [
    "index.html",
    "Learn/index.html",
    "Labs/index.html",
    "Labs/Inference/index.html",
    "Labs/Data/index.html",
    "service-worker.js",
  ])
    if (!seen.has(file))
      throw new Error(`Econometrics Kit package is incomplete: ${file}`);
  return { manifest, verified, total };
}
export async function prepareEconometricsKit(options = {}) {
  const { manifest, verified, total } = await validatePackage(options);
  const destination = path.resolve(root, "public", "." + release.base),
    staging = destination + ".staging";
  await fs.rm(staging, { recursive: true, force: true });
  const directory = new Map();
  for (const catalog of catalogs) {
    const bytes = verified.find(([file]) => file === catalog.file)?.[1];
    if (bytes) {
      const pages = catalogPages(catalog, JSON.parse(bytes));
      directory.set(catalog.index, pages);
      directory.set(catalog.template, pages);
    }
  }
  for (const [relative, bytes] of verified) {
    const target = path.join(staging, relative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(
      target,
      relative.endsWith(".html")
        ? integrateHtml(bytes.toString(), relative, directory.get(relative))
        : bytes,
    );
  }
  const tokens = await fs.readFile(
    path.join(root, "src/styles/tokens.css"),
    "utf8",
  );
  const token = (name) => {
    const m = tokens.match(new RegExp(`--${name}:\\s*([^;]+);`));
    if (!m) throw new Error(`Missing site token ${name}`);
    return m[1];
  };
  const css = await fs.readFile(
    path.join(root, "src/styles/econometrics-kit-bar.css"),
    "utf8",
  );
  // The navigation and the Econometrics Kit workspace take their typefaces from the
  // hub's own faces. Each must be found exactly once: a renamed or moved
  // face would otherwise drop out silently and the Console would fall back
  // to a system font.
  const families = [
    "Geist Variable",
    "Newsreader Variable",
    "Geist Mono Variable",
  ];
  const faces =
    (
      await fs.readFile(path.join(root, "src/styles/fieldbook.css"), "utf8")
    ).match(/@font-face\s*\{[^}]+\}/g) ?? [];
  const familyOf = (face) =>
    /font-family:\s*["']?([^"';]+)["']?\s*;/.exec(face)?.[1].trim();
  const picked = faces.filter((face) => families.includes(familyOf(face)));
  for (const family of families) {
    const found = picked.filter((face) => familyOf(face) === family).length;
    if (found !== 1)
      throw new Error(
        `src/styles/fieldbook.css has ${found} @font-face rules for "${family}"; the Econometrics Kit navigation and workspace need exactly one`,
      );
  }
  const fontFaces = picked.join("\n");
  const typography =
    ":root{" +
    ["font-display", "font-text", "font-data"]
      .map((name) => "--" + name + ":" + token(name) + ";")
      .join("") +
    "}";
  const navigationCss =
    fontFaces +
    "\n" +
    typography +
    "\n" +
    `.sv-site-nav{--sv-ink:${token("p-ink")};--sv-paper:${token("p-paper")};--sv-focus:${token("p-signal")}}\n` +
    css;
  await fs.writeFile(
    path.join(staging, "assets/css/website-navigation.css"),
    navigationCss,
  );
  const flubberImport = await fs.readFile(
    path.join(root, "src/scripts/econometrics-kit-flubber-import.js"),
    "utf8",
  );
  await fs.mkdir(path.join(staging, "assets/js"), { recursive: true });
  await fs.writeFile(
    path.join(staging, "assets/js/flubber-import.js"),
    flubberImport,
  );
  const workerPath = path.join(staging, "service-worker.js");
  const integrationHash = createHash("sha256")
    .update(
      flubberImport +
        navigationCss +
        integrateHtml("<head></head><body></body>", "index.html"),
    )
    .digest("hex")
    .slice(0, 12);
  const worker = (await fs.readFile(workerPath, "utf8"))
    .replace(
      "const CORE_ASSETS = [",
      'const CORE_ASSETS = [\n  "assets/css/website-navigation.css",\n  "assets/js/flubber-import.js",',
    )
    .replace(
      /const CACHE_NAME = CACHE_PREFIX \+ "[^"]+";/,
      'const CACHE_NAME = CACHE_PREFIX + "site-' +
        release.commit.slice(0, 12) +
        "-" +
        integrationHash +
        '";',
    );
  await fs.writeFile(workerPath, worker);
  await fs.writeFile(
    path.join(staging, "site-release.json"),
    JSON.stringify(
      {
        source: release.repository,
        commit: manifest.sourceCommit,
        base: release.base,
        development: manifest.dirty,
      },
      null,
      2,
    ) + "\n",
  );
  await fs.rm(destination, { recursive: true, force: true });
  await fs.rename(staging, destination);
  // Keep a tiny same-origin worker at each former mount so an installed worker
  // can update in place, retire only its own cache, and redirect old navigations.
  // Ordinary requests still reach the site's quiet 404 route redirect.
  const compatibilityWorker = Buffer.from(worker);
  const oldScopedMount = path.resolve(root, "public/learn/stata");
  await fs.rm(oldScopedMount, { recursive: true, force: true });
  await fs.mkdir(oldScopedMount, { recursive: true });
  await fs.writeFile(
    path.join(oldScopedMount, "service-worker.js"),
    compatibilityWorker,
  );
  const olderScopedMount = path.resolve(root, "public/STATAverse");
  await fs.mkdir(olderScopedMount, { recursive: true });
  await fs.writeFile(
    path.join(olderScopedMount, "service-worker.js"),
    compatibilityWorker,
  );
  return {
    files: verified.length,
    bytes: total,
    base: release.base,
    development: manifest.dirty,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
)
  console.log(
    JSON.stringify(
      await prepareEconometricsKit({
        allowDirty: process.env.ECONOMETRICS_KIT_ALLOW_DIRTY === "1",
      }),
    ),
  );
