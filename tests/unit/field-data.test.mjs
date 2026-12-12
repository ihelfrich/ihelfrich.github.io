import test from "node:test";
import assert from "node:assert/strict";
import { OVERRIDES, ROUTES, TOPIC_ORDER, isProvisional, topicsFor, typeFor } from "../../src/data/field-topics.mjs";
import { extractPage } from "../../scripts/build-field-data.mjs";

test("every hand-set topic list uses known topics and has at least one", () => {
  for (const [route, topics] of Object.entries(OVERRIDES)) {
    assert.match(route, /^\/([a-z0-9-]+\/)*$/, `${route} must be a route with a trailing slash`);
    assert.ok(topics.length > 0, `${route} needs a topic`);
    for (const topic of topics) assert.ok(TOPIC_ORDER.includes(topic), `${route}: unknown topic ${topic}`);
  }
});

test("pages without a hand-set tag still get a provisional topic", () => {
  assert.deepEqual(topicsFor("/research/a-new-trade-paper/", "A new gravity paper", ""), ["trade"]);
  assert.deepEqual(topicsFor("/something-else/", "Untitled", ""), ["profile"]);
});

test("page types follow the route", () => {
  assert.equal(typeFor("/research/x/"), "paper");
  assert.equal(typeFor("/research/"), "page");
  assert.equal(typeFor("/datasets/x/"), "data");
  assert.equal(typeFor("/hidden-rivers/"), "tool");
  assert.equal(typeFor("/econometrics/01-argument/"), "course");
  assert.equal(typeFor("/time-series/03-arma/"), "course");
  assert.equal(typeFor("/handbook/01-questions/"), "course");
});

test("course chapters are teaching pages even when their titles name no teaching keyword", () => {
  assert.deepEqual(topicsFor("/time-series/03-arma/", "ARMA models and recoverable innovations", ""), ["teaching"]);
  assert.deepEqual(topicsFor("/handbook/03-clocks/", "Observation clocks, releases, vintages, and provenance", ""), ["teaching"]);
});

test("Econometrics Kit pages are teaching pages even when their descriptions name another topic's keyword", () => {
  // "measurement columns" and "identification" would otherwise tag these two labs as Measurement first.
  assert.deepEqual(topicsFor("/learn/econometrics-kit/Labs/Data/", "Merge and reshape · Econometrics Kit", "Inspect keys, unmatched rows, conflicting values and measurement columns."), ["teaching"]);
  assert.deepEqual(topicsFor("/learn/econometrics-kit/MethodLab/", "Method comparison · Econometrics Kit", "An outcome model, an identification argument and a covariance choice answer different questions."), ["teaching"]);
});

test("topics are provisional only when they come from the keyword rules", () => {
  assert.equal(isProvisional("/research/a-new-trade-paper/"), true, "no hand-set entry and no section rule");
  assert.equal(isProvisional("/research/"), false, "hand-set in OVERRIDES");
  assert.equal(isProvisional("/time-series/03-arma/"), false, "a course text is tagged as a section");
  assert.equal(isProvisional("/view-from-somewhere/ch08-survey-triangle/"), false, "the textbook is tagged as a section");
  // Econometrics Kit routes have capitals, so they cannot be OVERRIDES keys; the section rule is where their topics are set.
  assert.equal(isProvisional("/learn/econometrics-kit/Labs/IV/"), false, "Econometrics Kit is tagged as a section");
});

test("the student and hiring-committee routes reach both further courses", () => {
  for (const name of ["Student", "Hiring committee"]) {
    const stops = ROUTES[name].steps.map(([id]) => id);
    for (const course of ["/time-series/", "/handbook/"]) assert.ok(stops.includes(course), `${name} route must stop at ${course}`);
  }
});

test("every route has a summary and at least three stops", () => {
  for (const [name, route] of Object.entries(ROUTES)) {
    assert.ok(route.summary.trim(), `${name} needs a summary`);
    assert.ok(route.steps.length >= 3, `${name} needs at least three stops`);
    for (const [id, caption] of route.steps) {
      assert.match(id, /^\/([a-z0-9-]+\/)*$/);
      assert.ok(caption.trim(), `${name}: ${id} needs a caption`);
    }
  }
});

test("link extraction reads main content only and normalises paths", () => {
  const html = `<html><head><title>Research | Ian Helfrich, PhD</title><meta name="description" content="Papers &amp; data"></head>
    <body><header><a href="/contact">Contact</a></header>
    <main id="main-content"><a href="/datasets#top">Data</a><a href="/research/x/?a=1">X</a><a href="https://example.org/">Out</a><a href="//cdn.example.org/">Cdn</a></main>
    <footer><a href="/cv">CV</a></footer></body></html>`;
  const page = extractPage(html);
  assert.equal(page.title, "Research");
  assert.equal(page.description, "Papers & data");
  assert.deepEqual(page.hrefs, ["/datasets/", "/research/x/"]);
});

test("page extraction reads a description whose meta tag is written over several lines", () => {
  // Econometrics Kit pages are formatted this way; Astro writes the tag on one line.
  const html = `<html><head>
    <meta
      name="description"
      content="Work through first stages &amp; 2SLS."
    />
    <title>Instrumental variables · Econometrics Kit</title></head><body><main><a href="/learn/econometrics-kit/">Start</a></main></body></html>`;
  const page = extractPage(html);
  assert.equal(page.description, "Work through first stages & 2SLS.");
  assert.equal(page.title, "Instrumental variables · Econometrics Kit");
});

test("link extraction leaves out elements marked data-field-skip, nested or not", () => {
  const html = `<main><a href="/a">A</a><details class="all" data-field-skip><summary>All</summary>
    <details><summary>Inner</summary><a href="/b">B</a></details><a href="/c">C</a></details>
    <a href="/d">D</a><div data-field-skip><div><a href="/e">E</a></div></div><a href="/f">F</a></main>`;
  assert.deepEqual(extractPage(html).hrefs, ["/a/", "/d/", "/f/"]);
});

test("every short label is for a route and stays short", async () => {
  const { LABELS, labelFor } = await import("../../src/data/field-topics.mjs");
  for (const [route, label] of Object.entries(LABELS)) {
    assert.match(route, /^\/([a-z0-9-]+\/)*$/, `${route} must be a route with a trailing slash`);
    assert.ok(label.length <= 40, `${route}: label is longer than 40 characters`);
  }
  assert.equal(labelFor("/research/", "Research | Ian"), "Research");
  assert.equal(labelFor("/new-page/", "A new page"), "A new page");
  assert.equal(new Set(Object.values(LABELS)).size, Object.keys(LABELS).length, "labels must be unique so the map is unambiguous");
});
