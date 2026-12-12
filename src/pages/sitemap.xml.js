import { catalogs, catalogPages } from "../../scripts/lib/econometrics-kit-directory.mjs";
import { getCollection } from "astro:content";
import { isArchivalProject } from "../data/archival-projects.mjs";
import { filterDiscoverableResearch } from "../data/research-discovery.mjs";
import { sitemapStaticRoutes } from "../data/navigation.mjs";
import timeSeriesLectures from "../data/time-series-lectures.json";
import { chapterRoutes as viewFromSomewhereChapters } from "../data/view-from-somewhere.mjs";
import { readdirSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

// Teaching labs are not a content collection. They arrive two ways, and both are
// discovered from the file system so a new lab never needs a manual sitemap edit:
//   src/pages/teaching/<name>.astro          -> /teaching/<name>/
//   public/teaching/<name>/index.html        -> /teaching/<name>/
const pageLabRoutes = Object.keys(import.meta.glob("./teaching/*.astro"))
  .map((file) => file.replace(/^\.\/teaching\//, "").replace(/\.astro$/, ""))
  .filter((name) => name !== "index");
const staticLabDirectory = resolve("public/teaching");
const staticLabRoutes = existsSync(staticLabDirectory)
  ? readdirSync(staticLabDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(resolve(staticLabDirectory, entry.name, "index.html")))
    .map((entry) => entry.name)
  : [];
const teachingLabRoutes = [...new Set([...pageLabRoutes, ...staticLabRoutes])].sort().map((name) => `/teaching/${name}/`);

// The integrated Econometrics Kit app is built before Astro; discover its indexable pages.
// Also include each public practice set, while keeping answer keys and print handouts out.
const kitDirectory = resolve("public/learn/econometrics-kit");
const kitRoutes = existsSync(kitDirectory)
  ? readdirSync(kitDirectory, { recursive: true })
      .filter((name) => name.endsWith(".html"))
      .filter((name) => !/<meta name="robots" content="[^"]*noindex/i.test(readFileSync(resolve(kitDirectory, name), "utf8")))
      .map((name) => "/learn/econometrics-kit/" + name.replace(/index\.html$/, ""))
  : [];
const practicePages = Object.keys(import.meta.glob("./econometrics/practice/*.astro"))
  .map((file) => file.replace(/^\.\/econometrics\/practice\//, "").replace(/\.astro$/, ""))
  .filter((name) => name !== "index" && !/(?:-key|-handout)$/.test(name))
  .map((name) => `/econometrics/practice/${name}/`);

const escapeXml = (value) => value
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&apos;");

export async function GET({ site }) {
  const base = site ?? new URL("https://ihelfrich.github.io");
  const [allResearch, projects, datasets, writing, people] = await Promise.all([
    getCollection("research"),
    getCollection("projects"),
    getCollection("datasets"),
    getCollection("writing", ({ data }) => !data.draft),
    getCollection("people"),
  ]);
  const research = filterDiscoverableResearch(allResearch);
  const chapters = await getCollection('econometrics');
  const measurement = await getCollection('measurement');
  // The open courses: chapters come from their collections and lecture summaries from the same JSON file
  // that src/pages/time-series/lectures/[slug].astro builds from. The print editions stay out of the
  // sitemap because they repeat the chapters on one page, as /econometrics/print/ does.
  const [timeSeriesChapters, handbookChapters] = await Promise.all([
    getCollection('timeseries'),
    getCollection('handbook'),
  ]);
  const dynamicRoutes = [
    ...teachingLabRoutes,
    ...kitRoutes,
    ...catalogs.flatMap(c => existsSync(resolve(kitDirectory, c.file)) ? catalogPages(c, JSON.parse(readFileSync(resolve(kitDirectory,c.file),"utf8"))).map(e=>e.route) : []),
    ...practicePages,
    ...chapters.map((entry) => `/econometrics/${entry.id}/`),
    ...measurement.map((entry) => `/econometrics/measurement/${entry.id}/`),
    ...timeSeriesChapters.map((entry) => `/time-series/${entry.id}/`),
    ...timeSeriesLectures.map(({ slug }) => `/time-series/lectures/${slug}/`),
    ...handbookChapters.map((entry) => `/handbook/${entry.id}/`),
    // The View from Somewhere: chapters from the book's exported structure; its opening page is a standalone route.
    ...viewFromSomewhereChapters(),
    ...research.map((entry) => `/research/${entry.id}/`),
    ...projects.filter((entry) => !isArchivalProject(entry.id)).map((entry) => `/projects/${entry.id}/`),
    ...datasets.map((entry) => `/datasets/${entry.id}/`),
    ...writing.map((entry) => `/writing/${entry.id}/`),
    ...people.map((entry) => `/people/${entry.id}/`),
  ];

  const urls = [...new Set([...sitemapStaticRoutes(), ...dynamicRoutes])]
    .map((route) => `  <url><loc>${escapeXml(new URL(route, base).toString())}</loc></url>`)
    .join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
}
