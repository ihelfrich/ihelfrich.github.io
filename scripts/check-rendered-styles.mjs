import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { Window } from "happy-dom";
import yaml from "js-yaml";
import { PRIMARY, CONTACT, BOOK, withSlash } from "../src/data/navigation.mjs";
import { availabilityRecord } from "../src/data/public-record.mjs";
import { placeLabels } from "../src/lib/gravity-field.mjs";
import { LABEL_HALO_PX, PAINT_ORDER } from "../src/scripts/home-graph.mjs";
import { THEME_COLOR } from "../src/data/theme.mjs";

const palette = {
  "--ef-ink": "#11131D",
  "--ef-paper": "#F1F3F2",
  "--ef-figure": "#FFFFFF",
  "--ef-signal": "#3156E8",
  "--ef-teal": "#28706B",
  "--ef-oxide": "#9E4D38",
};

const fonts = [
  {
    file: "public/fonts/geist-variable.woff2",
    builtFile: "dist/fonts/geist-variable.woff2",
    url: "/fonts/geist-variable.woff2",
    family: "Geist Variable",
    token: "--font-display",
    weights: "100 900",
    sha256: "2ffebe993e969069a9789d15164b7715d42491b5835516c5e3b935d5f81b05f1",
    licenseFile: "public/fonts/OFL-Geist.txt",
    licensePattern: /The Geist Project Authors/i,
  },
  {
    file: "public/fonts/newsreader-variable.woff2",
    builtFile: "dist/fonts/newsreader-variable.woff2",
    url: "/fonts/newsreader-variable.woff2",
    family: "Newsreader Variable",
    token: "--font-text",
    weights: "200 800",
    sha256: "1faa3380ac0e87e057b180e03fd94bd708a612afb67d2590677be4508909fae9",
    licenseFile: "public/fonts/OFL-Newsreader.txt",
    licensePattern: /The Newsreader Project Authors/i,
  },
  {
    file: "public/fonts/geist-mono-variable.woff2",
    builtFile: "dist/fonts/geist-mono-variable.woff2",
    url: "/fonts/geist-mono-variable.woff2",
    family: "Geist Mono Variable",
    token: "--font-data",
    weights: "100 900",
    sha256: "afaacc4c5fbba89d2ebf7a02dc4070208540874592a5504d57175782fe893101",
    licenseFile: "public/fonts/OFL-Geist.txt",
    licensePattern: /The Geist Project Authors/i,
  },
];

const failures = [];

const stripCSSComments = (css) => {
  let output = "";
  let quote = null;
  for (let index = 0; index < css.length; index += 1) {
    const character = css[index];
    const next = css[index + 1];
    if (quote) {
      output += character;
      if (character === "\\" && next) {
        output += next;
        index += 1;
      } else if (character === quote) {
        quote = null;
      }
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      output += character;
      continue;
    }
    if (character === "/" && next === "*") {
      output += " ";
      index += 2;
      while (index < css.length && !(css[index] === "*" && css[index + 1] === "/")) {
        if (css[index] === "\n") output += "\n";
        index += 1;
      }
      index += 1;
      continue;
    }
    output += character;
  }
  return output;
};

const fontFaceBlocks = (css) => [...stripCSSComments(css).matchAll(/@font-face\s*\{([^{}]*)\}/gis)].map((match) => match[1]);

const declarationValue = (block, property) => block.match(
  new RegExp(`(?:^|;)\\s*${property.replace("-", "\\-")}\\s*:\\s*([^;]+)`, "i"),
)?.[1].trim() ?? "";

