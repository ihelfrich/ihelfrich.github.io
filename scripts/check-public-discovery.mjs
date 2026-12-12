import { routeFile } from "./lib/econometrics-kit-directory.mjs";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { access, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { load as parseYaml } from "js-yaml";
import { ARCHIVAL_PROJECTS as archivalProjects } from "../src/data/archival-projects.mjs";
import { BOOK, CONTACT, PRIMARY, navRoutes, REDIRECTS, withSlash } from "../src/data/navigation.mjs";
import { SCHOLAR_WITHHELD } from "../src/data/research-citation.mjs";
import { teachingRecognition } from "../src/data/public-record.mjs";

const root = path.resolve("dist");

const collectHtml = async (directory) => (await Promise.all((await readdir(directory, { withFileTypes: true })).map(async (entry) => {
  const entryPath = path.join(directory, entry.name);
  if (entry.isDirectory()) return collectHtml(entryPath);
  return entry.name.endsWith(".html") ? [entryPath] : [];
}))).flat();

// Astro escapes text content, so an apostrophe in frontmatter renders as &#39;.
const escapeHtml = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const rendersText = (html, text) => html.includes(text) || html.includes(escapeHtml(text));

const archive = JSON.parse(await readFile(path.join(root, "archive.json"), "utf8"));
const archiveText = JSON.stringify(archive);
const sitemap = await readFile(path.join(root, "sitemap.xml"), "utf8");
const rss = await readFile(path.join(root, "rss.xml"), "utf8");
const library = await readFile(path.join(root, "library", "index.html"), "utf8");
const researchIndex = await readFile(path.join(root, "research", "index.html"), "utf8");

// Navigation, sitemap, and redirects must agree: every nav route is listed, nothing
// listed asks crawlers to leave, and every retired route still lands somewhere listed.
const sitemapRoutes = [...sitemap.matchAll(/<loc>https:\/\/ihelfrich\.github\.io(\/[^<]*)<\/loc>/g)].map(([, route]) => route);
const field = JSON.parse(await readFile(path.join(root, "field.json"), "utf8"));
assert.deepEqual(field.nodes.map(node => node.id).sort(), sitemapRoutes.filter(route => route !== "/field/").sort(),
  "Rebuild dist/field.json from the release sitemap before publishing");
assert.equal(new Set(sitemapRoutes).size, sitemapRoutes.length, "/sitemap.xml must not repeat a route");
for (const route of navRoutes()) assert.ok(sitemapRoutes.includes(route), `/sitemap.xml must publish navigation route ${route}`);
const directoryHtml = await readFile(path.join(root, "field/index.html"), "utf8");
const directoryList = directoryHtml.match(/<details[^>]*data-directory-list[^>]*>([\s\S]*?)<\/details>/)?.[1] || "";
const directoryLinks = new Set([...directoryList.matchAll(/href="([^"]+)"/g)].map(m=>m[1]));
assert.deepEqual([...directoryLinks].sort(), [...sitemapRoutes].sort(), "All pages must link every public sitemap destination");
for (const route of sitemapRoutes) {
  const html = await readFile(path.join(root, routeFile(route)), "utf8").catch(() => null);
  assert.ok(html !== null, `${route} is in /sitemap.xml but was not built`);
  assert.match(html, /href="\/field(?:\/|#|")/, `${route} must have a route back to the site map`);
  assert.doesNotMatch(html, /<meta name="robots" content="noindex/, `${route} is in /sitemap.xml but declares noindex`);
}
// Every built teaching lab that allows indexing must be discoverable through the sitemap.
for (const entry of await readdir(path.join(root, "teaching"), { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const html = await readFile(path.join(root, "teaching", entry.name, "index.html"), "utf8").catch(() => null);
  if (html === null || /<meta name="robots" content="noindex/.test(html)) continue;
  assert.ok(sitemapRoutes.includes(`/teaching/${entry.name}/`), `/sitemap.xml must publish the teaching lab /teaching/${entry.name}/`);
}
// Every page a crawler may index must be in the sitemap. The /field/ map and its orphan report take
// their page list from /sitemap.xml, so a section left out of it is invisible to both: the time-series
// course and the handbook were published on October 9, 2026 and missed both until this check existed.
// Print editions repeat their chapters on one page, stay out of the sitemap, and ask crawlers not to
// index them while still following their links.
const PRINT_EDITIONS = ["/econometrics/print/", "/time-series/print/", "/handbook/print/"];
const builtHtml = await collectHtml(root);
const routeFor = (htmlPath) => {
  const directory = path.relative(root, path.dirname(htmlPath)).split(path.sep).filter(Boolean).join("/");
  return directory ? `/${directory}/` : "/";
};
for (const htmlPath of builtHtml) {
  if (path.basename(htmlPath) === "404.html") continue;
  const route = path.basename(htmlPath) === "index.html" ? routeFor(htmlPath) : "/" + path.relative(root, htmlPath);
  const html = await readFile(htmlPath, "utf8");
  if (PRINT_EDITIONS.includes(route)) {
    assert.ok(!sitemapRoutes.includes(route), `${route} repeats its chapters and must stay out of /sitemap.xml`);
    assert.match(html, /<meta name="robots" content="noindex, follow">/, `${route} repeats its chapters and must declare noindex, follow`);
    continue;
  }
  if (/<meta name="robots" content="[^"]*noindex/i.test(html)) continue;
  assert.ok(sitemapRoutes.includes(route), `${route} is indexable but missing from /sitemap.xml; list it there or mark it noindex`);
}
const builtRoutes = new Set(builtHtml.filter((htmlPath) => path.basename(htmlPath) === "index.html").map(routeFor));
for (const route of PRINT_EDITIONS) assert.ok(builtRoutes.has(route), `${route} was not built`);
// The three open courses must be reachable from the teaching and candidate pages, not only by URL.
const courseLandings = ["/econometrics/", "/time-series/", "/handbook/"];
for (const route of courseLandings) assert.ok(sitemapRoutes.includes(route), `/sitemap.xml must publish ${route}`);
for (const page of ["teaching", "job-market"]) {
  const html = await readFile(path.join(root, page, "index.html"), "utf8");
  const main = html.match(/<main[\s>][\s\S]*?<\/main>/)?.[0] ?? "";
  for (const route of courseLandings) assert.ok(main.includes(`href="${route}"`), `/${page}/ must link ${route} in its page content`);
}
// The View from Somewhere is a textbook exported from its own LaTeX build. The teaching page must reach it,
// its opening page must link every chapter, and every chapter must be built and listed in the sitemap.
{
  const teaching = await readFile(path.join(root, "teaching", "index.html"), "utf8");
  const teachingMain = teaching.match(/<main[\s>][\s\S]*?<\/main>/)?.[0] ?? "";
  assert.ok(teachingMain.includes('href="/view-from-somewhere/"'), "/teaching/ must link /view-from-somewhere/ in its page content");
  const bookStructure = JSON.parse(await readFile(path.resolve("src/data/view-from-somewhere/book.json"), "utf8"));
  const opening = await readFile(path.join(root, "view-from-somewhere", "index.html"), "utf8");
  for (const { slug } of bookStructure.chapters) {
    const route = `/view-from-somewhere/${slug}/`;
    assert.ok(sitemapRoutes.includes(route), `/sitemap.xml must publish the chapter ${route}`);
    assert.ok(opening.includes(`href="${route}"`), `/view-from-somewhere/ must link the chapter ${route}`);
    const html = await readFile(path.join(root, route, "index.html"), "utf8").catch(() => null);
    assert.ok(html !== null, `${route} was not built`);
    assert.ok(html.includes('<article class="sheet">'), `${route} must carry the chapter's sheet`);
    assert.ok(html.includes(`href="/view-from-somewhere/book.css?v=${bookStructure.assets}"`), `${route} must load the book's style sheet at its exported version`);
  }
  for (const asset of ["book.css", "book.js"]) await access(path.join(root, "view-from-somewhere", asset));
}
// Hidden Rivers left the Records strip for the 2026-27 market; /projects must still reach it,
// and every page built on the shared shell must offer booking beside Contact.
const projectsIndex = await readFile(path.join(root, "projects", "index.html"), "utf8");
assert.match(projectsIndex, /href="\/(?:projects\/)?hidden-rivers\/?"/, "/projects/ must link Hidden Rivers now that it is not in the Records strip");
for (const route of ["/", "/job-market/", "/research/", "/cv/"]) {
  const html = await readFile(path.join(root, route, "index.html"), "utf8");
  assert.match(html, new RegExp(`<a href="${withSlash(BOOK.href)}" class="nav-book"`), `${route} must link ${withSlash(BOOK.href)} beside Contact in the header`);
}
// The course layouts carry the shared bar instead of the shell header. It must be a labelled landmark, offer
// booking beside Contact, and link every route, the breadcrumb trail included, in the form served without a 301.
const barLinks = [...PRIMARY.map(({ href }) => withSlash(href)), "/field/", withSlash(BOOK.href), withSlash(CONTACT.href)];
for (const route of ["/time-series/03-arma/", "/handbook/01-questions/", "/econometrics/03-projection/", "/view-from-somewhere/ch03-gauss-loops/"]) {
  const html = await readFile(path.join(root, route, "index.html"), "utf8");
  const bar = html.match(/<nav class="site-bar"[^>]*>[\s\S]*?<div class="site-bar-actions">[\s\S]*?<\/div>\s*<\/nav>/)?.[0];
  assert.ok(bar, `${route} must render the shared bar`);
  assert.match(bar, /^<nav class="site-bar"[^>]*aria-label="Site"/, `${route}: the shared bar must be a navigation landmark named Site`);
  const crumbs = bar.match(/<nav class="crumbs[\s\S]*?<\/nav>/)?.[0] ?? "";
  const crumbHrefs = [...crumbs.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);
  assert.ok(crumbHrefs.length > 0, `${route}: the shared bar must carry its breadcrumb trail`);
  for (const href of crumbHrefs) assert.equal(href, withSlash(href), `${route}: breadcrumb ${href} must use its trailing-slash form`);
  const hrefs = [...bar.replace(crumbs, "").matchAll(/href="([^"]+)"/g)].map(([, href]) => href).filter((href) => href !== "/");
  assert.deepEqual(hrefs, barLinks, `${route}: section links, Map, Book a time and Contact, each with its trailing slash`);
}
// The course-evaluation report carries one name wherever the teaching record links it.
const evaluationLabels = await Promise.all(["teaching", "job-market"].map(async (page) => {
  const html = await readFile(path.join(root, page, "index.html"), "utf8");
  const href = teachingRecognition.evaluations.href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const anchor = html.match(new RegExp(`<a href="${href}"[^>]*>([\\s\\S]*?)</a>`))?.[1];
  assert.ok(anchor, `/${page}/ must link the course-evaluation report`);
  return anchor.replace(/<[^>]+>/g, "").replace(/\s*→\s*$/, "").replace(/\s+/g, " ").trim();
}));
assert.equal(new Set(evaluationLabels).size, 1, `/teaching/ and /job-market/ must label the course-evaluation report the same way: ${evaluationLabels.join(" | ")}`);
for (const [from, to] of Object.entries(REDIRECTS)) {
  const html = await readFile(path.join(root, from, "index.html"), "utf8").catch(() => null);
  assert.ok(html !== null, `${from} must build as a redirect page`);
  assert.ok(html.includes(`url=${to}`), `${from} must redirect to ${to}`);
  assert.ok(!sitemapRoutes.includes(`${from}/`), `${from} is redirected and must not be in /sitemap.xml`);
  assert.ok(sitemapRoutes.includes(`${to}/`), `${from} redirects to ${to}, which /sitemap.xml must publish`);
}

const researchDirectory = path.resolve("src/content/research");
const researchRecords = await Promise.all((await readdir(researchDirectory))
  .filter((filename) => filename.endsWith(".md"))
  .map(async (filename) => {
    const source = await readFile(path.join(researchDirectory, filename), "utf8");
    const frontmatter = source.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(frontmatter, `${filename} must have readable frontmatter`);
    return { id: filename.replace(/\.md$/, ""), ...parseYaml(frontmatter[1]) };
  }));
const nmtcResearchId = "helfrich-2026-nmtc-rural-gap";
const nmtcResearch = researchRecords.find(({ id }) => id === nmtcResearchId);
assert.ok(nmtcResearch, "the flagship NMTC research record must exist");
assert.ok(nmtcResearch.searchTerms?.some((term) => term.includes("NMTC")), "the flagship research record must expose the NMTC acronym as searchable metadata");
const withheldResearch = researchRecords.filter(({ discovery }) => discovery === "withheld");
assert.ok(withheldResearch.length > 0, "the discovery regression requires at least one data-derived withheld record");
for (const record of withheldResearch) assert.ok(record.distinctiveQuery, `${record.id} must define a distinctiveQuery`);
for (const record of researchRecords.filter(({ discovery }) => discovery !== "withheld")) {
  const detail = await readFile(path.join(root, "research", record.id, "index.html"), "utf8");
  assert.ok(rendersText(detail, record.displayStatus), `/research/${record.id}/ must render displayStatus: ${record.displayStatus}`);
  assert.ok(rendersText(detail, record.role), `/research/${record.id}/ must render the canonical role: ${record.role}`);
  assert.ok(rendersText(detail, record.limit), `/research/${record.id}/ must render the canonical evidentiary limit`);
}
for (const { id, title } of withheldResearch) {
  for (const [surface, source] of [["Research index", researchIndex], ["archive.json", archiveText], ["sitemap.xml", sitemap], ["rss.xml", rss], ["Library and SiteIndex", library]]) {
    assert.ok(!source.includes(id), `${surface} must not publish withheld research ${id}`);
    assert.ok(!source.includes(title), `${surface} must not publish the withheld title: ${title}`);
  }
  await assert.rejects(
    access(path.join(root, "research", id, "index.html")),
    { code: "ENOENT" },
    `withheld research must not generate /research/${id}/`,
  );
}
for (const { id, title } of archivalProjects) {
  assert.ok(!archiveText.includes(id), `/archive.json must not publish archival project ${id}`);
  assert.ok(!sitemap.includes(`/projects/${id}/`), `/sitemap.xml must not publish archival project ${id}`);
  for (const forbiddenFeedText of [id, title, `/projects/${id}/`, `/${id}/`]) {
    assert.ok(!rss.includes(forbiddenFeedText), `/rss.xml must not publish archival project text: ${forbiddenFeedText}`);
  }
}

const reusableLearningFlagship = { id: "applied-statistics", title: "Applied Statistics" };
assert.ok(archiveText.includes(reusableLearningFlagship.id), "/archive.json must publish the generalized statistics library");
assert.ok(sitemap.includes(`/projects/${reusableLearningFlagship.id}/`), "/sitemap.xml must publish the generalized statistics library");
assert.ok(rss.includes(reusableLearningFlagship.title), "/rss.xml must publish the generalized statistics library");

for (const { id } of archivalProjects) {
  const html = await readFile(path.join(root, "projects", id, "index.html"), "utf8");
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/, `${id} must be noindex`);
  assert.match(html, /<html lang="en" data-pagefind-ignore="all">/, `${id} must be excluded from Pagefind`);
  assert.ok(html.includes("Learner-specific context and linked artifacts are not republished"), `${id} must render the generic privacy boundary`);
  assert.ok(!html.includes('class="artifact-links"'), `${id} must not relink archived artifacts`);
  assert.ok(!html.includes("<dt>Topics</dt>"), `${id} must not republish promotional topic metadata`);
}

for (const { id, title } of archivalProjects) {
  const allowedPath = path.join(root, "projects", id, "index.html");
  for (const htmlPath of builtHtml) {
    if (htmlPath === allowedPath) continue;
    const html = await readFile(htmlPath, "utf8");
    assert.ok(!html.includes(title), `${path.relative(root, htmlPath)} must not name direct-only archival project ${title}`);
  }
}

for (const id of ["macro-research-tools", "climfinrisk"]) {
  const source = await readFile(path.resolve("src/content/projects", `${id}.md`), "utf8");
  const frontmatter = source.match(/^---\n([\s\S]*?)\n---/);
  assert.ok(frontmatter, `${id}.md must have readable frontmatter`);
  const project = parseYaml(frontmatter[1]);
  assert.ok(!project.repo, `${id} must not advertise an unavailable or uncleared repository`);
}

const deadNmtcViewer = "https://ihelfrich.github.io/us-nmtc-viewer/";
const nmtcProjectSource = await readFile(path.resolve("src/content/projects/us-nmtc-viewer.md"), "utf8");
const nmtcProjectFrontmatter = parseYaml(nmtcProjectSource.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "");
const nmtcDatasetSource = await readFile(path.resolve("src/content/datasets/us-nmtc-panel.md"), "utf8");
const nmtcDatasetFrontmatter = parseYaml(nmtcDatasetSource.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "");
assert.ok(!nmtcProjectFrontmatter.url, "the NMTC project must not advertise the dead hosted viewer");
assert.notEqual(nmtcProjectFrontmatter.status, "live", "the NMTC project must not claim a live viewer while no hosted release resolves");
assert.ok(!nmtcDatasetFrontmatter.viewer, "the NMTC dataset must not advertise the dead hosted viewer");
const nmtcProjectDetail = await readFile(path.join(root, "projects", "us-nmtc-viewer", "index.html"), "utf8");
const nmtcDatasetDetail = await readFile(path.join(root, "datasets", "us-nmtc-panel", "index.html"), "utf8");
const nmtcResearchDetail = await readFile(path.join(root, "research", nmtcResearchId, "index.html"), "utf8");
for (const [surface, source] of [
  ["archive.json", archiveText],
  ["Library and SiteIndex", library],
  ["NMTC project", nmtcProjectDetail],
  ["NMTC dataset", nmtcDatasetDetail],
]) assert.ok(!source.includes(deadNmtcViewer), `${surface} must not link the dead hosted NMTC viewer`);
// Records that opt in to Scholar must carry citation_* tags; the NMTC job market paper has opted in
// since Dr. Helfrich confirmed sole authorship on October 24, 2026.
assert.match(nmtcResearchDetail, /<meta name="citation_author" content="Ian Helfrich">/, "the NMTC research record must emit citation_author");
for (const record of researchRecords.filter(({ id, discovery, citation }) => citation?.scholar && discovery !== "withheld" && !SCHOLAR_WITHHELD.includes(id))) {
  const detail = await readFile(path.join(root, "research", record.id, "index.html"), "utf8");
  assert.match(detail, /<meta name="citation_title" content="[^"]+">/, `/research/${record.id}/ must emit citation_title`);
  assert.match(detail, /<meta name="citation_abstract_html_url" content="https:\/\/[^"]+">/, `/research/${record.id}/ must emit an absolute citation_abstract_html_url`);
}
assert.ok(nmtcResearchDetail.includes('data-pagefind-weight="10"'), "the flagship NMTC detail must give its subject metadata strong Pagefind weight");
assert.ok(nmtcResearchDetail.includes('data-pagefind-meta="title:New Markets Tax Credit (NMTC):'), "the flagship NMTC detail must add the acronym to its Pagefind title metadata");
assert.ok(nmtcResearchDetail.includes("New Markets Tax Credit (NMTC)"), "the flagship NMTC detail must spell out and expose the searchable acronym");
assert.match(library, new RegExp(`data-search="[^"]*nmtc[^"]*"[^>]*href="/research/${nmtcResearchId}/?"|href="/research/${nmtcResearchId}/?"[^>]*data-search="[^"]*nmtc[^"]*"`), "SiteIndex must surface the flagship research record for NMTC");

const exactAward = "Georgia Tech Economics Graduate Teaching Assistant of the Year, 2023";
const accuracyPages = ["about", "cv", "job-market", "teaching"];
for (const route of accuracyPages) {
  const html = await readFile(path.join(root, route, "index.html"), "utf8");
  assert.ok(html.includes(exactAward), `/${route}/ must use the verified teaching-award scope`);
  assert.doesNotMatch(html, /Georgia Tech Graduate (?:Teaching Assistant|TA) of the Year/, `/${route}/ broadens the teaching award`);
}

const jobMarket = await readFile(path.join(root, "job-market", "index.html"), "utf8");
assert.match(jobMarket, new RegExp(`<article[^>]*><span[^>]*>Award</span><strong[^>]*>${exactAward}</strong></article>`), "award must stand on its own evidence record");
assert.match(jobMarket, /<article[^>]*><span[^>]*>Evaluations<\/span><strong[^>]*><a [^>]+>Georgia Tech course-evaluation record, 2022 →<\/a><\/strong><\/article>/, "evaluations must remain separate teaching-quality evidence");

const publicBio = await readFile(path.join(root, "people", "ian-helfrich", "index.html"), "utf8");
for (const excludedClaim of ["Political Science", "Working languages", "Earlier graduate TA appointments at Duke", "since July 2022"]) {
  assert.ok(!publicBio.includes(excludedClaim), `public bio must omit unresolved claim: ${excludedClaim}`);
}
for (const conservativeClaim of ["BA in Economics from UNC Chapel Hill", "Teaching support in the Duke Global Executive MBA program, 2016-17", "Online instructor for Campus / MTI College cohorts, 2022-23"]) {
  assert.ok(publicBio.includes(conservativeClaim), `public bio must include conservative wording: ${conservativeClaim}`);
}

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    let file = path.join(root, pathname);
    const info = await stat(file);
    if (info.isDirectory()) file = path.join(file, "index.html");
    if (file.endsWith(".wasm")) response.setHeader("content-type", "application/wasm");
    response.end(await readFile(file));
  } catch {
    response.statusCode = 404;
    response.end();
  }
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
assert.ok(address && typeof address === "object");
const origin = `http://127.0.0.1:${address.port}`;

try {
  const pagefind = await import(path.join(root, "pagefind", "pagefind.js"));
  await pagefind.options({ basePath: `${origin}/pagefind/` });
  for (const [query, route] of [["Economics practice", "/economics-practice/"], ["Explore economics", "/economics-practice/curriculum/"]]) {
    assert.ok(sitemapRoutes.includes(route), route + " must appear in the sitemap");
    const matches = await pagefind.search(query);
    const paths = await Promise.all(matches.results.map(async (entry) => new URL((await entry.data()).url, origin).pathname));
    assert.ok(paths.includes(route), route + " must be searchable");
    assert.ok(!paths.includes("/economics-practice/instructor/"), "private instructor workspace must stay out of search");
  }
  for (const [query, target] of [["Encouragement lever", "/teaching/flubber/?lab=wald#fl-studio"], ["Endogeneity", "/learn/econometrics-kit/Glossary/concept.html?id=endogeneity"]]) {
    const result = await pagefind.search(query);
    const records = await Promise.all(result.results.map(entry => entry.data()));
    assert.ok(records.some(record=>new URL(record.url,origin).href === new URL(target,origin).href), `Full-text search must open ${target}`);
  }
  for (const { id, title } of archivalProjects) {
    const result = await pagefind.search(title);
    const records = await Promise.all(result.results.map((entry) => entry.data()));
    const paths = records.map((entry) => new URL(entry.url, origin).pathname);
    const forbiddenPaths = [`/projects/${id}/`, `/${id}/`];
    for (const forbiddenPath of forbiddenPaths) {
      assert.ok(!paths.includes(forbiddenPath), `Pagefind must not publish ${forbiddenPath}`);
    }
    for (const record of records) {
      const indexedRecord = JSON.stringify(record);
      assert.ok(!indexedRecord.includes(title), `Pagefind query must not expose archival project title ${title}`);
      assert.ok(!indexedRecord.includes(id), `Pagefind query must not expose archival project id ${id}`);
    }
  }
  const flagshipResult = await pagefind.search(reusableLearningFlagship.title);
  const flagshipRecords = await Promise.all(flagshipResult.results.map((entry) => entry.data()));
  const flagshipPaths = flagshipRecords.map((entry) => new URL(entry.url, origin).pathname);
  assert.ok(
    flagshipPaths.includes(`/projects/${reusableLearningFlagship.id}/`),
    "Pagefind must publish the generalized statistics library",
  );
  const nmtcResult = await pagefind.search("NMTC");
  const nmtcRecords = await Promise.all(nmtcResult.results.map((entry) => entry.data()));
  const nmtcPaths = nmtcRecords.map((entry) => new URL(entry.url, origin).pathname);
  assert.equal(nmtcPaths[0], `/research/${nmtcResearchId}/`, "Pagefind must rank the flagship NMTC research record first for NMTC");
  for (const { id, title, distinctiveQuery } of withheldResearch) {
    const titleResult = await pagefind.search(title);
    const titleRecords = await Promise.all(titleResult.results.map((entry) => entry.data()));
    for (const record of titleRecords) {
      const indexedRecord = JSON.stringify(record);
      assert.ok(!indexedRecord.includes(id), `Pagefind must not index withheld research id ${id}`);
      assert.ok(!indexedRecord.includes(title), `Pagefind must not expose the withheld title in a result or excerpt: ${title}`);
    }
    const distinctiveResult = await pagefind.search(distinctiveQuery);
    const distinctiveRecords = await Promise.all(distinctiveResult.results.map((entry) => entry.data()));
    for (const record of distinctiveRecords) {
      const indexedRecord = JSON.stringify(record).toLocaleLowerCase();
      for (const forbidden of [id, title, distinctiveQuery]) {
        assert.ok(
          !indexedRecord.includes(forbidden.toLocaleLowerCase()),
          `Pagefind query ${JSON.stringify(distinctiveQuery)} exposed withheld research text: ${forbidden}`,
        );
      }
    }
  }
} finally {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

console.log(`[public-discovery] ${archivalProjects.length} archival projects are excluded; Applied Statistics is present in Pagefind, sitemap, RSS, and archive.json`);
