import { findRetiredCopy } from "./econometrics-kit-copy-policy.mjs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("dist");
const files = [];

async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await collect(file);
    else if (entry.name.endsWith(".html")) files.push(file);
  }
}

await collect(root);
const mountedRoot = path.join(root, "learn", "econometrics-kit");
const mountedPages = files.filter(
  (file) => path.relative(mountedRoot, file).split(path.sep)[0] !== "..",
);
const coursePages = files.filter(
  (file) => path.relative(root, file).split(path.sep)[0] === "econometrics",
);
const failures = [];
const kitTokens = await readFile(
  path.join(mountedRoot, "assets/css/design-tokens.css"),
  "utf8",
);
const hostTokens = await readFile("src/styles/tokens.css", "utf8");
const tokenValue = (css, name) =>
  css.match(new RegExp(`(?:^|\\n)\\s*${name}:\\s*(#[0-9a-f]{6});`, "i"))?.[1]?.toLowerCase();
for (const [host, kit] of [
  ["--p-kit-ink", "--ink"],
  ["--p-kit-paper", "--paper"],
  ["--p-kit-rule", "--line"],
  ["--p-kit-action", "--accent"],
  ["--p-kit-flash", "--flash"],
  ["--p-kit-analysis", "--analysis"],
]) {
  if (tokenValue(hostTokens, host) !== tokenValue(kitTokens, kit))
    failures.push(`${host} differs from mounted Kit ${kit}.`);
}
for (const file of files) {
  const html = await readFile(file, "utf8");
  const visibleText = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(
      /\b(?:aria-label|alt|title|placeholder)\s*=\s*(["'])(.*?)\1/gi,
      " $2 ",
    )
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:#\d+|#x[\da-f]+|amp|lt|gt|quot|apos|nbsp);/gi, " ")
    .replace(/\s+/g, " ");
  const match = findRetiredCopy(visibleText, path.relative(root, file));
  if (match)
    failures.push(
      `${path.relative(root, file)}: visitor-facing copy contains “${match}”.`,
    );
}

for (const file of mountedPages) {
  const html = await readFile(file, "utf8");
  if (!html.includes('class="sv-site-nav"')) {
    failures.push(
      `${path.relative(root, file)}: missing the shared site navigation.`,
    );
  }
  if (!html.includes('class="sv-kit-link"')) {
    failures.push(
      `${path.relative(root, file)}: missing the Econometrics Kit navigation link.`,
    );
  }
  if (
    !html.includes(
      'rel="icon" type="image/svg+xml" href="/learn/econometrics-kit/assets/img/econometrics-kit-mark.svg"',
    )
  ) {
    failures.push(
      `${path.relative(root, file)}: missing the Econometrics Kit favicon.`,
    );
  }
  const mainNavigation = html.match(
    /<nav\b[^>]*aria-label="Main navigation"[^>]*>([\s\S]*?)<\/nav>/,
  )?.[1];
  if (
    path.relative(mountedRoot, file) !== path.join("Console", "index.html") &&
    !/href="[^"]*Console\//.test(mainNavigation ?? "")
  )
    failures.push(
      `${path.relative(root, file)}: no direct Console navigation link.`,
    );
}

for (const file of coursePages) {
  const html = await readFile(file, "utf8");
  if (
    !/<a\b[^>]*class="ea-console-link"[^>]*href="\/learn\/econometrics-kit\/Console\/"/.test(
      html,
    )
  )
    failures.push(
      `${path.relative(root, file)}: course navigation does not reach Console.`,
    );
}

if (!files.length)
  throw new Error("The public build has no HTML files to inspect.");
if (!mountedPages.length)
  failures.push(
    "No rendered Econometrics Kit pages were found under the canonical mount.",
  );
if (!coursePages.length)
  failures.push("No rendered econometrics course pages were found.");
try {
  await readFile(path.join(mountedRoot, "Console", "index.html"));
} catch {
  failures.push("The mounted Console destination is missing.");
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(
    `Econometrics Kit naming and Console navigation check passed across ${files.length} rendered pages, including ${coursePages.length} course routes.`,
  );
}