const unquote = (value) => value.trim().replace(/^(["'])(.*)\1$/, "$2");

const urlsIn = (value) => [...value.matchAll(/url\(\s*(?:(["'])(.*?)\1|([^\s"')]+))\s*\)/gi)]
  .map((match) => match[2] ?? match[3]);

const isRemoteURL = (url) => /^(?:https?:)?\/\//i.test(url);

const collectFiles = async (directory, extension) => {
  const entries = await readdir(directory, { withFileTypes: true });
  const paths = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectFiles(path, extension);
    return extname(entry.name) === extension ? [path] : [];
  }));
  return paths.flat();
};

const readOrFail = async (path, description) => {
  try {
    return await readFile(path);
  } catch {
    failures.push(`${description} is missing at ${path}`);
    return null;
  }
};

const parseColor = (value) => {
  const normalized = value.trim();
  if (/^white$/i.test(normalized)) return { r: 255, g: 255, b: 255, a: 1 };
  if (/^black$/i.test(normalized)) return { r: 0, g: 0, b: 0, a: 1 };
  if (/^transparent$/i.test(normalized)) return { r: 0, g: 0, b: 0, a: 0 };
  const hex = normalized.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
  if (hex) {
    const digits = hex[1].length === 3
      ? [...hex[1]].map((digit) => `${digit}${digit}`).join("")
      : hex[1];
    return {
      r: Number.parseInt(digits.slice(0, 2), 16),
      g: Number.parseInt(digits.slice(2, 4), 16),
      b: Number.parseInt(digits.slice(4, 6), 16),
      a: 1,
    };
  }
  const match = normalized.match(/rgba?\(\s*([\d.]+)[, ]+\s*([\d.]+)[, ]+\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/i);
  if (!match) return null;
  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: match[4] === undefined ? 1 : Number(match[4]),
  };
};

const colorTokens = (value) => value.match(/#[\da-f]{3,6}\b|rgba?\([^)]*\)|\b(?:black|white|transparent)\b/gi) ?? [];

const rulesIn = (rules) => [...rules].flatMap((rule) => {
  if (rule.cssRules?.length) return rulesIn(rule.cssRules);
  return [rule];
});

const selectorRules = (window, selector) => rulesIn(
  [...window.document.styleSheets].flatMap((sheet) => [...sheet.cssRules]),
).filter((rule) => rule.selectorText?.split(",").map((part) => part.trim()).includes(selector));

const hasDeclarationContract = (window, selector, contract) => selectorRules(window, selector).some((rule) => (
  Object.entries(contract).every(([property, expected]) => rule.style.getPropertyValue(property).trim() === expected)
));

const mediaAppliesAtWidth = (condition, width) => {
  if (!condition) return true;
  if (/print|prefers-|forced-colors/i.test(condition)) return false;
  const bounds = [...condition.matchAll(/width\s*(<=|>=|<|>)\s*([\d.]+)(px|rem)/gi)];
  if (!bounds.length) return true;
  return bounds.every(([, operator, rawValue, unit]) => {
    const value = Number(rawValue) * (unit.toLowerCase() === "rem" ? 16 : 1);
    if (operator === "<=") return width <= value;
    if (operator === ">=") return width >= value;
    if (operator === "<") return width < value;
    return width > value;
  });
};

const specificity = (selector) => {
  const withoutWhere = selector.replace(/:where\([^)]*\)/g, "");
  const ids = withoutWhere.match(/#[\w-]+/g)?.length ?? 0;
  const classes = withoutWhere.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+(?:\([^)]*\))?/g)?.length ?? 0;
  const elements = withoutWhere
    .replace(/#[\w-]+|\.[\w-]+|\[[^\]]+\]|::?[\w-]+(?:\([^)]*\))?/g, " ")
    .match(/(?:^|[\s>+~])([a-z][\w-]*)/gi)?.length ?? 0;
  return [ids, classes, elements];
};

const winsCascade = (next, current) => {
  if (!current) return true;
  if (next.important !== current.important) return next.important;
  for (let index = 0; index < next.specificity.length; index += 1) {
    if (next.specificity[index] !== current.specificity[index]) return next.specificity[index] > current.specificity[index];
  }
  return next.order >= current.order;
};

const cascadedPropertiesAtWidth = (window, element, width, properties) => {
  const resolved = new Map();
  let order = 0;
  const visit = (rules, active = true) => {
    for (const rule of rules) {
      if (rule.cssRules?.length) {
        const nextActive = active && (rule.conditionText ? mediaAppliesAtWidth(rule.conditionText, width) : true);
        visit(rule.cssRules, nextActive);
        continue;
      }
      order += 1;
      if (!active || !rule.selectorText || !rule.style) continue;
      for (const selector of rule.selectorText.split(",")) {
        const candidateSelector = selector.trim();
        try {
          if (!element.matches(candidateSelector)) continue;
        } catch {
          continue;
        }
        const candidateSpecificity = specificity(candidateSelector);
        for (const property of properties) {
          const value = rule.style.getPropertyValue(property).trim();
          if (!value) continue;
          const candidate = {
            value,
            important: rule.style.getPropertyPriority(property) === "important",
            specificity: candidateSpecificity,
            order,
          };
          if (winsCascade(candidate, resolved.get(property))) resolved.set(property, candidate);
        }
      }
    }
  };
  for (const sheet of window.document.styleSheets) visit(sheet.cssRules);
  return Object.fromEntries([...resolved].map(([property, candidate]) => [property, candidate.value]));
};

// happy-dom recomputes the root style on every getComputedStyle call; with several hundred
// custom properties in tokens.css that dominates the run, so cache one declaration per window.
const rootStyles = new WeakMap();
const rootStyle = (window) => {
  if (!rootStyles.has(window)) rootStyles.set(window, window.getComputedStyle(window.document.documentElement));
  return rootStyles.get(window);
};
const rootProperty = (window, name) => rootStyle(window).getPropertyValue(name).trim();

const resolveCustomProperty = (window, name, seen = new Set()) => {
  if (seen.has(name)) return "";
  seen.add(name);
  const value = rootProperty(window, name);
  const reference = value.match(/^var\(\s*(--[\w-]+)/)?.[1];
  return reference ? resolveCustomProperty(window, reference, seen) : value;
};

const resolveColor = (window, value, seen = new Set()) => {
  const reference = value.match(/var\(\s*(--[\w-]+)/)?.[1];
  if (!reference || seen.has(reference)) return parseColor(value);
  seen.add(reference);
  const token = rootProperty(window, reference);
  return resolveColor(window, token, seen);
};

const declaredBackground = (window, element) => {
  let value = "";
  for (const sheet of window.document.styleSheets) {
    for (const rule of rulesIn(sheet.cssRules)) {
      if (!rule.selectorText || !rule.style) continue;
      try {
        if (!element.matches(rule.selectorText)) continue;
      } catch {
        continue;
      }
      value = rule.style.backgroundColor || rule.style.background || value;
    }
  }
  const colors = colorTokens(value);
  for (let index = colors.length - 1; index >= 0; index -= 1) {
    const parsed = resolveColor(window, colors[index]);
    if (parsed && parsed.a > 0) return parsed;
  }
  return resolveColor(window, value);
};

const luminance = ({ r, g, b }) => {
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const contrast = (foreground, background) => {
  const light = Math.max(luminance(foreground), luminance(background));
  const dark = Math.min(luminance(foreground), luminance(background));
  return (light + 0.05) / (dark + 0.05);
};

const inlineStylesheets = async (html, page) => {
  const cssLinks = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"?]+\.css)(?:\?[^"]*)?"[^>]*>/g)];
  const css = [];
  for (const [, href] of cssLinks) {
    try {
      css.push(await readFile(resolve("dist", href.replace(/^\//, "")), "utf8"));
    } catch {
      if (href !== "/pagefind/pagefind-ui.css") failures.push(`${page} references missing stylesheet ${href}`);
    }
  }
  const document = html.replace(/<link[^>]+rel="stylesheet"[^>]+href="[^"?]+\.css(?:\?[^"]*)?"[^>]*>/g, "")
    .replace("</head>", `<style>${css.join("\n")}</style></head>`);
  return { document, url: `https://example.test/${dirname(page)}/` };
};

const sourceStyles = await collectFiles(resolve("src/styles"), ".css");
const sourceCSS = (await Promise.all(sourceStyles.map((path) => readFile(path, "utf8")))).join("\n");
const fieldbookCSS = await readFile(resolve("src/styles/fieldbook.css"), "utf8");
const baseSource = await readFile(resolve("src/layouts/Base.astro"), "utf8");
const activeSourceCSS = stripCSSComments(sourceCSS);
const activeFieldbookCSS = stripCSSComments(fieldbookCSS);
// Astro emits a bare meta-refresh document for each redirect in astro.config.mjs;
// those carry no shell, so they are not subject to the rendered-style contract.
const isRedirectDocument = (html) => /<meta http-equiv="refresh"/i.test(html);
const htmlFiles = (await Promise.all((await collectFiles(resolve("dist"), ".html")).map(async (htmlPath) => (
  isRedirectDocument(await readFile(htmlPath, "utf8")) ? [] : [htmlPath]
)))).flat();
const linkedStylesheetPaths = new Set();
for (const htmlPath of htmlFiles) {
  const html = await readFile(htmlPath, "utf8");
  for (const [, href] of html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"?]+\.css)(?:\?[^"]*)?"[^>]*>/g)) {
    if (href === "/pagefind/pagefind-ui.css") continue;
    linkedStylesheetPaths.add(resolve("dist", href.replace(/^\//, "")));
  }
}
const linkedBuiltCSS = (await Promise.all([...linkedStylesheetPaths].map(async (path) => {
  const css = await readOrFail(path, "linked built stylesheet");
  return css?.toString("utf8") ?? "";
}))).join("\n");
const activeBuiltCSS = stripCSSComments(linkedBuiltCSS);

// Validate the canonical brand tokens in tokens.css: each --ef-* alias must resolve, through
// roles and primitives declared on bare :root, to its brand hex.
const tokensCSS = stripCSSComments(await readFile(resolve("src/styles/tokens.css"), "utf8"));
const tokensRoot = tokensCSS.match(/\n:root\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
const tokenValue = (name) => tokensRoot.match(new RegExp(`${name}\\s*:\\s*([^;]+);`))?.[1].trim() ?? "";
const resolveTokenSource = (name, seen = new Set()) => {
  if (seen.has(name)) return "";
  seen.add(name);
  const value = tokenValue(name);
  const reference = value.match(/^var\(\s*(--[\w-]+)\s*\)$/)?.[1];
  return reference ? resolveTokenSource(reference, seen) : value;
};
for (const [token, expected] of Object.entries(palette)) {
  if (resolveTokenSource(token).toUpperCase() !== expected.toUpperCase()) {
    failures.push(`${token} must resolve to ${expected} through src/styles/tokens.css`);
  }
}

if (/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|@import\s+(?:url\(\s*)?["']?(?:https?:)?\/\/)/i.test(activeSourceCSS)) {
  failures.push("source styles contain a remote font import or request");
}

const sourceFontFaces = fontFaceBlocks(activeSourceCSS);
const builtFontFaces = fontFaceBlocks(activeBuiltCSS);
const hasRemoteFontSource = (faces) => faces.some((face) => urlsIn(declarationValue(face, "src")).some(isRemoteURL));
if (hasRemoteFontSource(sourceFontFaces)) failures.push("source styles contain a remote @font-face source");
if (hasRemoteFontSource(builtFontFaces)) failures.push("linked built styles contain a remote @font-face source");

const assertCanonicalFace = (faces, { family, url, weights }, scope) => {
  const familyFaces = faces.filter((face) => unquote(declarationValue(face, "font-family")) === family);
  const boundFace = familyFaces.find((face) => urlsIn(declarationValue(face, "src")).includes(url));
  if (!familyFaces.length) {
    failures.push(`${scope} has no active ${family} @font-face declaration`);
    return;
  }
  if (!boundFace) {
    failures.push(`${scope} ${family} @font-face is not bound to ${url}`);
    return;
  }
  if (urlsIn(declarationValue(boundFace, "src")).some(isRemoteURL)) failures.push(`${scope} ${family} @font-face uses a remote source`);
  if (declarationValue(boundFace, "font-display").toLowerCase() !== "swap") failures.push(`${scope} ${family} @font-face does not use font-display: swap`);
  if (declarationValue(boundFace, "font-weight").replace(/\s+/g, " ") !== weights) failures.push(`${scope} ${family} @font-face does not declare weight range ${weights}`);
};

const provenanceBuffer = await readOrFail(resolve("public/fonts/PROVENANCE.md"), "font provenance document");
const provenance = provenanceBuffer?.toString("utf8") ?? "";
if (!/Pinned (?:release|commit):/i.test(provenance)) failures.push("public/fonts/PROVENANCE.md does not identify a pinned upstream revision");
const licenseCache = new Map();
for (const font of fonts) {
  const { file, builtFile, family, sha256, licenseFile, licensePattern } = font;
  const buffer = await readOrFail(resolve(file), family);
  if (buffer && (buffer.length < 1_000 || buffer.subarray(0, 4).toString("ascii") !== "wOF2")) {
    failures.push(`${file} is not a valid WOFF2 asset`);
  }
  if (buffer && createHash("sha256").update(buffer).digest("hex") !== sha256) failures.push(`${file} does not match its pinned SHA-256`);
  const builtBuffer = await readOrFail(resolve(builtFile), `${family} built asset`);
  if (buffer && builtBuffer && !buffer.equals(builtBuffer)) failures.push(`${builtFile} does not match ${file}`);
  const provenanceEntry = new RegExp(`${basename(file).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^\\n]*${sha256}`, "i");
  if (!provenanceEntry.test(provenance)) failures.push(`public/fonts/PROVENANCE.md does not bind ${basename(file)} to its pinned SHA-256`);
  if (!licenseCache.has(licenseFile)) licenseCache.set(licenseFile, await readOrFail(resolve(licenseFile), `${family} license`));
  const license = licenseCache.get(licenseFile)?.toString("utf8") ?? "";
  if (!/SIL OPEN FONT LICENSE Version 1\.1/i.test(license) || !licensePattern.test(license)) failures.push(`${licenseFile} does not license ${family}`);

  assertCanonicalFace(sourceFontFaces, font, "source CSS");
  assertCanonicalFace(builtFontFaces, font, "linked built CSS");
}

if (!/@view-transition\s*\{\s*navigation:\s*auto;?\s*\}/i.test(activeFieldbookCSS)) failures.push("fieldbook.css does not enable progressive cross-document View Transitions");
if (!/@view-transition\s*\{\s*navigation:\s*auto;?\s*\}/i.test(activeBuiltCSS)) failures.push("linked built CSS does not enable progressive cross-document View Transitions");
if (!/view-transition-name:\s*site-brand/i.test(activeFieldbookCSS)) failures.push("fieldbook.css does not provide the stable site-brand View Transition name");
if (!/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*::view-transition-group\(\*\)\s*\{\s*animation-duration:\s*0\.01ms;?\s*\}/i.test(activeFieldbookCSS)) {
  failures.push("fieldbook.css does not collapse View Transitions under reduced motion");
}

// The View from Somewhere carries megabytes of inline SVG mathematics and figures on each page, more
// than happy-dom can hold in memory. None of it bears on the heading and font checks below, so the
// scripts and drawings are dropped before such a page is loaded (scripts first: some hold SVG source as text).
const withoutBookDrawings = (page, html) => page.startsWith("view-from-somewhere/")
  ? html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "").replace(/<mjx-container[\s\S]*?<\/mjx-container>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "")
  : html;

let darkHeadingCount = 0;
for (const htmlPath of htmlFiles) {
  const page = relative(resolve("dist"), htmlPath);
  const rawHTML = withoutBookDrawings(page, await readFile(htmlPath, "utf8"));
  const { document, url } = await inlineStylesheets(rawHTML, page);
  const window = new Window({ url });
  window.document.write(document);

  const headings = [...window.document.querySelectorAll("h1")];
  if (headings.length !== 1) failures.push(`${page} renders ${headings.length} h1 elements; expected exactly one`);
  for (const heading of headings) {
    const foreground = resolveColor(window, window.getComputedStyle(heading).color);
    let background = null;
    let ancestor = heading;
    while (ancestor && (!background || background.a === 0)) {
      background = resolveColor(window, window.getComputedStyle(ancestor).backgroundColor)
        ?? declaredBackground(window, ancestor);
      ancestor = ancestor.parentElement;
    }
    if (window.document.body.matches('.water-atlas-page, .ocean-folio-page')
        && (!background || luminance(background) > 0.25)) {
      failures.push(`${page} lost its required ocean background; check the scoped color tokens`);
    }
    if (background && luminance(background) <= 0.25) {
      darkHeadingCount += 1;
      if (!foreground) {
        failures.push(`${page} does not resolve its dark-surface h1 color`);
      } else {
        const ratio = contrast(foreground, background);
        if (ratio < 4.5) failures.push(`${page} dark-surface h1 contrast is ${ratio.toFixed(2)}:1; expected at least 4.5:1`);
      }
    }
  }

  for (const { token, family } of fonts) {
    const resolved = resolveCustomProperty(window, token);
    if (!resolved || !resolved.includes(`"${family}"`) || /^(serif|sans-serif|monospace)$/i.test(resolved)) {
      failures.push(`${page} does not resolve ${token} to local ${family}`);
    }
  }
  window.close();
}

const homeHTML = await readFile(resolve("dist/index.html"), "utf8");
const { document: interactiveHome } = await inlineStylesheets(homeHTML, "index.html");
const noScriptWindow = new Window({ url: "https://example.test/" });
noScriptWindow.document.write(interactiveHome);
const researchHTML = await readFile(resolve("dist/research/index.html"), "utf8");
const { document: interactiveResearch } = await inlineStylesheets(researchHTML, "research/index.html");
const researchWindow = new Window({ url: "https://example.test/research/" });
researchWindow.document.write(interactiveResearch);
const researchEquivalentSummary = researchWindow.document.querySelector(".graph-equivalent summary");
if (!researchEquivalentSummary || researchWindow.getComputedStyle(researchEquivalentSummary).minHeight !== "44px") {
  failures.push("research graph disclosure does not provide a 44px touch target");
}
researchWindow.close();
const siteTitle = baseSource.match(/const siteTitle = "([^"]+)";/)?.[1] ?? "";
const fullTitleExpression = baseSource.match(/const fullTitle = ([^;]+);/)?.[1] ?? "";
const defaultTitlePosition = fullTitleExpression.match(/:\s*`\$\{siteTitle\}\s*\|\s*([^`$]+)`\s*$/)?.[1].trim() ?? "";
const defaultDescription = baseSource.match(/const desc = description \?\? "([^"]+)";/)?.[1] ?? "";
const personJSON = [...noScriptWindow.document.querySelectorAll("script[type='application/ld+json']")]
  .map((script) => {
    try { return JSON.parse(script.textContent); } catch { return null; }
  })
  .find((entry) => entry?.["@type"] === "Person");
if (!siteTitle || !defaultTitlePosition || /[,;&|]/.test(defaultTitlePosition)) failures.push("Base default title must use one conservative canonical position");
if (!defaultDescription || defaultDescription.length > 100) failures.push("default description must be concise natural language");
if (!personJSON || (Array.isArray(personJSON.jobTitle) ? personJSON.jobTitle.length > 2 : typeof personJSON.jobTitle !== "string")) failures.push("Person metadata has an inflated jobTitle inventory");
const expectedKnowledge = [
  "Econometrics",
  "Causal inference",
  "International trade",
  "Place-based policy",
  "Labor and artificial intelligence",
  "Spatial analysis",
  "Quantitative research design",
  "Quantitative education",
];
if (JSON.stringify(personJSON?.knowsAbout) !== JSON.stringify(expectedKnowledge)) failures.push("Person metadata must use the approved eight-topic knowledge inventory");
const footerLocations = noScriptWindow.document.querySelector(".site-footer")?.textContent.match(/St\. Louis, Missouri/g)?.length ?? 0;
if (footerLocations !== 1) failures.push(`footer must state St. Louis, Missouri once; found ${footerLocations}`);
for (const token of ["--ef-motion-fast", "--ef-motion-medium", "--ef-ease-standard"]) {
  if (!resolveCustomProperty(noScriptWindow, token)) failures.push(`index.html does not resolve purposeful motion token ${token}`);
}
const revealProbe = noScriptWindow.document.createElement("div");
revealProbe.setAttribute("data-fieldbook-reveal", "");
noScriptWindow.document.body.append(revealProbe);
const noScriptStyle = noScriptWindow.getComputedStyle(revealProbe);
if (noScriptStyle.opacity !== "1" || !["none", ""].includes(noScriptStyle.transform)) {
  failures.push("fieldbook reveal content is not visible without JavaScript");
}
revealProbe.remove();
noScriptWindow.document.documentElement.classList.add("has-js");
const enhancedRevealProbe = noScriptWindow.document.createElement("div");
enhancedRevealProbe.setAttribute("data-fieldbook-reveal", "");
noScriptWindow.document.body.append(enhancedRevealProbe);
if (noScriptWindow.getComputedStyle(enhancedRevealProbe).opacity !== "0") failures.push("fieldbook reveal state has no purposeful pre-reveal transition");
enhancedRevealProbe.setAttribute("data-revealed", "");
if (noScriptWindow.getComputedStyle(enhancedRevealProbe).opacity !== "1") failures.push("fieldbook reveal state does not expose completed content");

const mobilePrimaryContract = {
  position: "static",
  inset: "auto",
  padding: "0px",
  border: "0px",
  "box-shadow": "none",
};
const primaryReset = selectorRules(noScriptWindow, ".primary-nav").find((rule) => (
  Object.entries(mobilePrimaryContract).every(([property, expected]) => rule.style.getPropertyValue(property).trim() === expected)
));
if (!primaryReset || !primaryReset.style.getPropertyValue("background")) {
  failures.push("mobile .primary-nav does not fully reset the inherited absolute positioning and chrome");
}

const noScriptSheet = noScriptWindow.document.querySelector("[data-mobile-nav-sheet]");
const noScriptPrimary = noScriptWindow.document.querySelector(".primary-nav");
for (const width of [390, 320]) {
  noScriptWindow.document.documentElement.classList.remove("has-js");
  noScriptSheet?.classList.remove("is-open");
  if (noScriptPrimary) {
    const primaryLayout = cascadedPropertiesAtWidth(noScriptWindow, noScriptPrimary, width, ["position", "display"]);
    if (primaryLayout.position !== "static" || primaryLayout.display !== "grid") failures.push(`${width}px no-JavaScript primary navigation escapes normal flow`);
  }
  if (noScriptSheet) {
    const fallbackLayout = cascadedPropertiesAtWidth(noScriptWindow, noScriptSheet, width, ["position", "visibility", "opacity", "pointer-events"]);
    if (fallbackLayout.position !== "static" || fallbackLayout.visibility !== "visible" || fallbackLayout.opacity !== "1" || fallbackLayout["pointer-events"] !== "auto") {
      failures.push(`${width}px no-JavaScript navigation sheet is not exposed in normal flow`);
    }
  }

  noScriptWindow.document.documentElement.classList.add("has-js");
  noScriptSheet?.classList.add("is-open");
  if (noScriptSheet) {
    const enhancedLayout = cascadedPropertiesAtWidth(noScriptWindow, noScriptSheet, width, ["position", "visibility", "opacity", "pointer-events", "overflow-y"]);
    if (enhancedLayout.position !== "absolute" || enhancedLayout.visibility !== "visible" || enhancedLayout.opacity !== "1" || enhancedLayout["pointer-events"] !== "auto" || enhancedLayout["overflow-y"] !== "auto") {
      failures.push(`${width}px enhanced navigation sheet does not contain and scroll its open state`);
    }
  }
}

const homeMobileHeading = noScriptWindow.document.querySelector(".st-name h1");
if (!homeMobileHeading) failures.push("portrait homepage heading is missing");
else {
 const layout=cascadedPropertiesAtWidth(noScriptWindow,homeMobileHeading,320,["font-size","overflow-wrap","word-break","font-family"]);
 if(!layout["font-family"]?.includes("Space Grotesk")) failures.push("homepage masthead must use the approved Space Grotesk treatment");
 if(layout["font-size"]!=="17.3vw"||layout["overflow-wrap"]!=="normal"||layout["word-break"]!=="normal") failures.push("320px studio masthead must scale without breaking the name");
}
// The verified Zoom portrait is served through astro:assets: AVIF and WebP sources at
// 320, 640 and 960 px, a JPEG fallback, and intrinsic width and height.
const portrait=noScriptWindow.document.querySelector('.st-portrait picture img');
if(!/^\/_astro\/ian-zoom-portrait\.[^/]+\.jpg$/.test(portrait?.getAttribute('src')??'')||portrait.getAttribute('width')!=='1024'||portrait.getAttribute('height')!=='1024'||!portrait.getAttribute('sizes')) failures.push('homepage must serve the verified Zoom portrait through astro:assets with width, height and sizes');
for(const type of ['image/avif','image/webp']) {
 const srcset=noScriptWindow.document.querySelector(`.st-portrait picture source[type="${type}"]`)?.getAttribute('srcset')??'';
 if(!['320w','640w','960w'].every(width=>srcset.includes(width))) failures.push(`homepage portrait lacks a 320/640/960 ${type} source`);
}
const shareImage=noScriptWindow.document.querySelector('meta[property="og:image"]')?.getAttribute('content')??'';
if(!shareImage.endsWith('/people/ian-zoom-portrait.jpg')) failures.push('homepage og:image must be the portrait JPEG');
if(!String(personJSON?.image).endsWith('/people/ian-zoom-portrait.jpg')) failures.push('Person schema image must be the portrait JPEG');
for(const route of ['index.html','about/index.html','teaching/index.html','book/index.html']) {
 const html=await readFile(resolve('dist',route),'utf8');
 if(html.includes('/people/ian-zoom-portrait.png')) failures.push(`${route} still loads the 1.5 MB portrait PNG`);
 if(!/<picture[^>]*>[\s\S]*?ian-zoom-portrait\.[^"]+\.avif/.test(html)) failures.push(`${route} must show the responsive portrait`);
}
// First screen: the candidacy, then the paper, the CV and the candidate page, in that order.
const heroStatus=noScriptWindow.document.querySelector('.st-hero-copy h2')?.textContent.trim();
if(heroStatus!=='Applied economist on the 2026–27 economics job market') failures.push('homepage hero must state the job-market status');
const heroActions=[...noScriptWindow.document.querySelectorAll('.st-hero-actions a')].map(link=>link.getAttribute('href'));
if(JSON.stringify(heroActions.slice(0,3))!==JSON.stringify(['/research/ian-helfrich-nmtc-working-paper.pdf','/cv/ian-helfrich-cv.pdf','/job-market'])) failures.push('homepage hero actions must be the paper PDF, the CV PDF and the candidate page');
// The open courses and teaching tools replaced the Policy Statistics Lab, which is reached by direct link only.
for(const target of ['/econometrics/','/time-series/','/econometrics/lab/','/teaching/distributions/','/library','/job-market']) {
 if(!noScriptWindow.document.querySelector(`a[href="${target}"]`)) failures.push(`homepage is missing useful destination ${target}`);
}
if(noScriptWindow.document.querySelector('a[href^="/learn/policy-statistics"]')) failures.push('homepage must not link the direct-link Policy Statistics Lab');
// The coefficient figure is one component (NmtcCoefficientFigure) on home and /job-market.
const coefficientFigureLabelled=(doc,selector)=>{const svg=doc.querySelector(`${selector} svg[role="img"]`);return Boolean(svg?.querySelector('title#coefficient-title')&&svg.querySelector('desc#coefficient-desc')&&doc.querySelector(`${selector} figcaption`)?.textContent.trim());};
if(!coefficientFigureLabelled(noScriptWindow.document,'.st-coeff')) failures.push('homepage coefficient figure must keep its title, description and caption');

// /job-market: the paper PDF, CV and resume lead the hero; the email address is printed;
// the paper block states the finding, abstract and version; the label stays as approved.
{
 const {document:marketHTML,url:marketURL}=await inlineStylesheets(await readFile(resolve('dist/job-market/index.html'),'utf8'),'job-market/index.html');
 const marketWindow=new Window({url:marketURL});
 marketWindow.document.write(marketHTML);
 const market=marketWindow.document;
 const marketTitle='Ian Helfrich: 2026–27 economics job market';
 if(market.querySelector('h1')?.textContent.trim()!==marketTitle||market.title!==marketTitle) failures.push('/job-market h1 and <title> must name Ian and the 2026–27 economics job market');
 const marketActions=[...market.querySelectorAll('.market-hero .action-row a')].map(link=>link.getAttribute('href'));
 if(JSON.stringify(marketActions.slice(0,3))!==JSON.stringify(['/research/ian-helfrich-nmtc-working-paper.pdf','/cv/ian-helfrich-cv.pdf','/cv/ian-helfrich-executive-resume.pdf'])) failures.push('/job-market hero actions must begin with the paper PDF, the CV PDF and the resume PDF');
 if(!market.querySelector('.market-hero .action-email')?.textContent.includes('ianthelfrich@gmail.com')) failures.push('/job-market must print the email address beside Email Ian');
 if(market.querySelector('.market-position')?.textContent.trim()!=='Independent economist since 2024 · PhD in Economics, Georgia Tech, 2024') failures.push('/job-market hero must state the current position');
 if(!market.querySelector('.market-hero__margin .market-portrait picture img')) failures.push('/job-market hero aside must show the portrait');
 if(!coefficientFigureLabelled(market,'.market-hero .market-figure')) failures.push('/job-market must show the coefficient figure with its title, description and caption');
 if(market.querySelector('.paper-heading .record-label')?.textContent.trim()!=='Job market paper · sole author and originator') failures.push('/job-market must label the NMTC paper as the job market paper');
 if([...market.querySelectorAll('.market-references .referee-list h3')].map(h=>h.textContent.trim()).join('|')!=='Tibor Besedeš|Usha Nair-Reichert|David V. Anderson') failures.push('/job-market must list the three referees from the references document');
 if(market.querySelector('.paper-version')?.textContent.trim()!=='Latest version: August 2026') failures.push('/job-market paper block must state the latest version');
 if(!/^Pooled across intermediaries, rural New Markets Tax Credit projects/.test(market.querySelector('.paper-finding')?.textContent.trim()??'')) failures.push('/job-market paper block must open with the one-sentence finding');
 const abstractWords=market.querySelector('.paper-account h3 + p')?.textContent.trim().split(/\s+/).length??0;
 if(!abstractWords||abstractWords>150) failures.push(`/job-market abstract must be present and at most 150 words (found ${abstractWords})`);
 if([...market.querySelectorAll('.dossier-list aside strong')].some(label=>label.textContent.trim()==='Limit')) failures.push('/job-market dossier list must not repeat each record\'s limit');
 if(!market.querySelector('.market-hero .record-label')?.textContent.includes('2026–27')) failures.push('/job-market kicker must write the cycle as 2026–27, matching the h1');
 // The kicker's date is the availability record's asOf, not a date typed into the page.
 const kicker=market.querySelector('.market-hero .record-label')?.textContent.trim();
 if(kicker!==`${availabilityRecord.cycle} · ${availabilityRecord.asOf}`) failures.push(`/job-market kicker must read "${availabilityRecord.cycle} · ${availabilityRecord.asOf}" from availabilityRecord (found "${kicker}")`);
 // QA found 200px between the header and the kicker at 1440px (64px main padding plus a 136px hero
 // padding) and 130px at 375px. The sibling route heroes pad their tops by 30-58px.
 const marketHero=market.querySelector('.market-hero');
 for(const width of [1440,375]) {
  const top=marketHero&&cascadedPropertiesAtWidth(marketWindow,marketHero,width,['padding-top'])['padding-top'];
  if(!/^\d+(\.\d+)?px$/.test(top??'')||Number.parseFloat(top)>58) failures.push(`${width}px /job-market hero must pad its top by at most 58px, like the other route heroes (found ${top})`);
 }
 marketWindow.close();
}

// Deploy-1 QA regressions: layout faults found in the browser at 375 and 1440 px.
const pxAtLeast=(value,minimum)=>Number.parseFloat(value??'')>=minimum;
{
 // The 44px Pause motion control sat over the portrait on phones; the stage must leave it a row below the photo.
 const stage=noScriptWindow.document.querySelector('.st-portrait-stage');
 if(!stage||!pxAtLeast(cascadedPropertiesAtWidth(noScriptWindow,stage,375,['padding-bottom'])['padding-bottom'],44)) failures.push('375px homepage portrait stage must leave at least 44px below the portrait for the Pause motion control');
 const windowFor=async route=>{
  const {document:html,url}=await inlineStylesheets(await readFile(resolve(`dist/${route}/index.html`),'utf8'),`${route}/index.html`);
  const routeWindow=new Window({url});
  routeWindow.document.write(html);
  routeWindow.inlinedHTML=html;
  return routeWindow;
 };
 // Above 820px the global .record-body indent (clamp(0rem,21vw,22rem), which happy-dom cannot evaluate)
 // pushed the NMTC notes past their 70ch panel, so the template must reset it with a scoped rule. The
 // bordered evidence frame also had no inset around its question and table.
 const recordWindow=await windowFor('research/helfrich-2026-nmtc-rural-gap');
 if(!recordWindow.document.querySelector('.methods-record .record-body > p')||!/\.record-body\[data-astro-cid-[\w-]+\]>\*\{[^}]*margin-left:0[;}]/.test(recordWindow.inlinedHTML)) failures.push('NMTC record notes must reset the global .record-body indent inside their 70ch panel');
 for(const selector of ['.evidence-block .evidence-aperture__header','.evidence-block .evidence-aperture__result']) {
  const element=recordWindow.document.querySelector(selector);
  if(!element||cascadedPropertiesAtWidth(recordWindow,element,1440,['padding-left'])['padding-left']!=='var(--ef-space-5)') failures.push(`${selector} must be inset from the evidence frame on the NMTC record`);
 }
 recordWindow.close();
 // Compressed HTML removes the whitespace between sibling links on /teaching, so the CSS must space them.
 const teachingWindow=await windowFor('teaching');
 const registerLink=teachingWindow.document.querySelector('.system-register article > a');
 const registerGap=registerLink&&cascadedPropertiesAtWidth(teachingWindow,registerLink,1440,['margin-right'])['margin-right'];
 if(!registerLink||!pxAtLeast(registerGap,0.5)) failures.push(`/teaching register links must be spaced apart (margin-right ${registerGap})`);
 const courseActions=teachingWindow.document.querySelector('.course-feature .action-row');
 const courseLayout=courseActions&&cascadedPropertiesAtWidth(teachingWindow,courseActions,1440,['display','gap']);
 if(!courseActions||courseLayout.display!=='flex'||!courseLayout.gap) failures.push('/teaching course links must be laid out with a gap');
 // The register is a grid of rounded cards; the ruled-table borders it once had crossed their corners.
 const borderWidths=['border-top-width','border-right-width','border-bottom-width','border-left-width'];
 const bordered=(element,width)=>Object.values(cascadedPropertiesAtWidth(teachingWindow,element,width,borderWidths)).some(value=>Number.parseFloat(value)>0);
 for(const width of [1440,375]) {
  const register=teachingWindow.document.querySelector('.system-register');
  if(!register||bordered(register,width)||[...register.children].some(card=>bordered(card,width))) failures.push(`${width}px /teaching register cards must not carry the legacy grid borders`);
 }
 // Stacked on phones, the closing h2 sat directly on the paragraph below it.
 const closeCopy=teachingWindow.document.querySelector('.teaching-close > div:last-child');
 const closeGap=closeCopy&&cascadedPropertiesAtWidth(teachingWindow,closeCopy,375,['margin-top'])['margin-top'];
 if(!closeGap||/^0(px)?$/.test(closeGap)) failures.push(`375px /teaching closing copy must be spaced below its h2 (margin-top ${closeGap})`);
 // The teaching surface pads the whole aperture shell, so the component inset must not add to it.
 const relayHeader=teachingWindow.document.querySelector('.relay-section .evidence-aperture__header');
 if(!relayHeader||Number.parseFloat(cascadedPropertiesAtWidth(teachingWindow,relayHeader,1440,['padding-left'])['padding-left'])!==0) failures.push('/teaching evidence aperture must not double its inset');
 teachingWindow.close();

 // The bordered evidence frame inset belongs to EvidenceAperture, not to one template: the
 // applied-statistics project record showed its question, controls and result against the border.
 const projectWindow=await windowFor('projects/applied-statistics');
 for(const selector of ['.evidence-aperture__header','.evidence-aperture__controls','.evidence-aperture__result']) {
  const element=projectWindow.document.querySelector(selector);
  if(!element||cascadedPropertiesAtWidth(projectWindow,element,1440,['padding-left'])['padding-left']!=='var(--ef-space-5)') failures.push(`/projects/applied-statistics ${selector} must be inset from the evidence frame`);
 }
 projectWindow.close();
 if((await readFile(resolve('src/pages/research/[slug].astro'),'utf8')).includes('.evidence-block :global(.evidence-aperture__')) failures.push('the research-record template must rely on the EvidenceAperture inset, not a scoped copy of it');
 // Home pads the instrument shells itself; the component inset must not add to it there.
 for(const selector of ['.st-tool-body .evidence-aperture__controls','.st-tool-body .evidence-aperture__result']) {
  const element=noScriptWindow.document.querySelector(selector);
  if(!element||Number.parseFloat(cascadedPropertiesAtWidth(noScriptWindow,element,1440,['padding-left'])['padding-left'])!==0) failures.push(`homepage ${selector} must not double the instrument inset`);
 }

 // Home network: marks covered "Econometric Argument" and the lower Teaching label at 1440px. The map is
 // drawn on canvas: labels are painted after every mark, each with a halo, at a spot clear of marks.
 if(PAINT_ORDER.at(-1)!=='labels'||!PAINT_ORDER.includes('marks')) failures.push('home network must paint the labels above the marks');
 if(!(LABEL_HALO_PX>=4)) failures.push('home network labels need a halo of at least 4px');
 const courseMarks=[[300,500],[320,500],[342,497],[364,503],[388,500],[412,499],[300,520],[300,481]];
 const markX=courseMarks.map(m=>m[0]),markY=courseMarks.map(m=>m[1]),markR=courseMarks.map(()=>7);
 const labelBox=([item,x,y])=>[x-2,y-1,x+item.w+2,y+item.h+1];
 const hitsMark=(b,k)=>b[0]<markX[k]+markR[k]&&b[2]>markX[k]-markR[k]&&b[1]<markY[k]+markR[k]&&b[3]>markY[k]-markR[k];
 const [crowdedSpot]=placeLabels([{key:'/econometrics/',i:0,x:300,y:500,r:4,w:130,h:15,force:true}],{X:markX,Y:markY,MR:markR,n:courseMarks.length,W:800,H:640});
 if(!crowdedSpot||courseMarks.some((_,k)=>k>0&&hitsMark(labelBox(crowdedSpot),k))) failures.push('home network label placement left "Econometric Argument" over a mark');
 const [edgeSpot]=placeLabels([{key:'/datasets/',x:790,y:200,r:4,w:60,h:15}],{X:[],Y:[],MR:[],n:0,W:800,H:640});
 if(!edgeSpot||labelBox(edgeSpot)[2]>800) failures.push('home network label placement must keep a label inside the drawing');
 const pair=placeLabels([{key:'/teaching/',i:0,x:200,y:300,r:4,w:60,h:15},{key:'/lab/',i:1,x:200,y:316,r:4,w:30,h:15}],{X:[200,200],Y:[300,316],MR:[5,5],n:2,W:800,H:640}).map(labelBox);
 if(pair.length===2&&pair[0][0]<pair[1][2]&&pair[1][0]<pair[0][2]&&pair[0][1]<pair[1][3]&&pair[1][1]<pair[0][3]) failures.push('home network labels must not be placed over one another');

 // The 404 document has no address of its own, so it must not claim /404/ as canonical.
 const notFound=await readFile(resolve('dist/404.html'),'utf8');
 if(/<link rel="canonical"/.test(notFound)||/property="og:url"/.test(notFound)) failures.push('dist/404.html must not emit a canonical link or og:url');
 if(!/<meta name="robots" content="noindex/.test(notFound)) failures.push('dist/404.html must stay noindex');

 // Pictures of Inference credits the same authors in the teaching and project collections.
 const authorsOf=async path=>yaml.load((await readFile(resolve(path),'utf8')).match(/^---\n([\s\S]*?)\n---/)?.[1]??'')?.authors;
 const projectAuthors=await authorsOf('src/content/projects/pictures-of-inference.md');
 const teachingAuthors=await authorsOf('src/content/teaching/pictures-of-inference.md');
 if(!projectAuthors?.length||JSON.stringify(teachingAuthors)!==JSON.stringify(projectAuthors)) failures.push(`teaching/pictures-of-inference.md must credit ${JSON.stringify(projectAuthors)} as the project record does (found ${JSON.stringify(teachingAuthors)})`);
}

for (const selector of [".site-brand", ".footer-brand", ".secondary-nav a", ".footer-links a", ".site-footer-bottom button", ".primary-nav .nav-book", ".has-js .header-contact"]) {
  if (!hasDeclarationContract(noScriptWindow, selector, { "min-width": "44px", "min-height": "44px" })) {
    failures.push(`${selector} does not declare a 44 by 44 CSS-pixel touch target`);
  }
}
noScriptWindow.close();

const window = new Window({
  url: "https://example.test/",
  settings: {
    enableJavaScriptEvaluation: true,
    disableJavaScriptFileLoading: true,
    disableCSSFileLoading: true,
    suppressInsecureJavaScriptEnvironmentWarning: true,
  },
});
window.document.write(interactiveHome);
await window.happyDOM.waitUntilComplete();

const toggle = window.document.querySelector(".nav-toggle");
const sheet = window.document.querySelector("[data-mobile-nav-sheet]");
const navSurface = window.document.querySelector("[data-nav-surface]");
const backdrop = window.document.querySelector("[data-nav-backdrop]");
const visibleLabel = toggle?.querySelector(".nav-toggle-label");
const primaryLinks = [...(sheet?.querySelectorAll("[data-primary-nav] > a") ?? [])];
const primaryContract = primaryLinks.map((link) => `${link.textContent.trim()}:${link.getAttribute("href")}`);
// The shell renders navigation hrefs in their trailing-slash form, which GitHub Pages serves without a 301.
const expectedPrimary = PRIMARY.map(({ label, href }) => `${label}:${withSlash(href)}`);

if (!toggle || !sheet || !navSurface || toggle.getAttribute("aria-controls") !== sheet.id) failures.push("mobile navigation lacks a controlling button, modal surface, and identified sheet");
if (!visibleLabel || visibleLabel.textContent.trim() !== "Menu" || visibleLabel.classList.contains("sr-only")) failures.push("mobile navigation toggle needs a visible Menu label");
if (JSON.stringify(primaryContract) !== JSON.stringify(expectedPrimary)) failures.push(`primary navigation must be ${expectedPrimary.join(", ")}`);
if (!sheet?.querySelector(`a.nav-book[href='${withSlash(BOOK.href)}']`)) failures.push("navigation needs Book a time beside Contact");
const headerContact = window.document.querySelector(`.site-header-inner > a.header-contact[href='${withSlash(CONTACT.href)}']`);
if (!headerContact || sheet?.contains(headerContact)) failures.push("the phone header needs a Contact link outside the collapsed menu");
if (!window.document.querySelector(`.site-footer .footer-links a[href='${withSlash(BOOK.href)}']`)) failures.push("the footer needs Book a time under Connect");
if (!sheet?.querySelector("button[data-index-open]")) failures.push("mobile navigation needs Index as a utility control");
if (!sheet?.querySelector(`a.nav-cta[href='${withSlash(CONTACT.href)}']`)) failures.push("mobile navigation needs Contact as its single action");
if (!backdrop || backdrop.tagName !== "BUTTON" || backdrop.getAttribute("aria-hidden") !== "true" || backdrop.getAttribute("tabindex") !== "-1") failures.push("mobile navigation needs a pointer-only backdrop outside the focus order");

if (toggle && sheet && navSurface && visibleLabel && backdrop) {
  toggle.focus();
  toggle.click();
  if (toggle.getAttribute("aria-expanded") !== "true" || !sheet.classList.contains("is-open")) failures.push("mobile navigation does not expose its open state");
  if (!window.document.body.classList.contains("nav-open")) failures.push("opening mobile navigation does not lock body scroll");
  if (!sheet.contains(window.document.activeElement)) failures.push("opening mobile navigation does not move focus into the sheet");
  if (visibleLabel.textContent.trim() !== "Close") failures.push("open mobile navigation does not show a visible Close label");
  if (navSurface.getAttribute("role") !== "dialog" || navSurface.getAttribute("aria-modal") !== "true") failures.push("open mobile navigation does not expose modal dialog semantics");
  for (const selector of ["main", ".site-footer", ".site-brand", ".header-contact"]) {
    const background = window.document.querySelector(selector);
    if (!background?.hasAttribute("inert") || background.getAttribute("aria-hidden") !== "true") failures.push(`open mobile navigation does not isolate ${selector}`);
  }
  if (toggle.hasAttribute("inert")) failures.push("open mobile navigation makes its visible Close toggle inert");

  const focusable = [toggle, ...sheet.querySelectorAll("a[href], button:not([disabled])")];
  const first = focusable[0];
  const last = focusable.at(-1);
  last?.focus();
  window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
  if (window.document.activeElement !== first) failures.push("mobile navigation does not wrap forward focus to the visible Close toggle");
  first?.focus();
  window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }));
  if (last && window.document.activeElement !== last) failures.push("mobile navigation does not wrap reverse focus from the visible Close toggle");

  window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  if (toggle.getAttribute("aria-expanded") !== "false" || window.document.body.classList.contains("nav-open") || window.document.activeElement !== toggle) {
    failures.push("Escape does not close mobile navigation, unlock scroll, and restore focus");
  }
  if (navSurface.hasAttribute("role") || navSurface.hasAttribute("aria-modal") || window.document.querySelector("main")?.hasAttribute("inert")) {
    failures.push("closing mobile navigation does not restore background semantics");
  }

  toggle.click();
  backdrop.click();
  if (toggle.getAttribute("aria-expanded") !== "false") failures.push("backdrop selection does not close mobile navigation");

  toggle.click();
  primaryLinks[0]?.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  if (toggle.getAttribute("aria-expanded") !== "false") failures.push("navigation selection does not close mobile navigation");
}
window.close();

// Investigations use the Kit surface. Worksheets and instructor keys keep
// their course layout and print rules; the Econometric Argument now shares
// the Kit's neutral browser-chrome color on both surfaces.
const practiceRoot = resolve("dist/econometrics/practice");
const practiceEntries = await readdir(practiceRoot, { withFileTypes: true });
for (const route of ["", ...practiceEntries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)]) {
  const html = await readFile(join(practiceRoot, route, "index.html"), "utf8");
  const actual = html.match(/<body\b[^>]*\bdata-surface="([^"]+)"/)?.[1];
  const expected = /(?:-handout|-key)$/.test(route) ? "course" : "kit-practice";
  if (actual !== expected) failures.push(`practice ${route || "index"} uses ${actual || "no surface"}; expected ${expected}`);
  const theme = html.match(/<meta\b[^>]*\bname="theme-color"[^>]*\bcontent="([^"]+)"/)?.[1];
  if (theme?.toLowerCase() !== THEME_COLOR.kitPractice.toLowerCase()) failures.push(`practice ${route || "index"} theme color does not match Econometrics Kit`);
}

const bookHtml = await readFile("dist/econometrics/index.html", "utf8");
const bookTheme = bookHtml.match(/<meta\b[^>]*\bname="theme-color"[^>]*\bcontent="([^"]+)"/)?.[1];
if (bookTheme?.toLowerCase() !== THEME_COLOR.kitPractice.toLowerCase()) failures.push("Econometric Argument theme color does not match Econometrics Kit");

if (failures.length) {
  console.error(`Rendered style check failed:\n- ${[...new Set(failures)].join("\n- ")}`);
  process.exit(1);
}

console.log(`Rendered style check passed for ${htmlFiles.length} pages, ${darkHeadingCount} dark-surface headings, 3 bound local variable fonts, and the mobile navigation semantics/CSS contract.`);
