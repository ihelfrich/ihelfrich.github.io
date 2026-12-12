// Builds field.json for the site map at /field/ from the built site in dist/.
// Pages come from dist/sitemap.xml. Links are the internal links inside each page's <main>,
// so header and footer links (present on every page) do not join everything to everything.
// Usage: node scripts/build-field-data.mjs [--public] [--skip <regular expression>]
//   --public also refreshes public/field.json, the copy the deployed site serves
//   --skip leaves out sitemap pages whose route matches, e.g. --skip '^/section/.+' while a section is not ready for the map
import { readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import { catalogs, catalogPages, routeFile } from "./lib/econometrics-kit-directory.mjs";
import path from "node:path";
import { load as parseYaml } from "js-yaml";
import { ROUTES, isProvisional, labelFor, topicsFor, typeFor } from "../src/data/field-topics.mjs";
import { wings } from "../src/lib/flubber-labs/index.mjs";
import { homePageList } from "../src/lib/home-page-list.mjs";
import { computeLayouts } from "../src/lib/gravity-layout.mjs";
import { book as viewFromSomewhere, chapterRoute as viewFromSomewhereRoute } from "../src/data/view-from-somewhere.mjs";

// A chapter of The View from Somewhere is labeled with its title, read from the export, so a retitled
// chapter needs no second edit. (field-topics.mjs is also bundled for the browser and cannot read the export.)
const BOOK_LABELS = Object.fromEntries(viewFromSomewhere.chapters.map((chapter) => [viewFromSomewhereRoute(chapter), chapter.title]));

const dist = path.resolve("dist");
const SITE = "https://ihelfrich.github.io";
const COLLECTIONS = ["research", "projects", "datasets", "writing", "teaching"];

const decode = (text) => text
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&nbsp;/g, " ");

const normalise = (href) => {
  if (href.startsWith("/learn/econometrics-kit/") && href.includes(".html?id=")) return href.split("#")[0];
  const clean = href.split("#")[0].split("?")[0].replace(/\/index\.html$/, "/");
  if (!clean.startsWith("/") || clean.startsWith("//")) return null;
  return clean.endsWith("/") || clean.endsWith(".html") ? clean : `${clean}/`;
};

// Removes every element marked data-field-skip, with its contents. The home page's list of all pages
// carries the mark: it links to every page, and counting those links would make Home adjacent to all.
export function withoutSkipped(html) {
  const open = /<([a-z][a-z0-9-]*)\b[^>]*\bdata-field-skip\b[^>]*>/i;
  let out = html, m;
  while ((m = open.exec(out))) {
    const tag = m[1].toLowerCase(), tags = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
    tags.lastIndex = m.index + m[0].length;
    let depth = 1, end = out.length, t;
    while (depth && (t = tags.exec(out))) { depth += t[1] ? -1 : 1; if (!depth) end = tags.lastIndex; }
    out = out.slice(0, m.index) + out.slice(end);
  }
  return out;
}

export function extractPage(html) {
  const title = decode((html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").trim())
    .replace(/\s*[|·]\s*Ian Helfrich.*$/, "");
  // \s+ rather than a space: Econometrics Kit writes this tag with one attribute per line.
  const description = decode(html.match(/<meta\s+name="description"\s+content="([^"]*)"/)?.[1] ?? "");
  const main = withoutSkipped(html.match(/<main[\s>][\s\S]*?<\/main>/)?.[0] ?? html);
  const hrefs = [...main.matchAll(/href="([^"]+)"/g)].map(([, href]) => normalise(decode(href))).filter(Boolean);
  return { title, description, hrefs };
}

async function frontmatterFor(route) {
  const [, collection, slug] = route.split("/");
  if (!COLLECTIONS.includes(collection) || !slug) return null;
  const file = path.resolve("src/content", collection, `${slug}.md`);
  const source = await readFile(file, "utf8").catch(() => null);
  if (source === null) return null;
  const block = source.match(/^---\n([\s\S]*?)\n---/);
  if (!block) return null;
  const data = parseYaml(block[1]) ?? {};
  const authors = Array.isArray(data.authors) ? data.authors : [];
  const year = data.year ?? (data.date ? new Date(data.date).getUTCFullYear() : null);
  const status = data.displayStatus ?? data.status ?? "";
  const question = typeof data.question === "string" ? data.question : "";
  const role = typeof data.role === "string" ? data.role : "";
  const limit = typeof data.limit === "string" ? data.limit : "";
  const methods = Array.isArray(data.method) ? data.method.map(String).slice(0, 5) : [];
  if (!authors.length && !year && !status && !question && !role && !limit) return null;
  return {
    authors,
    year: year ? String(year) : "",
    status: String(status),
    question: question.slice(0, 180),
    role,
    limit: limit.slice(0, 260),
    methods,
  };
}

export async function buildField({ skip = null } = {}) {
  const sitemap = await readFile(path.join(dist, "sitemap.xml"), "utf8");
  const routes = [...sitemap.matchAll(/<loc>https:\/\/ihelfrich\.github\.io(\/[^<]*)<\/loc>/g)]
    .map(([, route]) => route)
    .filter((route) => route !== "/field/" && !(skip && skip.test(route)))
    .sort();
  const known = new Set(routes);

  const pages = new Map();
  const entries = new Map();
  for (const catalog of catalogs) {
    const json = await readFile(path.join(dist,"learn/econometrics-kit",catalog.file),"utf8");
    for (const e of catalogPages(catalog,JSON.parse(json))) entries.set(e.route,e);
  }
  for (const route of routes) {
    const html = await readFile(path.join(dist, routeFile(route)), "utf8");
    const entry = entries.get(route);
    const page = entry ? {title:entry.title,description:entry.description,hrefs:[entry.parent]} : extractPage(html);
    pages.set(route, { ...page, kb: Math.round(html.length / 1024) });
  }

  const nodes = [];
  for (const route of routes) {
    const page = pages.get(route);
    const topics = topicsFor(route, page.title, page.description);
    const section = route === "/" ? "core" : route.split("/")[1];
    const node = {
      id: route,
      title: page.title || route,
      label: BOOK_LABELS[route] ?? labelFor(route, page.title || route),
      desc: page.description.slice(0, 200),
      kb: page.kb,
      type: typeFor(route),
      topics,
      section,
    };
    const meta = await frontmatterFor(route);
    if (meta) node.meta = meta;
    nodes.push(node);
  }

  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const edges = new Set();
  for (const [route, page] of pages) {
    for (const target of page.hrefs) {
      if (target === route || !known.has(target)) continue;
      const [a, b] = [index.get(route), index.get(target)];
      edges.add(a < b ? `${a},${b}` : `${b},${a}`);
    }
  }
  const links = [...edges].map((pair) => pair.split(",").map(Number)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);

  const routesOut = {};
  for (const [name, route] of Object.entries(ROUTES)) {
    for (const [id] of route.steps) {
      if (!index.has(id)) throw new Error(`Route "${name}" lists ${id}, which is not a built page.`);
    }
    routesOut[name] = route;
  }

  // The graph is built from sitemap pages, so a page with no links in or out has nowhere to sit. Report it.
  const linked = new Set(links.flat());
  const isolated = nodes.filter((_, i) => !linked.has(i)).map((node) => node.id);

  // Pages whose topics come from the keyword rules rather than a hand-set entry. They still appear on the map.
  // The course texts, Econometrics Kit and the textbook are tagged as sections in field-topics.mjs, so they are not provisional.
  const provisional = nodes.filter((node) => isProvisional(node.id)).map((node) => node.id);

  // Rest-state positions for the home-page map, precomputed so the browser only scales them.
  const layout = computeLayouts(nodes, links);

  return { generated: new Date().toISOString().slice(0, 10), site: SITE, nodes, links, layout,
    experiments: wings.flatMap(wing=>wing.labs.map(lab=>({id:"/teaching/flubber/?lab="+lab.id+"#fl-studio", title:lab.name, label:lab.concept, desc:lab.concept+" · Probability Flubber", type:"Experiment", section:wing.name}))), routes: routesOut, isolated, provisional };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const skipAt = process.argv.indexOf("--skip");
  const data = await buildField({ skip: skipAt > 0 && process.argv[skipAt + 1] ? new RegExp(process.argv[skipAt + 1]) : null });
  const json = JSON.stringify(data);
  await mkdir(dist, { recursive: true });
  await writeFile(path.join(dist, "field.json"), json);
  const indexFile = path.join(dist, "index.html");
  const html = await readFile(indexFile, "utf8");
  const list = /(<details\b[^>]*\bdata-home-page-list\b[^>]*>)[\s\S]*?<\/details>/;
  if (!list.test(html)) throw new Error("Missing home page list in built homepage");
  await writeFile(indexFile, html.replace(list, (_, opening) => opening + homePageList(data.nodes) + "</details>"));
  const directoryFile = path.join(dist, "field/index.html");
  const directory = await readFile(directoryFile, "utf8");
  const marker = /(<details\b[^>]*\bdata-directory-list\b[^>]*>)[\s\S]*?<\/details>/;
  if (!marker.test(directory)) throw new Error("Missing site directory");
  const self = { id: "/field/", title: "Site map and all pages", label: "Site map and all pages", topics: ["profile"] };
  await writeFile(directoryFile, directory.replace(marker, (_, opening) => opening + homePageList([...data.nodes, self]) + "</details>"));
  if (process.argv.includes("--public")) await writeFile(path.resolve("public/field.json"), json);
  console.log(`field.json: ${data.nodes.length} pages, ${data.links.length} links, ${data.isolated.length} unlinked (${(json.length / 1024).toFixed(0)} KB)`);
  if (data.isolated.length) console.log(`Unlinked from other pages: ${data.isolated.join(", ")}`);
  if (data.provisional.length) console.log(`Provisional topics (add to OVERRIDES in src/data/field-topics.mjs): ${data.provisional.join(", ")}`);
}
