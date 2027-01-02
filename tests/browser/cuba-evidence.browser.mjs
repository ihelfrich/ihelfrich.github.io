import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chromium } from "playwright-core";
import { serve } from "../helpers/serve-dist.mjs";

const browser = await chromium.launch({ channel: "chrome" });
const built = process.env.CUBA_EVIDENCE_TEST_ORIGIN ? null : await serve();
const base = process.env.CUBA_EVIDENCE_TEST_ORIGIN || built.base;
const path = "/research/cuba-evidence/";

async function open(options = {}, query = "") {
  const context = await browser.newContext({ reducedMotion: "reduce", ...options });
  await context.route(/^https?:/, (route) => new URL(route.request().url()).origin === base
    ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base + path + query, { waitUntil: "domcontentloaded" });
  await page.locator("[data-ce-map-slot]:not([data-ce-map-pending]) .ce-map").waitFor({ state: "visible" });
  await page.evaluate(() => document.fonts.ready);
  return { context, page, errors };
}

async function waitForPanelHeading(page, heading) {
  const node = await heading.elementHandle();
  try {
    await page.waitForFunction((element) => {
      const top = element.getBoundingClientRect().top;
      return top >= 0 && top < 300;
    }, node, { timeout: 3000 });
  } finally {
    await node.dispose();
  }
}

async function chooseCubaAnalysis(page, id) {
  await page.getByLabel("Cuba analysis", { exact: true }).selectOption(id);
}

test.after(async () => { await browser.close(); built?.server.close(); });

test("A mobile analysis link loads only its data and remembers the cutoff when switching tools", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  const dataFiles = new Set();
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/data/cuba-evidence/")) dataFiles.add(path.split("/").at(-1));
  });
  try {
    await page.goto(base + path + "?case=cuba&view=data#ce-matched-contract-panels");
    const matched = page.getByRole("region", { name: "How unusual was the strike night?" });
    await waitForPanelHeading(page, matched.getByRole("heading"));
    assert.deepEqual([...dataFiles].sort(), ["ledger.json", "matched-contract-panels.json", "venue-activity.json"]);
    const picker = page.getByRole("combobox", { name: "Cuba analysis", exact: true });
    assert.equal(await picker.inputValue(), "ce-matched-contract-panels");
    assert.ok((await picker.boundingBox()).height >= 44);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

    await page.getByLabel("Known by date").fill("2026-12-29");
    await page.getByText("This analysis was unavailable by the selected date.").waitFor();
    await chooseCubaAnalysis(page, "ce-toronto-benchmark");
    await page.locator("#ce-toronto-benchmark").waitFor();
    assert.ok(dataFiles.has("tsx-return-benchmark.json"));
    assert.equal(dataFiles.has("tsx-yearend-return-benchmark.json"), false);
    assert.match(page.url(), /through=2026-12-29.*#ce-toronto-benchmark$/);

    await page.goBack();
    await page.getByText("This analysis was unavailable by the selected date.").waitFor();
    assert.equal(await page.getByLabel("Cuba analysis").inputValue(), "ce-matched-contract-panels");
    assert.equal(await page.getByLabel("Known by date").inputValue(), "2026-12-29");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("XpresTest separates obligations from payments, dates the market windows and links to its graph", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=xwell&view=data#ce-xwell-awards");
  try {
    const panel = page.getByRole("region", { name: "Who received money at XpresTest?" });
    await panel.getByText("Reported award outlays").waitFor();
    assert.ok((await panel.getByLabel("Federal instrument").boundingBox()).height >= 44);
    assert.match(await panel.innerText(), /\$35,536,326\.68.*\$4,520,765\.00/s);
    assert.match(await panel.innerText(), /\$18,815,410\.68/);
    await panel.getByLabel("Federal instrument").selectOption({ label: "State Department cooperative agreement" });
    await panel.getByText("Unreported in this snapshot").waitFor();
    assert.match(await panel.innerText(), /\$20,000,000\.00/);
    await panel.getByLabel("XpresTest research view").selectOption("payments");
    assert.match(await panel.innerText(), /Named gross repurchase consideration\s+\$1,657,063\.45/);
    assert.match(await panel.innerText(), /Estimated sale cash proceeds\s+\$11,225,000\.00/);
    await panel.getByLabel("XpresTest research view").selectOption("market");
    assert.ok((await panel.getByLabel("Trading sessions").boundingBox()).height >= 44);
    await panel.getByText("4 of 186", { exact: true }).waitFor();
    assert.match(await panel.innerText(), /-16\.87%/);
    await panel.getByRole("img", { name: /returns through 1 trading session\./ }).waitFor();
    await panel.getByLabel("Trading sessions").selectOption("2");
    await panel.getByRole("img", { name: /returns through 2 trading sessions/ }).waitFor();
    await panel.getByLabel("Public disclosure").selectOption("investigation");
    await panel.getByText("64 of 151", { exact: true }).waitFor();
    await page.getByLabel("Known by date").fill("2026-10-07");
    await panel.getByText(/Dominari’s placement agreement/).waitFor();
    assert.equal(await panel.getByText("Named gross repurchase consideration").count(), 0);
    assert.equal(await panel.getByText("Federal obligations", { exact: true }).count(), 0);
    await panel.getByRole("link", { name: "Trace Dominari’s placement role in 3D" }).tap();
    await page.waitForURL(url => url.searchParams.get("item") === "xwell-placement-edge");
    await page.locator(".ce-edge-group.is-selected").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("XpresTest distinguishes the October filing from the December cash and commission accounting", async () => {
  const { context, page, errors } = await open({}, "?case=xwell&view=data&through=2026-10-08#ce-xwell-awards");
  try {
    const panel = page.getByRole("region", { name: "Who received money at XpresTest?" });
    const date = page.getByLabel("Known by date");
    const exhibit = panel.getByRole("link", { name: /December SEC exhibit/ });
    await panel.getByText(/dates the repurchase October 8/).waitFor();
    assert.match(await panel.innerText(), /Named gross repurchase consideration\s+\$1,657,063\.45/);
    assert.match(await panel.innerText(), /The proxy gives October 5/);
    assert.equal(await exhibit.count(), 0);

    await date.fill("2026-12-28");
    await panel.getByText("Commission cash paid through September").waitFor();
    assert.match(await panel.innerText(), /Commission cash paid through September\s+\$1,753,000\.00/);
    assert.doesNotMatch(await panel.innerText(), /939,000|Commission offset|7,736,000/);
    assert.equal(await exhibit.count(), 0);

    await date.fill("2026-12-29");
    await exhibit.waitFor();
    assert.match(await exhibit.getAttribute("href"), /tm2632864d1_ex99-1\.htm$/);
    const accounting = await panel.innerText();
    for (const expected of [
      /Reported gross repurchase consideration\s+\$2,693,000\.00/,
      /Cash used for repurchases\s+\$939,000\.00/,
      /Commission offset\s+\$1,753,000\.00/,
      /Rounding difference\s+\$1,000\.00/,
      /Pro forma net increase in cash\s+\$7,736,000\.00/,
    ]) assert.match(accounting, expected);
    await panel.getByRole("link", { name: /View the settlement disclosure in the 3D/ }).click();
    await page.waitForURL(url => url.searchParams.get("item") === "xwell-rsa-settlement-edge");
    await page.locator(".ce-edge-group.is-selected").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The dashboard leads phone readers to working research tools and keeps their cutoff", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  });
  try {
    const entry = page.getByRole("link", { name: "Research tools", exact: true });
    assert.ok((await entry.boundingBox()).y < 340);
    await entry.tap();
    const directory = page.getByRole("region", { name: "Research tools" });
    await waitForPanelHeading(page, directory.getByRole("heading"));
    assert.equal(await directory.getByRole("link").count(), 12);
    const all = directory.locator("[data-ce-tool]");
    assert.ok(await all.count() > 100);
    assert.match(await all.filter({ hasText: "Who would control Moa’s metal" })
      .getAttribute("href"), /case=cuba.*#ce-moa-offtake$/);
    assert.match(await all.filter({ hasText: "Where did the pre-report wallets’ cash go" })
      .getAttribute("href"), /case=iran.*#ce-iran-wallet-cash$/);
    await directory.getByRole("link", { name: /Who paid Mar-a-Lago/ }).waitFor();
    await directory.getByRole("link", { name: /What alternatives were on the table/ }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    const markets = directory.getByRole("link", { name: /Was strike-night trading unusual/ });
    await markets.tap();
    const panel = page.getByRole("region", { name: "How unusual was the strike night?" });
    await waitForPanelHeading(page, panel.getByRole("heading"));
    await panel.getByLabel("Minimum prior nights per contract").selectOption("7");
    assert.match(await panel.innerText(), /2 of 12 contracts hit a strict high/);

    await page.getByLabel("Known by date").fill("2026-12-30");
    await directory.getByLabel("Filter analyses by case").selectOption("venezuela");
    assert.match(await directory.getByRole("link", { name: /Where did Venezuela’s custody funds go/ }).getAttribute("href"),
      /case=venezuela&view=data&through=2026-12-30&toolcase=venezuela#ce-venezuela-custody$/);
    const citgo = directory.getByRole("link", { name: /How do the CITGO bids compare/ });
    assert.match(await citgo.getAttribute("href"), /case=venezuela&view=data&through=2026-12-30&toolcase=venezuela#ce-citgo-economics$/);
    await citgo.tap();
    await waitForPanelHeading(page, page.getByRole("region", { name: "CITGO bids and payments" }).getByRole("heading", { name: "CITGO bids and payments" }));
    assert.equal(await page.getByLabel("Known by date").inputValue(), "2026-12-30");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The DFC financing explorer distinguishes approvals, commitments and eligibility on mobile", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-dfc-pipeline");
  try {
    const panel = page.getByRole("region", { name: "DFC financing and country limits" });
    await panel.waitFor();
    assert.match(await panel.innerText(), /Approved DFC capacity\s+\$1,500,000,000/);
    assert.match(await panel.innerText(), /Binding commitments in register\s+\$1,400,000,000/);
    assert.match(await panel.innerText(), /Difference from approved capacity\s+\$100,000,000/);
    assert.match(await panel.getByRole("link", { name: "Trace Orion’s consortium in the network" }).getAttribute("href"),
      /case=drc&entity=orion-cmc&item=dfc-orion-binding-2026/);
    await panel.getByLabel("Funding vehicle").selectOption("valor");
    assert.match(await panel.innerText(), /Additional amount at DFC’s option\s+DFC\s+\$200,000,000/);
    await panel.getByLabel("Funding vehicle").selectOption("gip");
    assert.match(await panel.innerText(), /Proposed DFC amount\s+\$2,000,000,000/);
    assert.equal(await panel.getByText("Binding commitments in register").count(), 0);

    await panel.getByLabel("Compare", { exact: true }).selectOption("register");
    assert.match(await panel.innerText(), /Register rows\s+22/);
    assert.match(await panel.innerText(), /Commitments on those rows\s+\$2,540,000,000/);
    await panel.getByLabel("Project types").selectOption("all");
    assert.match(await panel.innerText(), /Register rows\s+32/);
    await panel.getByLabel("Register region").selectOption("Redacted");
    assert.match(await panel.innerText(), /Register rows\s+1/);
    await panel.getByText("Inspect each register row").tap();
    await panel.getByText("$1,000,000,000.00", { exact: true }).last().waitFor();

    await panel.getByLabel("Compare", { exact: true }).selectOption("countries");
    await panel.getByLabel("Country", { exact: true }).selectOption("Venezuela");
    assert.match(await panel.innerText(), /Federal law bars DFC project support in Venezuela/);
    await panel.getByLabel("Country", { exact: true }).selectOption("Canada");
    assert.match(await panel.innerText(), /Outside this list/);
    assert.match(await panel.innerText(), /Expressly excluded/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.getByLabel("Known by date").fill("2026-12-31");
    await page.getByText("This analysis was unavailable by the selected date.").waitFor();
    await page.getByLabel("Known by date").fill("2027-01-01");
    await panel.getByRole("link", { name: "Trace Orion’s consortium in the network" }).tap();
    await page.locator("[data-ce-focus-context]").filter({ hasText: "Recorded debt and equity commitments" }).waitFor();
    assert.match(await page.locator("[data-ce-focus-summary]").innerText(), /1\.35 billion/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Orion’s award explorer reconciles the reversal and exposes dated outlay snapshots", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-dfc-pipeline");
  try {
    const panel = page.getByRole("region", { name: "DFC financing and country limits" });
    await panel.getByRole("button", { name: "Compare Orion’s award records" }).tap();
    assert.equal(await panel.getByLabel("Compare", { exact: true }).inputValue(), "awards");
    assert.match(await panel.innerText(), /Loan principal plus equity obligations\s+\$1,500,000,000/);
    assert.match(await panel.innerText(), /Award total less approved capacity\s+\$0\.00/);
    assert.match(await panel.innerText(), /Net credit subsidy estimate\s+\$260,550,000/);
    assert.match(await panel.innerText(), /19\.3%/);
    assert.match(await panel.innerText(), /No linked outlay entries/);
    const award = panel.getByLabel("Orion award", { exact: true });
    await award.selectOption("9000117149");
    assert.match(await panel.innerText(), /Face value change -\$500,000,000/);
    assert.match(await panel.innerText(), /Net face value\s+\$0\.00/);
    await award.selectOption("9100000075");
    assert.match(await panel.innerText(), /Reported outlays\s+\$5,797,087\.79/);
    assert.match(await panel.getByRole("link", { name: "Selected USAspending award" }).getAttribute("href"),
      /ASST_NON_9100000075_077$/);
    assert.match(await panel.getByRole("link", { name: "Trace the original equity outlay in the network" }).getAttribute("href"),
      /item=dfc-orion-original-equity-account/);
    await panel.getByRole("button", { name: "March 2026 outlay snapshot" }).tap();
    assert.match(await panel.innerText(), /Cumulative reported outlay\s+\$2,052,054\.79/);
    await panel.getByLabel("Reporting month", { exact: true }).selectOption("2026-06");
    assert.match(await panel.innerText(), /Cumulative reported outlay\s+\$3,552,054\.79/);
    assert.equal(await panel.getByRole("button", { name: "June 2026 outlay snapshot" }).getAttribute("aria-pressed"), "true");
    await award.selectOption("9100000407");
    assert.match(await panel.innerText(), /Equity obligation\s+\$50,000,000/);
    assert.match(await panel.innerText(), /No linked outlay entries/);
    assert.equal(await panel.getByLabel("Reporting month", { exact: true }).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await award.selectOption("9100000075");
    await panel.getByRole("link", { name: "Trace the original equity outlay in the network" }).tap();
    await page.locator("[data-ce-focus-context]").filter({ hasText: "Reported outlays on original equity award" }).waitFor();
    assert.match(await page.locator("[data-ce-focus-summary]").innerText(), /5,797,087\.79/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("A dated source and its qualifications are visible, and graph controls move the view", async () => {
  const { context, page, errors } = await open();
  try {
    const inspector = page.locator(".ce-inspector");
    const activeDot = page.locator(".ce-node.is-selected .ce-node-dot");
    await activeDot.waitFor({ state: "visible" });
    const layout = await page.evaluate(() => {
      const active = document.querySelector(".ce-node.is-selected .ce-node-dot").getBoundingClientRect();
      const scene = document.querySelector("[data-ce-svg]").getBoundingClientRect();
      const types = ["documented", "reported", "conditional"].map((status) => {
        const mark = document.querySelector(`.ce-legend [data-ce-status="${status}"]`);
        const style = getComputedStyle(mark, "::before");
        return [style.borderTopColor, style.borderTopStyle];
      });
      return { center: (active.x + active.width / 2 - scene.x) / scene.width, types };
    });
    assert.ok(layout.center > 0.32 && layout.center < 0.68, "the selected entity should start near the center");
    assert.equal(new Set(layout.types.map(([color]) => color)).size, 3);
    assert.deepEqual(layout.types.map(([, dash]) => dash), ["solid", "dotted", "dashed"]);
    assert.match(await page.locator("[data-ce-focus-source]").getAttribute("href"), /Sherritt-2026-MIC-Final\.pdf$/);
    assert.match(await inspector.innerText(), /Board nominee right/);
    assert.match(await inspector.innerText(), /Conditional/);
    assert.ok(await inspector.getByRole("link").count());
    assert.match(await page.locator("[data-ce-focus]").innerText(), /Sherritt International → Gillon Capital/);
    assert.equal(await page.locator("[data-ce-focus-status]").innerText(), "Conditional");
    const visual = await page.evaluate(() => {
      const style = (selector) => getComputedStyle(document.querySelector(selector));
      return {
        stripe: style(".ce-focus-strip").borderLeftColor,
        edge: style(".ce-edge-group.is-selected .ce-edge-visible").stroke,
        endpoint: style(".ce-node.is-endpoint .ce-node-label-plate").fill,
        sourcePaper: style(".ce-focus-strip").backgroundColor,
        graphField: style(".ce-scene").backgroundColor,
      };
    });
    assert.equal(visual.stripe, visual.edge, "the reading panel stripe identifies the selected link");
    assert.equal(visual.endpoint, visual.edge, "the destination label carries the link color");
    assert.notEqual(visual.sourcePaper, visual.graphField, "the graph and its reading panel use distinct surfaces");
    assert.match(await page.locator("[data-ce-focus-summary]").textContent(), /OFAC emergency mine restart license/);
    assert.equal(await page.locator(".ce-node.is-endpoint").getAttribute("data-entity"), "gillon-capital");
    await page.getByRole("button", { name: "Read selection" }).click();
    assert.equal(await inspector.locator("h2").evaluate((heading) => heading === document.activeElement), true);
    assert.equal(await page.locator(".site-footer").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Resume motion" }).getAttribute("aria-pressed"), "true");
    const viewport = page.locator("[data-ce-svg]");
    const before = Number(await viewport.getAttribute("data-distance"));
    await page.getByRole("button", { name: "Zoom in" }).click();
    assert.ok(Number(await viewport.getAttribute("data-distance")) < before);
    const focus = page.locator(".ce-node[data-entity='gillon-capital']");
    const priorDepth = await focus.getAttribute("data-depth");
    const ticks = viewport.locator(".ce-orbit-ticks");
    const ticksBefore = await ticks.getAttribute("d");
    const nearGuide = viewport.locator('.ce-rings [data-side="front"]').first();
    const farGuide = viewport.locator('.ce-rings [data-side="back"]').first();
    assert.equal(await farGuide.evaluate((arc) => getComputedStyle(arc).strokeDasharray), "2px, 5px");
    assert.equal(await nearGuide.evaluate((arc) => getComputedStyle(arc).strokeDasharray), "none");
    const guideBefore = await nearGuide.getAttribute("d");
    await viewport.focus();
    await page.keyboard.press("ArrowRight");
    assert.notEqual(await focus.getAttribute("data-depth"), priorDepth);
    await page.keyboard.press("ArrowUp");
    assert.notEqual(await nearGuide.getAttribute("d"), guideBefore);
    assert.notEqual(await ticks.getAttribute("d"), ticksBefore);
    const orientation = page.locator(".ce-orientation-front");
    const angledOrientation = await orientation.getAttribute("d");
    assert.ok(angledOrientation.startsWith("M"));
    const orbitFloor = viewport.locator(".ce-orbit-floor");
    const angledFloor = await orbitFloor.getAttribute("d");
    assert.notEqual(await viewport.locator(".ce-orbit-rim").getAttribute("d"), angledFloor);
    const angledDistance = await viewport.getAttribute("data-distance");
    await page.getByRole("button", { name: "View from above" }).click();
    assert.notEqual(await orbitFloor.getAttribute("d"), angledFloor);
    assert.notEqual(await orientation.getAttribute("d"), angledOrientation);
    await page.getByRole("button", { name: "Return to previous view" }).click();
    assert.equal(await orbitFloor.getAttribute("d"), angledFloor);
    assert.equal(await viewport.getAttribute("data-distance"), angledDistance);
    assert.match(await inspector.innerText(), /Board nominee right/);
    await page.getByRole("button", { name: "Reset view" }).click();
    const resetGuide = await nearGuide.getAttribute("d");
    await viewport.focus();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Home");
    assert.equal(await nearGuide.getAttribute("d"), resetGuide);
    await page.locator(".ce-node[data-entity='sherritt']").focus();
    await page.keyboard.press("Enter");
    assert.match(await inspector.innerText(), /Sherritt International/);
    const origin = await page.locator(".ce-node[data-entity='sherritt']").getAttribute("transform");
    const circle = page.locator(".ce-node[data-entity='sherritt'] .ce-node-dot");
    await circle.scrollIntoViewIfNeeded();
    const box = await circle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 39, box.y + box.height / 2 + 24, { steps: 7 });
    await page.mouse.up();
    assert.notEqual(await page.locator(".ce-node[data-entity='sherritt']").getAttribute("transform"), origin);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The fuel explorer matches July corrections and exposes October values and source rows", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true },
    "?case=cuba&view=data#ce-fuel-trade");
  try {
    const fuel = page.getByRole("region", { name: "U.S. fuel exports to Cuba" });
    await waitForPanelHeading(page, fuel.getByRole("heading", { level: 3 }));
    const metrics = fuel.locator(".ce-audit-figures");
    assert.match(await metrics.innerText(), /3,222,061 bbl.*410,261 bbl/s);
    await fuel.getByText("Census correction records", { exact: true }).tap();
    assert.match(await fuel.locator("ol").innerText(), /Workbook rows 347–349.*Repeated instruction/);
    await fuel.getByRole("button", { name: "Export value" }).tap();
    await fuel.getByRole("button", { name: "October, $52,748,740" }).tap();
    assert.match(await metrics.innerText(), /52,748,740.*337,160,163.*389,837 bbl/s);
    await fuel.getByText("Search the selected month’s Census rows", { exact: true }).tap();
    await fuel.getByRole("searchbox", { name: /Search by product code/ }).fill("2710121519");
    assert.match(await fuel.locator("ul").innerText(), /18,625,281/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.getByLabel("Known by date").fill("2026-12-30");
    await page.getByText("This analysis was unavailable by the selected date.").waitFor();
    assert.equal(await fuel.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The fuel route explorer reconciles two export scopes and filters individual tank returns", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 720 },
    isMobile: true, hasTouch: true }, "?case=cuba&view=data#ce-fuel-routes");
  const panel = page.getByRole("region", { name: "Where the Cuba fuel records lead" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    assert.match(await panel.locator("dl").innerText(), /280,981,789.*284,411,423.*281,000,000/s);
    await panel.getByLabel("Export period").selectOption("2025-12");
    assert.match(await panel.locator("dl").innerText(), /293,828.*294,000/s);
    await panel.getByLabel("Export period").selectOption("2026-10");
    assert.match(await panel.locator("dl").innerText(), /328,289,404.*337,160,163.*47,307,615/s);
    await panel.getByRole("button", { name: "Tank returns" }).tap();
    assert.match(await panel.locator("dl").innerText(), /Bills of lading\s+35.*Distinct tanks\s+10.*Matched public display rows\s+5/s);
    const filter = panel.getByRole("searchbox", { name: "Search bill, tank or shipper" });
    await filter.fill("CRXU8634695");
    const bills = panel.getByRole("list", { name: "Matching return bills" });
    assert.equal(await bills.getByRole("listitem").count(), 4);
    await panel.getByLabel("Arrival").selectOption("2026-10-19");
    assert.equal(await bills.getByRole("listitem").count(), 1);
    assert.match(await bills.innerText(), /CLAMCWPN26194849.*Quetzal L6126.*Empty, uncleaned.*Public display matches the bill and tank details/s);
    assert.match(await bills.getByRole("link").getAttribute("href"), /#page=3$/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "See Magenta’s connections in 3D" }).tap();
    await page.locator(".ce-node.is-selected[data-entity='magenta-logistica']").waitFor();
    assert.match(await page.locator("[data-ce-focus]").innerText(), /Magenta Logistica.*Tbtm Global/i);

    await page.goto(base + path + "?case=cuba&view=data&through=2026-11-30#ce-fuel-routes");
    await panel.waitFor();
    assert.equal(await panel.getByText("Matched public display rows", { exact: true }).count(), 0);
    assert.equal(await panel.getByRole("link", { name: "December 2 county announcement" }).count(), 0);
    assert.equal(await panel.getByRole("combobox", { name: "Export period" }).count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Havana Docks separates historical judgments, dated disclosures and cruise returns", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 740 },
    isMobile: true, hasTouch: true }, "?case=cuba&view=data&through=2025-03-05#ce-havana-docks");
  const panel = page.getByRole("region", { name: "What could Havana Docks recover?" });
  const known = page.getByLabel("Known by date");
  const court = panel.getByText("Inspect the four judgments", { exact: true });
  const ethics = panel.getByText("Former counsel and disclosed fee interest", { exact: true });
  const counsel = panel.getByText("Landau’s March 6 petition", { exact: true });
  const market = panel.getByLabel("Market event", { exact: true });
  try {
    await court.tap();
    assert.match(await panel.innerText(), /\$450,924,908\.82.*\$109,671,180\.90/s);
    await ethics.tap();
    assert.match(await panel.innerText(), /\$5,000,001–\$25 million.*leaves the case and client unnamed/s);
    assert.equal(await counsel.count(), 0);
    assert.equal(await panel.getByText("Conditions for recusal and forfeiture").count(), 0);
    await known.fill("2025-03-06");
    await counsel.waitFor({ state: "attached" });
    assert.equal(await panel.getByText("Landau takes office").count(), 0);
    const calendar = panel.getByText("Next appellate hearing", { exact: true });
    await known.fill("2026-10-29");
    await panel.getByText("Norwegian’s bond and accounting treatment").waitFor({ state: "attached" });
    assert.match(await panel.textContent(), /January 19, 2027/);
    assert.equal(await calendar.count(), 0);
    await known.fill("2026-12-31");
    await page.waitForURL(/through=2026-12-31/);
    assert.equal(await calendar.count(), 0);
    assert.equal(await market.count(), 0);
    await known.fill("2027-01-01");
    await market.waitFor();
    await calendar.waitFor({ state: "attached" });
    assert.match(await panel.textContent(), /2 p.m. Central in Birmingham/);
    assert.match(await panel.innerText(), /−1\.93%/);
    await panel.getByLabel("Cruise company").selectOption("NCLH");
    assert.match(await panel.innerText(), /−2\.98%.*Of 40 earlier full sessions, 9 matched.*11 matched/s);
    await panel.getByLabel("Comparison").selectOption("SPY");
    await panel.getByLabel("Earlier full sessions").selectOption("20");
    assert.match(await panel.innerText(), /−2\.76 pp.*Of 20 earlier full sessions/s);
    assert.equal(await panel.getByRole("img", { name: /Norwegian and S&P 500 ETF/ }).count(), 1);
    await market.selectOption("2026-05-21");
    assert.match(await panel.innerText(), /\+2\.74%/);
    await panel.getByText("Inspect closes and vendor differences", { exact: true }).tap();
    assert.match(await panel.innerText(), /May 21.*shares/s);
    assert.ok(await panel.locator(".ce-havana-return-controls select").evaluateAll((selects) =>
      selects.length === 4 && selects.every((select) => select.getBoundingClientRect().height >= 44)));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await ethics.tap();
    await panel.getByRole("link", { name: "Trace the documented representation in 3D" }).tap();
    await page.locator(".ce-node.is-selected[data-entity='christopher-landau']").waitFor();
    assert.equal(await page.locator(".ce-edge-group.is-selected").count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Cruise filings distinguish Lake’s notice from confirmation of a single sale", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 } },
    "?case=cuba&through=2026-12-11&item=lake-royal-proposed-sale");
  try {
    const detail = page.locator("[data-ce-detail]");
    const notice = await detail.innerText();
    assert.match(notice, /Form 144 lists 1,500/);
    assert.doesNotMatch(notice, /matched Form 4|records one sale/);
    assert.match(notice, /does not confirm execution/);
    for (const date of ["2026-12-13", "2026-12-14"]) {
      await page.goto(base + path + "?case=cuba&through=" + date + "&item=lake-royal-sale");
      await page.locator("[data-ce-map-slot]:not([data-ce-map-pending]) .ce-map").waitFor();
      assert.equal((await detail.innerText()).includes("Lake reported a December 11 sale"), date === "2026-12-14");
    }
    assert.match(await detail.innerText(), /\$518,115 gross/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Cruise filings keep their public dates and FINRA compares facility volumes across sessions", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 740 },
    isMobile: true, hasTouch: true }, "?case=cuba&view=data&through=2026-12-22#ce-havana-docks");
  const panel = page.getByRole("region", { name: "What could Havana Docks recover?" });
  const through = page.getByLabel("Known by date");
  const filings = panel.getByText("Review cruise ownership filings", { exact: true });
  const short = panel.getByRole("region", { name: "How unusual was off-exchange short-sale volume?" });
  try {
    await filings.tap();
    assert.match(await panel.innerText(), /4 verified Form 4 filings/);
    assert.equal(await panel.getByText("Josh Weinstein · Carnival", { exact: true }).count(), 0);
    assert.equal(await short.count(), 0);
    await through.fill("2026-12-23");
    await filings.tap();
    await panel.getByLabel("Ownership filing issuer").selectOption("CCL");
    assert.match(await panel.innerText(), /920,308.*362,220.*558,088/s);
    assert.equal(await panel.getByText("Shares sold", { exact: true }).count(), 0);
    await panel.getByLabel("Ownership filing issuer").selectOption("NCLH");
    assert.match(await panel.innerText(), /Coverage remains incomplete/);
    await through.fill("2027-01-01");
    await short.waitFor();
    assert.match(await short.innerText(), /68\.81%.*1 of 40 earlier full sessions.*2 matched.*9 matched/s);
    await short.getByRole("button", { name: /Dec 18,/ }).tap();
    assert.match(await short.innerText(), /of 37 earlier full sessions/);
    await short.getByRole("button", { name: /Dec 31, 75\.91 percent/ }).tap();
    assert.match(await short.innerText(), /75\.91%.*0 of 40 earlier full sessions.*42% of its projected 2027/s);
    assert.match(await short.getByRole("link", { name: "Original FINRA daily file" }).getAttribute("href"), /20261231\.txt$/);
    assert.match(await short.innerText(), /Total reported volume fell faster/);
    await short.getByLabel("Short-sale reference sample").selectOption("20");
    assert.match(await short.innerText(), /0 of 20 earlier full sessions/);
    await short.getByLabel("Short-sale ticker").selectOption("VIK");
    assert.match(await short.innerText(), /50\.32%/);
    assert.doesNotMatch(await short.innerText(), /Total reported volume fell faster/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await filings.tap();
    await panel.getByLabel("Ownership filing issuer").selectOption("CCL");
    await panel.getByRole("link", { name: "Trace this filing in 3D" }).tap();
    await page.locator(".ce-node.is-selected[data-entity='josh-weinstein']").waitFor();
    assert.equal(await page.locator(".ce-edge-group.is-selected").count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Iran trading compares the blast and confirmation clocks without mixing venue terms", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 740 },
    isMobile: true, hasTouch: true }, "?case=iran&view=data&through=2026-12-31#ce-iran-new-year-trading");
  const panel = page.getByRole("region", { name: "When did Iran strike contracts move?" });
  try {
    await panel.getByText("This comparison was unavailable by the selected date.").waitFor();
    const clock = panel.getByLabel("Public report");
    assert.equal(await clock.count(), 0);
    await page.getByLabel("Known by date").fill("2027-01-01");
    await clock.waitFor();
    assert.match(await panel.innerText(), /5:07:59 PM EST.*70\.00¢.*4,335\.10 USDC.*73\.00¢.*6,682\.26 USDC/s);
    assert.match(await panel.innerText(), /before fees.*Later fee settings/s);
    await clock.selectOption("reuters-attribution");
    assert.match(await panel.innerText(), /5:48 PM EST.*14,708.68 to 14,903.44 USDC.*1,849.46 to 2,044.22 USDC/s);
    assert.doesNotMatch(await panel.innerText(), /5:48:00/);
    await clock.selectOption("president");
    assert.match(await panel.innerText(), /23,003.70 USDC.*8,292.31 USDC.*14,711.39 USDC.*97 earlier windows, 1 matched/s);
    assert.match(await panel.innerText(), /6:17:08 PM EST.*98\.80¢.*99\.90¢/s);
    await panel.getByLabel("Minutes either side of the report").selectOption("30");
    assert.match(await panel.innerText(), /Earlier|earlier windows/);
    const market = panel.getByLabel("Iran market");
    await market.selectOption("polymarket-jan3");
    assert.doesNotMatch(await panel.innerText(), /shares the post’s timestamp/);
    await market.selectOption("kxusiranmeeting-27-27feb01");
    assert.match(await panel.innerText(), /These contracts concern diplomacy or shipping/);
    assert.equal(await panel.getByText("Direct No purchases", { exact: true }).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace the presidential statement in 3D" }).tap();
    await page.locator(".ce-node.is-selected[data-entity='donald-trump']").waitFor();
    assert.equal(await page.locator(".ce-edge-group.is-selected").count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Iran wallet cash flows separate sale proceeds, collateral and Polygon fees", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 740 },
    isMobile: true, hasTouch: true }, "?case=iran&view=data&through=2027-01-01#ce-iran-wallet-cash");
  const panel = page.getByRole("region", { name: "Where did the pre-report wallets’ cash go?" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading"));
    assert.match(await panel.innerText(), /23 fills.*0\.109999 pUSD.*4,335\.10 USDC.*4,335\.21 USDC/s);
    assert.match(await panel.innerText(), /No purchases\s+44,899\.48 USDC.*No sale proceeds\s+7,326\.50 USDC.*Redemption rows\s+0/s);
    for (const select of await panel.getByRole("combobox").all()) {
      assert.ok((await select.boundingBox()).height >= 44);
    }
    await panel.getByLabel("Cash-flow period").selectOption("all");
    assert.match(await panel.innerText(), /Collateral returned by merges\s+1,384\.97 USDC.*Activity rows\s+250.*Collateral merges\s+23/s);
    await panel.getByLabel("Ceasefire deadline").selectOption("4");
    await panel.getByLabel("Cash-flow period").selectOption("1");
    await panel.getByText("No activity was recorded for this selection.").waitFor();
    await panel.getByText("Where did the fee wallet send its funds?", { exact: true }).tap();
    assert.match(await panel.innerText(), /Treasury wallet\s+277,413\.49 pUSD.*Total sent\s+635,544\.83 pUSD/s);
    await panel.getByLabel("Midnight distribution (UTC)").selectOption("2027-01-01T00:00:00+00:00");
    assert.match(await panel.innerText(), /Total sent\s+638,909\.04 pUSD/);
    const response = await page.request.get(await panel.getByRole("link", { name: "Download the Blood cash-flow audit" })
      .evaluate((link) => link.href));
    assert.ok(response.ok());
    assert.equal((await response.body()).subarray(0, 2).toString(), "PK");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.getByLabel("Known by date").fill("2026-12-31");
    await panel.waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Holiday oil compares executed trades across venues and retains quiet volume windows", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 740 },
    isMobile: true, hasTouch: true }, "?case=iran&view=data&through=2027-01-01#ce-iran-wallet-cash");
  const panel = page.getByRole("region", { name: "How did oil trade while futures were closed?" });
  try {
    const entry = panel.getByRole("button", { name: "Compare holiday trading" });
    await entry.waitFor();
    assert.equal(await page.evaluate(() => performance.getEntriesByName(
      location.origin + "/data/cuba-evidence/iran-holiday-oil.json").length), 0);
    await entry.tap();
    const asset = panel.getByLabel("Reference asset");
    await asset.waitFor();
    const hyperliquid = panel.getByRole("article").filter({ has: page.getByRole("heading", { name: "Hyperliquid" }) });
    const lighter = panel.getByRole("article").filter({ has: page.getByRole("heading", { name: "Lighter" }) });
    assert.match(await hyperliquid.innerText(), /Before the report\s+\+0\.65%.*After the report\s+\+0\.74%/s);
    assert.match(await lighter.innerText(), /Before the report\s+\+0\.66%.*After the report\s+\+0\.68%/s);
    assert.equal(await lighter.getByText("Executions", { exact: true }).count(), 0);
    await panel.getByLabel("News clock").selectOption("president");
    assert.match(await hyperliquid.innerText(), /\+2\.60%.*−2\.11%/s);
    assert.match(await hyperliquid.innerText(), /−2\.11%.*Five-minute-grid return\s+−0\.87%/s);
    assert.match(await lighter.innerText(), /\+1\.74%.*−1\.93%/s);
    await asset.selectOption("brent");
    await panel.getByLabel("Historical comparison").selectOption("closed");
    assert.match(await lighter.innerText(), /After the report\s+−0\.70%.*move as large\s+0 of 1.*volume as high\s+0 of 3/s);
    await asset.selectOption("btc");
    assert.equal(await lighter.count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=iran&view=data&through=2027-01-01#ce-iran-holiday-oil");
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    await asset.waitFor();
    await page.getByLabel("Known by date").fill("2026-12-31");
    await panel.getByText("This comparison was unavailable by the selected date.").waitFor();
    assert.equal(await panel.getByLabel("Reference asset").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Holiday oil keeps the full selected clock and reference labels visible on desktop", async () => {
  const { context, page, errors } = await open({ viewport: { width: 1280, height: 800 } },
    "?case=iran&view=data&through=2027-01-01#ce-iran-holiday-oil");
  const panel = page.getByRole("region", { name: "How did oil trade while futures were closed?" });
  try {
    await panel.getByLabel("News clock").selectOption("reuters-attribution");
    await panel.getByLabel("Historical comparison").selectOption("closed");
    const fits = await panel.getByRole("combobox").evaluateAll((selectors) => {
      const canvas = document.createElement("canvas").getContext("2d");
      return selectors.every((select) => {
        const style = getComputedStyle(select);
        canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const labelWidth = canvas.measureText(select.selectedOptions[0].textContent).width;
        return select.getBoundingClientRect().width >= labelWidth + 24;
      });
    });
    assert.equal(fits, true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Florida purchase timing separates deed values, later mortgages and reported fuel sales", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 720 },
    isMobile: true, hasTouch: true }, "?case=cuba&view=data#ce-mesa-transactions");
  const panel = page.getByRole("region", { name: "When the Florida properties changed hands" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    assert.match(await panel.locator("dl").innerText(), /Acquisitions before\s+6.*12,338,000.*Acquisitions after\s+1/s);
    await panel.getByLabel("Compare with").selectOption("inauguration");
    assert.match(await panel.locator("dl").innerText(), /Acquisitions before\s+4.*8,940,000/s);
    await panel.getByLabel("Compare with").selectOption("reported-sales");
    assert.match(await panel.locator("dl").innerText(), /Acquisitions before\s+7.*13,143,000.*Acquisitions after\s+0/s);
    const records = panel.getByRole("list", { name: "Acquisition records" });
    assert.equal(await records.getByRole("listitem").count(), 7);
    assert.match(await records.innerText(), /Look up clerk file 5973125.*Reported acquisition in May 2026/s);
    await panel.getByRole("button", { name: "Loans and trust transfers" }).tap();
    assert.match(await panel.locator("dl").innerText(), /510,400.*4,952,700.*321,500.*603,750/s);
    assert.match(await panel.getByRole("list", { name: "Loan and affidavit records" }).innerText(), /6627809|806,500/);
    assert.match(await panel.innerText(), /Each releases a City of Marco Island code-enforcement lien/);
    assert.match(await panel.getByRole("list", { name: "Loan and affidavit records" }).innerText(), /Affidavit of authority/);
    assert.equal(await panel.getByRole("list", { name: "Trustee deed records" }).getByRole("listitem").count(), 3);
    await panel.getByRole("button", { name: "Mortgage sizes" }).tap();
    const rank = panel.locator(".ce-mortgage-result");
    assert.match(await rank.innerText(), /72 records.*1,440,000 to under \$1,450,000.*In this band\s+0.*Above this band\s+7/s);
    assert.ok(await panel.locator(".ce-mortgage-selectors select").evaluateAll(
      (menus) => menus.length === 2 && menus.every((menu) => menu.getBoundingClientRect().height >= 44)));
    await panel.getByLabel("Compare with").selectOption("nqm-2024-miami-all-reported");
    assert.match(await rank.innerText(), /138 records.*In this band\s+0.*Above this band\s+13/s);
    await panel.getByLabel("Compare with").selectOption("nqm-2024-florida-originations");
    assert.match(await rank.innerText(), /585 records.*In this band\s+0.*Above this band\s+37/s);
    await panel.getByLabel("Recorded principal").selectOption("5973126");
    assert.match(await rank.innerText(), /214 records.*In this band\s+5.*Above this band\s+2/s);
    await panel.getByLabel("Recorded principal").selectOption("6627809");
    assert.match(await rank.innerText(), /36 records.*In this band\s+1.*Above this band\s+0/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Follow the company roles in 3D" }).tap();
    await page.locator(".ce-node.is-selected[data-entity='tbtm-global']").waitFor();
    assert.equal(await page.locator(".ce-edge-group.is-path").count(), 3);
    assert.equal(await page.locator(".ce-node.is-on-path[data-entity='yuniel-mesa-garcia']").count(), 1);
    await page.goto(base + path + "?case=cuba&view=data&mortgage=sizes#ce-mesa-transactions");
    await rank.waitFor();
    assert.match(await rank.innerText(), /72 records/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30&mortgage=sizes#ce-mesa-transactions");
    await panel.waitFor();
    assert.equal(await panel.getByRole("button", { name: "Mortgage sizes" }).count(), 0);
    await panel.getByRole("button", { name: "Loans and trust transfers" }).tap();
    assert.match(await panel.locator("dl").innerText(), /4,146,200/);
    assert.equal(await panel.getByText(/321,500|806,500/).count(), 0);
    await page.getByLabel("Known by date").fill("2026-12-08");
    await page.getByText("This analysis was unavailable by the selected date.").waitFor();
    assert.equal(await panel.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The paired Polymarket feeds show the overnight reversal and the statement window", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true },
    "?case=cuba&view=data#ce-order-sides");
  try {
    const panel = page.getByRole("region", { name: "Who bought Yes before the Cuba strike?" });
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    const selected = panel.locator(".ce-order-selection");
    assert.match(await selected.innerText(), /4,801.77.*1,057.32.*5,859.10.*43.*11 additional/s);
    const windowSelect = panel.getByLabel("Trading window");
    await windowSelect.selectOption("overnight-26");
    assert.match(await selected.innerText(), /4,000.02.*7,421.02.*63/s);
    await windowSelect.selectOption("after-15");
    assert.match(await selected.innerText(), /251,494.42.*250,503.42/s);
    assert.match(await panel.getByRole("link", { name: "December 30 Senate letter" }).getAttribute("href"), /20261230polymarketcubabets\.pdf$/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.getByLabel("Known by date").fill("2026-12-30");
    await page.getByText("This analysis was unavailable by the selected date.").waitFor();
    assert.equal(await panel.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The phone map expands and returns to the current evidence selection", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const map = page.locator("[data-ce-svg]");
    const initial = await map.boundingBox();
    await page.getByRole("button", { name: "Expand view" }).tap();
    const dialog = page.getByRole("dialog", { name: "Relationships in 3D" });
    assert.equal(await dialog.isVisible(), true);
    const expanded = await map.boundingBox();
    assert.ok(expanded.height > initial.height);
    assert.ok(expanded.width >= initial.width);
    const distance = Number(await map.getAttribute("data-distance"));
    await dialog.getByRole("button", { name: "Zoom in" }).tap();
    assert.ok(Number(await map.getAttribute("data-distance")) < distance);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.locator("[data-ce-expand]:focus").waitFor();
    await page.getByRole("button", { name: "Expand view" }).tap();
    await dialog.getByRole("button", { name: "Read selection" }).tap();
    await dialog.waitFor({ state: "hidden" });
    await page.locator("#ce-detail-title:focus").waitFor();
    assert.match(await page.locator(".ce-inspector").innerText(), /Board nominee right/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The nearby links list updates the same graph, selection and source on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
  });
  try {
    const nearby = page.locator("[data-ce-nearby]");
    const source = page.locator("[data-ce-focus-source]");
    const before = await source.getAttribute("href");
    await nearby.locator("summary").tap();
    const next = nearby.getByRole("button", { name: /Moa Bay Mining Co/ }).first();
    const label = await next.locator(".ce-nearby-relation").textContent();
    await next.tap();
    assert.equal(await next.getAttribute("aria-pressed"), "true");
    assert.equal(await nearby.getByRole("button", { pressed: true }).count(), 1);
    assert.match(await page.locator("[data-ce-focus]").textContent(), /Moa Bay Mining Co/);
    const status = await page.locator("[data-ce-focus-status]").textContent();
    assert.match(label, new RegExp(status));
    const legend = page.locator(".ce-legend");
    assert.equal(await legend.locator("[data-ce-current]").count(), 1);
    assert.equal(await legend.locator("[data-ce-current]").textContent(), status);
    assert.equal(await legend.getByRole("button", { name: status, exact: true }).getAttribute("aria-pressed"), "false");
    assert.notEqual(await source.getAttribute("href"), before);
    assert.equal(await page.locator(".ce-edge-group.is-selected").count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The phone opens on the graph and can bring surrounding links forward", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
  });
  try {
    const graph = page.locator("[data-ce-svg]");
    const selected = graph.locator(".ce-edge-group.is-selected .ce-edge-visible");
    const other = graph.locator(".ce-edge-group.is-context .ce-edge-visible").first();
    const lens = page.getByRole("button", { name: "Dim other links" });
    const original = await selected.evaluate((line) => getComputedStyle(line).strokeDasharray);
    assert.equal(original, "7px, 4px");
    const initialLinks = await graph.locator(".ce-edge-group").count();
    const originalDim = await other.evaluate((line) => Number(getComputedStyle(line).opacity));
    const selection = await page.getByRole("button", { name: "Read selection" }).boundingBox();
    assert.ok(selection.y >= 0 && selection.y + selection.height < 844);
    const sourceCode = await page.locator(".ce-focus-strip").evaluate((panel) => ({
      stripe: getComputedStyle(panel).borderTopColor,
      state: getComputedStyle(panel).getPropertyValue("--ce-conditional").trim(),
      transition: getComputedStyle(panel).transitionProperty,
      actualLine: getComputedStyle(document.querySelector(".ce-edge-group.is-selected .ce-edge-visible")).color,
    }));
    assert.ok(sourceCode.state);
    assert.equal(sourceCode.transition, "none");
    assert.equal(sourceCode.stripe, sourceCode.actualLine);
    const stage = await graph.boundingBox();
    for (const statusButton of await page.locator(".ce-legend button").all()) {
      const bounds = await statusButton.boundingBox();
      assert.ok(bounds.height >= 44 && bounds.y >= stage.y + stage.height);
    }
    assert.equal(await page.locator("body").evaluate((body) => body.scrollWidth <= innerWidth), true);
    assert.ok(originalDim < 0.5);
    assert.equal(await lens.getAttribute("aria-pressed"), "true");
    await lens.tap();
    assert.equal(await lens.getAttribute("aria-pressed"), "false");
    assert.ok(await other.evaluate((line) => Number(getComputedStyle(line).opacity)) > originalDim);
    assert.equal(await selected.evaluate((line) => getComputedStyle(line).strokeDasharray), original);
    assert.equal(await graph.locator(".ce-edge-group").count(), initialLinks);
    const documented = page.getByRole("button", { name: "Documented", exact: true });
    await documented.tap();
    assert.equal(await documented.getAttribute("aria-pressed"), "true");
    assert.equal(await graph.getAttribute("data-ce-status-lens"), "documented");
    assert.ok(await graph.locator(".ce-node.is-category-match").count() > 0);
    assert.equal(await page.locator(".ce-legend [data-ce-current]").textContent(), "Conditional");
    const matches = graph.locator(".ce-edge-group.is-category-match .ce-edge-visible");
    assert.ok(await matches.count() > 0);
    assert.equal(await matches.first().getAttribute("data-state"), "documented");
    assert.equal(await matches.first().evaluate((line) => getComputedStyle(line).opacity), "1");
    const contextLine = graph.locator(".is-category-context:not(.is-selected) .ce-edge-visible").first();
    assert.equal(await contextLine.evaluate((line) => getComputedStyle(line).opacity), "0.17");
    assert.equal(await selected.evaluate((line) => getComputedStyle(line).opacity), "1");
    await documented.tap();
    assert.equal(await documented.getAttribute("aria-pressed"), "false");
    assert.equal(await graph.getAttribute("data-ce-status-lens"), null);
    assert.equal(await matches.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("A directed two-step path survives a reload and retains both sources", async () => {
  const { context, page } = await open();
  try {
    await page.getByRole("button", { name: "Base Co. fee" }).click();
    await page.locator("[data-ce-trace] summary").click();
    await page.getByRole("combobox", { name: "Path destination" }).selectOption("korea-aluminium");
    await page.getByLabel("Follow arrow direction").check();
    await page.getByRole("button", { name: "Trace path" }).click();
    const inspector = page.locator(".ce-inspector");
    assert.match(await inspector.innerText(), /Base Co\. → Camus E&C/);
    assert.match(await inspector.innerText(), /Camus E&C → Korea Aluminium/);
    assert.equal(await page.locator(".ce-edge-group.is-path").count(), 2);
    assert.equal(await page.locator(".ce-node.is-on-path").count(), 3);
    assert.match(page.url(), /to=korea-aluminium/);
    await page.reload();
    await page.getByRole("heading", { name: "Path through the evidence" }).waitFor();
    assert.equal(await inspector.getByRole("link").count(), 2);
  } finally {
    await context.close();
  }
});

test("Document case discovery preserves query, coverage, dates and access to evidence", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 782 }, isMobile: true, hasTouch: true,
  }, '?case=greenland&view=documents&kind=primary&coverage=pdf&through=2026-12-20&q=%22national+security%22');
  try {
    const list = page.locator("[data-ce-list]");
    await list.getByText("No indexed documents match these filters.").waitFor();
    const expand = list.getByRole("link", { name: "Search all cases (8 documents)" });
    await expand.focus();
    await expand.press("Enter");
    await page.locator("[data-ce-results]").getByText(/8 documents · 8 archived PDFs/).waitFor();
    assert.equal(await page.locator("#ce-register-title:focus").count(), 1);
    await list.getByText("Filter matches by case").tap();
    const cuba = list.locator('[data-ce-archive-case="cuba"]');
    assert.equal(await cuba.textContent(), "Cuba (3)");
    assert.equal(await list.locator('[data-ce-archive-case="venezuela"]').textContent(), "Venezuela (2)");
    await cuba.tap();
    const state = new URL(page.url()).searchParams;
    assert.equal(state.get("case"), "cuba");
    assert.equal(state.get("kind"), "primary");
    assert.equal(state.get("coverage"), "pdf");
    assert.equal(state.get("q"), '"national security"');
    assert.equal(state.get("through"), "2026-12-20");
    const row = list.locator('[data-id="cuba-crs-dec02-pdf"]').locator("..");
    await row.getByRole("button").waitFor();
    const pdf = row.getByRole("link", { name: /Download archived PDF/ });
    assert.match(await pdf.getAttribute("href"), /cuba-crs-dec02-pdf\.pdf$/);
    await page.getByLabel("Known by date").fill("2026-12-01");
    await list.getByRole("link", { name: "Search all cases (6 documents)" }).waitFor();
    assert.equal(await row.count(), 0);
    await page.getByLabel("Known by date").fill("2026-12-20");
    await row.getByRole("button").tap();
    await list.locator("[data-ce-passage]:focus").waitFor();
    await page.reload();
    await list.locator("[data-ce-passage]:focus").waitFor();
    await list.getByRole("button", { name: "Browse linked evidence" }).tap();
    assert.equal(new URL(page.url()).searchParams.get("document"), "cuba-crs-dec02-pdf");
    await page.locator("[data-ce-results]").getByText(/1 record/).waitFor();
    await page.goBack();
    await list.getByText("Filter matches by case").tap();
    assert.equal(new URL(page.url()).searchParams.get("case"), "all");
    await list.locator('[data-ce-archive-case="venezuela"]').tap();
    await list.locator('[data-id="citgo-bond-ruling"]').tap();
    await list.getByRole("button", { name: "Browse linked evidence" }).tap();
    assert.equal(new URL(page.url()).searchParams.get("document"), "citgo-bond-ruling");
    await page.locator(".ce-edge-group").first().waitFor();
    const latest = await page.getByLabel("Known by date").getAttribute("max");
    await page.goto(base + path + '?case=greenland&view=documents&kind=primary&coverage=pdf&q=%22national+security%22');
    await list.locator('[data-ce-archive-case="all"]').tap();
    assert.equal(new URL(page.url()).searchParams.get("through"), latest);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Full-text document search links a passage to the original and to the same evidence graph", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  try {
    const phrase = '"valuation of mining concessions"';
    await page.getByRole("link", { name: "Search documents", exact: true }).tap();
    const search = page.getByRole("searchbox", { name: "Search document text" });
    assert.equal(await search.evaluate((input) => input === document.activeElement), true);
    await search.fill(phrase);
    const button = page.getByRole("button", { name: "Moa Bay Mining and Cuban American Nickel, FCSC decision CU-6049" });
    await button.waitFor();
    assert.match(await page.locator(".ce-document-excerpt mark").innerText(), /valuation of mining concessions/i);
    await button.tap();
    assert.match(await page.locator(".ce-document-reader header").innerText(), /Text available by Dec 30, 2026/);
    const original = page.getByRole("link", { name: "Original PDF page 198", exact: true });
    assert.match(await original.getAttribute("href"), /final-report-cuba-1972\.pdf#page=198$/);
    assert.equal(new URL(page.url()).searchParams.get("passage"), "0");
    await page.reload();
    await page.locator("[data-ce-passage='0']:focus mark").waitFor();
    await page.getByRole("button", { name: "Browse linked evidence" }).tap();
    assert.equal(new URL(page.url()).searchParams.has("view"), false);
    assert.equal(new URL(page.url()).searchParams.get("document"), "fcsc-cuba-final-report");
    await page.locator("[data-ce-list]").getByText(/88,349,000/).first().waitFor();
    assert.ok(await page.locator(".ce-edge-group").count());
    await page.getByRole("button", { name: "Clear document" }).tap();
    await page.getByRole("button", { name: "Documents", exact: true }).tap();
    await search.fill(phrase);
    await page.getByLabel("Known by date").fill("2026-12-29");
    await page.getByText("No indexed documents match these filters.").waitFor();
    assert.equal(await button.count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Document match lists page in source order and share edition-specific passage links", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 782 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=documents");
  try {
    await page.getByRole("searchbox", { name: "Search document text" }).fill('"Trans-Cuba Oil"');
    const documentResult = page.getByRole("button", { name: "Certified Cuban claims register (FCSC)" });
    await documentResult.locator("..").getByText("32 matching passages").waitFor();
    await documentResult.tap();
    await page.getByRole("button", { name: "Browse all matching passages" }).tap();
    const matches = page.locator(".ce-passage-matches");
    await matches.getByRole("heading", { name: "Matches in this document" }).waitFor();
    const rows = matches.locator("li");
    assert.equal(await rows.count(), 12);
    assert.equal(await rows.first().getByRole("link", { name: "Original PDF page 8" }).count(), 1);
    assert.match(await rows.first().locator("mark").first().innerText(), /trans-cuba oil/i);
    await matches.getByRole("button", { name: "Next matches" }).tap();
    await page.getByText("Matches 13–24 of 32", { exact: true }).waitFor();
    const passage = rows.first().getByRole("link", { name: /Archived text lines/ });
    const address = new URL(await passage.getAttribute("href"));
    assert.equal(address.searchParams.get("case"), "cuba");
    assert.equal(address.searchParams.get("passage"), "141");
    assert.equal(address.searchParams.get("lines"), "2343-2359");
    assert.equal(address.searchParams.get("q"), '"Trans-Cuba Oil"');
    assert.match(address.searchParams.get("edition"), /^[a-f0-9]{64}$/);
    assert.match(address.searchParams.get("citation"), /^[a-f0-9]{64}$/);
    assert.match(address.searchParams.get("through"), /^\d{4}-\d{2}-\d{2}$/);
    const pdf = await rows.first().getByRole("link", { name: /Original PDF page/ }).getAttribute("href");
    await passage.tap();
    const selected = page.locator('[data-ce-passage="141"]:focus');
    await selected.locator("mark").first().waitFor();
    assert.equal(await selected.getByRole("link", { name: /Original PDF page/ }).getAttribute("href"), pdf);

    await page.goBack();
    await page.getByText("Matches 13–24 of 32", { exact: true }).waitFor();
    await matches.getByRole("button", { name: "Next matches" }).tap();
    await page.getByText("Matches 25–32 of 32", { exact: true }).waitFor();
    assert.equal(await rows.count(), 8);
    assert.equal(await matches.getByRole("button", { name: "Next matches" }).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    await page.goto(address.href);
    await selected.locator("mark").first().waitFor();

    const legacy = new URL(address);
    legacy.searchParams.delete("citation");
    await page.goto(legacy.href);
    await selected.locator("mark").first().waitFor();

    const documentIndex = "**/public-documents.json";
    const reindex = async (route) => {
      const response = await route.fetch();
      const snapshot = await response.json();
      snapshot.documents.find(({ source }) => source === "fcscindex").passages.shift();
      await route.fulfill({ response, json: snapshot });
    };
    await page.route(documentIndex, reindex);
    await page.goto(address.href);
    await page.locator('[data-ce-passage="140"]:focus mark').first().waitFor();
    await page.unroute(documentIndex, reindex);

    address.searchParams.set("edition", "0".repeat(64));
    await page.goto(address.href);
    await page.getByText("This link refers to a different text edition.").waitFor();
    assert.equal(await page.locator("[data-ce-passage]").count(), 0);
    await page.getByRole("button", { name: "Read the available edition" }).tap();
    await page.locator("[data-ce-passage]:focus mark").first().waitFor();
    assert.equal(new URL(page.url()).searchParams.has("edition"), false);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Shared line ranges keep distinct passage links after reindexing and offer a legacy choice", async () => {
  const directory = "?case=lesotho&view=documents&document=lesotho-tariff-pause-eo&through=2027-01-01";
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 782 }, isMobile: true, hasTouch: true,
  }, directory + "&passage=3");
  try {
    const focused = page.locator("[data-ce-passage]:focus");
    await focused.waitFor();
    const text = await focused.locator("p").last().textContent();
    const address = new URL(await focused.locator("[data-ce-passage-link]").getAttribute("href"));
    assert.equal(address.searchParams.get("lines"), "11-11");
    assert.match(address.searchParams.get("citation"), /^[a-f0-9]{64}$/);
    const legacy = new URL(address);
    legacy.searchParams.delete("citation");
    await page.goto(legacy.href);
    const chooser = page.locator(".ce-passage-choices");
    await chooser.getByRole("heading", { name: "Choose the cited passage" }).waitFor();
    assert.equal(await page.locator("[data-ce-passage]").count(), 0);
    assert.equal(await chooser.getByRole("link").count(), 3);
    await chooser.getByRole("link", { name: "Open passage 4" }).tap();
    await focused.waitFor();
    assert.equal(await focused.locator("p").last().textContent(), text);

    const index = "**/public-documents.json";
    async function updateIndex(route, modify) {
      const response = await route.fetch();
      const snapshot = await response.json();
      modify(snapshot.documents.find(({ source }) => source === "lesotho-tariff-pause-eo").passages);
      await route.fulfill({ response, json: snapshot });
    }
    const reorder = (route) => updateIndex(route, (passages) => {
      [passages[2], passages[3]] = [passages[3], passages[2]];
    });
    await page.route(index, reorder);
    await page.reload();
    await focused.waitFor();
    assert.equal(await focused.getAttribute("data-ce-passage"), "2");
    assert.equal(await focused.locator("p").last().textContent(), text);
    const restored = new URL(page.url());
    assert.equal(restored.searchParams.get("citation"), address.searchParams.get("citation"));
    await page.unroute(index, reorder);

    const remove = (route) => updateIndex(route, (passages) => passages.splice(3, 1));
    await page.route(index, remove);
    await page.reload();
    const missing = page.getByText("The cited passage is unavailable in this text edition.");
    await missing.waitFor();
    assert.equal(await page.locator("[data-ce-passage]").count(), 0);
    await page.unroute(index, remove);

    restored.searchParams.set("citation", "");
    await page.goto(restored.href);
    await missing.waitFor();
    assert.equal(await page.locator("[data-ce-passage]").count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Long text in an archived DFC board notice fits the phone reader", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=documents");
  try {
    await page.getByRole("searchbox", { name: "Search document text" }).fill('"Nicaragua, Venezuela, Cuba and Canada"');
    await page.getByRole("button", { name: /DFC public board materials for December/ }).tap();
    const links = page.getByRole("link", { name: "Original PDF page 5", exact: true });
    assert.match(await links.first().getAttribute("href"), /Meeting%20Notice%202026.12.11.pdf#page=5$/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Congo mine review filters draft actions and links the public requests", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=drc&view=data#ce-dfc-mine-review");
  try {
    const panel = page.getByRole("region", { name: "Kamoto and Mutanda financing review" });
    await waitForPanelHeading(page, panel.getByRole("heading", { name: "Kamoto and Mutanda financing review" }));
    assert.match(await panel.innerText(), /Dec 3, 2026 through Feb 1, 2027/);
    assert.match(await panel.innerText(), /35 of 35 proposed actions match/);
    assert.ok((await panel.getByLabel("Mine coverage").boundingBox()).height >= 44);
    assert.ok((await panel.getByLabel("Proposed year").boundingBox()).height >= 44);
    await panel.getByLabel("Mine coverage").selectOption("KCC");
    await panel.getByLabel("Proposed year").selectOption("2");
    assert.match(await panel.innerText(), /12 of 35 proposed actions match/);
    const water = panel.getByRole("button", { name: /Water, emissions and mine closure/ });
    await water.tap();
    assert.match(await panel.innerText(), /5 of 35 proposed actions match/);
    assert.equal(await water.getAttribute("aria-pressed"), "true");
    await panel.getByText(/Investigate and monitor dust/).waitFor();
    assert.equal(await panel.getByText(/Inspect Mutanda tailings/).count(), 0);
    await panel.getByText("Read five requests from the Congolese legal-aid group").tap();
    const request = panel.locator("li").filter({ hasText: "Independent examination of water shortages" });
    assert.match(await request.getByRole("link", { name: "Submission, p. 6" }).getAttribute("href"), /Statement_508\.pdf#page=6$/);
    assert.match(await request.getByRole("link", { name: "Related draft action 3.1" }).getAttribute("href"), /MUMI_508\.pdf#page=2$/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.getByLabel("Known by date").fill("2026-12-31");
    await page.getByText("This analysis was unavailable by the selected date.").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Glencore trading uses market-specific hearing dates and separates UBS execution records", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=drc&view=data#ce-glencore-review-market");
  try {
    const panel = page.getByRole("region", { name: "Glencore trading around the Congo review" });
    const session = panel.getByLabel("Trading session", { exact: true });
    assert.equal(await session.inputValue(), "2026-12-11");
    await panel.getByRole("button", { name: /Dec 10, 2026.*3,073,564 shares/ }).tap();
    assert.match(await panel.innerText(), /0 of 43 comparison sessions exceeded/);
    assert.match(await panel.innerText(), /4\.16× the comparison median/);
    await panel.getByLabel("Volume comparison").selectOption("quarter");
    assert.match(await panel.innerText(), /0 of 62 comparison sessions exceeded this volume and 1 matched/);
    await panel.getByLabel("Glencore listing").selectOption("GLCNF");
    await session.selectOption("2026-12-10");
    assert.match(await panel.innerText(), /FINRA ORF volume\s+No symbol row/);
    assert.match(await panel.innerText(), /No comparison rank is available/);
    await panel.getByLabel("Glencore listing").selectOption("GLEN.L");
    assert.equal(await session.inputValue(), "2026-12-14");
    assert.match(await panel.innerText(), /17:30 in London/);
    await session.selectOption("2026-12-10");
    assert.match(await panel.innerText(), /Actual less expected\s+\+0\.49 percentage points/);
    assert.match(await panel.innerText(), /UBS shares in the December 14 annex\s+2,165,531/);
    await panel.getByLabel("London return model").selectOption("2");
    assert.match(await panel.innerText(), /Actual less expected\s+-0\.04 percentage points/);
    const coverage = panel.getByRole("region", { name: "Short positions and minute bars" });
    assert.match(await coverage.innerText(), /Reported shares short\s+9,238,088/);
    assert.match(await coverage.innerText(), /0 of 22 earlier balances were higher/);
    await coverage.getByLabel("Short-interest settlement").selectOption("2026-11-30");
    assert.match(await coverage.innerText(), /\+5,983,094 shares/);
    assert.match(await coverage.innerText(), /FINRA publication date\s+Dec 9, 2026/);
    await coverage.getByRole("button", { name: "Minute-bar coverage" }).tap();
    assert.match(await coverage.innerText(), /10,119 shares/);
    assert.match(await coverage.innerText(), /FINRA session volume\s+No symbol row/);
    await coverage.getByLabel("U.S. instrument").selectOption("GLNCY");
    assert.match(await coverage.innerText(), /187,045 shares/);
    assert.match(await coverage.innerText(), /6\.09%/);
    await coverage.getByLabel("Bar interval").selectOption("5");
    assert.match(await coverage.innerText(), /88,515 shares/);
    await coverage.getByLabel("Minute-bar session").selectOption("2026-12-11");
    assert.match(await coverage.innerText(), /64,451 shares before and 109,312/);
    await coverage.getByText("Check the UK short-position register").tap();
    assert.match(await coverage.innerText(), /no current row for Glencore’s London ISIN JE00B4T3BW64/);
    await panel.getByText("Check the related Polymarket contract").tap();
    assert.match(await panel.innerText(), /reported no fills in the 24 hours on either side/);
    await panel.getByText("Read the issuer and broker trading disclosures").tap();
    await panel.getByText(/Purchased Dec 11, 2026 · published Dec 14, 2026/).waitFor();
    await panel.getByText("2,165,531 London shares across 1,728 trades").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace the disclosed broker purchases in the network" }).tap();
    await page.locator("[data-ce-focus-context]").filter({ hasText: "Executed London buyback purchases" }).waitFor();
    assert.match(await page.locator("[data-ce-focus-summary]").innerText(), /7\.44 million London shares/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Sherritt bridge uses the signed financing formula and traces the warrant counts on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-sherritt-bridge");
  try {
    const panel = page.getByRole("region", { name: "Who financed Sherritt’s bridge?" });
    assert.match(await panel.innerText(), /Gross cash at closing\s+C\$50\.00 million/);
    assert.match(await panel.innerText(), /Estimated arrangement and commitment fee notes\s+C\$2,235,475/);
    await panel.getByLabel("New note principal subscribed by other holders").selectOption("2");
    assert.match(await panel.innerText(), /Estimated arrangement and commitment fee notes\s+C\$2,175,535/);
    await panel.getByText("Model early redemption using qualifying funds").tap();
    assert.match(await panel.innerText(), /Premium paid to noteholders\s+C\$476,190/);
    await panel.getByRole("button", { name: "Warrants", exact: true }).tap();
    assert.match(await panel.innerText(), /All other backstoppers combined\s+27,191/);
    await panel.getByText("Read the jurisdiction totals in the Canadian filing").tap();
    assert.match(await panel.innerText(), /British Columbia\s+8 · C\$6,370,962/);
    await panel.getByRole("button", { name: "Filings and conditions" }).tap();
    const amendment = panel.getByRole("listitem").filter({ hasText: "Amended material change report" });
    assert.match(await amendment.innerText(), /recused himself and did not vote/);
    assert.match(await amendment.getByRole("link").getAttribute("href"), /ref=6b222460983b1d78c955cf12/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-23#ce-sherritt-bridge");
    await page.getByText("The closing and distribution filings are available together from December 28.").waitFor();
    await page.goto(base + path + "?case=cuba&view=documents");
    await page.getByRole("searchbox", { name: "Search document text" }).fill('"segregated account"');
    await page.getByRole("button", { name: "Sherritt purchase agreement and segregated account definition" }).tap();
    assert.match(await page.getByRole("link", { name: "Original PDF page 12", exact: true }).first().getAttribute("href"), /ref=6b21cb26121783494c012c82.*#page=12$/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Congo case finds Orion’s published project terms and linked evidence", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=drc&view=documents");
  try {
    await page.getByRole("searchbox", { name: "Search document text" }).fill('"permanent capital vehicle"');
    await page.getByRole("button", { name: "DFC public information summary for the Orion CMC platform" }).tap();
    const original = page.getByRole("link", { name: "Original PDF page 1", exact: true }).first();
    assert.match(await original.getAttribute("href"), /9100000404\.pdf#page=1$/);
    await page.getByRole("button", { name: "Browse linked evidence" }).tap();
    await page.locator("[data-ce-list]").getByText(/review of each mine project before approval/).first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get("case"), "drc");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The mobile reproduction section links the verified archive back to the published analyses", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true,
  }, "#ce-reproduce");
  try {
    const section = page.getByRole("region", { name: "Reproduce the published analyses" });
    const manifestLink = section.getByRole("link", { name: "Machine-readable manifest" });
    const manifest = await (await page.request.get(new URL(await manifestLink.getAttribute("href"), base).href)).json();
    const packageLink = section.getByRole("link", { name: "Download the Blood reproduction package" });
    assert.equal(await packageLink.getAttribute("href"), `/data/cuba-evidence/${manifest.archive}`);
    assert.notEqual(await packageLink.getAttribute("download"), null);
    await section.getByText("Analyses in the package", { exact: true }).tap();
    assert.equal(await section.getByRole("listitem").count(), manifest.analyses.length);
    await section.getByRole("link", { name: "Moa’s federal and lender nickel purchase rights", exact: true }).tap();
    await page.getByRole("region", { name: "Who could buy Moa’s nickel?" }).getByRole("slider").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Moa’s commercial rights trace separates title, voting shares and dated feed coverage", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    "?case=cuba&view=data&through=2027-01-01#ce-moa-offtake");
  try {
    const panel = page.getByRole("region", { name: "Who would control Moa’s metal?" });
    await panel.waitFor();
    const stake = panel.getByRole("status");
    assert.match(await stake.innerText(), /At the disclosed 35%/);
    await panel.getByRole("button", { name: "Use Gillon’s 55% proposal" }).tap();
    assert.match(await stake.innerText(), /Above the disclosed 35%.*27\.5% indirect/s);
    await panel.getByRole("slider", { name: "Assumed share of Sherritt’s outstanding votes" }).fill("34");
    assert.match(await stake.innerText(), /Below the disclosed 35%/);
    assert.match(await panel.innerText(), /98% Moa · 2% other/);
    await panel.getByText("Cobalt and cash owed to Sherritt", { exact: true }).tap();
    assert.match(await panel.innerText(), /Principal remained C\$277\.1 million/);
    await panel.getByLabel("Refinery feed year").selectOption("2024");
    assert.match(await panel.innerText(), /95% Moa · 5% other/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const viewer = panel.getByRole("link", { name: "International Cobalt Company" });
    assert.match(await viewer.getAttribute("href"), /entity=international-cobalt-company/);
    await viewer.tap();
    await page.locator(".ce-node.is-selected[data-entity='international-cobalt-company']").waitFor();
    await page.goto(base + path + "?case=cuba&view=data&through=2026-03-23#ce-moa-offtake");
    await panel.waitFor();
    assert.equal(await panel.locator('a[href$="moa-offtake-reproduction.zip"]').count(), 0);
    assert.equal(await panel.getByLabel("Refinery feed year").locator("option").count(), 1);
    assert.match(await panel.innerText(), /95% Moa · 5% other/);
    assert.equal(await panel.getByRole("button", { name: "Use Gillon’s 55% proposal" }).count(), 0);
    await panel.getByText("Cobalt and cash owed to Sherritt", { exact: true }).tap();
    assert.doesNotMatch(await panel.innerText(), /Through September 2026/);
    await page.goto(base + path + "?case=cuba&view=data&through=2025-03-24#ce-moa-offtake");
    await panel.waitFor();
    assert.match(await panel.innerText(), /falls outside the selected date/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Cobalt Swap separates cash interest, principal settlement, customer cash and valuations as of filing dates", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    "?case=cuba&view=data&through=2027-01-01#ce-moa-swap");
  try {
    const section = page.getByRole("region", { name: "Where did the Cobalt Swap payments go?" });
    await section.waitFor();
    const archive = section.locator('a[href$="moa-swap-reproduction.zip"]');
    assert.equal(await archive.count(), 1);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-11-12#ce-moa-swap");
    await section.waitFor();
    assert.equal(await archive.count(), 0);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-11-13#ce-moa-swap");
    await section.waitFor();
    assert.equal(await archive.count(), 1);
    assert.match(await section.innerText(), /C\$43\.9m cash · C\$47m cobalt · C\$277\.1m still owed/);
    assert.match(await section.innerText(), /−C\$30\.5m/);
    await section.getByLabel("Financial reporting period").selectOption("2025-12-31");
    assert.match(await section.innerText(), /Cash from cobalt customers\s+C\$6\.2m/);
    assert.match(await section.innerText(), /Cash against principal\s+C\$0m/);
    await section.getByLabel("Financial reporting period").selectOption("2023-12-31");
    assert.match(await section.innerText(), /C\$32m cash · C\$44m cobalt · C\$292m still owed/);
    assert.match(await section.innerText(), /C\$3\.4 million in cash interest/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const claim = section.getByRole("link", { name: "See the repayment claim and missing records" });
    await claim.tap();
    await page.getByRole("heading", { name: /How much of the Cobalt Swap debt was actually repaid/ }).waitFor();

    await page.goto(base + path + "?case=cuba&view=data&through=2023-07-25#ce-moa-swap");
    await section.waitFor();
    assert.match(await section.innerText(), /C\$368m in opening principal/);
    assert.doesNotMatch(await section.innerText(), /cash interest/);
    await page.goto(base + path + "?case=cuba&view=data&through=2023-07-26#ce-moa-swap");
    await section.waitFor();
    assert.match(await section.innerText(), /C\$3\.4 million in cash interest/);
    assert.equal(await section.getByLabel("Financial reporting period").count(), 0);
    await section.getByRole("link", { name: "Trace the payment in 3D" }).tap();
    await page.locator(".ce-node.is-selected[data-entity='sherritt-junior-pik-noteholders']").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Moa’s historical contract model links the allocation, original text and 3D graph", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-moa-financing");
  const panel = page.getByRole("region", { name: "Who could buy Moa’s nickel?" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    const slider = panel.getByRole("slider", { name: "Federal call as a share of projected nickel output" });
    assert.equal(await slider.getAttribute("aria-valuetext"), "30 percent, 15,000,000 lb");
    assert.match(await panel.locator("output").innerText(), /4,750,000 lb a year/);
    await slider.focus();
    await page.keyboard.press("Home");
    assert.equal(await slider.getAttribute("aria-valuetext"), "0 percent, 0 lb");
    assert.match(await panel.locator("output").innerText(), /7,125,000 lb a year/);
    assert.match(await panel.locator(".ce-nickel-allocation").innerText(), /25,000,000 lb/);
    assert.match(await panel.innerText(), /248,000,000.*88,000,000.*617,000.*88,349,000/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    await panel.getByRole("link", { name: "Follow the federal call in 3D" }).click();
    await page.locator("[data-ce-map-slot]:not([data-ce-map-pending]) .ce-map").waitFor();
    assert.match(await page.locator("[data-ce-focus]").innerText(), /General Services Administration.*Cuban American Nickel/s);
    await page.locator(".ce-inspector").getByRole("link", { name: "Model the federal and lender purchase rights" }).click();
    await panel.getByRole("link", { name: "Search Freeport’s letter" }).click();
    await page.getByRole("link", { name: "Original PDF page 23" }).first().waitFor();

    await page.goto(base + path + "?case=cuba&view=data&through=1959-01-03#ce-moa-financing");
    await panel.getByRole("slider").waitFor();
    assert.equal(await panel.getByRole("heading", { name: "The government’s purchase obligation" }).count(), 0);
    assert.equal(await panel.getByRole("heading", { name: "What the U.S. received" }).count(), 0);
    assert.equal(await panel.getByRole("heading", { name: "What the 2026 agreement discloses" }).count(), 0);
    await page.goto(base + path + "?case=cuba&view=data&through=1971-02-03#ce-moa-financing");
    await panel.getByText(/proposed certifying US\$88,349,000/).waitFor();
    await page.goto(base + path + "?case=cuba&view=data&through=1959-01-02#ce-moa-financing");
    await panel.getByText("The House published Freeport’s letter on January 3, 1959.").waitFor();
    assert.equal(await panel.getByRole("slider").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Senate disclosure screen separates report receipts, transaction windows and amendments", async () => {
  const settings = { viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true };
  const sectionUrl = "?case=cuba&view=data";
  const { context, page, errors } = await open(settings, sectionUrl + "#ce-senate-trades");
  const section = page.getByRole("region", { name: "Senate trade disclosures around the Cuba strike" });
  try {
    await waitForPanelHeading(page, section.getByRole("heading", { level: 3 }));
    assert.match(await section.innerText(), /159 reports from 32 filers.*1,942 electronic transaction rows.*52 paper pages/s);
    assert.match(await section.innerText(), /through Dec 7, 2026/);
    assert.deepEqual(await section.locator(".ce-senate-windows dd").allTextContents(), ["3", "0", "0", "0", "1", "0"]);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await section.getByLabel("Issuer", { exact: true }).selectOption("cvx");
    await section.getByLabel("Filer", { exact: true }).fill("Boozman");
    assert.match(await section.getByRole("status").innerText(), /2 matching filed rows/);
    assert.match(await section.locator(".ce-venue-clock").innerText(), /Amendment 1/);
    await page.goto(base + path + sectionUrl + "&through=2026-07-20#ce-senate-trades");
    await section.getByLabel("Issuer", { exact: true }).selectOption("fcx");
    assert.match(await section.getByRole("status").innerText(), /0 matching filed rows/);
    await page.goto(base + path + sectionUrl + "&through=2026-07-21#ce-senate-trades");
    await section.getByLabel("Issuer", { exact: true }).selectOption("fcx");
    assert.match(await section.getByRole("status").innerText(), /1 matching filed row/);
    assert.match(await section.getByRole("link", { name: "Alan Armstrong" }).getAttribute("href"), /fda235b3-bad7-4637-8fa1-053f354d929c/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The certified claims register opens directly to a match without loading every passage", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?view=documents");
  try {
    const search = page.getByRole("searchbox", { name: "Search document text" });
    await search.fill('"Moa Bay Mining"');
    await page.getByRole("button", { name: "Certified Cuban claims register (FCSC)" }).tap();
    const hit = page.locator("[data-ce-passage]:focus");
    assert.match(await hit.locator("mark").innerText(), /Moa Bay Mining/i);
    assert.match(await hit.innerText(), /CU-2619 6049 MOA Bay Mining Company .*88,349,000\.00/);
    const highlight = await hit.locator("mark").boundingBox();
    assert.ok(highlight.y > 90 && highlight.y + highlight.height < 844);
    const original = hit.getByRole("link", { name: "Original PDF page 41" });
    assert.match(await original.getAttribute("href"), /ccp-listofclaims\.pdf#page=41$/);
    assert.match(await page.getByRole("link", { name: "Compare the searchable workbook with final decisions" }).getAttribute("href"), /#ce-fcsc-register$/);
    const initial = Number(new URL(page.url()).searchParams.get("passage"));
    assert.ok(initial > 16);
    assert.equal(await page.locator("[data-ce-passage]").count(), 16);
    await page.reload();
    await hit.locator("mark").waitFor();
    await page.getByRole("button", { name: "Next passages" }).tap();
    const next = Number(new URL(page.url()).searchParams.get("passage"));
    assert.ok(next > initial && next % 16 === 0);
    assert.equal(await hit.getAttribute("data-ce-passage"), String(next));
    await page.getByRole("button", { name: "Previous passages" }).tap();
    assert.equal(Number(await hit.getAttribute("data-ce-passage")), next - 16);
    await search.fill('"Starwood Hotels"');
    await search.press("Enter");
    await hit.getByRole("link", { name: "Original PDF page 109" }).waitFor();
    assert.match(await hit.locator("mark").innerText(), /Starwood Hotels/i);
    await page.getByRole("button", { name: "Browse linked evidence" }).tap();
    await page.locator("[data-ce-list]").getByText(/8,821|88,349/).first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get("document"), "fcscindex");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The source catalog distinguishes linked citations from dated document text", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=all&view=sources");
  try {
    const register = page.locator("[data-ce-list]");
    const query = page.getByRole("searchbox", { name: "Search source citations" });
    await query.fill("michael schwab merger footnotes");
    const row = register.locator("li").filter({ hasText: "Michael Schwab's Form 4 tables and merger footnotes" });
    await row.getByText("Publisher link", { exact: true }).waitFor();
    assert.match(await row.getByRole("link").getAttribute("href"), /sec\.gov.*040467/);
    assert.equal(await row.getByRole("button", { name: "Read indexed text" }).count(), 0);
    await row.getByRole("button", { name: "1 linked observation" }).tap();
    assert.equal(new URL(page.url()).searchParams.get("document"), "cuba-djt-schwab-form4");
    assert.match(await register.innerText(), /11,276,143/);
    await page.getByRole("button", { name: "Sources", exact: true }).tap();
    await query.fill('"cuba general license 1"');
    await page.getByLabel("Known by date").fill("2026-05-06");
    await register.getByText("No sources match these filters.").waitFor();
    await page.getByLabel("Known by date").fill("2026-05-07");
    const license = register.locator("li").filter({ hasText: "Cuba General License 1, May 7, 2026" });
    await license.getByRole("button", { name: "Read indexed text" }).tap();
    assert.match(await register.locator(".ce-document-reader").innerText(), /31 CFR Chapter V/);
    const reader = register.locator(".ce-document-reader");
    assert.equal(await reader.getByRole("link", { name: "Open original document" }).getAttribute("href"),
      "https://ofac.treasury.gov/system/files/2026-05/cuba_gl1.pdf");
    assert.equal(await reader.getByRole("link", { name: "Archived PDF page 1" }).getAttribute("href"),
      "/data/cuba-evidence/documents/cuba-ofac-gl1.pdf#page=1");
    assert.equal(new URL(page.url()).searchParams.get("view"), "documents");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("A source link narrows the register to that document and retains the date cutoff", async () => {
  const { context, page, errors } = await open();
  try {
    await page.locator(".ce-inspector").getByRole("button", { name: "Browse this document" }).click();
    const filter = page.locator("[data-ce-document]");
    const register = page.locator("[data-ce-list]");
    assert.match(await filter.innerText(), /Management information circular/);
    assert.equal(new URL(page.url()).searchParams.get("document"), "circular");
    assert.deepEqual(await register.locator("li button").evaluateAll(
      (buttons) => buttons.map(({ dataset }) => dataset.id)), ["board-right", "kyma-ahg-board", "rival"]);
    assert.match(await register.locator("li button").first().innerText(), /Printed pp\. 12/);
    await page.reload();
    await filter.getByRole("button", { name: "Clear document" }).waitFor();
    assert.equal(await register.locator("li").count(), 3);
    await page.getByLabel("Known by date").fill("2026-12-06");
    assert.match(await filter.innerText(), /unavailable on the selected date/);
    assert.equal(await register.locator("li").count(), 0);
    await filter.getByRole("button", { name: "Clear document" }).click();
    assert.equal(new URL(page.url()).searchParams.has("document"), false);
    assert.equal(await page.getByLabel("Known by date").inputValue(), "2026-12-06");
    assert.ok(await register.locator("li").count());
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Historical cutoffs omit later publications and exports contain the filtered rows", async () => {
  const { context, page } = await open({ acceptDownloads: true },
    "?case=south-korea&q=separate%20rate&through=2026-05-26");
  try {
    const list = page.locator("[data-ce-list]");
    const report = await list.innerText();
    assert.match(report, /27\.19/);
    assert.doesNotMatch(report, /28\.01|105\.80/);
    const awaited = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download matching evidence" }).click();
    assert.equal((await awaited).suggestedFilename(), "cuba-evidence-2026-05-26.csv");
    await page.getByRole("button", { name: "Data", exact: true }).click();
    await page.getByRole("heading", { name: "Korea Aluminium’s published antidumping rates" }).waitFor();
    assert.match(await list.innerText(), /27\.19/);
    assert.doesNotMatch(await list.innerText(), /28\.01|105\.80/);
  } finally {
    await context.close();
  }
});

test("Mariel compares the published cargo sample and preserves conflicting Seaboard closes", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-mariel-freight");
  try {
    const section = page.getByRole("region", { name: "Mariel freight, terminal ownership and Seaboard shares" });
    await section.getByRole("heading", { name: "92,083.91 in 2025 and 247,499.16 in 2026" }).waitFor();
    assert.match(await section.innerText(), /2025: 910 of 938, 2026: 0 of 1,701/);
    assert.match(await section.innerText(), /1,307.3 million/);
    await section.getByRole("combobox", { name: "Cargo measure" }).selectOption("teu_ten_thousandths");
    await section.getByRole("heading", { name: "8,237.73 in 2025 and 22,562.24 in 2026" }).waitFor();
    await section.getByRole("combobox", { name: "Reporting months" }).selectOption("2");
    assert.match(await section.innerText(), /5,418\.93/);
    await section.getByRole("button", { name: "Seaboard shares" }).tap();
    assert.match(await section.innerText(), /\$3,566\.90 \(-1\.49% from Dec 24\)/);
    assert.match(await section.innerText(), /Disputed close: \$3,559\.81 and \$3,551\.58/);
    assert.match(await section.innerText(), /6 of 40 prior full sessions/);
    assert.match(await section.innerText(), /raised the program limit to \$200 million on December 15/);
    await section.getByRole("button", { name: "Terminal transfer" }).tap();
    const edge = await section.getByRole("link", { name: "Follow the terminal transfer in 3D" }).getAttribute("href");
    await page.goto(base + path + edge);
    await page.locator("[data-ce-focus]").filter({ hasText: /Terminal de Contenedores Mariel → Coral Marítima/ }).waitFor();
    await page.goto(base + path + "?case=cuba&view=data&through=2026-07-01#ce-mariel-freight");
    await section.getByRole("link", { name: "Terminal notified clients of an asset sale" }).waitFor();
    assert.doesNotMatch(await section.innerText(), /Reported operational handover|Both terminal companies listed/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("House filings distinguish SpaceX page matches from reviewed transactions", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-house-trades");
  try {
    const house = page.getByRole("region", { name: "House trade disclosures" });
    await house.getByText("14 matching reports", { exact: true }).waitFor();
    await house.getByRole("searchbox", { name: "Filer or district" }).fill("McClain");
    await house.getByText("2 matching reports", { exact: true }).waitFor();
    assert.match(await house.innerText(), /\$100,001–\$250,000 · Spouse · Private stock/);
    assert.match(await house.getByRole("link", { name: "Lisa McClain · Purchase" }).getAttribute("href"), /20032129\.pdf#page=10$/);
    await chooseCubaAnalysis(page, "ce-spacex-strike");
    const market = page.getByRole("region", { name: "SpaceX shares around the Cuba strike" });
    assert.match(await market.innerText(), /38 of 40 comparisons/);
    assert.match(await market.innerText(), /Yahoo Finance reports a \$151\.00 December 30 close/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Executive trade disclosures separate equities, debt and public availability", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-executive-trades");
  try {
    const panel = page.getByRole("region", { name: "Executive trade disclosures" });
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    await panel.getByText("4 matching reports. 7 reviewed transaction rows.", { exact: true }).waitFor();
    assert.match(await panel.innerText(), /\$1,000,001–\$5,000,000/);
    assert.match(await panel.innerText(), /335,670,484 shares/);
    await panel.getByRole("combobox", { name: "Issuer" }).selectOption("cvx");
    await panel.getByRole("combobox", { name: "Filer" }).selectOption("mullin");
    await panel.getByRole("link", { name: "Mullin, Markwayne · Shares sale" }).waitFor();
    assert.match(await panel.innerText(), /\$100,001–\$250,000/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-09-18#ce-executive-trades");
    await panel.getByText("1 matching report. 1 reviewed transaction row.", { exact: true }).waitFor();
    assert.doesNotMatch(await panel.innerText(), /\$1,000,001–\$5,000,000|9\.2 million/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The ICE disclosures link the reported sale to the historical graph and respect publication dates", async () => {
  const route = "?case=cuba&view=data#ce-ice-disclosures";
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, route);
  try {
    const panel = page.getByRole("region", { name: "Executive trade disclosures" });
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    await panel.getByText("7 matching reports. 17 reviewed transaction rows.", { exact: true }).waitFor();
    assert.equal(await panel.getByRole("combobox", { name: "Issuer" }).inputValue(), "ice");
    await panel.getByRole("combobox", { name: "Filer" }).selectOption("mullin");
    const sale = panel.getByRole("link", { name: "Mullin, Markwayne · Shares sale" });
    assert.match(await sale.getAttribute("href"), /038F222E.*#page=4$/);
    await panel.getByText("Follow the ownership and divestiture records", { exact: true }).click();
    await panel.getByRole("link", { name: "Mullin’s Senate purchase report" }).waitFor();
    await panel.getByRole("link", { name: "View in 3D" }).click();
    const status = page.locator("[data-ce-focus-status]");
    await status.waitFor({ state: "visible" });
    assert.equal(await status.innerText(), "Historical");
    assert.match(await page.locator("[data-ce-focus]").innerText(), /Markwayne Mullin → Intercontinental Exchange/);

    await page.goto(base + path + "?case=cuba&view=data&through=2026-07-24#ce-ice-disclosures");
    await panel.getByText("Follow the ownership and divestiture records", { exact: true }).click();
    await panel.getByRole("link", { name: "Ethics compliance certification" }).waitFor();
    assert.equal(await panel.getByRole("link", { name: "Mullin’s reported June sale" }).count(), 0);
    assert.equal(await panel.getByRole("link", { name: "Trump’s reported September purchase" }).count(), 0);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-06-30#ce-ice-disclosures");
    await panel.getByText("Follow the ownership and divestiture records", { exact: true }).click();
    await panel.getByRole("link", { name: "2025 annual disclosure" }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Chevron timeline filters transaction disclosures by filing date", async () => {
  const { context, page, errors } = await open({}, "?case=venezuela&view=data#ce-chevron-timing");
  try {
    const timing = page.getByRole("region", { name: "Chevron’s Venezuela agreement and the disclosed purchase" });
    await timing.getByRole("link", { name: "Salazar reports buying Chevron common stock" }).waitFor();
    assert.match(await timing.innerText(), /\$1,001–\$15,000/);
    await timing.getByRole("combobox", { name: "Price and volume window" }).selectOption("license");
    assert.match(await timing.innerText(), /[-−]0\.22%/);
    await page.goto(base + path + "?case=venezuela&view=data&through=2026-09-02#ce-chevron-timing");
    await timing.getByRole("link", { name: "Venezuela energy agreements signed" }).waitFor();
    assert.equal(await timing.getByRole("link", { name: "Salazar reports buying Chevron common stock" }).count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Carrier disclosures preserve signed adjustments, recipient committees and reported lobbying issues", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-carrier-political");
  try {
    const panel = page.getByRole("region", { name: "Crowley and Seaboard political filings" });
    await panel.getByText("The unreconciled amount is $1,000.", { exact: false }).waitFor();
    await waitForPanelHeading(page, page.locator("#ce-carrier-political"));
    await panel.getByRole("combobox", { name: "Carrier", exact: true }).selectOption({ label: "Seaboard Corporation" });
    assert.match(await panel.innerText(), /\$180,000/);
    assert.match(await panel.innerText(), /-\$35,000/);
    assert.match(await panel.innerText(), /\$145,000/);
    await panel.getByText("Browse 21 recipient committees", { exact: true }).tap();
    const salazar = panel.getByText("SALAZAR FOR CONGRESS · $5,000 net", { exact: true });
    await salazar.tap();
    const entries = salazar.locator("..");
    assert.match(await entries.innerText(), /Voided 10\/27\/2026 Distribution/);
    assert.match(await entries.getByRole("link", { name: "FEC filing 2039558" }).getAttribute("href"), /2039558\.fec$/);
    await panel.getByRole("combobox", { name: "Filing type" }).selectOption("lobbying");
    assert.match(await panel.innerText(), /\$140,000/);
    assert.doesNotMatch(await panel.innerText(), /In-house reported expenses/);
    await panel.getByText("2026 Q3 · KING & SPALDING LLP · $20,000", { exact: true }).tap();
    assert.match(await panel.innerText(), /Federal Maritime Commission/);
    await panel.getByRole("link", { name: "Follow the political filings in 3D" }).tap();
    await page.locator("[data-ce-focus]").filter({ hasText: /Seaboard Corporation PAC/ }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("CEIBA separates the property stakes, planned bond payments and the suspended market mark", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-ceiba-capital");
  try {
    const section = page.getByRole("region", { name: "CEIBA shares, property and bond payments" });
    const purchase = section.getByRole("heading", { name: "£10,463,039.70 before expenses" });
    await purchase.waitFor();
    assert.match(await section.innerText(), /GRUMASA S\.A\. disclosed 16\.67%/);
    assert.match(await section.innerText(), /24,780,884 votes/);
    assert.match(await section.innerText(), /5\.42%/);
    assert.equal(await section.getByRole("link", { name: "GRUMASA voting-rights filing" }).getAttribute("href"),
      "https://www.lse.co.uk/rns/holdings-in-company-1zthiwvsggaot26.html");
    const graphLink = await section.getByRole("link", { name: "Follow the stake in 3D" }).getAttribute("href");
    await section.getByRole("combobox", { name: "Property" }).selectOption("trade");
    assert.match(await section.innerText(), /49% to 100% of Inmobiliaria Monte Barreto/);
    await section.getByRole("button", { name: "Bond payments" }).tap();
    assert.match(await section.innerText(), /€5,500,000 of bond principal and interest/);
    assert.match(await section.innerText(), /US\$682,125/);
    assert.match(await section.innerText(), /US\$625,987/);
    assert.match(await section.innerText(), /second principal and fee settlements unverified/);
    await section.getByRole("button", { name: "Trading and control" }).tap();
    assert.match(await section.innerText(), /£7,984,951\.35/);
    assert.match(await section.innerText(), /Bond listing cancelled/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.goto(base + path + graphLink);
    const focus = page.locator("[data-ce-focus]");
    await focus.waitFor();
    assert.match(await focus.innerText(), /GRUMASA S\.A\. → CEIBA Investments/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-05-18#ce-ceiba-capital");
    await purchase.waitFor();
    assert.doesNotMatch(await section.innerText(), /GRUMASA/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-07-23#ce-ceiba-capital");
    await section.getByRole("button", { name: "Trading and control" }).tap();
    assert.match(await section.innerText(), /State cited/);
    assert.doesNotMatch(await section.innerText(), /April 22|carried price|Bond listing cancelled/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Dominari filing audit keeps reported shares, quoted marks and dividend scenarios distinct", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-dominari-capital");
  try {
    const region = page.getByRole("region", { name: "Dominari shares, warrants and cash" });
    await region.getByRole("heading", { name: "1,398,414 common shares reported in September" }).waitFor();
    await waitForPanelHeading(page, region.getByRole("heading", { level: 3 }));
    await region.getByText(/the two September share counts would be worth \$2,116,359\.75/).waitFor();
    await region.getByRole("combobox", { name: "Reported holder" }).selectOption({ label: "Eric Trump" });
    assert.match(await region.getByRole("link", { name: "Series B exercise filing" }).getAttribute("href"), /063163/);
    await region.getByRole("combobox", { name: "Nasdaq close" }).selectOption({ label: "Dec 29, 2026" });
    await region.getByText(/the two September share counts would be worth \$2,150,760\.73/).waitFor();
    await region.getByRole("button", { name: "Dividends" }).tap();
    await region.getByRole("heading", { name: "$2,478,337.20 across four distributions under this assumption" }).waitFor();
    await region.getByRole("combobox", { name: "Dividend scenario for both holders" }).selectOption("warrants");
    await region.getByRole("heading", { name: "$3,587,211.59 across four distributions under this assumption" }).waitFor();
    await region.getByRole("button", { name: "Buybacks" }).tap();
    await region.getByText(/23,155 remaining shares/).waitFor();
    await region.getByText(/23,882,677 common shares outstanding.*11\.71%/).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-dominari-capital");
    await region.getByText(/matched filing review was compiled Dec 31/).waitFor();
    assert.equal(await region.getByRole("combobox").count(), 0);
  } finally {
    await context.close();
  }
});

test("The earlier Polymarket screen compares full days and a partial impact window", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-polymarket-wave");
  try {
    const region = page.getByRole("region", { name: "Polymarket buying in the days before impact" });
    await region.getByRole("heading", { name: "nuttyosprey0105" }).waitFor();
    assert.match(await region.getByRole("link", { name: "The Atlantic, Dec 11" }).getAttribute("href"), /20261222234610/);
    assert.match(await region.getByRole("link", { name: "CNN, Dec 17" }).getAttribute("href"), /2026\/12\/17/);
    await waitForPanelHeading(page, region.getByRole("heading", { level: 3 }));
    await region.getByText("46,670.50 USDC net cash across this contract through Dec 30 UTC").waitFor();
    const saturday = region.getByRole("button", { name: "Dec 26 67,286.03 USDC" });
    await saturday.tap();
    assert.equal(await saturday.getAttribute("aria-pressed"), "true");
    await region.getByText("0 of 213 prior complete days had at least this much Yes buying.").waitFor();
    await region.getByRole("button", { name: "Dec 28 before impact 4,801.77 USDC" }).tap();
    await region.getByText("This window ends at the reported 1:57 a.m. Eastern impact minute.").waitFor();
    await region.getByRole("heading", { name: "wobblypuma6966" }).waitFor();
    await region.getByText("8,824.00 USDC net cash across this contract through Dec 30 UTC").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-polymarket-wave");
    await region.getByText(/six-window account review was compiled/).waitFor();
    assert.equal(await region.getByRole("group", { name: "Days and Yes taker buying in USDC" }).count(), 0);
  } finally {
    await context.close();
  }
});

test("Cuba claims workbook keeps listed amounts and final decisions visible together", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-fcsc-register");
  try {
    const region = page.getByRole("region", { name: "Cuba claims and final decisions" });
    await region.waitFor();
    await waitForPanelHeading(page, region.getByRole("heading", { level: 3 }));
    assert.deepEqual(await region.locator(".ce-audit-figures dd").allTextContents(),
      ["10,177", "$1,904,842,129.12", "$1,902,202,284.95"]);
    const search = region.getByRole("searchbox", { name: "Search the claims workbook" });
    const submit = region.getByRole("button", { name: "Find claims" });
    await search.fill("CU-2628");
    await submit.tap();
    await region.getByText("Workbook amount $4,973,028.81").waitFor();
    await region.getByText("Final decision amount $4,863,731.04").waitFor();
    assert.equal(await region.locator(".ce-claim-results li").count(), 1);
    assert.match(await region.getByRole("link", { name: "Signed final decision" }).getAttribute("href"), /2628\.pdf#page=2$/);
    await search.fill("CU-2-001");
    await submit.tap();
    await region.getByText("Workbook amount $50,703,926.95").waitFor();
    assert.equal(await region.locator(".ce-claim-results li").count(), 1);
    await region.getByText("Final decision amount $51,128,926.95").waitFor();
    await search.fill("CU-2627");
    await region.getByRole("combobox", { name: "Workbook row type" }).selectOption("unlisted");
    await submit.tap();
    await region.getByText("Amount unlisted in workbook").waitFor();
    await search.clear();
    await region.getByRole("combobox", { name: "Workbook row type" }).selectOption("amount");
    await submit.tap();
    await region.getByText("Showing 12 of 7,047 matching workbook rows.").waitFor();
    await region.getByRole("button", { name: "Show more rows" }).tap();
    await region.getByText("Showing 24 of 7,047 matching workbook rows.").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-fcsc-register");
    await region.getByText(/workbook comparison was compiled Dec 31/).waitFor();
    assert.equal(await region.getByRole("searchbox").count(), 0);
  } finally {
    await context.close();
  }
});

test("Kyma share dispositions keep equity proceeds, principal and retained-share marks distinct", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-kyma-exposure");
  try {
    const region = page.getByRole("region", { name: "Kyma’s Sherritt sales before the strike" });
    await waitForPanelHeading(page, region.getByRole("heading", { level: 3 }));
    assert.deepEqual(await region.locator(".ce-audit-figures dd").allTextContents(),
      ["94,562,842", "11,465,831", "83,097,011", "C$2,465,153.67"]);
    await region.getByText(/Dec 22 · Private disposition · 1,910,972 shares/).tap();
    await region.getByText(/remaining reported balance was 92,651,870/).waitFor();
    await region.getByText(/about 39 times the 245,005 shares/).waitFor();
    await region.getByText(/C\$12,464,551\.65/).waitFor();
    await region.getByRole("combobox", { name: "Toronto closing date" }).selectOption("2026-12-30");
    await region.getByText(/83,025,011 shares.*C\$9,547,876\.27/).waitFor();
    await region.getByRole("combobox", { name: "Toronto closing date" }).selectOption("2026-12-31");
    await region.getByText(/C\$26,568,003\.52.*C\$9,963,001\.32/).waitFor();
    await region.getByText("Separate note transactions", { exact: true }).tap();
    await region.getByText(/C\$87,332,753 of those notes/).waitFor();
    await region.getByText(/sold 72,000 shares.*C\$26,654\.40/).waitFor();
    await region.getByText(/C\$6,955,000 in 1.5-lien note principal, leaving C\$80,377,753/).waitFor();
    await region.getByText("How the note price affects the cash estimate", { exact: true }).tap();
    await region.getByText(/C\$1,855,594\.00 before interest and costs/).waitFor();
    await region.getByText(/C\$185,559,400\.00/).waitFor();
    await region.getByText(/lists? Sherritt under her spouse’s investments/).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-31#ce-kyma-exposure");
    await region.getByText("What Kyma disclosed after the strike", { exact: true }).waitFor();
    assert.equal(await region.getByRole("link", { name: "Third-party value calculation" }).count(), 0);
    assert.equal(await region.getByRole("link", { name: "Download the updated Blood audit" }).count(), 0);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-kyma-exposure");
    await region.getByText(/reconciliation was compiled Dec 31/).waitFor();
    assert.equal(await region.getByRole("combobox").count(), 0);
    assert.equal(await region.getByText("What Kyma disclosed after the strike", { exact: true }).count(), 0);
  } finally {
    await context.close();
  }
});

test("Washburne receipts distinguish original giving, in-kind offsets and party accounts", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-washburne-fec");
  try {
    const region = page.getByRole("region", { name: "Ray Washburne’s campaign-finance receipts" });
    await waitForPanelHeading(page, region.getByRole("heading", { level: 3 }));
    assert.deepEqual(await region.locator(".ce-audit-figures dd").allTextContents(),
      ["$493,000", "$481,078.56", "$11,921.44", "$125,000"]);
    const switcher = region.getByRole("combobox", { name: "Filing entries" });
    await switcher.selectOption("traces");
    await region.getByText(/2024-09-24 · Trump 47 Committee ·/).tap();
    await region.getByText(/Schedule B offset for the in-kind services/).waitFor();
    await switcher.selectOption("party");
    await region.getByText(/2026-03-16 · Republican National Committee · \$80,700/).tap();
    assert.match(await region.getByRole("link", { name: "FEC filing 1970222 CSV" }).getAttribute("href"), /1970222\.csv$/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-04-19#ce-washburne-fec");
    await region.getByText("$493,000", { exact: true }).waitFor();
    assert.equal(await region.getByRole("option", { name: "Separate RNC accounts" }).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The venue audit distinguishes time zones, sparse closes and absent FINRA rows", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-venue-timing");
  try {
    const region = page.getByRole("region", { name: "Trading before the home exchanges reopened" });
    await waitForPanelHeading(page, region.getByRole("heading", { level: 3 }));
    assert.equal(await region.locator(".ce-venue-clock li", { hasText: "Tradegate scheduled open" }).locator("time").getAttribute("datetime"), "2026-12-28T06:30:00.000Z");
    assert.match(await region.locator(".ce-venue-clock").innerText(), /28 Dec · 23:08/);
    await region.getByRole("combobox", { name: "Show times in" }).selectOption("Australia/Sydney");
    assert.match(await region.locator(".ce-venue-clock").innerText(), /29 Dec · 10:08/);
    assert.match(await region.locator(".ce-venue-clock").innerText(), /09:59:45–10:00:00/);
    const readout = region.locator(".ce-venue-detail");
    assert.match(await readout.innerText(), /758,681 regular-hours shares, including 596,265/);
    assert.match(await readout.innerText(), /Of 18 earlier December files, 9 included SHERF/);
    const quotes = region.getByRole("combobox", { name: "U.S. OTC listing" });
    await quotes.selectOption("MEOAF");
    assert.match(await readout.innerText(), /\+180\.0% from open to close/);
    assert.match(await readout.innerText(), /1,005,000 regular-hours shares, including 1,005,000/);
    await quotes.selectOption("ANTMF");
    assert.match(await readout.innerText(), /Only 100 shares traded/);
    assert.match(await readout.innerText(), /\+72\.1%/);
    assert.match(await readout.innerText(), /no row for ANTMF/);
    await region.getByText(/AAUOD · about 2,770,000/).tap();
    await region.getByText(/6,950,000 options traded/).waitFor();
    await region.getByText(/MAYOA · about 1,850,000/).tap();
    await region.getByText(/EODData reported 0 options traded on December 30/).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-venue-timing");
    await region.getByText("The venue comparison was compiled Dec 31.").waitFor();
    assert.equal(await region.getByRole("combobox").count(), 0);
    await page.goto(base + path);
    await page.getByRole("button", { name: "Strike trades", exact: true }).tap();
    await page.getByRole("link", { name: "Compare U.S. and Australian trading" }).tap();
    await region.getByRole("combobox", { name: "U.S. OTC listing" }).waitFor();
    assert.equal(new URL(page.url()).hash, "#ce-venue-timing");
  } finally {
    await context.close();
  }
});

test("The mobile chart separates reports from forecasts and the page fits its viewport", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  try {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.getByRole("button", { name: "Data", exact: true }).tap();
    await page.getByRole("heading", { name: "Cuba’s evening electricity shortfall" }).waitFor();
    await page.locator(".ce-chart-hit[aria-label='Dec 28']").tap();
    assert.match(await page.locator(".ce-chart-detail").innerText(), /reported|forecast/);
    await page.getByText("View the daily figures").tap();
    assert.ok(await page.locator(".ce-chart-table tbody tr").count() > 25);
    await chooseCubaAnalysis(page, "ce-all-analyses");
    const benchmark = page.getByRole("region", { name: "Sherritt and the Toronto benchmarks" });
    await benchmark.getByText("+75.00%", { exact: true }).waitFor();
    assert.match(await benchmark.locator(".ce-market-readout").innerText(), /74\.96 percentage points/);
    await benchmark.getByText("Market model and sources").tap();
    assert.match(await benchmark.locator(".ce-market-fits").innerText(), /60 sessions · XBM and XIC · forecast \+0\.04%/);
    await benchmark.getByRole("button", { name: "Through Dec 30" }).tap();
    await benchmark.getByText("+57.50%", { exact: true }).waitFor();
    assert.match(await benchmark.locator(".ce-market-readout").innerText(), /57\.86 percentage points/);
    assert.equal(await benchmark.getByRole("button", { name: "Through Dec 30" }).getAttribute("aria-pressed"), "true");
    const trading = page.getByRole("region", { name: "Trading around the Cuba strike" });
    await trading.getByText("4,801.77 USDC in Yes buys", { exact: true }).waitFor();
    assert.match(await trading.locator(".ce-venue-readout").innerText(), /^2 of 357 prior nights/);
    await trading.getByLabel("Contract").selectOption("KXTRADEDEALCUBA-27-B270101");
    await trading.getByText("44.28 USD in Yes buys", { exact: true }).waitFor();
    assert.match(await trading.locator(".ce-venue-readout").innerText(), /^1 of 14 prior nights/);
    const equities = page.getByRole("region", { name: "U.S. shares around the strike" });
    await equities.getByText("Trump Media · -17.15% through Dec 31", { exact: true }).tap();
    assert.match(await equities.innerText(), /3\.85 times its median/);
    await page.getByLabel("Known by date").fill("2026-12-29");
    await benchmark.getByText("The audited price panel had yet to be captured by this date.").waitFor();
    await trading.getByText("The trading audit had yet to be captured by this date.").waitFor();
    await equities.getByText("The U.S. share comparison had yet to be captured by this date.").waitFor();
    assert.equal(await benchmark.locator(".ce-market-bars").count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Moa ownership scenarios expose the warrant cap and preserve the disclosure cutoff", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  try {
    await page.getByRole("button", { name: "Data", exact: true }).tap();
    await chooseCubaAnalysis(page, "ce-moa-capital-title");
    const capital = page.getByRole("region", { name: "Sherritt ownership under a control investment" });
    await capital.getByText("The modeled creditor warrants are below the cap.").waitFor();
    await capital.getByText("Shares and warrants disclosed at closing").tap();
    await capital.getByText(/703,967,424 common shares/).waitFor();
    await capital.getByText(/8,571,429 shares.*15,716,414 shares/).waitFor();
    const choices = capital.getByRole("combobox", { name: "Other new shares that qualify for a warrant top-up" });
    assert.ok((await choices.boundingBox()).height >= 44);
    await choices.selectOption({ label: "7,100,081 shares (cap first binds)" });
    await capital.getByText("205,000,000 shares · 10%", { exact: true }).waitFor();
    await choices.selectOption({ label: "100,000,000 shares" });
    await capital.getByText("205,000,000 shares · 9.09%", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.getByLabel("Known by date").fill("2026-12-20");
    await capital.getByText("The closing terms and ownership figures had yet to be published by this date.").waitFor();
    assert.equal(await choices.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The equity charts compare the same horizon and expose the earlier forecasts", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  try {
    await page.getByRole("button", { name: "Data", exact: true }).tap();
    await chooseCubaAnalysis(page, "ce-toronto-benchmark");
    const toronto = page.locator(".ce-market-benchmark");
    const rank = toronto.locator(".ce-rolling-gap");
    await rank.getByText(/0 of 50 earlier one-session windows/).waitFor();
    const second = toronto.getByRole("button", { name: "Through Dec 30" });
    await second.tap();
    await rank.getByText(/0 of 49 earlier 2-session windows/).waitFor();
    await rank.getByText("Check an earlier window").tap();
    const dates = rank.getByRole("combobox", { name: "Earlier trading window" });
    const readout = rank.locator("[aria-live]");
    const initial = await readout.innerText();
    await dates.selectOption("3");
    assert.notEqual(await readout.innerText(), initial);
    await toronto.getByRole("button", { name: "Through Dec 31" }).tap();
    await rank.getByText(/0 of 48 earlier 3-session windows/).waitFor();
    await toronto.getByText("+60.00%", { exact: true }).waitFor();
    assert.match(await toronto.locator(".ce-market-readout").innerText(), /59\.53 percentage points/);
    await chooseCubaAnalysis(page, "ce-us-equities-title");
    await page.locator(".ce-securities-list summary").filter({ hasText: "American Bitcoin" }).tap();
    const abtc = page.locator(".ce-securities-list li").filter({ has: page.getByText("Bitcoin fund closing prices") });
    await abtc.getByText(/8 of 51 earlier windows were at least as far/).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Australian reopening comparisons preserve dated quotes and sample restrictions", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-asx-reopening");
  try {
    const panel = page.getByRole("region", { name: "Australian shares after the Cuba strike" });
    const filter = panel.getByRole("combobox", { name: "Earlier trading windows" });
    await filter.waitFor();
    await waitForPanelHeading(page, panel.getByRole("heading"));
    assert.match(await panel.getByRole("status").innerText(), /13 of 125/);
    await filter.selectOption("same");
    assert.match(await panel.getByRole("status").innerText(), /7 of 36/);
    await filter.selectOption("recent");
    assert.match(await panel.getByRole("status").innerText(), /6 of 52/);
    await panel.getByRole("combobox", { name: "Listing" }).selectOption("MAY");
    assert.match(await panel.getByRole("status").innerText(), /0 of 111/);
    assert.match(await panel.innerText(), /115,140,285 shares/);
    assert.match(await panel.innerText(), /Dec 31 · \+166\.67% · 1,721,103 shares/);
    await filter.selectOption("range");
    assert.match(await panel.getByRole("status").innerText(), /0 of 93/);
    await panel.locator("summary").click();
    const windows = panel.getByRole("combobox", { name: "Earlier window" });
    assert.equal(await windows.locator("option").count(), 93);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.getByLabel("Known by date").fill("2026-12-30");
    await panel.getByText(/historical comparison had yet to be compiled/).waitFor();
    assert.equal(await panel.getByRole("combobox").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Melbana separates Block 9 approvals, rounded cash receipts and dated market exposure", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-melbana-block9");
  try {
    const panel = page.getByRole("region", { name: "Melbana’s Block 9 rights and cash" });
    const holder = panel.getByRole("combobox", { name: "September share register" });
    await holder.waitFor();
    await waitForPanelHeading(page, panel.getByRole("heading", { name: "Melbana’s Block 9 rights and cash" }));
    assert.match(await panel.innerText(), /reported a 30% interest/);
    assert.match(await panel.innerText(), /remaining 70%/);
    assert.match(await panel.innerText(), /14,458,712/);
    assert.match(await panel.innerText(), /3,180,000 of interest and A\$11,279,000/);
    assert.match(await panel.innerText(), /10,824,000 in net cash calls/);
    await holder.selectOption("Riddhi Group of Hotels Pty Ltd");
    assert.match(await panel.innerText(), /222,691,354 ordinary shares/);
    assert.match(await panel.innerText(), /1,113,457 in quoted value/);
    assert.match(await panel.innerText(), /zero intrinsic value/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

    await page.goto(base + path + "?case=cuba&view=data&through=2026-10-02#ce-melbana-block9");
    await panel.getByText(/14,458,712/).waitFor();
    assert.doesNotMatch(await panel.innerText(), /3,180,000|1,113,457|zero intrinsic value|reported a 30% interest/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Atlas links acquisition vehicles and dated fund disclosures to the Cuban Electric inquiry", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-atlas-exposure");
  try {
    const panel = page.getByRole("region", { name: "Atlas funds and Cuban Electric" });
    await panel.getByText(/298,600,000 in commitments/).waitFor();
    await waitForPanelHeading(page, panel.getByRole("heading", { name: "Atlas funds and Cuban Electric" }));
    await panel.getByText("Florida pension fund balances and flows", { exact: true }).tap();
    await panel.getByText(/US\$18,626,162/).waitFor();
    await panel.getByText(/US\$87,647,403/).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await panel.getByRole("link", { name: "Trace the acquisition and fund links in 3D" }).tap();
    await page.locator("[data-ce-focus]", { hasText: "ACR Ocean Resources LLC → ODP Corporation" }).waitFor();
    assert.match(await page.locator("[data-ce-focus-source]").getAttribute("href"), /d76250d8k.htm$/);

    await page.goto(base + path + "?case=cuba&view=data&through=2026-06-15#ce-atlas-exposure");
    await panel.getByText(/200,000,000 in commitments/).waitFor();
    assert.equal(await panel.getByText("Florida pension fund balances and flows").count(), 0);
    assert.equal(await panel.getByText("Alaska Permanent Fund Corporation").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Antilles subscriber, market comparison and archive follow their publication dates", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-08-26#ce-antilles-ownership");
  try {
    const panel = page.getByRole("region", { name: "Antilles Gold ownership filings" });
    const summary = panel.getByText("Who would buy the stake in Antilles Gold Inc.?", { exact: true });
    await panel.waitFor();
    assert.equal(await summary.count(), 0);
    for (const date of ["2026-12-29", "2026-12-30", "2026-12-31", "2026-08-27"]) {
      await page.goto(base + path + "?case=cuba&view=data&through=" + date + "#ce-antilles-ownership");
      await summary.tap();
      const text = await panel.innerText();
      assert.match(text, /Christopher F. Brown/);
      assert.equal(text.includes("10 of 39"), date >= "2026-12-30");
      assert.equal(await panel.locator('a[href$="antilles-august-reproduction.zip"]').count(), Number(date >= "2026-12-31"));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await panel.getByRole("link", { name: /Trace the proposed U.S. subscriber/ }).tap();
    await page.locator(".ce-node.is-selected[data-entity='gem-proposed-antilles-us-subscriber']").waitFor({ timeout: 8000 });
    assert.match(page.url(), /through=2026-08-27/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Antilles ownership distinguishes allotted shares and conversions at dated disclosure cutoffs", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-antilles-ownership");
  try {
    const panel = page.getByRole("region", { name: "Antilles Gold ownership filings" });
    const director = panel.getByRole("combobox", { name: "Director notice" });
    await director.waitFor();
    await waitForPanelHeading(page, panel.getByRole("heading", { name: "Antilles Gold ownership filings" }));
    assert.ok((await director.boundingBox()).height >= 44);
    assert.match(await panel.innerText(), /655,555,556 ordinary shares/);
    assert.match(await panel.innerText(), /114,831,762 ordinary shares/);
    await director.selectOption("Brian Johnson");
    assert.match(await panel.innerText(), /47,717,667 shares and 47,717,667 attaching options/);
    assert.match(await panel.getByRole("link", { name: /Appendix 3Y for Brian Johnson/ }).getAttribute("href"), /21703148.pdf$/);
    assert.match(await panel.innerText(), /17,355,417/);
    assert.match(await panel.innerText(), /12.44% to 11.26%/);
    await panel.getByText("All 11 changes reported in Form 604").tap();
    await panel.getByText(/ASEAN Group Investments Ltd, \+2,798,724 votes/).waitFor();
    assert.match(await panel.innerText(), /374,167 exercises and A\$3,741.67/);
    assert.match(await panel.innerText(), /zero intrinsic value/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-22#ce-antilles-ownership");
    await panel.getByText(/366,667 exercises and A\$3,666.67/).waitFor();
    assert.equal(await panel.getByRole("link", { name: "Dec 23 Appendix 2A" }).count(), 0);
    assert.doesNotMatch(await panel.innerText(), /zero intrinsic value/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-10-08#ce-antilles-ownership");
    await panel.getByText(/first ownership filing in this comparison was published October 9/).waitFor();
    assert.equal(await director.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The wallet chart compares equally broad Polymarket nights and respects the venue data", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data");
  try {
    await chooseCubaAnalysis(page, "ce-venue-activity-title");
    const region = page.getByRole("region", { name: "Trading around the Cuba strike" });
    await region.getByLabel("Polymarket history").selectOption("original");
    const detail = region.getByText("Compare wallet concentration", { exact: true });
    await detail.tap();
    await region.getByText("1 of 10 prior nights", { exact: false }).waitFor();
    assert.match(await region.innerText(), /72\.85% · 32 buyers/);
    assert.match(await region.innerText(), /74\.12% · 42 buyers/);
    assert.match(await region.innerText(), /18 of the buyers first appeared/);
    await region.getByRole("combobox", { name: "Compare with" }).selectOption("active");
    await region.getByText("44 of 58 prior nights", { exact: false }).waitFor();
    await region.getByRole("combobox", { name: "Contract", exact: true }).selectOption("KXTRADEDEALCUBA-27-B270101");
    assert.equal(await detail.isVisible(), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("An unavailable January history preserves the original Polymarket and Kalshi results", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-12-31#ce-venue-activity-title");
  try {
    const region = page.getByRole("region", { name: "Trading around the Cuba strike" });
    await region.getByText(/2 of 218 prior nights reached/).waitFor();
    await page.route("**/cuba-strike-history.json", route => route.fulfill({ status: 404 }), { times: 1 });
    await page.getByLabel("Known by date").fill("2027-01-01");
    const retry = page.getByRole("button", { name: "Retry January history" });
    await retry.waitFor();
    await region.getByText(/2 of 218 prior nights reached/).waitFor();
    assert.equal(await region.getByLabel("Polymarket history").isVisible(), false);
    await region.getByLabel("Contract").selectOption("KXTRADEDEALCUBA-27-B270101");
    await region.getByText(/1 of 14 prior nights/).waitFor();
    await retry.tap();
    await region.getByText(/2 of 357 prior nights reached/).waitFor();
    assert.equal(await retry.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The full Cuba strike contract history can be compared with the original extract on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-12-31#ce-venue-activity-title");
  try {
    const region = page.getByRole("region", { name: "Trading around the Cuba strike" });
    const sample = region.getByLabel("Polymarket history");
    await region.getByText(/2 of 218 prior nights reached/).waitFor();
    assert.equal(await sample.isVisible(), false);

    await page.getByLabel("Known by date").fill("2027-01-01");
    await region.getByText(/2 of 357 prior nights reached/).waitFor();
    await region.getByText(/2 of 113 prior nights with direct Yes buying/).waitFor();
    await region.getByText(/62 first seen in this sample/).waitFor();
    assert.ok((await sample.boundingBox()).height >= 44);
    const date = region.getByLabel("Inspect a prior night");
    await region.getByText("Prior nights and source", { exact: true }).tap();
    assert.ok((await date.boundingBox()).height >= 44);
    assert.equal(await date.getAttribute("min"), "2026-01-05");
    await region.getByText(/5.00 USDC in direct Yes buys · 5 total fills/).waitFor();
    await date.fill("2026-05-30");
    await region.getByText(/5,548.69 USDC in direct Yes buys/).waitFor();

    await sample.selectOption("original");
    await region.getByText(/2 of 218 prior nights reached/).waitFor();
    await region.getByText(/2 of 58 prior nights with direct Yes buying/).waitFor();
    await region.getByText(/66 first seen in this sample/).waitFor();
    assert.equal(await date.getAttribute("min"), "2026-05-24");
    assert.equal(await date.inputValue(), "2026-05-30");
    await region.getByRole("link", { name: "Reproduce the Blood comparison" }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The early buyer cohort reconciles account cash and respects when it was collected", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  try {
    await page.getByRole("button", { name: "Data", exact: true }).tap();
    await chooseCubaAnalysis(page, "ce-early-buyer-cash");
    const cohort = page.getByRole("region", { name: "Cash flows for the 32 early buyers" });
    await cohort.getByText(/28,389\.35 USDC/).waitFor();
    assert.match(await cohort.innerText(), /matches all 49 early Yes taker buys/);
    await cohort.getByText(/13 already had a recorded trade/).waitFor();
    await cohort.getByText("Compare cash by early buying rank").tap();
    const selector = cohort.getByRole("combobox", { name: "Rank by pre-impact taker buying" });
    assert.equal(await selector.locator("option").count(), 32);
    assert.ok((await selector.boundingBox()).height >= 40);
    await selector.selectOption("2");
    await cohort.getByText("-121.89 USDC", { exact: true }).waitFor();
    await cohort.getByText("Collateral released by merging paired shares").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.getByLabel("Known by date").fill("2026-12-30");
    await cohort.getByText("The account histories had yet to be collected by this date.").waitFor();
    assert.equal(await selector.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The ownership reconciliation uses filing dates and links to the underlying Form 4s", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true },
    "?case=cuba&view=data&through=2026-12-06#ce-abtc-filings");
  try {
    const ownership = page.getByRole("region", { name: "American Bitcoin ownership filings" });
    await ownership.getByText(/1,101,981 split-adjusted shares/).waitFor();
    assert.equal(await ownership.getByRole("link", { name: "His Schedule 13D" }).count(), 0);
    await page.getByLabel("Known by date").fill("2026-12-07");
    await ownership.getByText(/1,521,981 split-adjusted shares/).waitFor();
    assert.match(await ownership.innerText(), /add 420,000 shares/);
    await ownership.getByText("Trade dates, reporting dates, and source filings", { exact: true }).click();
    const transaction = ownership.getByRole("link", { name: "Dec 4 Form 4 transaction", exact: true });
    assert.match(await transaction.getAttribute("href"), /490050/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The December filing reader separates purchases and option exchanges using filing dates", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-sec-filings");
  try {
    const region = page.getByRole("region", { name: "Search December ownership filings" });
    const query = region.getByRole("searchbox", { name: "Search filings" });
    await query.waitFor();
    await waitForPanelHeading(page, region.getByRole("heading"));
    assert.match(await region.getByRole("status").innerText(), /28 transactions in 11 filings/);
    assert.ok((await query.boundingBox()).height >= 44);
    await query.fill("TORETTA option");
    assert.match(await region.getByRole("status").innerText(), /5 transactions in 1 filing/);
    assert.match(await region.innerText(), /1,084,743 option shares/);
    assert.match(await region.innerText(), /\$3\.95 exercise price/);
    assert.equal(await region.getByRole("link", { name: /040352/ }).count(), 1);
    await query.clear();
    await region.getByRole("combobox", { name: "Transaction type" }).selectOption("purchase");
    assert.match(await region.getByRole("status").innerText(), /4 transactions in 3 filings/);
    assert.doesNotMatch(await region.innerText(), /Toretta|option shares/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.getByLabel("Known by date").fill("2026-12-17");
    await region.getByRole("status").waitFor();
    assert.match(await region.getByRole("status").innerText(), /4 transactions in 3 filings/);
    assert.doesNotMatch(await region.innerText(), /Toretta|Devall/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("A one-finger orbit on mobile changes depth and a two-finger pinch changes distance", async () => {
  const { context, page } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  try {
    const scene = page.locator("[data-ce-svg]");
    const firstFrame = await scene.boundingBox();
    const hint = await page.locator(".ce-orbit-hint").boundingBox();
    assert.ok(hint.y + hint.height <= firstFrame.y, "the gesture hint should stay above the plotted labels");
    const source = await page.locator("[data-ce-focus-source]").boundingBox();
    const legend = await page.locator(".ce-legend").boundingBox();
    assert.ok(firstFrame.y <= 290, "the initial phone viewport should open on the network");
    assert.ok(firstFrame.y + firstFrame.height <= source.y, "the primary source should follow the graph");
    assert.ok(source.y + source.height <= legend.y, "the source should precede the evidence key");
    assert.ok(source.y + source.height <= 844, "the selected source should be visible on the first screen");
    for (const button of await page.locator(".ce-scene-zoom button").all()) {
      const target = await button.boundingBox();
      assert.ok(target.width >= 44 && target.height >= 44);
      assert.ok(target.y >= firstFrame.y + firstFrame.height, "camera controls should leave the plotted network clear");
    }
    await scene.scrollIntoViewIfNeeded();
    const bounds = await scene.boundingBox();
    const beforeFilters = await page.locator(".ce-controls").boundingBox();
    assert.ok(bounds.y < beforeFilters.y, "the mobile graph should come before its filters");
    const focusLabels = await scene.locator(".ce-node.is-selected text, .ce-node.is-endpoint text")
      .evaluateAll((labels) => labels.map((label) => Number(getComputedStyle(label).opacity)));
    assert.deepEqual(focusLabels, [1, 1]);
    const plates = await scene.locator(".ce-node-label-plate.is-visible").all();
    assert.equal(plates.length, 2);
    for (const plate of plates) {
      const box = await plate.boundingBox();
      assert.ok(box.x >= bounds.x && box.x + box.width <= bounds.x + bounds.width);
    }
    const node = page.locator(".ce-node[data-entity='gillon-capital']");
    const depth = await node.getAttribute("data-depth");
    const mouse = await context.newCDPSession(page);
    const event = async (type, points) => mouse.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    const point = (offsetX, offsetY, id = 1) =>
      ({ x: Math.round(bounds.x + offsetX), y: Math.round(bounds.y + offsetY), id });
    await event("touchStart", [point(22, 31)]);
    await event("touchMove", [point(65, 36)]);
    await event("touchMove", [point(103, 47)]);
    await event("touchEnd", []);
    assert.notEqual(await node.getAttribute("data-depth"), depth);
    const dot = await node.locator(".ce-node-dot").boundingBox();
    const x = dot.x + dot.width / 2 - bounds.x;
    const y = dot.y + dot.height / 2 - bounds.y;
    const direction = x < bounds.width / 2 ? 1 : -1;
    const distance = Number(await scene.getAttribute("data-distance"));
    await event("touchStart", [point(x, y), point(x + direction * 54, y, 2)]);
    await event("touchMove", [point(x - direction * 15, y), point(x + direction * 69, y, 2)]);
    await event("touchMove", [point(x - direction * 27, y), point(x + direction * 81, y, 2)]);
    await event("touchEnd", []);
    assert.ok(Number(await scene.getAttribute("data-distance")) < distance);
    assert.equal(await scene.locator(".ce-node.is-selected").getAttribute("data-entity"), "sherritt");
    const reset = page.getByRole("button", { name: "Reset view" });
    const resetBox = await reset.boundingBox();
    assert.ok(resetBox.y >= bounds.y + bounds.height && resetBox.y + resetBox.height <= 844);
    await reset.tap();
    // A CDP touch can finish before the synthetic click reaches the graph.
    await page.waitForFunction(expected => Number(document.querySelector("[data-ce-svg]").dataset.distance) === expected,
      distance, { timeout: 3000 });
    assert.equal(Number(await scene.getAttribute("data-distance")), distance);
    const restored = await node.locator(".ce-node-dot").boundingBox();
    assert.ok(restored.y >= bounds.y && restored.y + restored.height <= bounds.y + bounds.height);
    assert.equal(await node.evaluate((n) => {
      const r = n.querySelector(".ce-node-dot").getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest(".ce-node") === n;
    }), true, "the restored node should receive the next tap without scrolling");
    await node.locator(".ce-node-dot").tap();
    assert.equal(await scene.locator(".ce-node.is-selected").getAttribute("data-entity"), "gillon-capital");
  } finally {
    await context.close();
  }
});

test("Pacific Coast keeps contract disclosures, financing and the California trust distinct", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 } },
    "?case=venezuela&view=data#ce-pacific-coast");
  try {
    const heading = page.getByRole("heading", { name: "Pacific Coast Energy’s Delta and Cabimas contracts" });
    const region = page.getByRole("region", { name: "Pacific Coast Energy’s Delta and Cabimas contracts" });
    await heading.waitFor();
    await waitForPanelHeading(page, heading);
    assert.match(await region.innerText(), /9 days before the reported revocation/);
    assert.match(await region.innerText(), /20\.4% look-through interest/);
    for (const amount of ["$800 million", "$80 million", "$3.5 billion", "More than $150 million"]) {
      assert.ok(await region.getByText(amount, { exact: true }).isVisible());
    }
    await region.getByRole("combobox", { name: "Read a part of the record" }).selectOption("earlier");
    assert.match(await region.innerText(), /October 25, 2027/);
    assert.equal(await region.getByRole("link", { name: "Venezuelan presidency", exact: true }).count(), 2);
    const market = region.getByRole("combobox", { name: "ROYTL trading window" });
    assert.match(await region.innerText(), /11,380 units\. 6 of 20 prior quoted sessions/);
    await market.selectOption("october");
    assert.match(await region.innerText(), /no row for this date/);
    assert.match(await region.innerText(), /other vendor shows 1 unit/);
    assert.ok(await region.getByRole("link", { name: "FinanceCharts" }).isVisible());
    await market.selectOption("september");
    assert.match(await region.innerText(), /1,838 units\. 17 of 20 prior quoted sessions/);
    await region.getByRole("link", { name: "Follow Pacific Coast’s Delta connection in 3D" }).click();
    await page.locator("[data-ce-focus]", { hasText: "Pacific Coast Energy → Delta oil block" }).waitFor();
    assert.equal(await page.locator("[data-ce-focus-status]").innerText(), "Reported");

    await page.goto(base + path + "?case=venezuela&view=data&through=2026-09-08#ce-pacific-coast");
    await heading.waitFor();
    assert.doesNotMatch(await region.innerText(), /9 days before|More than \$150 million|March 10 flight/);
    assert.match(await region.innerText(), /\$800 million/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Crystallex lobbying filters by publication date, quarter and office on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-citgo-economics");
  try {
    await page.getByRole("link", { name: "Compare Crystallex lobbying with the sale dates" }).tap();
    const panel = page.getByRole("region", { name: "Who lobbied on Crystallex’s award?" });
    await panel.waitFor();
    assert.match(await panel.innerText(), /\$3,135,000\.00.*74.*2/s);
    const office = panel.getByLabel("Office named in the filing");
    await office.selectOption("Treasury, Dept of");
    await panel.getByRole("status").getByText(/3 reports for 2026/).waitFor();
    assert.match(await panel.getByRole("list", { name: "Selected lobbying reports" }).innerText(), /HARBINGER STRATEGIES.*Treasury, Dept of/s);
    assert.doesNotMatch(await panel.getByRole("list", { name: "Selected lobbying reports" }).innerText(), /FOCUS DC/);

    const dates = panel.getByLabel("Filings public by");
    assert.ok((await dates.boundingBox()).height >= 44);
    await dates.selectOption("2025-11-29");
    assert.match(await panel.innerText(), /\$2,940,000\.00.*65/s);
    await dates.selectOption("2026-01-03");
    assert.match(await panel.innerText(), /\$2,940,000\.00.*65/s);
    assert.equal(await panel.getByRole("link", { name: "Trace the Treasury connection" }).count(), 0);
    await dates.selectOption("2019-04-04");
    await panel.getByRole("status").getByText(/registration was public/).waitFor();
    await panel.getByText("Registrations and amendments", { exact: true }).tap();
    assert.equal(await panel.getByRole("link", { name: "Original registration", exact: true }).count(), 1);
    await dates.selectOption("2027-01-01");
    await panel.getByText("2025–26 checks for other named parties", { exact: true }).tap();
    assert.match(await panel.innerText(), /Elliott Investment Management\s+23 filings · 0 explicit matches/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    await panel.getByRole("link", { name: "Trace the Treasury connection" }).tap();
    await page.waitForURL(/kry-harbinger-treasury/);
    await page.locator("[data-ce-detail]").getByText(/form does not name individual officials/).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Siembra Minera distinguishes hypothetical ownership and trading on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-citgo-economics");
  try {
    await page.getByRole("link", { name: "Follow the proposed Siembra Minera spin-out" }).tap();
    const panel = page.getByRole("region", { name: "Who could own Siembra Minera?" });
    await panel.getByText(/American Heralds Mining Corporation/).first().waitFor();
    assert.match(await panel.innerText(), /Wyoming subsidiary.*keep Alaska.*earlier Brisas award/s);
    await panel.getByRole("button", { name: "Model the earn-in" }).tap();
    const scenario = panel.getByLabel("Starting interest");
    assert.ok((await scenario.boundingBox()).height >= 44);
    assert.match(await panel.innerText(), /Augusta after a full earn-in\s+22\.5%.*US\$200 million/s);
    await scenario.selectOption("draft");
    assert.match(await panel.innerText(), /Augusta after a full earn-in\s+10%.*80%.*disputed 20% draft/s);
    await panel.getByRole("button", { name: "Check trading" }).tap();
    assert.match(await panel.innerText(), /1,396,857 · 65\.22×.*1 of 20.*119,595/s);
    const tracks = await panel.locator(".ce-siembra-volume-track").evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().width));
    assert.equal(new Set(tracks).size, 1);
    assert.ok(tracks[0] > 0);
    await panel.getByLabel("Listing").selectOption("ca");
    assert.match(await panel.innerText(), /47,100 · 14\.06×.*2 of 20.*[-−]11\.66%/s);
    await panel.getByLabel("Disclosure").selectOption("structure");
    assert.match(await panel.innerText(), /4:30 p\.m\. Eastern.*11,200/s);
    await panel.getByLabel("Disclosure").selectOption("reporting");
    assert.match(await panel.innerText(), /4:10 p\.m\. Eastern.*Dec 22.*600/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByLabel("Disclosure").selectOption("call");
    await panel.getByRole("link", { name: "Trace the volume observation in 3D" }).tap();
    await page.waitForURL(/item=siembra-december14-market/);
    await page.locator("[data-ce-detail]").getByText(/Only one of the previous 20/).first().waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Siembra Minera respects changes in the public record", async () => {
  const { context, page, errors } = await open({}, "?case=venezuela&view=data&through=2026-05-13#ce-siembra-spinout");
  try {
    const panel = page.getByRole("region", { name: "Who could own Siembra Minera?" });
    await panel.waitFor();
    assert.match(await panel.innerText(), /Alaskan property/);
    assert.doesNotMatch(await panel.innerText(), /Augusta/);
    assert.equal(await panel.getByRole("button", { name: "Model the earn-in" }).count(), 0);
    for (const [day, draftVisible, sharesVisible, paperVisible] of [
      ["2026-05-14", false, false, false], ["2026-12-08", false, false, false],
      ["2026-12-09", false, true, false], ["2026-12-10", false, true, false],
      ["2026-12-11", true, true, false], ["2026-12-30", true, true, false],
      ["2026-12-31", true, true, true],
    ]) {
      await page.goto(base + path + `?case=venezuela&view=data&through=${day}#ce-siembra-spinout`);
      await panel.getByText(/The first plan would have moved/).waitFor();
      assert.equal(await panel.getByText(/wholly owned Wyoming subsidiary/).count(), Number(sharesVisible));
      assert.equal(await panel.getByText(/The Royal Gazette reported/).count(), Number(paperVisible));
      assert.equal(await panel.getByRole("button", { name: "Check trading" }).count(), 0);
      await panel.getByRole("button", { name: "Model the earn-in" }).click();
      assert.equal(await panel.getByRole("option", { name: /Disputed draft 20%/ }).count(), Number(draftVisible));
      assert.equal(await panel.getByRole("link", { name: "Download the Blood results" }).count(), 0);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Gold Reserve trading separates the wire clock, daily volumes and sparse intraday coverage", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-citgo-economics");
  try {
    await page.getByRole("link", { name: "Check trading around Gold Reserve’s rival bid" }).tap();
    const panel = page.getByRole("region", { name: "Gold Reserve trading around the rival CITGO bid" });
    await panel.waitFor();
    assert.match(await panel.innerText(), /5:44 p\.m\. Eastern.*1,465,138.*\+12\.14%.*0 of 62 comparison sessions/s);
    const selectedBar = panel.getByRole("button", { name: /Dec 2.*1,465,138 shares/ });
    assert.ok(await selectedBar.evaluate((button) =>
      getComputedStyle(button).color === getComputedStyle(button.querySelector("strong")).color));
    const period = panel.getByLabel("Volume comparison");
    assert.ok((await period.boundingBox()).height >= 44);
    await period.selectOption("recent");
    assert.match(await panel.innerText(), /0 of 20 comparison sessions/);
    await panel.getByText("Review the five-minute sample", { exact: true }).tap();
    assert.match(await panel.innerText(), /11,604 shares, or 0\.79%/);
    assert.match(await panel.getByRole("link", { name: "FINRA row for the selected date" }).getAttribute("href"), /FORFshvol20261202/);
    await panel.getByRole("button", { name: /Nov 30.*533 shares/ }).tap();
    assert.match(await panel.innerText(), /20 of 20 comparison sessions had more shares/);
    await panel.getByLabel("Listing", { exact: true }).selectOption("ca");
    assert.equal(await panel.getByLabel("Trading session").inputValue(), "2026-11-30");
    await panel.getByLabel("Trading session").selectOption("2026-12-02");
    await period.selectOption("full");
    assert.match(await panel.innerText(), /9,600.*\+5\.09%.*29 of 59 comparison sessions/s);
    assert.equal(await panel.getByText("Short-marked shares", { exact: true }).count(), 0);
    await panel.getByText("Read the disclosed insider trades", { exact: true }).tap();
    assert.match(await panel.innerText(), /Camac.*sold 1,000,000 at US\$5\.18/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace the rival bid in 3D" }).tap();
    await page.waitForURL(/item=gold-reserve-citgo-rebid/);
    await page.locator("[data-ce-detail]").getByText(/aggregate consideration/).first().waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Glencore funding screen reconciles the award and account records without implying cash", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2027-01-01#ce-gillon-ownership");
  try {
    await page.locator("#ce-gillon-ownership").waitFor();
    await page.locator("[data-ce-tools-link]").tap();
    const finder = page.getByRole("region", { name: "Research tools" });
    await finder.getByLabel("Find an analysis").fill("glencore cobalt orders");
    const link = finder.getByRole("link", { name: /Gillon ownership and Glencore cobalt orders/ });
    await link.tap();
    await page.locator("#ce-gillon-ownership").waitFor();
    const bridge = page.getByRole("region", { name: "What did Glencore’s cobalt orders obligate?" });
    assert.equal(await bridge.count(), 0);
    await page.getByLabel("Known by date").fill("2027-01-02");
    await bridge.waitFor();
    assert.match(await bridge.innerText(), /451,063,188\.48.*450,609,457\.50.*453,730\.98.*449,999,998\.50.*609,459\.00.*Unreported/s);
    const award = bridge.getByLabel("Federal award");
    await award.selectOption("SP800026F0024");
    assert.match(await bridge.innerText(), /210,737,898\.98.*210,284,168\.00.*453,730\.98.*Aug 11.*P00001/s);
    await award.selectOption("SP800026F0036");
    assert.match(await bridge.innerText(), /240,325,289\.50.*239,999,998\.50.*325,291\.00/s);
    await award.selectOption("SP800026D0012");
    assert.match(await bridge.innerText(), /900,000,000\.00.*zero obligations.*no rows/s);
    await bridge.getByText("Check trading around the November coverage", { exact: true }).tap();
    assert.match(await bridge.innerText(), /57,807,462.*2\.20 times.*1 of 20/s);
    await bridge.getByLabel("Glencore listing").selectOption("GLNCY");
    for (const control of [award, bridge.getByLabel("Glencore listing")]) {
      assert.ok((await control.boundingBox()).height >= 44);
    }
    assert.match(await bridge.innerText(), /523,664.*0\.84 times.*16 of 20/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await bridge.getByRole("link", { name: "Trace the funds and contract action in 3D" }).tap();
    await page.waitForURL(/item=glencore-cobalt-august-adjustment/);
    await page.locator("[data-ce-detail]").getByText(/August 11 administrative action added/).first().waitFor();
    await page.getByRole("link", { name: "Compare the cobalt award and account balances" }).tap();
    await bridge.waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Gold Reserve financing follows publication dates, fee settlement and Cantor ownership on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-citgo-economics");
  try {
    await page.getByRole("link", { name: "Trace Gold Reserve’s commissions, bank fees and ownership dates" }).tap();
    const panel = page.getByRole("region", { name: "Gold Reserve’s financing and Cantor’s ownership" });
    await panel.waitFor();
    const dates = panel.getByLabel("Records published by");
    assert.ok((await dates.boundingBox()).height >= 44);
    assert.match(await panel.innerText(), /\$4,140,048\.00.*\$1,215,045\.00/s);
    await dates.selectOption("2026-02-27");
    assert.match(await panel.innerText(), /\$1,215,045\.00.*\$3,000,000\.00/s);
    assert.doesNotMatch(await panel.innerText(), /2,925,003/);
    await dates.selectOption("2026-03-19");
    assert.match(await panel.innerText(), /\$4,140,048\.00.*\$2,925,003\.00/s);
    await panel.getByRole("button", { name: "Bank fees" }).tap();
    assert.match(await panel.innerText(), /\$4,500,000\.00.*\$1,800,000\.00.*\$80,000,000\.00/s);
    await dates.selectOption("2026-08-14");
    assert.match(await panel.innerText(), /\$6,300,000\.00.*No dated record.*\$80,000,000\.00/s);
    await panel.getByRole("button", { name: "Control and oversight" }).tap();
    await dates.selectOption("2025-07-30");
    assert.equal(await panel.getByText("White House interim waiver").count(), 0);
    await dates.selectOption("2025-08-28");
    await panel.getByText("White House interim waiver").waitFor();
    assert.equal(await panel.getByText("October closing and voting control").count(), 0);
    assert.match(await panel.getByRole("link", { name: "Download the July waiver PDF" }).getAttribute("href"), /lutnick-july-waiver.pdf$/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace the Cantor transfer in 3D" }).tap();
    await page.waitForURL(/item=lutnick-cantor-may-terms/);
    await page.locator("[data-ce-detail]").getByText(/economic cutoff/).first().waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Lutnick’s waiver is text-searchable with a dated original PDF link", async () => {
  const { context, page, errors } = await open({}, "?case=venezuela&view=documents");
  try {
    await page.getByRole("searchbox", { name: "Search document text" }).fill('"foregone all economic benefits"');
    const result = page.getByRole("button", { name: "White House interim waiver", exact: true });
    await result.click();
    const primary = page.getByRole("link", { name: "Original PDF page 1", exact: true }).first();
    assert.match(await primary.getAttribute("href"), /Limited-Waiver-Pursuant-to-18-U\.S\.C\.-208b1\.pdf#page=1$/);
    await page.getByLabel("Known by date").fill("2025-08-27");
    await page.getByText("Document text unavailable in this view").waitFor();
    assert.equal(await result.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Crystallex keeps conditional proceeds, historical cash and trading coverage separate on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-citgo-economics");
  try {
    await page.getByRole("link", { name: "Trace Crystallex’s own recoveries and lender rights" }).tap();
    const panel = page.getByRole("region", { name: "Crystallex’s recoveries and lender rights" });
    await panel.waitFor();
    assert.match(await panel.innerText(), /US\$88,242,000.*US\$11,758,000/s);
    const slider = panel.getByRole("slider", { name: "Illustrative defined net proceeds" });
    assert.ok((await slider.boundingBox()).height >= 44);
    await slider.focus();
    await slider.press("End");
    assert.match(await panel.innerText(), /US\$500,000,000.*US\$441,210,000.*US\$58,790,000/s);
    const records = panel.getByLabel("Show Crystallex records");
    await records.selectOption("claims");
    assert.match(await panel.innerText(), /US\$185,692,062.*US\$319,600,000.*US\$516,792,589.91.*C\$197,390,114.93/s);
    await records.selectOption("market");
    assert.match(await panel.innerText(), /41,006.*Sessions with a CRYFQ row\s+0/s);
    await panel.getByText("Open the daily FINRA files", { exact: true }).tap();
    assert.equal(await panel.getByRole("listitem").count(), 14);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    await page.goto(base + path + "?case=venezuela&view=data&through=2026-12-10#ce-crystallex-recovery");
    await panel.waitFor();
    await records.selectOption("court");
    assert.equal(await panel.getByText("Ontario court stay and motions", { exact: true }).count(), 0);
    await page.goto(base + path + "?case=venezuela&view=data&through=2026-12-11#ce-crystallex-recovery");
    await panel.waitFor();
    await records.selectOption("court");
    await panel.getByText("Ontario court stay and motions", { exact: true }).waitFor();
    await records.selectOption("allocation");
    await panel.getByRole("link", { name: "Trace the lender in the network" }).tap();
    await page.waitForURL(/kry-lux-conditional-share/);
    await page.locator("[data-ce-detail]").getByText(/88.242% after the full fourth advance/).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("CITGO models the reserve and funding choices and dates both invoice statements", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true,
  }, "?case=venezuela&view=data#ce-citgo-economics");
  try {
    const region = page.getByRole("region", { name: "CITGO bids and payments" });
    const cash = region.getByRole("combobox", { name: "CITGO cash at closing" });
    const deposit = region.getByRole("checkbox", { name: /additional bidder cash/ });
    await cash.waitFor();
    assert.match(await region.innerText(), /Implied funding gap \$50 million/);
    await cash.selectOption("6700");
    assert.match(await region.innerText(), /Implied funding gap \$350 million/);
    await deposit.check();
    assert.match(await region.innerText(), /Implied funding gap \$300 million/);
    await cash.selectOption("7000");
    assert.match(await region.innerText(), /Balances under these assumptions/);
    await region.getByRole("button", { name: "Creditor payments" }).tap();
    assert.match(await region.innerText(), /junior claim receives \$500 million/);
    await region.getByRole("combobox", { name: "Recipient of the $3 billion reserve" }).selectOption("writ");
    assert.match(await region.innerText(), /junior claim receives \$3\.5 billion/);
    assert.match(await region.innerText(), /Gold Reserve’s own claim receives \$1\.3 billion in Dalinar securities/);
    await region.getByRole("button", { name: "Reported fees" }).tap();
    assert.match(await region.innerText(), /\$9,109,919\.98 in 8 invoice payments/);
    assert.equal(await region.getByRole("link", { name: "Item 14(a) invoice schedule" }).count(), 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=venezuela&view=data&through=2026-02-01#ce-citgo-economics");
    await region.getByRole("button", { name: "Reported fees" }).tap();
    assert.match(await region.innerText(), /\$5,456,559\.01 in 5 invoice payments/);
    assert.equal(await region.getByRole("link", { name: "Item 14(a) invoice schedule" }).count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Bare Block links the tax formula, share issuance and timed trading to their sources", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 } },
    "?case=venezuela&view=data#ce-bare-block");
  try {
    const heading = page.getByRole("heading", { name: "GeoPark’s Bare Block deal and the Gilinski stake" });
    const region = page.getByRole("region", { name: "GeoPark’s Bare Block deal and the Gilinski stake" });
    await heading.waitFor();
    await waitForPanelHeading(page, heading);
    assert.match(await region.innerText(), /42,135,872 new shares/);
    assert.match(await region.innerText(), /27\.91% to 56\.29%/);
    assert.match(await region.innerText(), /\$514,900,356/);
    const rate = region.getByRole("combobox", { name: "Applicable corporate income tax rate" });
    assert.match(await region.locator("output").innerText(), /0 additional shares/);
    await rate.selectOption("4950");
    assert.match(await region.locator("output").innerText(), /657,269 additional shares/);
    await rate.selectOption("4500");
    assert.match(await region.locator("output").innerText(), /5,421,589 additional shares/);
    assert.match(await region.locator("output").innerText(), /58\.40%/);
    assert.match(await region.innerText(), /9:30 p.m. EDT on September 2/);
    assert.match(await region.innerText(), /3,857,168/);
    const windows = region.getByRole("combobox", { name: "GeoPark trading window" });
    await windows.selectOption("press");
    assert.match(await region.innerText(), /GeoPark \+11.90%/);
    await region.getByText("Cash purchases before the Bare deal", { exact: true }).click();
    assert.match(await region.innerText(), /\$155,954,293 in cash/);
    assert.match(await region.innerText(), /48\.60% of the vendor/);
    await windows.selectOption("closing");
    assert.match(await region.innerText(), /6:07 a.m. EST on November 2/);
    await region.getByText("Compare Bare and Pacific Coast in the oil-field inventory", { exact: true }).click();
    assert.match(await region.innerText(), /took effect 28 days later/);
    assert.match(await region.innerText(), /Cavallino Oil Company/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await region.getByRole("link", { name: "Follow the GeoPark share issuance in 3D" }).click();
    await page.locator("[data-ce-focus]", { hasText: "GeoPark → Panamerican Energy Holdings" }).waitFor();

    await page.goto(base + path + "?case=venezuela&view=data&through=2026-09-02#ce-bare-block");
    await region.waitFor();
    assert.match(await region.innerText(), /9:30 p.m. EDT/);
    assert.doesNotMatch(await region.innerText(), /3,857,168|42,135,872|28 days later/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Herzfeld reconciles advisory transactions and holds post-filing facts behind the date cutoff", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-herz-holdings");
  try {
    const region = page.getByRole("region", { name: "Herzfeld’s Cuba holdings and advisory trades" });
    const day = region.getByRole("combobox", { name: "Market session" });
    await day.waitFor();
    await waitForPanelHeading(page, region.getByRole("heading", { name: "Herzfeld’s Cuba holdings and advisory trades" }));
    assert.match(await region.innerText(), /\$13\.75 \(\+0\.36%\)/);
    assert.match(await region.innerText(), /8 of 40 earlier full sessions/);
    await day.selectOption("2026-12-21");
    assert.match(await region.innerText(), /23,324 shares on this day, equivalent to 64\.6%/);
    assert.match(await region.innerText(), /5 of 39 earlier full sessions/);

    await region.getByRole("button", { name: "Advisory filings" }).tap();
    assert.match(await region.innerText(), /73,058/);
    assert.match(await region.innerText(), /74,924/);
    assert.equal(await region.getByRole("link", { name: "Read Item 5" }).count(), 2);
    await region.getByText("See all 28 purchases and sales", { exact: true }).tap();
    assert.equal(await region.getByText("Bought 23,324 at $13.6462").count(), 1);
    assert.match(await region.innerText(), /2,527\.6334 client shares/);

    await region.getByRole("button", { name: "Cuba holdings" }).tap();
    assert.match(await region.innerText(), /8\.55¢/);
    await region.getByRole("combobox", { name: "Hypothetical share of bond principal recovered" }).selectOption("25");
    assert.match(await region.innerText(), /\$41,250/);
    assert.match(await region.innerText(), /2\.14¢/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await region.getByRole("link", { name: "Follow the fund’s links to Cuban Electric in 3D" }).tap();
    await page.locator("[data-ce-focus]", { hasText: "Herzfeld Credit Income Fund → Cuban Electric Company" }).waitFor();

    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-21#ce-herz-holdings");
    await region.getByRole("combobox", { name: "Market session" }).waitFor();
    assert.doesNotMatch(await region.innerText(), /23,324|Vendor displays for December 30/);
    await region.getByRole("button", { name: "Advisory filings" }).tap();
    assert.match(await region.innerText(), /outside this date filter/);
    await region.getByRole("button", { name: "Cuba holdings" }).tap();
    assert.match(await region.innerText(), /September schedule/);
    assert.equal(await region.getByRole("combobox", { name: "Hypothetical share of bond principal recovered" }).count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});


test("Gillon’s legal entities and the federal cobalt orders respect the snapshot date", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 750 }, hasTouch: true, isMobile: true,
  });
  try {
    const panel = page.getByRole("region", { name: "Gillon entities and the rival bidder’s cobalt orders" });
    await page.goto(base + path + "?case=cuba&view=data#ce-gillon-ownership");
    const picker = panel.getByRole("combobox", { name: "Texas entity" });
    await picker.waitFor();
    assert.match(await panel.innerText(), /0805968168/);
    await picker.selectOption("gillon-holdings");
    assert.match(await panel.innerText(), /6000103178/);
    assert.match(await panel.innerText(), /same mailing office as the bidder/);
    await picker.selectOption("gillon-asset-management");
    assert.match(await panel.innerText(), /Jeffrey G Peterson/);
    assert.match(await panel.innerText(), /US\$451,063,188.48/);
    assert.match(await panel.innerText(), /US\$240,325,289.50/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace the cobalt orders and consortium in 3D" }).tap();
    await page.locator("[data-ce-focus-context]", { hasText: "2 links in the path" }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("direction"), "forward");
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-gillon-ownership");
    await panel.waitFor();
    assert.match(await panel.innerText(), /captured on 2026-12-31/);
    assert.equal(await panel.getByRole("combobox").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Cuba follow-up compares older contracts without showing pre-strike windows for Moa", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 750 }, hasTouch: true, isMobile: true,
  });
  try {
    const panel = page.getByRole("region", { name: "Trading on the strike and related Cuba outcomes" });
    await page.goto(base + path + "?case=cuba&view=data#ce-polymarket-followup");
    const picker = panel.getByRole("combobox", { name: "Polymarket contract" });
    await picker.waitFor();
    assert.equal(await picker.inputValue(), "invasion");
    assert.match(await panel.innerText(), /937\.47 USDC/);
    assert.match(await panel.innerText(), /1 of 14 earlier/);
    await picker.selectOption("moa");
    assert.equal(await panel.getByText("Contract had yet to open", { exact: true }).count(), 2);
    assert.match(await panel.innerText(), /434\.50 USDC/);
    assert.match(await panel.innerText(), /None of the 32 early Yes takers on the strike contract bought Yes here/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "See the Moa contract in the 3D map" }).tap();
    await page.locator("[data-ce-focus]", { hasText: "Moa restart-license contract" }).waitFor();
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-polymarket-followup");
    await panel.waitFor();
    assert.match(await panel.innerText(), /captured on December 31/);
    assert.equal(await picker.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Prediction-market financing keeps the share purchases, accounting gain and stock marks distinct", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-platform-capital");
  try {
    const region = page.getByRole("region", { name: "Who financed Polymarket and who held ICE stock?" });
    await region.waitFor();
    assert.match(await region.innerText(), /US\$1,600,000,000/);
    assert.match(await region.innerText(), /US\$40,000,000/);
    assert.match(await region.innerText(), /US\$389,000,000/);
    await region.getByRole("button", { name: "Shareholdings", exact: true }).tap();
    assert.match(await region.innerText(), /−US\$75,860\.10/);
    assert.match(await region.innerText(), /1,257,791/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await region.getByRole("button", { name: "Form 4 transactions", exact: true }).tap();
    assert.match(await region.innerText(), /149 shares gifted/);
    assert.match(await region.innerText(), /9,983 shares acquired through an option exercise/);
    assert.match(await region.innerText(), /1,600 shares sold/);
    await region.getByRole("button", { name: "Shareholdings", exact: true }).tap();
    await region.getByRole("link", { name: "Trace the disclosed ICE shares to Polymarket" }).tap();
    await page.locator("[data-ce-focus-context]", { hasText: "2 links in the path" }).waitFor();
    await page.goto(base + path + "?case=cuba&view=data&through=2026-03-26#ce-platform-capital");
    await region.waitFor();
    assert.match(await region.innerText(), /US\$1,000,000,000/);
    assert.doesNotMatch(await region.innerText(), /US\$600,000,000|US\$389,000,000/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Washburne holdings show disjoint positions, time-gated quotes, and the issuer screen", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-washburne-energy");
  try {
    const region = page.getByRole("region", { name: "Washburne’s disclosed energy holdings" });
    await waitForPanelHeading(page, region.getByRole("heading"));
    assert.match(await region.innerText(), /845,430 common units/);
    const strikeClose = region.getByRole("button", { name: /Dec 28, 2026 · \$19.58 close/ });
    await strikeClose.tap();
    assert.equal(await strikeClose.getAttribute("aria-pressed"), "true");
    assert.equal(await region.getByLabel("Trading close").inputValue(), "2026-12-28");
    assert.match(await region.innerText(), /\$19,446,542\.72/);
    assert.match(await region.innerText(), /-\$49,659\.20/);
    assert.match(await region.innerText(), /47 of 57 earlier close-to-close moves/);
    await region.getByLabel("Issuer").selectOption("SUN");
    await region.getByLabel("Trading close").selectOption("2026-12-28");
    assert.match(await region.innerText(), /3,358 common units/);
    assert.match(await region.innerText(), /\+\$33\.58/);
    await region.getByText("Sunoco’s December insider filings").tap();
    assert.equal(await region.locator("details li").count(), 11);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await region.getByRole("link", { name: "Trace the disclosed Energy Transfer holdings in 3D" }).tap();
    await page.locator("[data-ce-focus]", { hasText: /Washburne → Energy Transfer/ }).waitFor();
    assert.match(await page.locator("[data-ce-focus-source]").getAttribute("href"), /sun-20251231\.htm$/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-24#ce-washburne-energy");
    await region.getByLabel("Trading close").waitFor();
    assert.equal(await region.getByLabel("Trading close").locator("option").count(), 1);
    assert.equal(await region.getByText("Sunoco’s December insider filings").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The published ethics agreement is searchable and the prior employer is traceable", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-washburne-energy");
  try {
    const holdings = page.getByRole("region", { name: "Washburne’s disclosed energy holdings" });
    await holdings.getByText("Washburne and Doffermyre’s earlier roles", { exact: true }).tap();
    const employer = holdings.getByRole("link", { name: "Follow Doffermyre’s Energy Transfer role in 3D" });
    const agreement = holdings.getByRole("link", { name: "Read the ethics agreement" });
    await agreement.tap();
    const reader = page.locator(".ce-document-reader");
    await reader.getByRole("heading", { name: /Doffermyre’s April 2025 Interior ethics agreement/ }).waitFor();
    assert.match(await reader.innerText(), /I resigned from my position with Energy Transfer in February 2025/);
    assert.ok(await reader.getByRole("link", { name: "Original PDF page 2" }).count());

    await page.goBack();
    await holdings.getByText("Washburne and Doffermyre’s earlier roles", { exact: true }).evaluate((summary) => { summary.parentElement.open = true; });
    await employer.tap();
    await page.locator("[data-ce-focus]", { hasText: /Doffermyre → Energy Transfer/ }).waitFor();
    assert.match(await page.locator("[data-ce-focus-source]").getAttribute("href"), /energy\.senate\.gov/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-washburne-energy");
    await holdings.getByRole("combobox", { name: "Issuer" }).waitFor();
    assert.equal(await holdings.getByText("Washburne and Doffermyre’s earlier roles", { exact: true }).count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Gillon lobbying chronology preserves both initial and amended dates without hindsight", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-10-19#ce-gillon-transition");
  try {
    const chronology = page.getByRole("region", { name: "Doffermyre’s move from Interior to Gillon’s lobbying team" });
    await waitForPanelHeading(page, chronology.getByRole("heading"));
    assert.equal(await chronology.getByText("Original LD-1 lists July 1").count(), 0);
    assert.equal(await chronology.getByText("Amended LD-1 lists June 1").count(), 0);
    assert.equal(await chronology.getByText("10 days", { exact: true }).count(), 0);

    await page.getByLabel("Known by date").fill("2026-10-20");
    await chronology.getByText("How far the amendment moved the date back", { exact: true }).waitFor();
    await chronology.getByLabel("Records to show").selectOption("Lobbying filings");
    const readRows = () => chronology.locator("summary strong").allTextContents();
    assert.deepEqual((await readRows()).slice(0, 2), ["Amended LD-1 lists June 1", "Original LD-1 lists July 1"]);
    assert.deepEqual(await chronology.locator(".ce-licensing-intervals dd").allTextContents(), ["40 days", "10 days", "30 days", "92 days"]);
    await chronology.getByLabel("Order by").selectOption("publication");
    assert.deepEqual(await readRows(), [
      "Original LD-1 lists July 1",
      "Registrant reports $150,000 in third-quarter lobbying income",
      "Registrant reports $40,000 in second-quarter lobbying income",
      "Amended LD-1 lists June 1",
    ]);
    await chronology.getByText("Original LD-1 lists July 1", { exact: true }).tap();
    assert.match(await chronology.getByRole("link", { name: /Read the source/ }).getAttribute("href"), /02173eab/);
    assert.match(await chronology.innerText(), /Effective date|effective date/);

    await page.goto(base + path + "?case=cuba&view=documents&document=doffermyre-oge-ethics-2025&through=2025-04-24");
    const original = page.locator(".ce-document-reader");
    await original.getByRole("heading", { name: /Doffermyre’s April 2025 Interior ethics agreement/ }).waitFor();
    assert.match(await original.innerText(), /Text available by Apr 24, 2025/);

    await page.goto(base + path + "?case=cuba&view=documents&document=doffermyre-oge-compliance-2025&through=2025-11-15");
    await original.getByRole("heading", { name: /Doffermyre’s October 2025 ethics compliance certification/ }).waitFor();
    assert.match(await original.innerText(), /No authorization under 5 C\.F\.R\. § 2635\.502\(d\)/);
    assert.ok(await original.getByRole("link", { name: "Original PDF page 3" }).count());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("May trading keeps the halt, missing OTC data and short publication dates distinct on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-sherritt-may-trading");
  const region = page.getByRole("region", { name: "Sherritt trading around the May sanctions and Gillon proposal" });
  try {
    await waitForPanelHeading(page, region.getByRole("heading"));
    const date = region.getByLabel("Inspect date");
    assert.equal(await date.inputValue(), "2026-05-20");
    assert.match(await region.innerText(), /8:30:55 a.m.*8:33 a.m/);
    assert.match(await region.innerText(), /price feed has no quote/);
    assert.match(await region.innerText(), /35 of 35 checked FINRA files/);
    await date.selectOption("2026-05-07");
    assert.match(await region.innerText(), /10,615,935 reported shares/);
    assert.match(await region.innerText(), /0 of 88 earlier quoted sessions/);
    assert.match(await region.innerText(), /21,300 short-marked shares out of 87,000/);
    await region.getByLabel("Market", { exact: true }).selectOption("1");
    await region.getByLabel("Measure", { exact: true }).selectOption("volume");
    await region.getByRole("img", { name: "OTC:SHERF reported share volume" }).waitFor();
    await date.selectOption("2026-07-10");
    assert.match(await region.innerText(), /94,000 reported shares/);
    assert.match(await region.innerText(), /FINRA OTC file contains no SHERF row/);
    await region.getByText("May 7 return models", { exact: true }).tap();
    await region.getByLabel("Pre-order training model").selectOption("1");
    assert.match(await region.innerText(), /−42.52|-42.52/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.getByLabel("Known by date").fill("2026-05-20");
    await date.locator('option[value="2026-07-10"]').waitFor({ state: "detached" });
    await region.getByText("Canadian outstanding short positions", { exact: true }).tap();
    await region.getByRole("link", { name: "1,949,172 reported shares short" }).waitFor();
    assert.equal(await region.getByRole("link", { name: "5,333,581 reported shares short" }).count(), 0);
    assert.equal(await date.locator('option[value="2026-07-10"]').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("October trading compares sessions, timestamps and published short measures on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-10-19#ce-sherritt-october-trading");
  try {
    const trading = page.getByRole("region", { name: "Sherritt trading around the October license release" });
    await waitForPanelHeading(page, trading.getByRole("heading"));
    assert.equal(await trading.getByLabel("Toronto trading date").locator("option").count(), 1);
    assert.equal(await trading.locator(".ce-october-clock").count(), 0);

    await page.getByLabel("Known by date").fill("2026-10-20");
    await trading.getByText(/17 of 69 earlier sessions/).waitFor();
    assert.match(await trading.innerText(), /50 of 68 earlier returns/);
    assert.match(await trading.innerText(), /1,778,248/);
    assert.equal(await trading.getByLabel("Toronto trading date").inputValue(), "2026-10-20");
    await trading.getByLabel("Chart measure").selectOption("volume");
    await trading.getByRole("img", { name: "Reported Sherritt share volume by date" }).waitFor();
    await trading.getByText("Expected-return comparisons", { exact: true }).tap();
    await trading.getByLabel("Training sample and controls").selectOption("1");
    assert.match(await trading.innerText(), /observed return was -0\.79 percentage points/);
    await trading.getByText(/October 20 disclosure times/).tap();
    const clock = trading.locator(".ce-october-clock");
    assert.deepEqual(await clock.locator("li time").allTextContents(), [
      "7:05:00 AM", "7:11:30 AM", "9:30:00 AM", "1:09:37 PM", "3:22:20 PM", "3:51:14 PM", "4:00:00 PM", "4:34:09 PM",
    ]);
    assert.match(await trading.getByRole("link", { name: "Trace the license in 3D" }).getAttribute("href"), /item=lobby-license/);

    await chooseCubaAnalysis(page, "ce-sherritt-october-shorts");
    const shorts = page.getByRole("region", { name: "Short positions and marked trades around the October release" });
    assert.equal(await shorts.getByLabel("Position date").inputValue(), "2026-09-30");
    await shorts.getByRole("button", { name: "U.S. OTC trades" }).tap();
    assert.match(await shorts.innerText(), /4 of 13 earlier October sessions/);
    assert.match(await shorts.innerText(), /5,013 of 42,580/);

    await page.getByLabel("Known by date").fill("2026-11-06");
    await shorts.getByText(/8,323,069 shares short/).waitFor();
    await shorts.getByRole("button", { name: "Canada trades" }).tap();
    assert.match(await shorts.innerText(), /797,000 shares marked short/);
    assert.match(await shorts.innerText(), /6\.011% of volume in the original summary/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Oversight chronology separates a defeated subpoena, later production and future meetings", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true,
  }, "?case=venezuela&view=data#ce-oversight-production");
  try {
    const region = page.getByRole("region", { name: "Oversight requests and responses" });
    await waitForPanelHeading(page, region.getByRole("heading"));
    await region.getByLabel("Oversight trail").selectOption("NABEP agreement");
    assert.match(await region.innerText(), /17 days/);
    assert.doesNotMatch(await region.innerText(), /January 5 Cuba plenary/);
    await region.getByText("House subcommittee roll call on the NABEP subpoenas").tap();
    assert.match(await region.innerText(), /Salazar voted nay/);
    assert.match(await region.getByRole("link", { name: /separate yea and nay columns/ }).getAttribute("href"), /CRPT-119-FA07-Vote001-20260915\.pdf$/);
    assert.match(await region.getByRole("link", { name: "Archived roll call (PDF)" }).getAttribute("href"), /house-nabep-subpoena-roll-call\.pdf$/);
    await region.getByRole("link", { name: "See Salazar’s vote in the evidence graph" }).tap();
    await page.locator("[data-ce-focus]", { hasText: /Salazar → NABEP/ }).waitFor();
    assert.match(await page.locator("[data-ce-focus-source]").getAttribute("href"), /CRPT-119-FA07-Vote001-20260915\.pdf$/);
    await page.goto(base + path + "?case=venezuela&view=data#ce-oversight-production");
    await region.getByLabel("Oversight trail").selectOption("Custody account");
    await region.getByText("State releases the custody account report").tap();
    assert.match(await region.innerText(), /excludes professional audit and attestation services/);
    await page.goto(base + path + "?case=venezuela&view=data&through=2026-09-15#ce-oversight-production");
    await region.getByText("House subcommittee roll call on the NABEP subpoenas").waitFor();
    assert.doesNotMatch(await region.innerText(), /partial production|17 days/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-oversight-production");
    await region.getByText("General Assembly president announces a Cuba plenary").waitFor();
    assert.doesNotMatch(await region.innerText(), /cancels the January 5|NABEP subpoenas/);
    await page.goto(base + path + "?case=cuba&view=data#ce-oversight-production");
    await region.getByLabel("Oversight trail").selectOption("United Nations record");
    assert.match(await region.innerText(), /cancels the January 5 Cuba plenary/);
    assert.equal(await region.locator("dd").innerText(), "1 day");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Cuba memo chart changes publication comparisons without treating missing prints as prices", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-cuba-memo-trading");
  const panel = page.getByRole("region", { name: "Trading around the December 31 Cuba memo" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading"));
    assert.match(await panel.innerText(), /1,657.77 contracts across 29 executions/);
    assert.match(await panel.innerText(), /4 of 17 earlier publications/);
    assert.match(await panel.innerText(), /0 of 4 with executions on both sides/);
    await panel.getByText("Same-clock trades in the earlier eight-action contracts", { exact: true }).tap();
    assert.match(await panel.innerText(), /414 after/);
    await panel.getByText("Older weeks that reached the eight-action threshold", { exact: true }).tap();
    assert.match(await panel.innerText(), /4,723 contracts across 28 executions/);
    await panel.getByLabel("Exclude other publications in the window").uncheck();
    assert.match(await panel.innerText(), /7 of 21 earlier publications/);
    await panel.getByLabel("Window on each side").selectOption("60");
    assert.match(await panel.innerText(), /2,618.63 contracts across 40 executions/);
    assert.match(await panel.innerText(), /8 of 19 earlier publications/);
    assert.match(await panel.innerText(), /3,799.01 contracts across 21 executions/);
    assert.match(await panel.innerText(), /preceding hour includes both automobile proclamations/);
    const publication = panel.getByLabel("Inspect a publication");
    await publication.selectOption({ index: 1 });
    await panel.getByRole("img", { name: "Executed YES prices around the selected publication" }).waitFor();
    assert.match(await panel.innerText(), /selected tape covers a contract for at least 2 actions/);
    await panel.getByText("International Polymarket executions", { exact: true }).tap();
    assert.match(await panel.innerText(), /Moa restart license/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.getByLabel("Known by date").fill("2026-12-30");
    await panel.waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Cuba memo loads the AP comparison on demand and preserves fill direction and empty prices", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-cuba-memo-trading");
  const panel = page.getByRole("region", { name: "Trading around the December 31 Cuba memo" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading"));
    const files = () => page.evaluate(() => performance.getEntriesByType("resource")
      .map(({ name }) => new URL(name).pathname).filter((path) => path.includes("/cuba-ap-dialogue-")));
    assert.deepEqual(await files(), []);
    await panel.getByText("Compare trading around the earlier AP interview", { exact: true }).tap();
    const contract = panel.getByLabel("Contract around the AP report");
    const comparison = panel.getByLabel("Comparison around the AP report");
    const measure = panel.getByLabel("Volume measure", { exact: true });
    await contract.waitFor();
    assert.equal((await files()).length, 3);
    const rows = panel.locator(".ce-memo-dialogue li");
    assert.equal(await rows.count(), 3);
    assert.match(await rows.nth(1).innerText(), /1,610.1 contracts · 13 fills/);
    await measure.selectOption("hour");
    assert.match(await rows.nth(1).innerText(), /3,895.4 contracts per hour · 13 fills/);
    await contract.selectOption("invasion");
    await comparison.selectOption("ap");
    await measure.selectOption("total");
    assert.equal(await rows.count(), 2);
    assert.match(await rows.last().innerText(), /19,560.98 shares · 3 fills/);
    assert.match(await panel.locator(".ce-memo-dialogue").innerText(), /sale of 19,032.41 Yes shares at 0.205¢ each.*39.08 USDC/);
    await contract.selectOption("moa");
    assert.match(await rows.last().innerText(), /0 shares · 0 fills.*No observed execution price/s);
    await contract.selectOption("deal");
    assert.match(await rows.last().innerText(), /0 shares · 0 fills.*No observed execution price/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "See the AP interview in the network" }).tap();
    await page.waitForURL(/associated-press-cossio-dialogue/);
    await page.locator("[data-ce-detail]").getByText(/Carlos Fernández de Cossío said structured dialogue/).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Venezuela custody explorer traces reported cash and the federal award on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-venezuela-custody");
  const panel = page.getByRole("region", { name: "Venezuela custody account" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading"));
    assert.match(await panel.innerText(), /\$168,608,474\.25/);
    const files = await page.evaluate(() => performance.getEntriesByType("resource")
      .map(({ name }) => new URL(name).pathname).filter((path) => path.startsWith("/data/cuba-evidence/")).sort());
    assert.deepEqual(files, [
      "/data/cuba-evidence/kpmg-award-funding.json", "/data/cuba-evidence/ledger.json",
      "/data/cuba-evidence/venezuela-custody-audit.json", "/data/cuba-evidence/venezuela-custody-input.json",
    ]);
    await panel.getByLabel("Statement month", { exact: true }).selectOption("2026-01");
    assert.match(await panel.innerText(), /Interim account in Qatar.*\$50,000\.00/s);
    await panel.getByRole("button", { name: "September 2026", exact: true }).tap();
    assert.match(await panel.innerText(), /Active Treasury-administered account.*\$168,558,474\.25/s);
    await panel.getByRole("button", { name: "Banknotes", exact: true }).tap();
    assert.match(await panel.innerText(), /\$356,904,800\.00.*\$192,855,200\.00/s);
    await panel.getByLabel("Banknote distribution month").selectOption("2026-07");
    assert.match(await panel.innerText(), /\$100,032,700\.00/);
    await panel.getByRole("button", { name: "Vendor debits", exact: true }).tap();
    await panel.getByLabel("Debit status").selectOption("returned");
    assert.match(await panel.getByRole("status").innerText(), /3 debits · \$2,695,587\.89 gross/);
    await panel.getByLabel("Debit status").selectOption("all");
    await panel.getByRole("searchbox", { name: "Vendor name" }).fill("KPMG");
    assert.match(await panel.getByRole("status").innerText(), /1 debit · \$18,175,707\.00 gross/);
    await panel.getByRole("button", { name: "Trace KPMG’s federal award" }).tap();
    const period = panel.getByLabel("Federal reporting period", { exact: true });
    assert.ok((await period.boundingBox()).height >= 44);
    assert.match(await panel.innerText(), /\$14,943,857\.00.*\$3,231,850\.00/s);
    assert.match(await panel.innerText(), /072-1037.*\$9,943,857\.00.*Gross outlay\s+Unreported/s);
    await period.selectOption({ label: "April 2026" });
    assert.match(await panel.innerText(), /\$5,000,000\.00.*Gross outlay\s+Unreported/s);
    await panel.getByText("Read the five award actions", { exact: true }).tap();
    assert.match(await panel.innerText(), /P00004/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace the federal obligations in the network" }).tap();
    await page.waitForURL(/kpmg-federal-funding-account/);
    await page.locator("[data-ce-detail]").getByText(/Both funding rows leave gross outlays unreported/).waitFor();
    await page.goto(base + path + "?case=venezuela&view=data&through=2026-12-31#ce-venezuela-custody");
    await panel.getByRole("button", { name: "KPMG award", exact: true }).tap();
    assert.match(await panel.innerText(), /\$18,175,707\.00/);
    assert.doesNotMatch(await panel.innerText(), /14,943,857/);
    assert.equal(await panel.getByLabel("Federal reporting period").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Venezuela’s legal explorer separates custody debits, contract terms and disclosure dates", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-venezuela-custody");
  try {
    await page.getByRole("button", { name: "Vendor debits", exact: true }).tap();
    await page.getByRole("searchbox", { name: "Vendor name" }).fill("Greenberg");
    await page.getByRole("link", { name: "Trace Greenberg Traurig’s legal payments" }).tap();
    const panel = page.getByRole("region", { name: "Venezuela’s legal payments and contracts" });
    await panel.waitFor();
    assert.match(await panel.innerText(), /\$5,000,000\.00.*3\.76%.*\$2,000,000\.00.*\$3,000,000\.00/s);
    const menu = panel.getByLabel("Show legal records");
    assert.ok((await menu.boundingBox()).height >= 44);
    await menu.selectOption("engagements");
    assert.match(await panel.innerText(), /Crystallex.*PDVSA.*\$4,999,110\.00.*\$6,898,771\.80/s);
    await menu.selectOption("disclosures");
    assert.match(await panel.innerText(), /two older prime awards.*no Venezuela or PDVSA engagement.*no receipts/s);
    const receipt = panel.getByRole("link", { name: "Download the award queries and results" });
    const screen = await (await page.request.get(new URL(await receipt.getAttribute("href"), base).href)).json();
    assert.equal(screen.records["federal-prime-all"].results.length, 2);
    assert.deepEqual(screen.records["federal-prime"].results, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    await page.goto(base + path + "?case=venezuela&view=data&through=2026-07-12#ce-venezuela-legal-vendor");
    await panel.waitFor();
    assert.match(await panel.innerText(), /Greenberg Traurig confirms oil-contract advice/);
    assert.equal(await panel.getByText("Hogan Lovells fees", { exact: true }).count(), 0);
    await menu.selectOption("payments");
    await panel.getByText(/custody report containing the debits became public/).waitFor();
    assert.equal(await panel.getByText("$5,000,000.00", { exact: true }).count(), 0);

    await page.goto(base + path + "?case=venezuela&view=data#ce-venezuela-legal-vendor");
    await panel.getByRole("link", { name: "Trace the debits in the network" }).tap();
    await page.waitForURL(/custody-gt-legal-debits/);
    await page.locator("[data-ce-detail]").getByText(/The custody ledger does not identify which matters/).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Numisma separates custody debits, the LLC offer and dated Fed decisions on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-numisma-access");
  const panel = page.getByRole("region", { name: "Numisma’s banknote debits and Fed access" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    assert.match(await panel.innerText(), /\$2,766,916\.00.*May 31, 2024.*\$17,000,000\.00/s);
    await panel.getByText("Read the three custody debits", { exact: true }).tap();
    assert.match(await panel.innerText(), /\$948,500\.00.*\$988,416\.00.*\$830,000\.00/s);
    const measures = panel.locator(".ce-vca-access dl");
    assert.match(await measures.innerText(), /28.*Approved\s+1.*Without a dated action\s+15/s);
    await panel.getByText("Inspect the Fed request rows", { exact: true }).tap();
    await panel.getByLabel("Show request status").selectOption("Approved");
    await panel.getByRole("status").getByText("1 request", { exact: true }).waitFor();
    await panel.getByText("NUMISMA BANK (FORMERLY KNOWN AS CURRENCY RESERVE BANK)", { exact: true }).waitFor();
    const date = panel.getByLabel("Reconstruct Fed decisions through");
    assert.ok((await date.boundingBox()).height >= 44);
    await date.selectOption("2026-11-30");
    await panel.getByRole("status").getByText("3 requests", { exact: true }).waitFor();
    assert.match(await measures.innerText(), /48.*Approved\s+3.*Without a dated action\s+20/s);
    assert.match(await panel.innerText(), /leaves the buyers, the LLC’s rights in the bank and the disposition of its proceeds unidentified/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace the sponsor in the network" }).tap();
    await page.waitForURL(/numisma-cynosure-sponsorship/);
    await page.locator("[data-ce-detail]").getByText(/Cynosure's investment size/).waitFor();
    await page.goto(base + path + "?case=venezuela&view=data&through=2026-12-17#ce-numisma-access");
    await page.getByLabel("Venezuela analysis").waitFor();
    assert.equal(await page.getByRole("option", { name: "Numisma’s banknote debits and Fed access" }).count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Numisma’s contact timeline gates the July debits by their November release", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-numisma-access");
  try {
    await page.getByRole("link", { name: "Compare the debits with the reported State Department contact" }).tap();
    const panel = page.getByRole("region", { name: "Numisma’s banknote work and U.S. contacts" });
    await panel.waitFor();
    const totals = panel.locator("dl");
    assert.match(await totals.innerText(), /1,936,916\.00.*0\.00.*830,000\.00/s);
    const rows = panel.getByRole("list", { name: "Dated Numisma records" });
    assert.match(await rows.innerText(), /43 days before the report.*agreement takes effect/s);
    assert.match(await rows.innerText(), /14 days before the report.*149\.8 million/s);
    assert.match(await rows.innerText(), /Jonathan Greenstein and Jonathan Burke.*Attendance at the separate meeting with Numisma remains unverified/s);

    const cutoff = panel.getByLabel("Read records available by");
    assert.ok((await cutoff.boundingBox()).height >= 44);
    await cutoff.selectOption("2026-08-13");
    await totals.waitFor({ state: "hidden" });
    assert.equal(await rows.getByText("BCV’s Numisma agreement takes effect").count(), 0);
    await rows.getByRole("heading", { name: "Reports place State officials at BCV’s meeting with Numisma" }).waitFor();
    const filter = panel.getByLabel("Show timeline records");
    await filter.selectOption("debit");
    await panel.getByRole("status").getByText(/0 records/).waitFor();
    await cutoff.selectOption("2026-11-12");
    await panel.getByRole("status").getByText(/3 records/).waitFor();
    assert.match(await rows.innerText(), /948,500\.00.*988,416\.00.*830,000\.00/s);

    await filter.selectOption("contact");
    await rows.getByRole("link", { name: "Trace the reported contact in 3D" }).tap();
    await page.waitForURL(/state-numisma-bcv-contact/);
    await page.locator("[data-ce-detail]").getByText(/August 13 dates the public account/).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("through"), "2026-11-12");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Liberty Numisma compares filing intervals and gates later adviser ownership by publication date", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-numisma-access");
  try {
    const parent = page.getByRole("region", { name: "Numisma’s banknote debits and Fed access" });
    await parent.getByRole("link", { name: "Compare the SEC filing and ownership records" }).tap();
    const panel = page.getByRole("region", { name: "Liberty Numisma’s filing and the bank’s sponsor" });
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    assert.equal(context.pages().length, 1);
    assert.match(await panel.innerText(), /\$17,000,000\.00.*Nov 24, 2025.*Dec 9, 2025.*Dec 29, 2025/s);
    assert.match(await panel.innerText(), /35 days after the reported first sale, 20 days after the ordinary deadline/);

    const comparison = panel.getByLabel("Compare the filing interval");
    const summary = panel.getByRole("status");
    assert.ok((await comparison.boundingBox()).height >= 44);
    assert.match(await summary.innerText(), /17 of 59.*median was 14 days/);
    await comparison.selectOption("equity");
    assert.match(await summary.innerText(), /811 of 3,116/);
    await comparison.selectOption("similar-size");
    assert.match(await summary.innerText(), /3 of 13/);
    assert.match(await panel.locator('[data-liberty-interval="issuer"]').innerText(), /35–60 days.*Liberty took 35 days/s);

    assert.match(await panel.innerText(), /25% to under 50% ownership band/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace the trust’s interest in Cynosure" }).tap();
    await page.locator("[data-ce-detail]").getByText(/range describes an interest in the registered adviser/).waitFor();

    await page.goto(base + path + "?case=venezuela&view=data&through=2026-09-23#ce-liberty-numisma");
    await panel.getByRole("heading", { level: 3 }).waitFor();
    assert.equal(await panel.getByLabel("Compare the filing interval").count(), 0);
    assert.equal(await panel.getByRole("heading", { name: "Quarles’s trust and Cynosure" }).count(), 0);
    assert.match(await panel.innerText(), /35 days after the reported first sale/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The banknote vendor comparison keeps Gibraltar access and the U.S. request separate", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data&through=2027-01-01#ce-venezuela-custody");
  const panel = page.getByRole("region", { name: "Compare the banknote vendors" });
  try {
    const custody = page.getByRole("region", { name: "Venezuela custody account" });
    await custody.getByRole("button", { name: "Banknotes", exact: true }).tap();
    await custody.getByRole("link", { name: "Compare Moneycorp and Numisma" }).tap();
    await page.waitForURL(/through=2027-01-01#ce-banknote-providers$/);
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    assert.match(await panel.innerText(), /\$2,400,000\.00.*\$200,000,000\.00.*1\.200%/s);
    assert.match(await panel.innerText(), /November 13, 2019.*July 7, 2023.*pending on November 30, 2026/s);
    const selector = panel.getByLabel("Banknote provider");
    assert.ok((await selector.boundingBox()).height >= 44);
    await selector.selectOption("Numisma");
    assert.match(await panel.innerText(), /\$2,766,916\.00.*\$349,760,000\.00.*0\.791%/s);
    assert.match(await panel.innerText(), /Custody total less Moneycorp’s reported amount/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace Moneycorp’s ownership in the network" }).tap();
    await page.waitForURL(/moneycorp-group-gib-bank/);
    await page.locator("[data-ce-detail]").getByText(/100% of ownership and voting power/).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Four memo clocks compare equal windows and keep uncovered international trades distinct", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-cuba-memo-trading");
  const panel = page.getByRole("region", { name: "Trading around the December 31 Cuba memo" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading"));
    const files = () => page.evaluate(() => performance.getEntriesByType("resource")
      .map(({ name }) => new URL(name).pathname).filter((path) => path.includes("/cuba-enforcement-")));
    assert.deepEqual(await files(), []);
    await panel.getByText("Compare four public clocks", { exact: true }).tap();
    const contract = panel.getByLabel("Contract across publication clocks", { exact: true });
    await contract.waitFor();
    assert.equal((await files()).length, 5);
    assert.ok((await contract.boundingBox()).height >= 44);
    const rows = panel.locator(".ce-memo-clock-list > li");
    assert.equal(await rows.count(), 4);
    assert.match(await rows.first().innerText(), /Dec 30.*7:21:20 PM/);
    assert.match(await rows.nth(2).innerText(), /1,657\.77 contracts · 29 fills/);
    assert.equal((await rows.last().innerText()).match(/0 contracts · 0 fills/g).length, 2);
    await contract.selectOption("invasion");
    assert.match(await rows.first().innerText(), /20,030\.77 shares · 7 fills/);
    assert.match(await rows.nth(1).innerText(), /19,560\.98 shares · 3 fills/);
    assert.match(await rows.last().innerText(), /No execution count or price is available/);
    assert.equal(await rows.last().locator("dd").count(), 0);
    await panel.getByText("What drove the volume after the earlier report", { exact: true }).tap();
    assert.match(await panel.locator(".ce-memo-public-clocks").innerText(), /2,042\.85 shares.*18,332\.55 shares.*18,067\.47 USDC/s);
    assert.match(await panel.locator(".ce-memo-public-clocks").innerText(), /8\.40 USDC.*3 of 16 windows/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "See the earlier report in the evidence network" }).tap();
    await page.waitForURL(/cai-communist-control-act-report/);
    await page.locator("[data-ce-detail]").getByText(/21 hours and 39 minutes/).first().waitFor();
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-31#ce-cuba-memo-trading");
    await panel.getByRole("heading").waitFor();
    assert.equal(await panel.getByText("Compare four public clocks", { exact: true }).count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Market panels change their ranks and year-end tools preserve venue coverage on mobile", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-matched-contract-panels");
  try {
    const matched = page.getByRole("region", { name: "How unusual was the strike night?" });
    await waitForPanelHeading(page, matched.getByRole("heading"));
    assert.match(await matched.innerText(), /1 of 9 contracts hit a strict high/);
    await matched.getByLabel("Minimum prior nights per contract").selectOption("7");
    assert.match(await matched.innerText(), /2 of 12 contracts hit a strict high/);
    await matched.getByRole("group", { name: /Overnight comparison/ }).getByRole("button").first().tap();
    const selectedNight = matched.locator(".ce-matched-night-chart button[aria-pressed='true']");
    const dateContrast = await selectedNight.evaluate((button) => {
      const luminance = (color) => {
        const [r, g, b] = color.match(/\d+(?:\.\d+)?/g).map((channel) => {
          const value = Number(channel) / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const date = luminance(getComputedStyle(button.querySelector("small")).color);
      const background = luminance(getComputedStyle(button).backgroundColor);
      return (Math.max(date, background) + 0.05) / (Math.min(date, background) + 0.05);
    });
    assert.ok(dateContrast >= 4.5);
    await matched.getByText("See each contract’s rank for the selected night").tap();
    assert.match(await matched.innerText(), /rank 1 of 9/);
    await chooseCubaAnalysis(page, "ce-yearend-trades");
    const yearend = page.getByRole("region", { name: "Year-end prediction-market trades" });
    assert.match(await yearend.innerText(), /42,839\.08 contracts in 152 fills/);
    assert.match(await yearend.innerText(), /230,840\.57 contracts/);
    assert.match(await yearend.innerText(), /\+28,706\.82 contracts · \+14\.20%/);
    assert.match(await yearend.innerText(), /3 of 16 earlier changes.*13 were at least as large/s);
    await yearend.getByRole("img", { name: "U.S. Díaz-Canel contract open interest by session" }).waitFor();
    await yearend.getByLabel("U.S. exchange trading session").selectOption("2026-12-28");
    assert.match(await yearend.innerText(), /104,538\.11 contracts/);
    assert.match(await yearend.innerText(), /165,580\.89 contracts/);
    await yearend.getByRole("button", { name: "Kalshi", exact: true }).tap();
    assert.match(await yearend.innerText(), /261 fills · 39,421\.37 contracts/);
    const kalshiWindow = yearend.getByLabel("Kalshi observation window", { exact: true });
    assert.ok((await kalshiWindow.boundingBox()).height >= 44);
    await kalshiWindow.selectOption("late");
    assert.match(await yearend.innerText(), /33 fills · 14,003\.85 contracts/);
    assert.match(await yearend.innerText(), /direct Yes purchases across 31 fills/);
    await yearend.getByRole("combobox", { name: "Contract", exact: true }).selectOption("KXTRUMPACT-26DEC27-T8");
    assert.match(await yearend.innerText(), /19 fills · 631\.8 contracts/);
    await kalshiWindow.selectOption("earlier");
    assert.equal(await yearend.getByRole("combobox", { name: "Contract", exact: true }).inputValue(), "KXTRUMPACT-26DEC27-T8");
    await yearend.getByRole("button", { name: "International Polymarket", exact: true }).tap();
    assert.match(await yearend.innerText(), /Zero fills in this window/);
    await yearend.getByRole("combobox", { name: "Contract", exact: true }).selectOption("invasion");
    assert.match(await yearend.innerText(), /359 fills/);
    assert.match(await yearend.innerText(), /coverage after 6:30 p\.m\. remains unverified/);
    await chooseCubaAnalysis(page, "ce-matched-contract-panels");
    assert.equal(await matched.getByLabel("Minimum prior nights per contract").inputValue(), "7");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Year-end report and evening tape respect the date when their coverage was verified", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-12-31#ce-yearend-trades");
  const panel = page.getByRole("region", { name: "Year-end prediction-market trades" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading"));
    assert.match(await panel.innerText(), /42,839\.08 contracts in 152 fills/);
    assert.match(await panel.innerText(), /outside the selected date cutoff/);
    assert.doesNotMatch(await panel.innerText(), /230,840\.57/);
    await panel.getByRole("button", { name: "Kalshi", exact: true }).tap();
    assert.equal(await panel.getByLabel("Kalshi observation window").count(), 0);
    await page.getByLabel("Known by date").fill("2027-01-01");
    await panel.getByLabel("U.S. exchange trading session").waitFor();
    assert.match(await panel.innerText(), /230,840\.57/);
    await panel.getByRole("link", { name: "See this contract in the evidence network" }).tap();
    await page.waitForURL(/polymarket-us-diaz-canel-yearend-interest/);
    await page.locator("[data-ce-detail]").getByText(/Three of 16 prior day-to-day changes/).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("1789’s adviser filing joins the fund by identifier and preserves publication dates", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-adviser-register");
  try {
    const region = page.getByRole("region", { name: "Who gets paid at 1789 Capital?" });
    await region.waitFor();
    assert.match(await region.innerText(), /US\$2,725,022,048/);
    assert.match(await region.innerText(), /US\$200,000,000/);
    assert.match(await region.innerText(), /805-9661753820 · Form D file 021-549651/);
    assert.equal(await region.getByLabel("Private fund").locator("option").count(), 26);
    await region.getByLabel("Private fund").selectOption("805-7946256324");
    assert.match(await region.innerText(), /US\$890,248,571/);
    assert.doesNotMatch(await region.innerText(), /805-9661753820/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=cuba&view=data&through=2025-06-24#ce-adviser-register");
    await region.waitFor();
    assert.equal(await region.getByLabel("Private fund").count(), 0);
    await region.getByText("Pacific Alliance Special Situations offering notices", { exact: true }).tap();
    assert.match(await region.innerText(), /2025-06-24 · First sale pending. US\$0 sold/);
    assert.doesNotMatch(await region.innerText(), /2025-11-17|US\$200,000,000/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The short exposure screen separates positions, short-marked trades and file coverage", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-short-exposure");
  try {
    const region = page.getByRole("region", { name: "Sherritt short positions and marked trades" });
    await region.waitFor();
    assert.match(await region.innerText(), /6,262,835 shares short/);
    await region.getByLabel("Security", { exact: true }).selectOption("SHERF");
    assert.match(await region.innerText(), /727,179 shares short/);
    await region.getByRole("button", { name: "Canada trades", exact: true }).tap();
    assert.match(await region.innerText(), /1,104,477 shares marked short · 15\.258%/);
    await region.getByRole("button", { name: "U.S. OTC trades", exact: true }).tap();
    assert.match(await region.innerText(), /596,265 of 758,681 · 78\.59%/);
    assert.match(await region.innerText(), /0 earlier sessions reached this share count\. 5 reached this proportion\./);
    await region.getByText("Earlier December sessions", { exact: true }).tap();
    assert.match(await region.innerText(), /2026-12-02.*No SHERF row/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-20#ce-short-exposure");
    await region.waitFor();
    assert.doesNotMatch(await region.innerText(), /6,262,835|727,179/);
    await region.getByRole("button", { name: "Canada trades", exact: true }).tap();
    assert.match(await region.innerText(), /1,104,477 shares marked short/);
    await region.getByRole("button", { name: "U.S. OTC trades", exact: true }).tap();
    assert.doesNotMatch(await region.innerText(), /596,265|78\.59%/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Moa and Sherritt markets align three outcomes and respect the cutoff", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-moa-market-milestones");
  try {
    const region = page.getByRole("region", { name: "Moa and Sherritt prediction markets" });
    await region.waitFor();
    assert.equal(await region.getByLabel("Trading cutoff").inputValue(), "2026-12-30");
    assert.match(await region.innerText(), /65 fills · 15 Yes buys · 434\.50 USDC/);
    assert.match(await region.innerText(), /38 fills · 15 Yes buys · 139\.89 USDC/);
    const acquisition = region.locator(".ce-moa-market-readout[data-moa-gate='acquisition']");
    assert.match(await acquisition.innerText(), /40 fills · 21 Yes buys · 521\.01 in collateral/);
    assert.match(await acquisition.innerText(), /2,229\.548 contracts settled across 40 transactions and 114 order legs/);
    assert.match(await acquisition.innerText(), /4\.678233 pUSD/);
    const highReceipt = acquisition.getByRole("link", { name: "Highest-price execution receipt" });
    assert.match(await highReceipt.getAttribute("href"), /\/tx\/0xa68c96b40fc19f7e264f4f64950552194221eafb25f882136772e368a25f2e0e$/);
    assert.match(await region.innerText(), /6 also bought Yes on the license contract, 2 on production, and 1 on all three/);
    assert.match(await region.innerText(), /Of 32 early strike Yes buyers, 0 appeared in the license taker tape, 0 in production, and 0 on either side/);
    assert.equal(await region.locator(".ce-moa-price-acquisition").count(), 40);
    await region.getByLabel("Trading cutoff").selectOption("2026-12-31");
    assert.match(await region.innerText(), /45 fills · 16 Yes buys · 163\.80 USDC/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-28#ce-moa-market-milestones");
    await region.waitFor();
    assert.equal(await region.getByLabel("Trading cutoff").locator("option").count(), 1);
    assert.match(await region.innerText(), /22 fills · 12 Yes buys · 74\.11 USDC/);
    assert.match(await acquisition.innerText(), /20 fills · 13 Yes buys · 429\.55 in collateral/);
    assert.match(await acquisition.innerText(), /3\.539072 pUSD/);
    assert.doesNotMatch(await highReceipt.getAttribute("href"), /0xa68c96b4/);
    assert.equal(await region.locator(".ce-moa-price-acquisition").count(), 20);
    assert.doesNotMatch(await region.innerText(), /45 fills/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Executed fees remain visible alongside the fee-free market setting", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 720 }, hasTouch: true, isMobile: true,
  }, "?case=cuba&view=data#ce-market-fees");
  try {
    const region = page.getByRole("region", { name: "What traders paid on the Cuba strike market" });
    await waitForPanelHeading(page, region.getByRole("heading", { level: 3 }));
    assert.match(await region.innerText(), /310\.46723 pUSD.*68 of the 747/);
    assert.match(await region.innerText(), /would allocate about 64\.69 pUSD to Polymarket/);
    assert.match(await region.innerText(), /10 of 105 settlements charged fees/);
    const picker = region.getByLabel("Settlement window");
    await picker.selectOption({ label: "Impact to public announcement" });
    assert.match(await region.innerText(), /1 of 13 settlements charged fees, totaling 0\.03484 pUSD/);
    await picker.selectOption({ label: "Announcement to settlement" });
    assert.match(await region.innerText(), /MetaMask.*250\.741518 pUSD/s);
    await region.getByText("Market fee settings and other settlement samples", { exact: true }).tap();
    assert.match(await region.innerText(), /US strike on Cuba by December 31\?.*Market fee curve off/s);
    assert.match(await region.innerText(), /Bitcoin Up or Down on December 28\?.*Market fee curve on/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-market-fees");
    assert.match(await region.innerText(), /was compiled on Dec 31/);
    assert.equal(await picker.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Díaz-Canel’s U.S. tape keeps the event clock and same-clock comparison distinct", async () => {
  const query = "?case=cuba&view=data#ce-cuba-office";
  const { context, page, errors } = await open({ viewport: { width: 320, height: 740 } }, query);
  try {
    const section = page.getByRole("region", { name: "Díaz-Canel departure trades around the strike" });
    await section.waitFor();
    assert.match(await section.innerText(), /104,538\.11 contracts.*Two earlier sessions/s);
    assert.match(await section.innerText(), /5,706\.74 contracts · 48 prints/);
    assert.match(await section.innerText(), /1:57–2:08 a\.m\.\s+0\.00 contracts · 0 prints/);
    assert.equal(await section.getByRole("img", { name: /December 28 transaction prices/ }).count(), 1);
    await section.getByLabel("Polymarket US trading date").selectOption("2026-12-26");
    assert.match(await section.innerText(), /8,798\.10 contracts/);
    assert.equal(await section.getByRole("img").count(), 0);
    await section.getByText("Polymarket International and Kalshi").click();
    assert.match(await section.innerText(), /latest closed Dec 1/);
    await section.getByRole("link", { name: "See the U.S. contract in the network" }).click();
    await page.locator(".ce-edge-group.is-selected").waitFor();
    assert.equal(await page.locator("[data-ce-focus]").innerText(), "Polymarket US → Miguel Díaz-Canel");
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-cuba-office");
    await section.waitFor();
    assert.match(await section.innerText(), /completed on December 31/);
    assert.doesNotMatch(await section.innerText(), /104,538/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Díaz-Canel trading panel recovers when the host briefly rate-limits its data", async () => {
  const { context, page, errors } = await open();
  let requests = 0;
  try {
    await page.route("**/data/cuba-evidence/cuba-office-audit.json", (route) => {
      requests += 1;
      return requests === 1 ? route.fulfill({ status: 429, headers: { "Retry-After": "0" } }) : route.continue();
    });
    await page.goto(base + path + "?case=cuba&view=data#ce-cuba-office", { waitUntil: "domcontentloaded" });
    const panel = page.getByRole("region", { name: "Díaz-Canel departure trades around the strike" });
    await panel.getByLabel("Polymarket US trading date").waitFor();
    assert.equal(requests, 2);
    assert.match(await panel.innerText(), /5,706\.74 contracts · 48 prints/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The tool directory waits for the historical cutoff before accepting searches", async () => {
  const context = await browser.newContext({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  let release;
  const waiting = new Promise((resolve) => { release = resolve; });
  await page.route("**/data/cuba-evidence/ledger.json", async (route) => {
    await waiting;
    await route.continue();
  });
  try {
    await page.goto(base + path + "?case=venezuela&through=2026-05-05#ce-tools", { waitUntil: "domcontentloaded" });
    const directory = page.locator("#ce-tools");
    const input = directory.locator("[data-ce-find-tool]");
    const mine = directory.locator('a[href*="#ce-siembra-spinout"]');
    assert.equal(await input.isVisible(), false);
    assert.equal(await mine.isVisible(), false);
    release();
    await input.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const top = (await directory.boundingBox()).y;
    assert.ok(top >= 66 && top < 400, String(top));
    await input.fill("gold reserve");
    assert.equal(await mine.isVisible(), false);
    await page.getByLabel("Known by date").fill("2026-05-06");
    await mine.waitFor();
    assert.equal(await input.inputValue(), "gold reserve");
  } finally {
    release();
    await context.close();
  }
});

test("The mobile stage stays in place while the evidence ledger loads", async () => {
  const context = await browser.newContext({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  let releaseLedger;
  const waiting = new Promise((resolve) => { releaseLedger = resolve; });
  await page.route("**/data/cuba-evidence/ledger.json", async (route) => {
    await waiting;
    await route.continue();
  });
  try {
    await page.goto(base + path, { waitUntil: "domcontentloaded" });
    await page.getByRole("status").filter({ hasText: "Loading the public evidence ledger" }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const scene = page.locator("[data-ce-scene]");
    const initial = await scene.boundingBox();
    assert.ok(initial.height >= 256 && initial.y < 300);
    const graph = page.locator(".ce-map");
    const zoomControls = scene.locator(".ce-scene-zoom");
    assert.equal(await graph.evaluate((map) => map.inert), true);
    assert.equal(await zoomControls.evaluate((controls) => getComputedStyle(controls).opacity), "0");
    releaseLedger();
    await page.locator("[data-ce-map-slot]:not([data-ce-map-pending]) .ce-node.is-selected").waitFor();
    assert.deepEqual(await scene.boundingBox(), initial);
    assert.equal(await graph.evaluate((map) => map.inert), false);
    assert.equal(await zoomControls.evaluate((controls) => getComputedStyle(controls).opacity), "1");
  } finally {
    releaseLedger();
    await context.close();
  }
});

test("The CEIBA hotel tool separates operating evidence, secured debt and cash receipts", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true },
    "?case=cuba&view=data&through=2027-01-01#ce-ceiba-capital");
  const ceiba = page.getByRole("region", { name: "CEIBA shares, property and bond payments" });
  try {
    await ceiba.getByRole("button", { name: "Hotel operators and financing" }).click();
    await ceiba.getByRole("heading", { name: "The five hotels after Meliá’s exit" }).waitFor();
    const hotel = ceiba.getByLabel("Hotel", { exact: true });
    assert.equal(await hotel.inputValue(), "trinidad");
    assert.match(await ceiba.innerText(), /TosCuba as manager.*US\$67,881,667.*US\$1,733,134.*US\$53,394,419\.27/s);
    assert.equal(await ceiba.getByRole("link", { name: "Meliá announced" }).getAttribute("href"),
      "https://www.cnmv.es/Portal/Informacion-Privilegiada/Resultado-IP?nreg=3282");
    for (const [name, leaf] of [["CEIBA management review", 29], ["Note 5 loan terms and payments", 72], ["CEIBA cash flow statement", 61]]) {
      assert.equal(await ceiba.getByRole("link", { name, exact: true }).getAttribute("href"),
        `https://ceibainvest.com/wp-content/uploads/2026/04/CEIBAInvestmentsAnnualReport31Dec2025.pdf#page=${leaf}`);
    }
    await hotel.selectOption("palmeras");
    const selected = ceiba.locator("[aria-live]");
    assert.match(await selected.innerText(), /Sol Palmeras.*Miramar S\.A.*604.*607/s);
    assert.doesNotMatch(await selected.innerText(), /TosCuba as manager/);
    assert.match(await ceiba.getByRole("link", { name: "Show the property company in 3D" }).getAttribute("href"),
      /entity=miramar-sa&item=ceiba-hotel-owning-jvs&through=2027-01-01/);
    assert.equal(await ceiba.getByRole("link", { name: "Download the code and input" }).getAttribute("href"),
      "/data/cuba-evidence/ceiba-hotel-reproduction.zip");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    const hotelRequests = [];
    page.on("request", (request) => {
      if (request.url().includes("ceiba-hotel-audit.json")) hotelRequests.push(request.url());
    });
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-31#ce-ceiba-capital");
    await ceiba.waitFor();
    assert.equal(await ceiba.getByRole("button", { name: "Hotel operators and financing" }).count(), 0);
    assert.deepEqual(hotelRequests, []);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Cuban strike chart separates the earlier images from the written statement", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 720 } },
    "?case=cuba&view=data#ce-cuba-announcement");
  const section = page.getByRole("region", { name: "What traded as Trump posted about the strike" });
  try {
    await section.waitFor();
    const evidence = await section.innerText();
    assert.match(evidence, /2:05:10 AM.*2:06:55 AM.*2:08:03 AM/s);
    assert.match(evidence, /seven seconds|7 seconds/);
    assert.match(evidence, /65\.71¢/);
    assert.match(evidence, /319\.83 shares traded/);
    const chart = section.getByRole("img", { name: /311 dated execution prices/ });
    assert.equal(await chart.count(), 1);
    await section.getByRole("button", { name: /Before the images.*9 fills/ }).click();
    assert.match(await section.innerText(), /1,538\.48 shares traded/);
    await section.getByLabel("Contract").selectOption("us-party-office");
    assert.match(await section.innerText(), /0 shares traded|0 contracts traded/);
    await section.getByRole("button", { name: /After the statement.*58 fills/ }).click();
    assert.match(await section.innerText(), /3,256\.06 contracts traded/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-cuba-announcement");
    await section.waitFor();
    assert.match(await section.innerText(), /completed on December 31/);
    assert.doesNotMatch(await section.innerText(), /2:05:10/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Cuba's first settlement above a price threshold depends on the aggregation", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true },
    "?case=cuba&view=data#ce-cuba-announcement");
  const region = page.getByRole("region", { name: "When did the settlement price cross the selected threshold?" });
  const result = region.locator("[aria-live]");
  const aggregation = region.getByLabel("Price aggregation");
  const threshold = region.getByLabel("Price threshold");
  try {
    await region.waitFor();
    assert.match(await result.innerText(), /2:08:10 AM.*65\.71¢/);
    assert.match(await region.getByRole("link", { name: "Settlement receipt" }).getAttribute("href"), /0xdbd0edcf.*#eventlog$/);
    await aggregation.selectOption("blocks");
    assert.match(await result.innerText(), /2:08:13 AM.*62\.33¢/);
    assert.equal(await region.getByRole("link", { name: "Polygon block 99824107" }).count(), 1);
    await aggregation.selectOption("orders_within_blocks");
    assert.match(await result.innerText(), /2:08:13 AM.*64¢/);
    await aggregation.selectOption("maker_legs");
    assert.match(await result.innerText(), /2:08:10 AM.*54\.8¢.*7 exactly/);
    await threshold.selectOption("700");
    assert.match(await result.innerText(), /2:08:14 AM.*75¢/);
    assert.equal(await region.getByRole("img", { name: /70¢ threshold/ }).count(), 1);
    assert.equal(await region.getByRole("heading", { name: /selected threshold/ }).count(), 1);
    await threshold.selectOption("500");
    assert.equal(await region.getByRole("img", { name: /50¢ threshold/ }).count(), 1);
    assert.match(await result.innerText(), /2:08:10 AM.*54\.8¢.*7 exactly/);
    await aggregation.selectOption("taker_transactions");
    assert.match(await result.innerText(), /2:08:10 AM.*65\.71¢/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    const delayed = [];
    page.on("request", (request) => { if (request.url().includes("cuba-settlement-audit.json")) delayed.push(request.url()); });
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-31#ce-cuba-announcement");
    await page.getByRole("region", { name: "What traded as Trump posted about the strike" }).waitFor();
    assert.equal(await region.count(), 0);
    assert.deepEqual(delayed, []);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Sherritt’s German chart keeps zero-volume prices separate from positive-volume bars", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 720 } },
    "?case=cuba&view=data#ce-sherritt-german");
  const section = page.getByRole("region", { name: "Sherritt’s German trading around the strike" });
  try {
    await section.waitFor();
    assert.match(await section.innerText(), /2,356,795 shares/);
    assert.match(await section.innerText(), /\+63\.09%.*21:55:39.*\+67\.63%.*zero-share row at 22:04:13/s);
    assert.match(await section.innerText(), /first bar with positive reported volume was 08:40/);
    await section.getByLabel("German listing").selectOption("HRT.MU");
    assert.equal(await section.getByRole("img", { name: /Munich minute-chart prices/ }).count(), 1);
    assert.match(await section.innerText(), /€0\.1495 at 08:00.*positive reported volume was 09:08/s);
    assert.ok(await section.locator(".ce-german-zero").count());
    await section.getByLabel("German listing").selectOption("HRT.HA");
    assert.match(await section.innerText(), /at 08:04.*no positive-volume bar/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-sherritt-german");
    await section.waitFor();
    assert.match(await section.innerText(), /compiled on December 31/);
    assert.doesNotMatch(await section.innerText(), /2,356,795/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Sherritt ownership keeps price marks, costs and voting undertakings distinct", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 } },
    "?case=cuba&view=data#ce-sherritt-owners");
  try {
    const region = page.getByRole("region", { name: "Who held Sherritt shares when the price rebounded?" });
    await region.waitFor();
    await waitForPanelHeading(page, region.getByRole("heading", { name: "Who held Sherritt shares when the price rebounded?" }));
    assert.match(await region.innerText(), /30,434,950\.00.*12,000,000\.00.*2,434,950\.00/s);
    assert.match(await region.innerText(), /201,122,655.*197,105,846/s);
    assert.match(await region.innerText(), /would abstain.*separate undertaking/s);
    await region.getByLabel("Toronto closing date").selectOption("2026-12-30");
    assert.match(await region.innerText(), /5,234,950\.00.*0\.315 per share/s);
    await region.getByLabel("Shareholder account").selectOption({ label: "The Schulich Foundation" });
    assert.match(await region.innerText(), /90,001,400.*4,658,100\.00.*10,350,161\.00/s);
    await region.getByText("August purchases versus published daily volume").click();
    assert.match(await region.innerText(), /1,721,267 and 1,721,300/);
    assert.match(await region.innerText(), /172,628,019/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-06#ce-sherritt-owners");
    await region.waitFor();
    assert.equal(await region.getByLabel("Toronto closing date").count(), 0);
    assert.match(await region.innerText(), /Foundation.*separate undertaking/s);
    assert.doesNotMatch(await region.innerText(), /201,122,655/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Sherritt’s board dispute and the amended puts respect their separate publication dates", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 } },
    "?case=cuba&view=data#ce-sherritt-governance");
  try {
    const region = page.getByRole("region", { name: "How Sherritt’s board contest ended" });
    await region.waitFor();
    await waitForPanelHeading(page, region.getByRole("heading", { name: "How Sherritt’s board contest ended" }));
    assert.match(await region.innerText(), /third-party costs.*Robert Morris/s);
    await region.getByLabel("Governance event").selectOption("dismissal");
    assert.match(await region.innerText(), /October 1 release.*recusals.*injunction/s);
    assert.match(await region.innerText(), /13,125,000\.00.*13,815,789\.47/s);
    assert.match(await region.innerText(), /12,700,268.*127,002,686/s);
    await region.getByLabel("Assumed share of the original principal delivered").selectOption("5000");
    assert.match(await region.innerText(), /6,562,500\.00.*6,907,894\.74/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-09-30#ce-sherritt-governance");
    await region.waitFor();
    await region.getByLabel("Governance event").waitFor();
    assert.equal(await region.locator('option[value="dismissal"]').count(), 0);
    assert.equal(await region.getByRole("heading", { name: /amended note puts/i }).count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The mobile map separates selection from status and keeps its source readable", async () => {
  const { context, page } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  try {
    const graph = page.locator("[data-ce-svg]");
    const current = graph.locator(".is-selected .ce-edge-visible");
    const surrounding = graph.locator(".is-context .ce-edge-visible").first();
    assert.equal(await current.getAttribute("data-state"), "conditional");
    assert.equal(await graph.getAttribute("data-ce-focus-state"), "conditional");
    const light = graph.locator(".ce-focus-light");
    const initialLightX = await light.getAttribute("cx");
    await graph.focus();
    await page.keyboard.press("ArrowRight");
    assert.notEqual(await light.getAttribute("cx"), initialLightX);
    const cue = await page.evaluate(() => {
      const panel = document.querySelector(".ce-focus-strip");
      const colorOf = (selector) => getComputedStyle(document.querySelector(selector)).color;
      const luminance = (color) => {
        const channels = color.match(/\d+(?:\.\d+)?/g).map((component) => {
          const srgb = Number(component) / 255;
          return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
        });
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      };
      const contrast = (front, background) => {
        const [lighter, darker] = [luminance(front), luminance(background)].sort((a, b) => b - a);
        return (lighter + 0.05) / (darker + 0.05);
      };
      const panelColor = getComputedStyle(panel).backgroundColor;
      const selectedStatus = document.querySelector("[data-ce-focus-status]");
      return {
        sourceContrast: contrast(colorOf("[data-ce-focus-source]"), panelColor),
        contextContrast: contrast(colorOf("[data-ce-focus-context]"), panelColor),
        statusContrast: contrast(colorOf("[data-ce-focus-status]"), panelColor),
        statusColor: getComputedStyle(selectedStatus).color,
        statusStripe: getComputedStyle(panel).borderTopColor,
        statusPattern: getComputedStyle(selectedStatus, "::before").borderTopStyle,
        selectionColor: getComputedStyle(document.querySelector(".is-selected .ce-node-key")).stroke,
      };
    });
    assert.ok(Math.min(cue.sourceContrast, cue.contextContrast, cue.statusContrast) >= 4.5);
    assert.equal(cue.statusStripe, await current.evaluate((edge) => getComputedStyle(edge).stroke));
    assert.notEqual(cue.statusStripe, cue.selectionColor);
    assert.notEqual(cue.statusColor, cue.statusStripe, "status text uses a darker shade for the light panel");
    assert.equal(cue.statusPattern, "dashed");
    assert.match(await surrounding.evaluate((edge) => getComputedStyle(edge).markerEnd), /#ce-arrow-context/);
    await page.getByRole("button", { name: "Documented", exact: true }).click();
    const documented = graph.locator(".is-category-match .ce-edge-visible").first();
    assert.match(await documented.evaluate((edge) => getComputedStyle(edge).markerEnd), /#ce-arrow-documented/);
    assert.equal(await current.evaluate((edge) => getComputedStyle(edge).stroke), cue.statusStripe);
    assert.equal(await page.locator("[data-ce-focus-status]").innerText(), "Conditional");
  } finally {
    await context.close();
  }
});

test("Cuban Electric keeps certified claims, blocked cash and a missing market match distinct", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    "?case=cuba&view=data#ce-cuban-electric-assets");
  const panel = page.getByRole("region", { name: "Cuban Electric’s claim, cash and shares" });
  const records = panel.getByRole("combobox", { name: "Cuban Electric records" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    assert.match(await panel.innerText(), /Certified Cuban Electric property loss\s*\$267,568,413\.62/);
    assert.match(await panel.innerText(), /Citibank account reported by ODP\s*\$14,715,778\.38/);
    assert.match(await panel.innerText(), /Moa Bay’s interim consent fees\s*Amount undisclosed/);
    await records.selectOption("chronology");
    assert.match(await panel.innerText(), /1,722 days before/);
    await panel.getByText("The market utility records its initial global lock date").tap();
    assert.match(await panel.innerText(), /lists the CUSIP with that initial lock date/);
    assert.match(await panel.getByRole("link", { name: "PDF p. 2, row 229615109" }).getAttribute("href"), /clearstream/);
    await records.selectOption("market");
    assert.equal(await panel.getByText(/700 shares at \$0\.00 reported fair value/).count(), 4);
    assert.match(await panel.innerText(), /0 exact-symbol matches in 21 files with 61,471 rows/);
    assert.match(await panel.innerText(), /18 sessions before the strike, 1 on December 28 and 2 afterward/);
    assert.match(await panel.innerText(), /18,011 distinct symbol and description rows/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-08-30#ce-cuban-electric-assets");
    await records.selectOption("market");
    assert.equal(await panel.getByText(/700 shares at \$0\.00 reported fair value/).count(), 2);
    assert.doesNotMatch(await panel.innerText(), /FINRA files for the historical symbol CGAR/);
    assert.doesNotMatch(await panel.innerText(), /18,011 distinct symbol and description rows/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The licensing chronology keeps assurance, application and approval dates distinct", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    "?case=cuba&view=data#ce-licensing-clock");
  const panel = page.getByRole("region", { name: "What did U.S. agencies authorize?" });
  const trail = panel.getByRole("combobox", { name: "Licensing trail" });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading"));
    await trail.selectOption("Rival consortium");
    assert.match(await panel.getByRole("status").innerText(), /3 records/);
    assert.equal(await panel.getByText("79 days", { exact: true }).count(), 1);
    assert.equal(await panel.getByText("42 days", { exact: true }).count(), 1);
    await panel.getByText("Noteholders give the June 26 bid date and describe State’s letter", { exact: false }).click();
    assert.match(await panel.innerText(), /The source puts the event on 2026-06-26/);
    assert.match(await panel.getByRole("link", { name: /opening and paragraphs/i }).getAttribute("href"), /302846028/);
    await trail.selectOption("Sherritt and Moa Bay");
    assert.equal(await panel.getByText("26 days", { exact: true }).count(), 1);
    assert.equal(await panel.getByText("71 days", { exact: true }).count(), 1);
    await trail.selectOption("Antilles and GEM");
    assert.equal(await panel.getByText("46 days", { exact: true }).count(), 1);
    await panel.getByText("Antilles says OFAC allows talks on a contingent contract").click();
    assert.match(await panel.innerText(), /gives neither the confirmation date nor the formal disposition/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-08-06#ce-licensing-clock");
    await trail.selectOption("Rival consortium");
    assert.match(await panel.getByRole("status").innerText(), /1 record/);
    assert.match(await panel.innerText(), /Noteholders acknowledge an alternate bid/);
    assert.doesNotMatch(await panel.innerText(), /79 days|42 days|describe State’s letter/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-10-19#ce-licensing-clock");
    await trail.waitFor();
    assert.doesNotMatch(await panel.innerText(), /26 days|Sherritt reports fuel and supplier authorization/);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-10-20#ce-licensing-clock");
    await trail.selectOption("Sherritt and Moa Bay");
    assert.match(await panel.innerText(), /26 days/);
    assert.doesNotMatch(await panel.innerText(), /71 days/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The rival bid panel separates the Aethon funding, closing and FEC receipts", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 } },
    "?case=cuba&view=data#ce-rival-capital");
  try {
    const region = page.getByRole("region", { name: "Who backed the rival Sherritt bid?" });
    await region.waitFor();
    await waitForPanelHeading(page, region.getByRole("heading", { name: "Who backed the rival Sherritt bid?" }));
    assert.match(await region.innerText(), /18 days after the June 26 submission.*27 days after/s);
    await region.getByLabel("Funding record").selectOption({ label: "Mar 31 · JBIC signs acquisition loan agreements" });
    assert.match(await region.innerText(), /Event dated Mar 31. Cited record dated Apr 13/);
    await region.getByText("Mitsubishi’s purchase price and acquisition financing").click();
    assert.match(await region.innerText(), /2,375,000,000.*833\.352 billion/s);
    await region.getByText("Federal campaign receipt comparison").click();
    assert.match(await region.innerText(), /14,000.*11,200.*2,800.*57,500/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-07-14#ce-rival-capital");
    await region.waitFor();
    await region.getByLabel("Funding record").waitFor();
    assert.doesNotMatch(await region.innerText(), /completed the Aethon acquisition|18 days after|Chota Capital/);
    assert.equal(await region.getByText("Federal campaign receipt comparison").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The mobile copper explorer links import origins, disclosed filings and the market window", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true },
    "?case=copper-tariff&view=data#ce-copper-tariff");
  try {
    const panel = page.getByRole("region", { name: "The refined copper tariff" });
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    assert.match(await panel.locator(".ce-copper-summary").innerText(), /\$24,243,173,466/);
    const origin = panel.getByRole("button", { name: /Democratic Republic of the Congo/ });
    await origin.tap();
    assert.equal(await origin.getAttribute("aria-pressed"), "true");
    assert.match(await panel.locator(".ce-copper-country-detail").innerText(), /4,923,959,365/);
    await panel.getByLabel("Tariff classification").selectOption("74031100");
    assert.match(await panel.locator(".ce-copper-summary").innerText(), /23,982,510,092/);
    await panel.getByRole("button", { name: "Holdings" }).tap();
    assert.match(await panel.innerText(), /382,007–\$830,000.*32,004–\$130,000/s);
    assert.match(await panel.getByRole("link", { name: /PDF p\. 28, row 871/ }).getAttribute("href"), /405E4EC4.*#page=28$/);
    await panel.getByRole("button", { name: "Market" }).tap();
    assert.match(await panel.innerText(), /\+11\.31%.*\+12\.69%.*1 of the preceding 40/s);
    const closed = panel.getByRole("region", { name: "Completed December 31 session" });
    assert.match(await closed.innerText(), /56\.27.*\+12\.47%.*42,397,556.*0 of the preceding 40.*56\.29.*42,394,553/s);
    await panel.getByLabel("Security").selectOption("TMQ");
    assert.match(await closed.innerText(), /1\.44.*\+13\.39%.*3,471,080.*completed opening gap.*\+7\.87%/s);
    await panel.getByLabel("Security").selectOption("SPY");
    assert.match(await panel.innerText(), /[-−]0\.18%.*[-−]1\.31%/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=copper-tariff&view=data&through=2026-12-30#ce-copper-tariff");
    await panel.getByText(/comparison was compiled on December 31/).waitFor();
    assert.equal(await panel.getByLabel("Tariff classification").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Copper futures positions distinguish July reactions from the December pre-announcement snapshot", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true },
    "?case=copper-tariff&view=data#ce-copper-positioning");
  try {
    const panel = page.getByRole("region", { name: "Copper futures around the tariff announcements" });
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    assert.match(await panel.innerText(), /\+17,951.*\+5,848.*1 of the preceding 26.*\+13\.12%/s);
    await panel.getByLabel("Position report").selectOption("Combined");
    assert.match(await panel.innerText(), /\+26,078.*\+26,077/s);
    await panel.getByLabel("Policy announcement").selectOption("july-scope");
    assert.match(await panel.innerText(), /[-−]21,189.*[-−]22\.05%/s);
    await panel.getByLabel("Policy announcement").selectOption("december-scope");
    assert.match(await panel.innerText(), /[-−]1,239.*Dec 21 to Dec 28.*precede the December 30/s);
    await panel.getByText("The closed Susquehanna inquiry", { exact: true }).tap();
    assert.match(await panel.innerText(), /found no evidence of wrongdoing/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(base + path + "?case=copper-tariff&view=data&through=2025-07-12#ce-copper-positioning");
    await panel.getByLabel("Policy announcement").waitFor();
    assert.equal(await panel.getByLabel("Policy announcement").locator("option").count(), 1);
    assert.equal(await panel.getByText("The closed Susquehanna inquiry", { exact: true }).count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The copper tape locates the volume surge after the White House publication time", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true },
    "?case=copper-tariff&view=data#ce-copper-venues");
  try {
    const panel = page.getByRole("region", { name: "Trading around the copper tariff release" });
    await waitForPanelHeading(page, panel.getByRole("heading", { level: 3 }));
    assert.match(await panel.innerText(), /9:39:01 p\.m.*352\.49.*122,775\.59.*9 of 24.*26\.5 times/s);
    const comparison = panel.getByText("Matched overnight sessions", { exact: true });
    await comparison.tap();
    assert.equal(await panel.locator(".ce-copper-venue-baselines li").count(), 24);
    const minuteBars = panel.getByRole("group", { name: /Contract volume by time/ });
    assert.equal(await minuteBars.getByRole("button").count(), 12);
    await minuteBars.getByRole("button").nth(6).tap();
    assert.match(await panel.locator(".ce-copper-minute-caption").innerText(), /9:40:00 PM to 10:10:00 PM Eastern/);
    await panel.getByLabel("Copper price threshold").selectOption("KXCOPPERD-26DEC3117-T5.90");
    assert.match(await panel.locator(".ce-copper-tape").innerText(), /fills/);
    await panel.getByLabel("Prediction-market contract", { exact: true }).selectOption("KXCOPPERW-26DEC3117");
    assert.match(await panel.innerText(), /353\.34.*146,077\.09/s);
    await panel.getByLabel("Prediction-market contract", { exact: true }).selectOption("3029903");
    assert.match(await panel.innerText(), /0 fills.*150 shares.*8544\.49\.3040/s);
    assert.equal(await panel.getByLabel("Copper price threshold").isVisible(), false);
    await panel.getByLabel("Prediction-market contract", { exact: true }).selectOption("562312");
    assert.match(await panel.innerText(), /11 a\.m.–2 p\.m\..*9 fills.*92\.49¢ for No/s);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Canada auto tools compare annex lines, content bases and nearby market rules on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=canada-auto&view=data#ce-canada-auto");
  const panel = page.getByRole("region", { name: "Canadian auto tariffs and import exposure", exact: true });
  try {
    await waitForPanelHeading(page, panel.getByRole("heading", { name: "Canadian auto tariffs and import exposure" }));
    assert.match(await panel.innerText(), /\$22,955,634,744/);
    assert.match(await panel.innerText(), /Annex lines\s+33/);
    await panel.getByLabel("Product lines").selectOption("core automobile parts");
    await panel.getByLabel("Import period").selectOption("oct");
    assert.match(await panel.innerText(), /\$446,620,314/);
    assert.match(await panel.innerText(), /Annex lines\s+21/);
    await panel.getByText("Inspect the matching ten-digit codes", { exact: true }).tap();
    await panel.getByLabel("Annex line", { exact: true }).selectOption("87060003");
    assert.match(await panel.innerText(), /no matching commodity code/);
    assert.match(await panel.innerText(), /Earlier 25% rate\s+\$6,000/);
    assert.match(await panel.innerText(), /Announced 35% rate\s+\$8,400/);
    assert.match(await panel.innerText(), /20% on non-U.S. content\s+\$4,800/);
    await panel.getByLabel("Preferential USMCA treatment").selectOption("no");
    assert.match(await panel.innerText(), /Announced 35% rate\s+\$14,000/);
    assert.equal(await panel.getByText("If approved · 20% on non-U.S. content").count(), 0);
    const market = panel.getByRole("region", { name: "Trading around the auto announcements", exact: true });
    assert.match(await market.innerText(), /180 contracts · 2 fills/);
    assert.match(await market.innerText(), /8,355 contracts · 22 fills/);
    assert.match(await market.innerText(), /4:17:20 p\.m\./);
    await market.getByText("Compare 15 previous days at the same clock time").tap();
    await market.getByRole("button", { name: "2026-12-30 · 0 contracts · 0 fills" }).tap();
    assert.match(await market.locator(".ce-auto-market-days + [aria-live]").innerText(), /2026-12-30/);
    await market.getByLabel("Contract", { exact: true }).selectOption("3840852");
    assert.match(await market.innerText(), /3,812.99 contracts · 4 fills/);
    assert.match(await market.innerText(), /accept a qualifying agreement/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    const disclosures = panel.getByRole("region", { name: "Reported trades in exposed issuers", exact: true });
    assert.match(await disclosures.innerText(), /21 reviewed rows in 7 reports/);
    await disclosures.getByLabel("Issuer in OGE reports").selectOption("gm");
    await disclosures.getByText("Read each disclosure row").tap();
    assert.match(await disclosures.innerText(), /2026-03-24 · purchase · Debt · \$1,000,001–\$5,000,000/);
    assert.match(await disclosures.getByRole("link", { name: "OGE 2026-04-25, page 6, row 146" }).getAttribute("href"), /#page=6$/);
    await page.getByLabel("Known by date").fill("2026-12-30");
    await market.waitFor({ state: "detached" });
    assert.match(await disclosures.innerText(), /21 reviewed rows in 7 reports/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Canada capacity tool reproduces Blood scenarios and accepts independent mobile inputs", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=canada-auto&view=data#ce-canada-auto-capacity");
  try {
    const panel = page.getByRole("region", { name: "Model the capacity expansion allowance", exact: true });
    await waitForPanelHeading(page, panel.getByRole("heading"));
    assert.match(await panel.innerText(), /240,000/);
    assert.match(await panel.innerText(), /1,300,000/);
    await panel.getByLabel("Company project").selectOption("toyota-san-antonio");
    assert.match(await panel.innerText(), /Baja California/);
    const response = await context.request.get(base + "/data/cuba-evidence/canada-auto-capacity.json");
    const { results } = await response.json();
    const format = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
    const metric = (label) => panel.locator("dt").getByText(label, { exact: true }).locator("xpath=following-sibling::dd");
    const preset = panel.getByLabel("Illustrative scenario");
    const fields = {
      "Baseline duty per entry": "baseline_duty_per_entry_cents",
      "Duty per entry with hypothetical approval": "relief_duty_per_entry_cents",
      "Annual duty reduction": "annual_gross_change_cents",
      "Total duty reduction": "period_gross_change_cents",
    };
    for (const [index, result] of results.entries()) {
      await preset.selectOption(String(index));
      assert.equal(await metric("Modeled eligible entries per year").innerText(),
        result.modeled_eligible_entries.toLocaleString("en-US"));
      for (const [label, key] of Object.entries(fields)) {
        assert.equal(await metric(label).innerText(), format.format(result[key] / 100));
      }
      if (result.scenario.cumulative_cap_cents != null) {
        assert.equal(await metric("Total reduction after modeled cap").innerText(),
          format.format(result.period_after_cap_change_cents / 100));
      }
    }
    await preset.selectOption("0");
    await panel.getByLabel("Hypothetical net U.S. capacity per year").fill("17750");
    assert.equal(await preset.inputValue(), "custom");
    assert.equal(await metric("Annual duty reduction").innerText(), "$63,900,000.00");
    await panel.getByLabel("Optional total cap (USD)").fill("100000000");
    assert.equal(await metric("Total reduction after modeled cap").innerText(), "$100,000,000.00");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.getByLabel("Known by date").fill("2026-12-30");
    await panel.waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Canada trade audit keeps the Canadian Press clock, precise rate headline and later fills distinct", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true },
    "?case=canada-auto&view=data#ce-canada-auto-markets");
  const market = page.getByRole("region", { name: "Trading around the auto announcements", exact: true });
  try {
    await waitForPanelHeading(page, market.getByRole("heading", { name: "Trading around the auto announcements" }));
    await market.getByText("Publication clocks in Eastern time").tap();
    assert.match(await market.innerText(), /3:17 p\.m\..*4:16 p\.m\..*4:17:20 p\.m\./s);
    assert.match(await market.getByRole("link", { name: "See the earlier report in the network" }).getAttribute("href"),
      /item=canada-auto-cp-reported-delay/);
    await market.getByLabel("News clock", { exact: true }).selectOption("press");
    await market.getByText("Compare 14 previous days at the same clock time").waitFor();
    assert.match(await market.innerText(), /Recorded CityNews revision minute\s+180 contracts · 2 fills/);
    assert.match(await market.innerText(), /4:16:27 p\.m\..*order relative to the revision is unresolved/s);
    await market.getByText("Trading after the first hour", { exact: true }).tap();
    await market.getByText(/5,543 contracts · 8 fills from 5:30 to 9:50/).waitFor();
    assert.match(await market.innerText(), /Seven No-initiated fills at 7:11 p\.m\. totaled 5,031 contracts/);
    assert.match(await market.innerText(), /check just after midnight found no reported executions/);
    await market.getByLabel("Contract", { exact: true }).selectOption("3840852");
    await market.getByText(/1,707\.38 shares · 4 fills from 5:30 to 9:50/).waitFor();
    assert.match(await market.innerText(), /three Yes sales and one No buy/);
    assert.match(await market.innerText(), /3,812\.99 contracts · 4 fills/);
    assert.match(await market.innerText(), /largest volume in a prior matched interval was 16\.3 shares/);
    await market.getByLabel("News clock", { exact: true }).selectOption("wire");
    await market.getByText("Compare 15 previous days at the same clock time").waitFor();
    assert.match(await market.innerText(), /largest volume in a prior same-clock window was 45 contracts/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Canada lobbying screen respects public dates and links the reported relationship", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=canada-auto&view=data#ce-canada-auto-lobbying");
  try {
    const panel = page.getByRole("region", { name: "Lobbying before the auto proclamations" });
    await waitForPanelHeading(page, panel.getByRole("heading"));
    const audit = await (await context.request.get(base + "/data/cuba-evidence/canada-auto-lobbying.json")).json();
    assert.match(await panel.innerText(), new RegExp(`Latest filings available by cutoff\\s+${audit.totals.selected_quarters}`));
    assert.match(await panel.innerText(), /In-house expenses\s+\$86,284,151/);
    assert.match(await panel.innerText(), /Outside firm income\s+\$13,380,000/);
    assert.match(await panel.innerText(), /Subcontract income\s+\$320,000/);
    await panel.getByLabel("Lobbying client group").selectOption("honda");
    await panel.getByLabel("Lobbying reporting quarter").selectOption("2026-3");
    await panel.getByLabel("Topic named in filing").selectOption("Section 232");
    assert.match(await panel.innerText(), /In-house expenses\s+\$520,000/);
    assert.match(await panel.innerText(), /Outside firm income\s+\$70,000/);
    await panel.getByText("Read 2 original filing links").tap();
    await panel.getByText("Government bodies named alongside matched issues").tap();
    assert.match(await panel.innerText(), /Commerce, Dept of \(DOC\) · \d filings/);
    const relationship = panel.getByRole("link", { name: "See the relationship in the network" });
    assert.match(await relationship.getAttribute("href"), /item=canada-auto-honda-lda-q3-edge/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await relationship.tap();
    await page.locator(".ce-edge-group.is-selected").waitFor();
    assert.match(await page.locator("[data-ce-focus]").innerText(), /American Honda Motor/);
    await page.goto(base + path + "?case=canada-auto&view=data&through=2026-10-19#ce-canada-auto-lobbying");
    await panel.getByLabel("Lobbying client group").selectOption("honda");
    await panel.getByLabel("Lobbying reporting quarter").selectOption("2026-3");
    await panel.getByLabel("Topic named in filing").selectOption("Section 232");
    assert.match(await panel.innerText(), /Latest filings available by cutoff\s+1/);
    assert.doesNotMatch(await panel.innerText(), /\$520,000/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Toyota credit transaction leads to the dated OGE row and the network", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=canada-auto&view=data#ce-canada-auto-disclosures");
  try {
    const panel = page.getByRole("region", { name: "Reported trades in exposed issuers", exact: true });
    await panel.getByLabel("Issuer in OGE reports").selectOption("toyota-credit");
    await panel.getByText("Read each disclosure row").tap();
    assert.match(await panel.innerText(), /2026-03-26 · purchase · Debt · \$250,001–\$500,000/);
    assert.match(await panel.getByRole("link", { name: "OGE 2026-04-25, page 5, row 105" }).getAttribute("href"), /#page=5$/);
    await panel.getByRole("link", { name: "See the bond purchase in the network" }).tap();
    await page.locator(".ce-edge-group.is-selected").waitFor();
    assert.match(await page.locator("[data-ce-focus]").innerText(), /Toyota Motor Credit Corporation/);
    await page.goto(base + path + "?case=canada-auto&view=data&through=2026-04-24#ce-canada-auto-disclosures");
    await panel.getByLabel("Issuer in OGE reports").selectOption("toyota-credit");
    assert.match(await panel.innerText(), /0 reviewed rows/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("TechMet separates the successor loan subsidy, corrected ownership, and London volume ranks", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=techmet&view=data#ce-techmet-finance");
  try {
    const panel = page.getByRole("region", { name: "Trace TechMet’s financing and ownership" });
    await panel.waitFor({ state: "visible" });
    const view = panel.getByLabel("TechMet research view");
    assert.match(await panel.innerText(), /\$29,997,750/);
    await panel.getByLabel("Federal award").selectOption("9100000516");
    assert.match(await panel.innerText(), /\$13,333,333[\s\S]*\$611,999\.98/);
    await view.selectOption("ownership");
    assert.match(await panel.innerText(), /403,074,987[\s\S]*483,435,314[\s\S]*83\.38%/);
    await panel.getByLabel("Share register or account date").selectOption("original-confirmation-2026");
    assert.match(await panel.innerText(), /483,235,314/);
    await view.selectOption("market");
    assert.match(await panel.innerText(), /3,384,676 · rank 1 of 21/);
    await panel.getByLabel("Compare earlier full sessions").selectOption("2");
    assert.match(await panel.innerText(), /3,384,676 · rank 3 of 81/);
    await panel.getByLabel("London trading event").selectOption("2026-12-29");
    assert.match(await panel.innerText(), /1,927,878 · rank 8 of 93/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    const { height } = await view.boundingBox();
    assert.ok(height >= 44);
    assert.deepEqual(errors, []);

    await page.goto(base + path + "?case=techmet&view=data&through=2026-07-01#ce-techmet-finance");
    await panel.waitFor({ state: "visible" });
    assert.deepEqual(await view.locator("option").allTextContents(), ["Brazilian Nickel shares"]);
    assert.match(await panel.innerText(), /483,235,314/);
    assert.doesNotMatch(await panel.innerText(), /483,435,314|71,303,880/);
  } finally {
    await context.close();
  }
});

test("Project Vault keeps the EXIM ceiling, first draw, conflict records and trading ranks distinct", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=drc&view=data#ce-vault-credit");
  try {
    const panel = page.getByRole("region", { name: "Project Vault’s loan, suppliers and safeguards" });
    await panel.waitFor();
    const view = panel.getByLabel("Project Vault research view");
    assert.match(await panel.innerText(), /\$10,000,000,000[\s\S]*\$962,000,000[\s\S]*9\.62%/);
    await panel.getByLabel("Agency authorization record").selectOption("07300117XXAA03");
    assert.match(await panel.innerText(), /Approved amount field\s+\$8,200,000,000[\s\S]*Disbursed amount field\s+\$0/);
    assert.match(await panel.innerText(), /\$18,200,000,000[\s\S]*\$8,200,000[\s\S]*\$8,200,000,000/);
    await view.selectOption("oversight");
    assert.match(await panel.innerText(), /whether he formally recused/);
    assert.ok(await panel.getByRole("link", { name: "Trace Washburne’s connection to the former Mercuria executive" }).isVisible());
    await view.selectOption("market");
    assert.match(await panel.innerText(), /39,804,470 · rank 9 of 21/);
    await panel.getByLabel("Earlier London sessions").selectOption("2");
    assert.match(await panel.innerText(), /rank 36 of 82/);
    await panel.getByLabel("Glencore trading session").selectOption("2026-09-24");
    assert.notEqual(await panel.locator(".ce-glencore-spark [data-selected]").getAttribute("data-session"), "2026-09-23");
    assert.match(await panel.innerText(), /Glencore close and daily return/);
    await view.selectOption("law");
    assert.match(await panel.innerText(), /excludes authorizations before Mar 30, 2027/);
    await panel.getByLabel("Hypothetical authorization date").selectOption("2027-03-30");
    assert.match(await panel.innerText(), /Under these assumptions, §317 prohibits/);
    await panel.getByLabel("Hypothetical covered individual’s stake").selectOption("listed");
    assert.match(await panel.innerText(), /The S&P 500 exception applies to the dollar test/);
    assert.ok((await view.boundingBox()).height >= 44);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace EXIM financing to Mercuria Metals America" }).tap();
    await page.locator("[data-ce-svg].has-ce-path").waitFor({ state: "visible" });
    assert.ok(await page.locator("[data-ce-svg] .ce-edge-group.is-path").count() >= 2);

    await page.goto(base + path + "?case=drc&view=data&through=2026-06-13#ce-vault-credit");
    await panel.waitFor();
    assert.deepEqual(await view.locator("option").allTextContents(),
      ["Federal loan and first borrowing", "Supplier selection and oversight"]);
    assert.doesNotMatch(await panel.innerText(), /\$962,000,000|\$18,200,000,000/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Kazakhstan shows the disclosed holder, conditional equity and separate trading tapes", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    "?case=kazakhstan&view=data#ce-kazakhstan-tungsten");
  try {
    const panel = page.getByRole("region", { name: "Who financed Kazakhstan’s tungsten deal?" });
    const view = panel.getByLabel("Kazakhstan research view");
    assert.match(await panel.innerText(), /\$65,000,000/);
    assert.ok((await view.boundingBox()).height >= 44);
    await view.selectOption("filings");
    assert.match(await panel.innerText(), /1,675,788 Skyline Class A shares/);
    await panel.getByLabel("Ownership filing or report").selectOption("kaz-qle-trump-notes");
    assert.match(await panel.innerText(), /US\$64\.3 million initial convertible-note agreement/);
    await view.selectOption("scenario");
    assert.match(await panel.innerText(), /\$511,959,640/);
    await panel.getByLabel("Assumed Cove Kaz price per share").selectOption("400");
    assert.match(await panel.innerText(), /\$255,979,820/);
    await view.selectOption("market");
    assert.match(await panel.innerText(), /35,209,300 · rank 1 of 61/);
    await panel.getByLabel("Earlier full sessions").selectOption("2");
    assert.match(await panel.innerText(), /35,209,300 · rank 2 of 322/);
    await panel.getByLabel("Event date").selectOption("2025-09-22");
    assert.match(await panel.innerText(), /7,688,900 · rank 2 of 36/);
    assert.match(await panel.innerText(), /8:38:08 a\.m\. Eastern/);
    await view.selectOption("kalshi");
    assert.match(await panel.innerText(), /100,268\.69 contracts in 11 fills/);
    await panel.getByLabel("Kalshi trades", { exact: true }).selectOption("block");
    assert.match(await panel.innerText(), /100,000 contracts in 4 fills/);
    await panel.getByText("Read the time, threshold and price for each fill").tap();
    assert.match(await panel.innerText(), /22:38:38 UTC/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await panel.getByRole("link", { name: "Trace Dominari’s reported voting power to the mine" }).tap();
    await page.locator("[data-ce-svg].has-ce-path").waitFor();
    assert.ok(await page.locator("[data-ce-svg] .ce-edge-group.is-path").count() >= 4);
    await page.goto(base + path + "?case=kazakhstan&view=data&through=2025-09-22#ce-kazakhstan-tungsten");
    await view.selectOption("filings");
    const options = await panel.getByLabel("Ownership filing or report").locator("option").allTextContents();
    assert.deepEqual(options, ["August purchase agreement", "Quantum Leap Energy’s voting control"]);
    await view.selectOption("market");
    await panel.getByLabel("Event date").selectOption("2025-09-22");
    assert.match(await panel.innerText(), /8:38:08 a\.m\. Eastern/);
    assert.doesNotMatch(await panel.innerText(), /later reported a Tokayev/);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The follow-up Cuba tape uses matched clocks, the right side and different settlement rules", async () => {
  const { context, page, errors } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    "?case=cuba&view=data#ce-cuba-followup-strikes");
  try {
    const panel = page.getByRole("region", { name: "What did traders price after the strike?" });
    const market = panel.getByRole("combobox", { name: "Contract", exact: true });
    assert.match(await panel.innerText(), /9,415\.73 shares · 10 fills/);
    assert.match(await panel.innerText(), /Rank 1 of 67/);
    assert.ok((await market.boundingBox()).height >= 44);
    await panel.getByText("Follow the earlier strike-buying addresses").tap();
    assert.match(await panel.innerText(), /8 of the 32 addresses/);
    await panel.getByLabel("Minutes before and after").selectOption("30");
    assert.doesNotMatch(await panel.innerText(), /Rank 1 of 67/);
    await panel.getByLabel("Public release").selectOption("ap");
    assert.match(await panel.innerText(), /Other public releases inside this window/);
    assert.match(await panel.innerText(), /White House publishes the enforcement memo/);
    await market.selectOption("8102656");
    assert.match(await panel.innerText(), /41\.0¢/);
    await market.selectOption("KXTRADEDEALCUBA-27-B270101");
    assert.match(await panel.innerText(), /Exchange settlement\s*No/);
    await market.selectOption("KXMEXCUBOIL-27-27FEB01");
    assert.match(await panel.innerText(), /cargo to depart Mexico/);
    await panel.getByText("Compare Pemex’s actual reported exports").tap();
    assert.match(await panel.innerText(), /MXN 256\.2m · 256\.2m · 256\.2m/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await panel.getByRole("link", { name: "Trace the Pemex fuel relationship" }).tap();
    await page.locator("[data-ce-svg].has-ce-path").waitFor();
    assert.ok(await page.locator("[data-ce-svg] .ce-edge-group.is-path").count() >= 2);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-31#ce-cuba-followup-strikes");
    await panel.getByText("This comparison uses tapes captured on January 1, 2027.").waitFor();
    assert.equal(await market.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Vulcan tool keeps payments, market ranks, filing flags and publication cutoffs distinct", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
  }, "?case=vulcan&view=data#ce-vulcan-financing");
  try {
    const panel = page.getByRole("region", { name: "What did Vulcan and ReElement receive?" });
    const view = panel.getByLabel("Vulcan research view");
    await panel.getByText("$35M · Payment reported", { exact: true }).waitFor();
    await panel.getByLabel("Financing recipient").selectOption("ReElement");
    assert.match(await panel.innerText(), /\$25M · Award announced/);
    assert.equal(await panel.getByText("$35M · Payment reported", { exact: true }).count(), 0);

    await view.selectOption("comparison");
    assert.match(await panel.innerText(), /18 of 24 payments/);
    assert.match(await panel.innerText(), /25% of the milestone payments differed/);
    await panel.getByLabel("CHIPS comparison").selectOption("intel");
    assert.match(await panel.innerText(), /\$7,865,000,000 in eligible costs/);

    await view.selectOption("accounts");
    assert.match(await panel.innerText(), /About 17% · \$27,175,962/);
    assert.match(await panel.innerText(), /\$9,043,954/);
    await panel.getByLabel("Accounts through").selectOption("2025-12-31");
    assert.match(await panel.innerText(), /About 19% · \$28,263,735/);

    await view.selectOption("market");
    assert.match(await panel.innerText(), /49,609,520 shares · rank 1 of 61/);
    await panel.getByLabel("Earlier full sessions").selectOption("2");
    assert.match(await panel.innerText(), /rank 1 of 66/);
    await panel.getByLabel("Public event").selectOption("2026-01-05");
    await panel.getByLabel("Earlier full sessions").selectOption("0");
    assert.match(await panel.innerText(), /8,665,204 shares · rank 1 of 21/);
    await panel.getByLabel("Earlier full sessions").selectOption("1");
    assert.match(await panel.innerText(), /8,665,204 shares · rank 20 of 61/);
    const bar = panel.getByRole("group", { name: "AREC daily share volume" })
      .getByRole("button", { pressed: true });
    assert.ok((await bar.boundingBox()).height >= 44);

    await panel.getByLabel("Public event").selectOption("2026-12-28");
    assert.match(await panel.innerText(), /5,435,517 shares · rank 4 of 61/);
    await panel.getByRole("link", { name: "AREC’s December 29 Nasdaq compliance release" }).waitFor();

    await view.selectOption("sales");
    assert.match(await panel.innerText(), /1,607,973 shares · \$6,519,163.32 gross/);
    assert.match(await panel.innerText(), /1,564,818 shares · \$6,344,611.77 gross/);
    await panel.getByLabel("Form 4 transaction date").selectOption("2025-11-07");
    assert.match(await panel.innerText(), /589,263 shares/);
    await panel.getByText("Inspect filing balances and conflicting fields").tap();
    assert.match(await panel.innerText(), /3,155 shares at \$4.01 marked A while the balance fell/);

    await page.getByLabel("Known by date").fill("2025-11-05");
    assert.equal(await view.getByRole("option", { name: "AREC’s stake and related balances" }).count(), 0);
    await view.selectOption("sales");
    await panel.getByText("The reviewed Form 4s had yet to appear by the selected date.").waitFor();
    await page.getByLabel("Known by date").fill("2025-11-06");
    await view.selectOption("sales");
    assert.match(await panel.innerText(), /211,865 shares/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

    await panel.getByRole("link", { name: "Trace ReElement’s offtake with Vulcan" }).tap();
    await page.locator("[data-ce-svg].has-ce-path").waitFor();
    assert.match(page.url(), /entity=reelement-technologies.*to=vulcan-elements/);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test("The Hadrian tool links Army actions, portfolio disclosures and the first session after the story", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
  }, "?case=hadrian&view=data#ce-hadrian-financing");
  try {
    const panel = page.getByRole("region", { name: "What did Hadrian receive?" });
    const view = panel.getByLabel("Hadrian research view");
    await panel.getByText("Cumulative obligation", { exact: true }).waitFor();
    await panel.getByLabel("Army contract action").selectOption("2");
    assert.match(await panel.innerText(), /\$50,157,000/);
    await panel.getByLabel("Army contract action").selectOption("3");
    assert.match(await panel.innerText(), /\$79,436,000/);
    await panel.getByLabel("Public financing record").selectOption("navy");
    assert.match(await panel.innerText(), /\$900,000,000/);
    assert.match(await panel.innerText(), /37\.5%/);

    await view.selectOption("offerings");
    await panel.getByLabel("SEC offering notice").selectOption("0002151832-26-000001");
    assert.match(await panel.innerText(), /\$50,000,000 · 4 investors/);

    await view.selectOption("holdings");
    assert.match(await panel.innerText(), /\$3,484,000 at \$800,000 cost/);
    await panel.getByLabel("Portfolio holder").selectOption("T. Rowe Price Science & Technology Fund");
    assert.match(await panel.innerText(), /\$101,829,000 at \$24,587,000 cost/);
    assert.match(await panel.innerText(), /\$38,733,000 reported value/);

    await view.selectOption("market");
    assert.equal(await panel.getByLabel("Trading session").inputValue(), "2026-11-25");
    assert.match(await panel.innerText(), /1,157,929 shares · rank 13 of 61/);
    assert.match(await panel.innerText(), /18:00:00 ET, after the regular close/);
    await panel.getByLabel("Public event").selectOption("2026-11-24");
    assert.match(await panel.innerText(), /842,771 shares · rank 36 of 61/);

    await view.selectOption("catalogs");
    assert.match(await panel.innerText(), /7,837 market rows/);
    await panel.getByLabel("Prediction-market catalog").selectOption("us");
    assert.match(await panel.innerText(), /40 event rows/);
    await panel.getByLabel("Prediction-market catalog").selectOption("kalshi");
    assert.match(await panel.innerText(), /0 of 18,557 series/);

    await page.getByLabel("Known by date").fill("2026-11-23");
    await panel.getByLabel("Hadrian research view").selectOption("holdings");
    assert.equal(await panel.getByLabel("Portfolio holder").getByRole("option", { name: /T. Rowe Price/ }).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await panel.getByRole("link", { name: "Inspect disclosed ownership links" }).tap();
    await page.locator("[data-ce-svg].has-ce-path").waitFor();
    assert.match(page.url(), /entity=trinity-capital.*to=hadrian-automation/);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test("The Cuba profile screen changes cohort thresholds and uses the pre-impact clock", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-fresh-cohort");
  try {
    const panel = page.getByRole("region", { name: "How many new accounts held Cuba strike bets?" });
    const chart = panel.getByRole("group", { name: "Compare cohort counts by cutoff" });
    await chart.getByRole("button", { name: "Written statement, 54 accounts" }).waitFor();
    assert.equal(await chart.getByRole("button").count(), 10);
    for (const control of await panel.getByRole("combobox").all()) {
      assert.ok((await control.boundingBox()).height >= 44);
    }
    assert.equal(await chart.getByRole("button", { name: "Written statement, 54 accounts" }).getAttribute("aria-pressed"), "true");
    assert.match(await panel.innerText(), /adds 20 accounts/);
    assert.match(await panel.innerText(), /including 31 whose trades cleared both floors/);
    await chart.getByRole("button", { name: "Reported impact, 54 accounts" }).tap();
    assert.match(await panel.innerText(), /1:57:00 AM/);
    await panel.getByLabel("Profile age", { exact: true }).selectOption("recent");
    assert.equal(await chart.getByRole("button", { name: "Reported impact, 42 accounts" }).getAttribute("aria-pressed"), "true");
    await panel.getByLabel("Profile age", { exact: true }).selectOption("any");
    await panel.getByLabel("Position minimum", { exact: true }).selectOption("retained_minimum");
    assert.equal(await chart.getByRole("button", { name: "Reported impact, 53 accounts" }).getAttribute("aria-pressed"), "true");
    assert.match(await panel.innerText(), /1 additional late-period account could clear/);
    await panel.getByLabel("Position minimum", { exact: true }).selectOption("any_positive");
    assert.equal(await chart.getByRole("button", { name: "Reported impact, 144 accounts" }).getAttribute("aria-pressed"), "true");
    await panel.getByLabel("Position minimum", { exact: true }).selectOption("material");
    await panel.getByLabel("Position record", { exact: true }).selectOption("tape");
    assert.equal(await chart.getByRole("button", { name: "Reported impact, 56 accounts" }).getAttribute("aria-pressed"), "true");
    await chart.getByRole("button", { name: /December 27, same clock/ }).tap();
    assert.match(await panel.innerText(), /Dec 27.*2:08:03 AM/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.getByLabel("Known by date").fill("2026-12-31");
    await panel.waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Matched Cuba contracts expose missing age data and change both timing and purchase thresholds", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-profile-panel");
  try {
    const panel = page.getByRole("region", { name: "Were new buyers concentrated in the strike contract?" });
    const chart = panel.getByRole("group", { name: "Compare young accounts across contracts" });
    const strike = chart.getByRole("button", { name: /^U\.S\. strike,/ });
    await strike.waitFor();
    assert.equal(await chart.getByRole("button").count(), 5);
    assert.equal(await strike.getAttribute("aria-pressed"), "true");
    for (const control of await panel.getByRole("combobox").all()) {
      assert.ok((await control.boundingBox()).height >= 44);
    }
    const firstRate = await strike.getAttribute("aria-label");
    assert.match(await panel.innerText(), /191/);
    await panel.getByLabel("Account age at first buy", { exact: true }).selectOption("hour");
    assert.notEqual(await strike.getAttribute("aria-label"), firstRate);
    await panel.getByLabel("Chart measure", { exact: true }).selectOption("gross");
    assert.match(await panel.innerText(), /Gross purchases by dated new profiles/);
    await chart.getByRole("button", { name: /^U\.S.–Cuba economic deal,/ }).tap();
    assert.match(await chart.getByRole("button", { pressed: true }).getAttribute("aria-label"), /No qualifying purchases/);
    await panel.getByLabel("Comparison window", { exact: true }).selectOption("post-post");
    assert.match(await panel.innerText(), /4:08:03 AM/);
    assert.match(await panel.getByRole("link", { name: /Open the U.S.–Cuba economic deal contract/ }).getAttribute("href"), /us-x-cuba-economic-deal/);
    await panel.getByLabel("Purchased outcome", { exact: true }).selectOption("outcome");
    await panel.getByLabel("Purchases in the window", { exact: true }).selectOption("any");
    assert.match(await panel.innerText(), /Buyers without a usable date/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The signed Cuba intelligence letter opens from the dated claim and searches across the scanned pages", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=questions&item=strike-motive&through=2026-12-31#ce-explorer");
  try {
    const detail = page.locator("[data-ce-detail]");
    const register = page.locator("[data-ce-list]");
    const letter = detail.getByRole("button", { name: "Context · Joint intelligence letter to Congress on Cuba" });
    const status = detail.getByText("No direct record. Counterevidence linked.", { exact: true }).first();
    await status.waitFor();
    assert.equal(await letter.count(), 0);
    await page.getByLabel("Known by date").fill("2027-01-01");
    await letter.nth(2).waitFor();
    assert.equal(await letter.count(), 3);
    await status.waitFor();
    await letter.nth(2).tap();
    await detail.getByText(/its ability to assess the status of Cuba’s unmanned systems program was limited/).waitFor();
    await detail.getByRole("button", { name: "Search the signed intelligence letter" }).tap();
    await register.getByRole("heading", { name: "Joint intelligence letter to Congress on Cuba" }).waitFor();
    const download = register.getByRole("link", { name: "Download archived PDF (5 pages)" });
    const pdfPath = await download.getAttribute("href");
    assert.equal(pdfPath, "/data/cuba-evidence/documents/cuba-joint-ic-letter.pdf");
    const pdf = await page.request.get(new URL(pdfPath, base).href);
    assert.equal(pdf.status(), 200);
    assert.equal(createHash("sha256").update(await pdf.body()).digest("hex"),
      "c4ba3c1c184e01df93ac0aca75d40b1ce5e4b5ad21565db0ef83f86b14a83d69");

    const search = page.getByRole("searchbox", { name: "Search document text" });
    await search.fill('"ability to assess the status"');
    const passage = register.locator(".ce-document-passage").filter({ has: page.locator("mark") });
    const pageLink = passage.getByRole("link", { name: "Archived PDF page 5", exact: true });
    await pageLink.waitFor();
    assert.match(await pageLink.getAttribute("href"), /cuba-joint-ic-letter\.pdf#page=5$/);
    const citation = passage.locator("[data-ce-passage-link]");
    await page.goto(await citation.getAttribute("href"));
    await page.locator("[data-ce-passage]:focus").getByText(/ability to assess the status/).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.getByRole("button", { name: "Browse linked evidence" }).tap();
    await register.getByText(/four|signed a December 31 letter/i).first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get("document"), "cuba-joint-ic-letter");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Archived Senate PDFs are searchable, page-addressable and distinguishable from citations", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=sources&coverage=pdf&q=December+29+Senate+letter");
  try {
    const register = page.locator("[data-ce-list]");
    const item = register.locator("li").filter({ hasText: "December 29 Senate letter on the Cuba strike" });
    const select = page.getByLabel("Text coverage", { exact: true });
    await item.getByText("Archived PDF and document text", { exact: true }).waitFor();
    assert.equal(await select.inputValue(), "pdf");
    assert.ok((await select.boundingBox()).height >= 44);
    const copy = item.getByRole("link", { name: "Download archived PDF (5 pages)" });
    const pdfPath = await copy.getAttribute("href");
    assert.equal(pdfPath, "/data/cuba-evidence/documents/cuba-oversight-letter.pdf");
    assert.notEqual(await copy.getAttribute("download"), null);

    const pdfResponse = await page.request.get(new URL(pdfPath, base).href);
    assert.equal(pdfResponse.status(), 200);
    const pdf = await pdfResponse.body();
    assert.equal(pdf.subarray(0, 5).toString("ascii"), "%PDF-");
    const manifestResponse = await page.request.get(base + "/data/cuba-evidence/public-documents.json");
    const manifest = await manifestResponse.json();
    const edition = manifest.documents.find(({ source }) => source === "cuba-oversight-letter");
    assert.equal(createHash("sha256").update(pdf).digest("hex"), edition.archived_pdf.sha256);

    await select.selectOption("citation");
    await register.getByText("No sources match these filters.").waitFor();
    assert.equal(new URL(page.url()).searchParams.get("coverage"), "citation");
    await page.getByRole("button", { name: "Documents", exact: true }).tap();
    assert.equal(await select.inputValue(), "all");
    await select.selectOption("pdf");
    await page.getByRole("searchbox", { name: "Search document text" }).fill('"legal basis for Monday’s strike on Cuba"');
    const matching = register.getByRole("button", { name: "December 29 Senate letter on the Cuba strike" });
    await matching.tap();
    const passage = register.locator(".ce-document-passage").filter({ has: page.locator("mark") });
    assert.match(await passage.getByRole("link", { name: "Archived PDF page 2", exact: true }).getAttribute("href"), /cuba-oversight-letter\.pdf#page=2$/);
    assert.match(await register.getByRole("link", { name: "Open original document" }).getAttribute("href"), /hickenlooper\.senate\.gov/);
    assert.match(await passage.locator("mark").innerText(), /legal basis for Monday’s strike on Cuba/i);
    await page.reload();
    await passage.locator("mark").waitFor();
    assert.equal(await select.inputValue(), "pdf");
    await page.getByRole("button", { name: "Browse linked evidence" }).tap();
    assert.equal(new URL(page.url()).searchParams.get("document"), "cuba-oversight-letter");
    assert.equal(new URL(page.url()).searchParams.has("coverage"), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The sanctions paper connects its searchable reprint, license and journal correction by DOI", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=sources&coverage=pdf");
  try {
    const register = page.locator("[data-ce-list]");
    const query = page.getByRole("searchbox", { name: "Search source citations" });
    await query.fill("10.1016/S2214-109X(25)00189-5");
    const item = register.locator("li").filter({ hasText: "Effects of international sanctions on age-specific mortality" });
    await item.getByRole("button", { name: "Read indexed text" }).tap();
    const reader = register.locator(".ce-document-reader");
    await reader.waitFor();
    assert.match(await reader.getByRole("link", { name: "Download archived PDF (19 pages)" }).getAttribute("href"),
      /sanctions-age-specific-mortality\.pdf$/);
    assert.equal(await reader.getByRole("link", { name: "Journal correction" }).getAttribute("href"),
      "https://pubmed.ncbi.nlm.nih.gov/41109254/");
    assert.equal(await reader.getByRole("link", { name: "CC BY 4.0 license" }).getAttribute("href"),
      "https://creativecommons.org/licenses/by/4.0/");
    assert.match(await reader.innerText(), /illustrated cover is omitted/);
    await page.getByLabel("Known by date").fill("2025-08-01");
    assert.equal(await reader.getByRole("link", { name: "Journal correction" }).count(), 0);
    await page.getByLabel("Known by date").fill("2025-10-19");
    await reader.getByRole("link", { name: "Journal correction" }).waitFor();
    await page.getByRole("searchbox", { name: "Search document text" }).fill('"foreign exchange earnings"');
    await page.getByRole("searchbox", { name: "Search document text" }).press("Enter");
    await reader.locator("mark").first().waitFor();
    assert.match(await reader.locator("mark").first().innerText(), /foreign exchange earnings/i);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The Moa bibliography keeps original citations, related records and archived text distinct", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-moa-source-crosswalk");
  try {
    const audit = page.getByRole("region", { name: "Audit of the original Moa bibliography" });
    await audit.getByRole("status").getByText("60 of 60 citations").waitFor();
    const filter = audit.getByLabel("Citation status");
    const query = audit.getByRole("searchbox", { name: "Search the original bibliography" });
    await filter.selectOption("unresolved");
    await audit.getByRole("status").getByText("1 of 60 citations").waitFor();
    assert.match(await audit.innerText(), /Financial Times/);
    await filter.selectOption("alternate-edition");
    await query.fill("032421");
    await audit.getByRole("status").getByText("1 of 60 citations").waitFor();
    assert.match(await audit.innerText(), /052880 is a separate August report/);
    const exactFiling = audit.getByRole("link", { name: /May 2021 Energy Transfer Form 4/ });
    assert.match(await exactFiling.getAttribute("href"), /document=washburne-et-may2021-form4/);
    await filter.selectOption("added-source");
    await query.fill("6049");
    await audit.getByRole("status").getByText("1 of 60 citations").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    const row = audit.getByRole("listitem").filter({ hasText: "CU-2619" });
    assert.match(await row.getByRole("link", { name: "Original citation" }).getAttribute("href"), /cuban_basic_claimant_info_value\.pdf#page=1$/);
    await row.getByRole("link", { name: /claimant and award table/ }).tap();
    const reader = page.locator(".ce-document-reader");
    await reader.getByRole("heading", { name: /FCSC Cuban claims claimant and award table/ }).waitFor();
    const copy = reader.getByRole("link", { name: /Download archived PDF/ });
    assert.match(await copy.getAttribute("href"), /fcsc-cuba-2014-claimant-summary\.pdf$/);
    assert.equal(new URL(page.url()).searchParams.get("document"), "fcsc-cuba-2014-claimant-summary");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Moa restart cash changes with exercise terms and gross bridge treatment on a phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-moa-restart-funding");
  try {
    const panel = page.getByRole("region", { name: "How much of the Moa restart could warrant proceeds cover?" });
    await panel.getByRole("status").getByText("C$174.83 million against a C$500.00 million floor").waitFor();
    assert.match(await panel.innerText(), /Uncovered against the floor\s+C\$325\.17 million/);
    assert.match(await panel.innerText(), /at least C\$0\.402 per share/);
    await panel.getByLabel("Share base").selectOption("basic");
    await panel.getByLabel("Buyer exercise price per share").selectOption("75");
    await panel.getByLabel("Count gross bridge proceeds").selectOption("exclude");
    await panel.getByRole("status").getByText("C$64.53 million against a C$500.00 million floor").waitFor();
    assert.match(await panel.innerText(), /Uncovered against the floor\s+C\$435\.47 million/);
    assert.match(await panel.innerText(), /at least C\$0\.582 per share/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.getByLabel("Known by date").fill("2026-12-20");
    await panel.getByText("This comparison was unavailable by the selected date.").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Ukraine separates fund cash, Dobra fiscal terms and the confounded Fluence trading window", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=ukraine&view=data#ce-ukraine-finance");
  try {
    const panel = page.getByRole("region", { name: "Ukraine’s reconstruction money and the Dobra tender" });
    const analysis = panel.getByLabel("Ukraine analysis");
    assert.ok((await analysis.boundingBox()).height >= 44);
    assert.match(await panel.innerText(), /US\$75 million.*US\$5 million.*US\$3\.6 million/s);
    assert.match(await panel.innerText(), /US\$185 million.*€85 million.*US\$77 million/s);
    await analysis.selectOption("tender");
    assert.match(await panel.innerText(), /93 of 100 points.*37 of 100 points/s);
    assert.match(await panel.innerText(), /each held 50% at the tender.*parent-company guarantee/s);
    await panel.getByText("Read all nine scores").tap();
    assert.equal(await panel.getByRole("listitem").count(), 9);
    assert.match(await panel.innerText(), /15\.40%.*7\.00%/s);
    const cost = panel.getByLabel("Costs claimed, share of gross output");
    assert.ok((await cost.boundingBox()).height >= 44);
    await cost.selectOption("65");
    assert.match(await panel.innerText(), /1\.75%.*3\.50%/s);
    assert.equal(await panel.locator(".ce-vca-access-chart").count(), 2);
    assert.match(await panel.innerText(), /UAH 59\.65 million.*UAH 1\.35 million/s);
    await analysis.selectOption("trading");
    await panel.getByLabel("Trading event").selectOption("dtek-board");
    await panel.getByLabel("Sessions from the event").selectOption("2");
    assert.match(await panel.innerText(), /[-−]21\.35 percentage points/);
    assert.match(await panel.innerText(), /0 of 59 earlier 2-session windows/);
    await panel.getByRole("link", { name: "Fluence’s after-close guidance cut" }).waitFor();
    assert.match(await panel.innerText(), /US\$85\.5 million.*US\$83\.1 million/s);
    await analysis.selectOption("prediction");
    const markets = panel.getByRole("group", { name: "Direct Yes purchases by window" });
    await markets.getByRole("button", { name: /50,874.86 USDC/ }).waitFor();
    assert.match(await panel.innerText(), /0 of 29 earlier same-clock windows/);
    const after = markets.getByRole("button", { name: /97,385.34 USDC/ });
    await after.tap();
    assert.equal(await after.getAttribute("aria-pressed"), "true");
    assert.match(await panel.innerText(), /Taker trade records\s+149/);
    await panel.getByLabel("Signing deadline").selectOption("before-june");
    await markets.getByRole("button", { name: /11,735.24 USDC/ }).waitFor();
    assert.match(await panel.innerText(), /1 earlier same-clock window/);
    await panel.getByLabel("Announcement comparison").selectOption("draft");
    await markets.getByRole("button", { name: /Hour before the Reuters draft report/ }).waitFor();
    assert.match(await panel.innerText(), /opened too recently/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);

    await page.goto(base + path + "?case=ukraine&view=data&through=2026-01-21#ce-ukraine-finance");
    await analysis.selectOption("tender");
    assert.equal(await panel.getByRole("link", {name: /Ownership described/}).count(), 0);
    assert.equal(await panel.getByText("The commission’s scoring").count(), 0);
    await analysis.selectOption("trading");
    await panel.getByLabel("Trading event").selectOption("dobra-selection");
    assert.equal(await panel.getByRole("link", {name: /November change of ownership/}).count(), 0);
    assert.equal(await panel.getByText("Reported net proceeds").count(), 0);
  } finally {
    await context.close();
  }
});

test("Velta separates the auction price, conditional shares and prospective resale", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=ukraine&view=data#ce-velta-financing");
  try {
    const panel = page.locator("#ce-velta-financing");
    await panel.getByText("9,731,250 shares in total", { exact: false }).waitFor();
    assert.equal(await page.getByLabel("Ukraine analysis").inputValue(), "velta");
    assert.match(await panel.innerText(), /UAH 8,948,616,692\.80.*UAH 894,861,669\.28.*10\.00%/s);
    assert.match(await panel.innerText(), /US\$21 million.*US\$211 million.*US\$11 million.*US\$13 million.*US\$31\.5 million.*About 33%/s);
    assert.match(await panel.innerText(), /Hadouken Limited.*1,595,925 price-adjustment shares.*D\.A\.T\.E\..*350,325 price-adjustment shares/s);
    const price = panel.getByLabel("Contractual 20-session VWAP");
    assert.ok((await price.boundingBox()).height >= 44);
    await price.selectOption("330");
    await panel.getByText("11,795,453 shares in total", { exact: false }).waitFor();
    await price.selectOption("500");
    await panel.getByText("7,785,000 shares in total", { exact: false }).waitFor();
    await panel.getByLabel("Trading sessions from the announcement").selectOption("3");
    assert.match(await panel.innerText(), /\+15\.20%.*\+15\.28 percentage points.*11 of 58 earlier 3-session windows/s);
    await panel.getByRole("link", { name: "Trace the proposed use of cash in Greenland" }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    await page.goto(base + path + "?case=ukraine&view=data&through=2026-03-03#ce-velta-financing");
    await panel.getByText("Winning bid", { exact: true }).waitFor();
    assert.equal(await panel.getByRole("link", { name: "Signed auction entry" }).count(), 0);
    assert.equal(await panel.getByLabel("Contractual 20-session VWAP").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("February minerals contracts preserve separate outcomes, currencies and pool clocks", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=ukraine&view=data#ce-minerals-february");
  try {
    const panel = page.locator("#ce-minerals-february");
    const chart = panel.getByRole("group", { name: "Direct Yes purchases by window" });
    assert.equal(await page.getByLabel("Ukraine analysis").inputValue(), "february");
    await chart.getByRole("button", { name: "Pool exit to confirmation of no signing 4,812.04 USD" }).tap();
    assert.match(await panel.innerText(), /Taker trade records\s+372.*88\.00¢ to 5\.00¢/s);
    assert.equal(await panel.getByText("Proxy addresses buying Yes").count(), 0);
    await panel.getByLabel("No-signature reporting time").selectOption("foreign");
    await chart.getByRole("button", { name: /4,431\.04 USD/ }).tap();
    assert.match(await panel.innerText(), /88\.00¢ to 23\.00¢/);
    await panel.getByLabel("Contract and venue").selectOption("polymarket-march-agreement");
    await chart.getByRole("button", { name: /4,386\.17 USDC/ }).waitFor();
    assert.match(await panel.innerText(), /3 of 24 earlier same-clock windows/);
    await panel.getByLabel("No-signature reporting time").selectOption("town");
    await chart.getByRole("button", { name: /8,602\.39 USDC/ }).tap();
    assert.match(await panel.innerText(), /96\.30¢ to 60\.06¢/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Tanbreez traces the reported stake, distinguishes Cantor's filings from Rimbal's sales, and compares market clocks", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=greenland&view=data#ce-tanbreez");
  try {
    const panel = page.locator("#ce-tanbreez");
    const analysis = panel.getByLabel("Tanbreez analysis");
    await panel.getByText("100.0%", { exact: true }).waitFor();
    assert.ok((await analysis.boundingBox()).height >= 44);
    await panel.getByLabel("Ownership milestone").selectOption("tanbreez-control-release");
    await panel.getByText("92.5%", { exact: true }).waitFor();
    const graphLink = panel.getByRole("link", { name: "Trace this stake in the network" });
    assert.match(await graphLink.getAttribute("href"), /item=tanbreez-control/);
    await analysis.selectOption("seller");
    await panel.getByText("$2,136,997", { exact: true }).waitFor();
    await panel.getByLabel("Reported share movements").selectOption("consultant compensation");
    assert.equal(await panel.getByText("$2,136,997", { exact: true }).count(), 0);
    assert.match(await panel.innerText(), /1,622,500.*12,386,949/s);
    await analysis.selectOption("cantor");
    await panel.getByLabel("Cantor holdings filing").selectOption("tanbreez-cantor-004287");
    await panel.getByText("190,405", { exact: true }).waitFor();
    await panel.getByLabel("Cantor holdings filing").selectOption("tanbreez-cantor-000656");
    await panel.getByText("The reviewed table has no row", { exact: false }).waitFor();
    await analysis.selectOption("market");
    await panel.getByText("+49.26%", { exact: true }).waitFor();
    await panel.getByLabel("Market event").selectOption("tanbreez-exim-issuer-filing");
    await panel.getByText("+14.22%", { exact: true }).waitFor();
    assert.match(await panel.innerText(), /4:05:03 p\.m\..*June 19 was an exchange holiday/s);
    await panel.getByLabel("Market event").selectOption("tanbreez-federal-equity-talks");
    await panel.getByText("159,297,400 shares", { exact: true }).waitFor();
    await panel.getByLabel("Trading sessions from the announcement").selectOption("3");
    await panel.getByText("+47.74%", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    await page.goto(base + path + "?case=greenland&view=data&through=2025-10-06#ce-tanbreez");
    await analysis.selectOption("cantor");
    assert.equal(await panel.getByLabel("Cantor holdings filing").locator('option[value="tanbreez-cantor-004287"]').count(), 0);
    await analysis.selectOption("market");
    await panel.getByLabel("Market event").selectOption("tanbreez-federal-equity-talks");
    await panel.getByText("+45.24%", { exact: true }).waitFor();
    assert.equal(await panel.getByLabel("Trading sessions from the announcement").locator("option").count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Greenland territory contracts have separately bounded market windows and no prices in empty windows", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true },
    "?case=greenland&view=data#ce-greenland-territory");
  try {
    const panel = page.locator("#ce-greenland-territory");
    const bars = panel.getByRole("group", { name: "Executed trades by window" });
    await bars.getByRole("button", { name: /Between the pool dispatches No executions/ }).waitFor();
    await panel.getByText("No trade price", { exact: true }).waitFor();
    await panel.getByLabel("Time window").selectOption("daily");
    await bars.getByRole("button", { name: /December 24 7 trades/ }).waitFor();
    await panel.getByText("30.00 USDC", { exact: true }).waitFor();
    await panel.getByLabel("Contract venue").selectOption("kalshi");
    await bars.getByRole("button", { name: /December 24 No executions/ }).waitFor();
    await panel.getByText("No trade price", { exact: true }).waitFor();
    await panel.getByLabel("Territory event").selectOption("greenland-september-22");
    await bars.getByRole("button", { name: /September 22 20 trades/ }).waitFor();
    await panel.getByText("5.80¢ → 3.10¢", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    await page.goto(base + path + "?case=greenland&view=data&through=2026-12-24#ce-greenland-territory");
    await panel.getByLabel("Time window").selectOption("daily");
    await bars.getByRole("button", { name: /December 24 7 trades/ }).waitFor();
    assert.equal(await bars.getByRole("button", { name: /December 25/ }).count(), 0);
    assert.equal(await panel.getByText("The platform recorded a No resolution for this contract.").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Greenland compares a pre-report rare-earth benchmark and follows the named placement allocations", async () => {
  const { context, page, errors } = await open({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true },
    "?case=greenland&view=data#ce-tanbreez-trading");
  try {
    const market = page.locator("#ce-tanbreez-trading");
    await market.getByLabel("Market event").selectOption("tanbreez-prior-2025-06-13");
    await market.getByLabel("Sector benchmark").selectOption("remx");
    await market.getByText("+25.88 pp", { exact: true }).waitFor();
    assert.equal(await market.getByLabel("Trading sessions from the announcement").count(), 0);
    await market.getByText("0 of 60 prior sessions matched or exceeded that volume.", { exact: false }).waitFor();
    await market.getByText("See adjacent sessions and volume ranks").tap();
    await market.getByText("Jun 12, 2025", { exact: true }).waitFor();
    await page.getByLabel("Tanbreez analysis").selectOption("funding");
    const funding = page.locator("#ce-greenland-funding");
    await funding.getByText("About $121,000,000", { exact: true }).waitFor();
    await funding.getByText("9,880,303", { exact: true }).waitFor();
    await funding.getByLabel("Share sale").selectOption("tanbreez-eur-october-10");
    await funding.getByText("Block value calculated from price and quantity: $50,050,000.00.", { exact: true }).waitFor();
    assert.match(await funding.getByRole("link", { name: "Trace Alyeska’s purchases in the network" }).getAttribute("href"), /item=tanbreez-aly-pipe/);
    await page.goto(base + path + "?case=greenland&view=data&through=2025-10-13#ce-greenland-funding");
    await funding.getByText("Block value calculated from price and quantity: $50,050,000.00.", { exact: true }).waitFor();
    assert.equal(await funding.getByRole("link", { name: "Schedule 13D amendment" }).count(), 0);
    assert.equal(await funding.getByRole("link", { name: "Download the block calculation" }).count(), 0);
    await page.goto(base + path + "?case=greenland&view=data&through=2025-10-14#ce-greenland-funding");
    await funding.getByRole("link", { name: "Schedule 13D amendment" }).waitFor();
    await page.goto(base + path + "?case=greenland&view=data&through=2025-10-16#ce-greenland-funding");
    await funding.getByText("Alyeska separately agreed", { exact: false }).waitFor();
    assert.equal(await funding.getByText("European Lithium separately reported", { exact: false }).count(), 0);
    assert.equal(await funding.getByLabel("Share sale").locator('option[value="tanbreez-eur-october-16"]').count(), 0);
    await page.goto(base + path + "?case=greenland&view=data&through=2025-10-17#ce-greenland-funding");
    await funding.getByText("European Lithium separately reported", { exact: false }).waitFor();
    assert.equal(await funding.getByLabel("Share sale").locator('option[value="tanbreez-eur-october-16"]').count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Records opens on screen and the initial graph fits its viewport", async () => {
  for (const width of [320, 1280]) {
    const { context, page, errors } = await open({
      viewport: { width, height: 800 }, isMobile: width === 320, hasTouch: width === 320,
    });
    try {
      const clipped = await page.locator("[data-ce-svg]").evaluate((graph) => {
        const view = graph.getBoundingClientRect();
        return [...graph.querySelectorAll(".ce-node-dot")].filter((dot) => {
          const box = dot.getBoundingClientRect();
          return box.left < view.left || box.right > view.right || box.top < view.top || box.bottom > view.bottom;
        }).map((dot) => dot.parentElement.dataset.entity);
      });
      assert.deepEqual(clipped, []);
      const shortcut = page.locator("[data-ce-records-link]");
      if (width === 320) await shortcut.tap();
      else await shortcut.click();
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const search = page.getByRole("searchbox", { name: "Search evidence" });
      assert.ok(await search.evaluate((node) => node === document.activeElement));
      const box = await search.boundingBox();
      assert.ok(box.y > 72 && box.y + box.height < 800);
      await page.getByRole("link", { name: "Back to graph" }).click();
      assert.ok((await page.locator("[data-ce-svg]").boundingBox()).y < 400);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("The phone source panel distinguishes the event and publication across graph presets", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  try {
    assert.equal(await page.locator("[data-ce-event-date]").getAttribute("datetime"), "2026-12-03");
    assert.equal(await page.locator("[data-ce-source-date]").getAttribute("datetime"), "2026-12-07");
    await page.locator("[data-ce-inspect]").tap();
    await page.locator("[data-ce-return]").tap();
    assert.ok(await page.locator("[data-ce-inspect]").evaluate((node) => node === document.activeElement));
    const date = page.getByLabel("Known by date");
    await page.locator("[data-ce-cutoff]").tap();
    assert.ok(await date.evaluate((node) => node === document.activeElement));
    await date.fill("2026-12-06");
    await page.getByRole("link", { name: "Back to graph" }).tap();
    await page.locator('[data-ce-preset="strike"]').tap();
    await page.locator('[data-ce-preset="moa"]').tap();
    assert.equal(await date.inputValue(), "2026-12-06");
    assert.ok(await page.locator("[data-ce-dates]").isHidden());
    assert.ok(await page.locator("[data-ce-focus-source]").isHidden());
    assert.doesNotMatch(await page.locator(".ce-lede").innerText(), /Gillon Capital/);
    const documentHref = await page.locator("[data-ce-documents-link]").getAttribute("href");
    assert.match(documentHref, /view=documents&through=2026-12-06#ce-records$/);
    await page.locator("[data-ce-cutoff]").tap();
    await date.fill("2026-12-07");
    assert.ok(await page.locator("[data-ce-dates]").isVisible());
    assert.match(await page.locator("[data-ce-focus-source]").innerText(), /Management information circular/);
    await page.goto(base + path + documentHref);
    await page.getByRole("searchbox", { name: "Search document text" }).waitFor();
    const { y } = await date.boundingBox();
    assert.ok(y > 72 && y < 800);
    assert.equal(await date.inputValue(), "2026-12-06");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Tool search filters by case and topic without losing the date or analysis address", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-12-30#ce-toronto-benchmark");
  try {
    await page.locator("#ce-toronto-benchmark").waitFor();
    await page.locator("[data-ce-tools-link]").tap();
    assert.equal(new URL(page.url()).hash, "#ce-toronto-benchmark");
    const search = page.getByLabel("Find an analysis");
    const matches = page.locator("[data-ce-tool]:visible");
    const total = await matches.count();
    await search.fill("zzzzzz");
    assert.equal(await matches.count(), 0);
    await page.getByRole("button", { name: "Clear tool filters" }).tap();
    assert.equal(await matches.count(), total);
    await search.fill("greenland TANBREEZ");
    const link = matches.filter({ hasText: "Who controls Greenland" });
    const address = new URL(await link.getAttribute("href"), page.url());
    assert.equal(address.searchParams.get("case"), "greenland");
    assert.equal(address.searchParams.get("through"), "2026-12-30");
    assert.equal(address.searchParams.get("toolq"), "greenland TANBREEZ");
    assert.equal(address.hash, "#ce-tanbreez");
    await link.tap();
    await page.locator("#ce-tanbreez").waitFor();
    assert.equal(await page.getByLabel("Known by date").inputValue(), "2026-12-30");
    assert.equal(await search.inputValue(), "greenland TANBREEZ");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The tool directory finds case-picker analyses using their eligible dates and offers a document search", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&through=2026-12-31#ce-tools");
  try {
    const directory = page.getByRole("region", { name: "Research tools" });
    const search = directory.getByLabel("Find an analysis");
    const scope = directory.getByLabel("Filter analyses by case");
    const date = page.getByLabel("Known by date");
    assert.ok((await scope.boundingBox()).height >= 44);
    await directory.getByRole("button", { name: /Change the tool directory date/ }).tap();
    assert.equal(await date.evaluate((field) => field === document.activeElement), true);
    const visible = directory.locator("[data-ce-tool]:visible");
    assert.equal(await visible.count(), 12);
    await directory.getByRole("button", { name: "Show more analyses" }).tap();
    assert.equal(await visible.count(), 24);
    assert.equal(await visible.nth(12).evaluate((link) => link === document.activeElement), true);
    await scope.selectOption("venezuela");
    await search.fill("gold reserve siembra");
    await date.fill("2026-05-05");
    assert.equal(await visible.count(), 0);
    await date.fill("2026-05-06");
    const mine = directory.getByRole("link", { name: /Siembra Minera/ });
    await mine.waitFor();
    assert.match(await mine.getAttribute("href"), /through=2026-05-06.*#ce-siembra-spinout$/);
    await date.fill("2026-12-31");
    await search.fill("Gold Reserve trading");
    assert.equal(await visible.count(), 0);
    await date.fill("2027-01-01");
    const market = directory.getByRole("link", { name: /Gold Reserve trading around the rival CITGO bid/ });
    await market.waitFor();
    await market.tap();
    await page.locator("#ce-gold-reserve-market").waitFor();
    assert.equal(await search.inputValue(), "Gold Reserve trading");
    assert.equal(await scope.inputValue(), "venezuela");
    await directory.getByRole("link", { name: "Search document text" }).tap();
    const documentSearch = page.getByRole("searchbox", { name: "Search document text" });
    await documentSearch.waitFor();
    assert.equal(await documentSearch.inputValue(), "Gold Reserve trading");
    assert.equal(new URL(page.url()).searchParams.get("case"), "venezuela");
    await page.goBack();
    await page.locator("#ce-gold-reserve-market").waitFor();
    await scope.selectOption("cuba");
    await search.fill("Senate trade disclosures");
    const senate = directory.getByRole("link", { name: /Senate trade disclosures/ });
    await senate.tap();
    await page.locator("#ce-senate-trades").waitFor();
    await scope.selectOption("vietnam");
    await search.fill("hung yen");
    await directory.getByRole("link", { name: /What rights and fees/ }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Mar-a-Lago links disbursements and refunds to the original reports after the audit cutoff", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-12-31#ce-maralago-payments");
  const panel = page.getByRole("region", { name: "Who paid Mar-a-Lago?" });
  try {
    await panel.getByText("The campaign-spending audit was compiled January 1.").waitFor();
    assert.equal(await panel.getByRole("combobox").count(), 0);
    assert.equal(await page.evaluate(() => performance.getEntriesByType("resource")
      .some(({ name }) => name.endsWith("maralago-payments-audit.json"))), false);
    await page.getByLabel("Known by date").fill("2027-01-01");
    const year = panel.getByLabel("Transaction year");
    const payer = panel.getByLabel("Committee");
    const entry = panel.getByLabel("Filing entries");
    await year.waitFor();
    assert.equal(await year.inputValue(), "2026");
    assert.match(await panel.innerText(), /\$911,597\.29/);
    assert.match(await panel.innerText(), /\$50,122,259\.00/);
    assert.match(await panel.innerText(), /Nov 6, 2026.*Jan 31, 2027/);
    await payer.selectOption("C00003418");
    assert.match(await panel.innerText(), /\$444,028\.26/);
    await panel.getByText("Inspect 6 filing entries").tap();
    assert.match(await panel.innerText(), /\$1,437\.75/);
    assert.equal(await panel.getByRole("link", { name: /2057746/ }).getAttribute("href"),
      "https://docquery.fec.gov/dcdev/posted/2057746.fec");
    await entry.selectOption("memo");
    assert.match(await panel.innerText(), /The disbursement totals exclude them/);
    await entry.selectOption("refunds");
    assert.match(await panel.innerText(), /\$17,998\.50/);
    assert.match(await panel.innerText(), /The exact payment remains unresolved/);
    await year.selectOption("2025");
    assert.match(await panel.innerText(), /\$52,038\.92/);
    assert.match(await panel.innerText(), /The same filing reports the matching disbursement/);
    for (const control of [year, payer, entry]) assert.ok((await control.boundingBox()).height >= 44);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("CARICOM diplomacy and matched Sunday trading follow the publication cutoff", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-12-26#ce-diplomatic-alternatives");
  const panel = page.getByRole("region", { name: "What alternatives were on the table?" });
  const through = page.getByLabel("Known by date");
  try {
    await panel.getByText("CARICOM and Rubio discuss Cuba").waitFor();
    assert.equal(await panel.getByText("CARICOM offers to mediate").count(), 0);
    await through.fill("2026-12-27");
    await panel.getByText("CARICOM offers to mediate").waitFor();
    assert.match(await panel.innerText(), /Guyana reserved its position.*Trinidad and Tobago disassociated/);
    assert.equal(await panel.getByText("Trump announces the strike").count(), 0);
    const graph = panel.getByRole("link", { name: "Follow the mediation offer in 3D" });
    assert.match(await graph.getAttribute("href"), /through=2026-12-27.*entity=caribbean-community/);
    await through.fill("2026-12-30");
    await panel.getByText("Cuba acknowledges contact and denies ongoing negotiations").waitFor();
    assert.equal(await panel.getByText("Reuters reports on deliberations before the strike").count(), 0);
    await through.fill("2026-12-31");
    await panel.getByText("Reuters reports on deliberations before the strike").waitFor();
    assert.equal(await panel.getByLabel("Publication clock").count(), 0);
    assert.equal(await page.evaluate(() => performance.getEntriesByType("resource")
      .some(({ name }) => name.endsWith("caricom-market-audit.json"))), false);

    await through.fill("2027-01-01");
    await panel.getByLabel("Publication clock").waitFor();
    assert.match(await panel.innerText(), /15,009\.4/);
    assert.match(await panel.innerText(), /10,553\.3/);
    assert.match(await panel.innerText(), /9\.60¢ → 9\.40¢/);
    await panel.getByLabel("Publication clock").selectOption("la");
    assert.match(await panel.innerText(), /1:01 p\.m\. Eastern/);
    assert.match(await panel.innerText(), /5,115\.68/);
    assert.match(await panel.innerText(), /8,313\.14/);
    assert.match(await panel.innerText(), /1 of 50 earlier Sundays reached the pre-publication volume/);
    assert.match(await panel.innerText(), /9\.00¢ → 8\.90¢/);
    await panel.getByLabel("Minutes on either side").selectOption("60");
    await panel.getByLabel("Earlier Sundays").selectOption("recent");
    assert.match(await panel.innerText(), /0 of 8 reached the post-publication volume/);
    await panel.getByLabel("Diplomatic record").selectOption("Mediation");
    assert.equal(await panel.getByText("Cuba acknowledges contact and denies ongoing negotiations").count(), 0);
    assert.equal(await panel.getByText("CARICOM offers to mediate").count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await graph.tap();
    await page.locator("[data-ce-focus-context]").filter({ hasText: "Offered conditional mediation" }).waitFor();
    assert.match(await page.locator("[data-ce-focus]").innerText(), /Caribbean Community.*United States Government/i);
    const svg = page.locator("#ce-graph");
    const previousFrame = await svg.getAttribute("viewBox");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction((previous) => document.querySelector("#ce-graph").getAttribute("viewBox") !== previous, previousFrame);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Asynchronous Greenland charts keep the heading on screen and the selected count legible", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=greenland&view=data#ce-greenland-territory");
  try {
    const selected = page.locator(".ce-territory-windows [aria-pressed=true]");
    await selected.waitFor();
    await waitForPanelHeading(page, page.locator("#ce-greenland-territory h4").first());
    assert.ok(await selected.evaluate((row) =>
      getComputedStyle(row.querySelector("strong")).color === getComputedStyle(row).color));
    await page.goto(base + path + "?case=greenland&view=data#ce-tanbreez-trading");
    const chart = page.locator("#ce-tanbreez-trading");
    await chart.getByLabel("Market event").waitFor();
    await waitForPanelHeading(page, chart.locator("h4").first());
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The October 6 Tanbreez cutoff survives the financing, graph and document links on a narrow phone", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=greenland&view=data&through=2025-10-06#ce-tanbreez");
  try {
    await page.getByLabel("Tanbreez analysis").selectOption("funding");
    const panel = page.locator("#ce-greenland-funding");
    assert.deepEqual(await panel.getByLabel("Share sale").locator("option").allTextContents(),
      ["June 25 agreement", "October 5 agreement"]);
    await panel.getByRole("link", { name: "Trace Alyeska’s purchases in the network" }).tap();
    await page.locator(".ce-node.is-endpoint").waitFor();
    assert.equal(await page.getByLabel("Known by date").inputValue(), "2025-10-06");
    assert.match(await page.locator("[data-ce-focus-source]").getAttribute("href"), /ea026034901ex99-1_critical\.htm$/);
    assert.ok(await page.locator("[data-ce-svg]").evaluate((svg) => {
      const dot = svg.querySelector(".ce-node.is-selected .ce-node-dot").getBoundingClientRect();
      const label = svg.querySelector(".ce-node.is-endpoint .ce-node-label-plate.is-visible").getBoundingClientRect();
      return label.right < dot.left || label.left > dot.right || label.bottom < dot.top || label.top > dot.bottom;
    }));
    await page.locator("[data-ce-inspect]").tap();
    await page.locator(".ce-inspector").getByRole("button", { name: "Browse this document" }).first().tap();
    assert.equal(new URL(page.url()).searchParams.get("document"), "tanbreez-october-pipe");
    assert.equal(await page.getByLabel("Known by date").inputValue(), "2025-10-06");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The heading and tab title follow the case through direct links, filters and history", async () => {
  for (const width of [375, 1280]) {
    const { context, page, errors } = await open({
      viewport: { width, height: 812 }, isMobile: width === 375, hasTouch: width === 375,
    });
    const heading = page.getByRole("heading", { level: 1 });
    const cases = page.getByLabel("Case", { exact: true });
    async function checkCase(id, name) {
      await page.waitForFunction((name) => document.title.includes(name) &&
        document.querySelector("#ce-explorer").textContent.includes(name), name, { timeout: 3000 });
      assert.equal(await cases.inputValue(), id);
      assert.equal(await page.getByLabel("Known by date").inputValue(), "2025-10-06");
      assert.equal(new URL(page.url()).searchParams.get("through"), "2025-10-06");
      assert.ok((await page.title()).startsWith(await heading.innerText()));
      if (id !== "cuba") assert.doesNotMatch(await page.title(), /Cuba/);
    }
    try {
      assert.equal(await heading.innerText(), "Who could profit from U.S. pressure on Cuba?");
      // Finish loading the default page before navigating away from its modules.
      await page.waitForLoadState("networkidle");
      await page.goto(base + path + "?case=greenland&entity=alyeska-master-fund&item=tanbreez-aly-pipe&through=2025-10-06");
      await checkCase("greenland", "Greenland");
      await cases.selectOption("venezuela");
      await checkCase("venezuela", "Venezuela");
      await page.locator('[data-ce-preset="moa"]').click();
      await checkCase("cuba", "Cuba");
      await page.goBack();
      await checkCase("venezuela", "Venezuela");
      await page.goBack();
      await checkCase("greenland", "Greenland");
      assert.equal(new URL(page.url()).searchParams.get("item"), "tanbreez-aly-pipe");
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("Citigroup disclosures preserve position scenarios and the trade publication clock", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-11-18#ce-citi-disclosures");
  try {
    const panel = page.getByRole("region", { name: "Citigroup positions and trade dates" });
    const archive = panel.getByRole("link", { name: /Reproduce the disclosure/ });
    await panel.waitFor();
    assert.equal(await archive.count(), 0);
    await page.goto(base + path + "?case=cuba&view=data&through=2025-12-20#ce-citi-disclosures");
    await panel.getByText(/5.174% note due 2030/).waitFor();
    assert.equal(await panel.getByRole("listitem").count(), 2);
    assert.equal(await panel.getByRole("combobox").count(), 0);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-11-18#ce-citi-disclosures");
    await panel.getByText("Citigroup bonds · 4 entries counted").waitFor();
    assert.equal(await panel.getByText(/Donald Trump · Purchase/).count(), 0);
    await panel.getByLabel("2032 bond entries").selectOption("one");
    await panel.getByText("$1,150,003–$5,350,000", { exact: true }).waitFor();
    await panel.getByLabel("Reference date").selectOption("citi-moa-agreement");
    await panel.getByText("Moa Bay consent agreement dated", { exact: true }).waitFor();
    await panel.getByLabel("Trade window").selectOption("14");
    await panel.getByText(/María Elvira Salazar · Partial sale/).waitFor();
    await panel.getByText("1 day after", { exact: true }).waitFor();

    await page.goto(base + path + "?case=cuba&view=data&through=2026-11-19#ce-citi-disclosures");
    await panel.getByLabel("Trade window").selectOption("14");
    const trade = panel.getByRole("listitem").filter({ hasText: "Donald Trump · Purchase · $15,001–$50,000" });
    await trade.getByText("1 day before", { exact: true }).waitFor();
    assert.match(await trade.getByRole("link").getAttribute("href"), /#page=14$/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.match(await trade.innerText(), /19 other purchases/);
    assert.equal(await archive.count(), 0);
    await page.goto(base + path + "?case=cuba&view=data&through=2027-01-01#ce-citi-disclosures");
    await archive.waitFor();
    await panel.getByRole("link", { name: /Open Citigroup in the evidence graph/ }).tap();
    await page.locator(".ce-node.is-selected[data-entity='citigroup']").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Citi market dates gate the retrospective trade and expose both benchmarks", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 800 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-11-18#ce-citi-market");
  try {
    const panel = page.getByRole("region", { name: "Citigroup trading around Cuba decisions" });
    const event = panel.getByLabel("Reference date");
    const archive = panel.locator('a[href$="citi-market-reproduction.zip"]');
    await event.selectOption("sep14");
    await panel.getByText(/The benchmark changes the sign/).waitFor();
    assert.match(await panel.locator(".ce-citi-market-sensitivity").innerText(), /\+1\.09 pp.*−1\.01 pp/);
    assert.equal(await archive.count(), 0);
    await event.selectOption("sep3");
    assert.equal(await event.locator('option[value="sep-trade"]').count(), 0);
    await panel.getByText("21 of 102 earlier sessions", { exact: false }).waitFor();
    await panel.getByText("39.4%", { exact: false }).first().waitFor();
    await panel.getByLabel("Return benchmark").selectOption("sector");
    await panel.getByText("56 of 102 earlier sessions", { exact: false }).waitFor();
    await panel.getByLabel("Return window").selectOption("5");
    await panel.getByText("9 of 98 earlier windows", { exact: false }).waitFor();
    await panel.getByRole("button", { name: /^Sep 2/ }).tap();
    await panel.getByRole("heading", { name: "Sep 2 · Session −1" }).waitFor();

    await page.goto(base + path + "?case=cuba&view=data&through=2026-11-19#ce-citi-market");
    await event.selectOption("sep-trade");
    await panel.getByText("This date comes from a transaction report released November 19", { exact: false }).waitFor();

    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-28#ce-citi-market");
    await event.selectOption("dec28");
    assert.equal(await panel.getByLabel("Return window").locator("option").count(), 1);
    await panel.getByText("0.57× median", { exact: true }).waitFor();
    assert.equal(await panel.locator('[data-market-date="2026-12-29"]').count(), 0);
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-31#ce-citi-market");
    await event.selectOption("dec28");
    await panel.getByLabel("Return window").selectOption("4");
    await panel.getByText("−2.25%", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.equal(await archive.count(), 0);
    await page.goto(base + path + "?case=cuba&view=data&through=2027-01-01#ce-citi-market");
    await archive.waitFor({ state: "attached" });
    await panel.getByText("Benchmarks, comparisons and sources").tap();
    await archive.waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("NABEP links supplier and PAC records to the original filings and 3D entities on mobile", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=venezuela&view=data#ce-nabep-suppliers");
  try {
    const panel = page.getByRole("region", { name: "Who could receive money from NABEP?" });
    const picker = panel.getByLabel("Follow a record");
    await panel.getByText("more than US$400 million", { exact: true }).waitFor();
    assert.equal(await panel.locator(".ce-nabep-bars li").count(), 5);
    assert.ok((await picker.boundingBox()).height >= 44);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    await picker.selectOption("sulzer");
    await panel.getByText("CHF 276.4 million", { exact: true }).waitFor();
    assert.match(await panel.innerText(), /CHF 167\.2 million[\s\S]*CHF 197\.0 million/);
    assert.match(await panel.getByRole("link", { name: "Note 5, significant shareholders" }).getAttribute("href"),
      /notes-to-the-financial-statements-of-sulzer-ltd$/);

    await picker.selectOption("dredging");
    assert.equal(new URL(page.url()).searchParams.get("supplier"), "dredging");
    const heights = await panel.locator("select").evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().height));
    assert.equal(heights.length, 3);
    assert.ok(heights.every((height) => height >= 44), heights.join(", "));
    await panel.getByText(/Formal suspension took effect April 2/).waitFor();
    await panel.getByText(/Observed Jan 1, 2027/).waitFor();
    await panel.getByText("US$15,907.68", { exact: true }).waitFor();
    assert.equal(await panel.getByText("US$15,907.68", { exact: true }).count(), 1);
    assert.match(await panel.getByRole("link", { name: /Schedule B, affiliated transfer/ }).getAttribute("href"), /#page=11$/);
    assert.match(await panel.getByRole("link", { name: /Schedule A, A2026/ }).getAttribute("href"), /#page=43$/);
    await panel.getByLabel("Market event").selectOption("deme-20261128");
    assert.match(await panel.innerText(), /Shares traded\s+12,471[\s\S]*Earlier windows with as much volume\s+1 of 40/);
    await panel.getByLabel("Trading window").selectOption("3");
    assert.match(await panel.innerText(), /Shares traded\s+29,345[\s\S]*Earlier windows with as much volume\s+2 of 40/);
    await panel.getByRole("link", { name: "Explore Lake Maracaibo dredging in 3D" }).tap();
    await page.locator(".ce-node.is-selected[data-entity='gldd-deme-dredging']").waitFor();

    await page.goto(base + path + "?case=venezuela&view=data&through=2026-07-19#ce-nabep-suppliers");
    await picker.selectOption("dredging");
    await panel.getByRole("heading", { name: "Great Lakes reports the committee disbursement" }).waitFor();
    assert.doesNotMatch(await panel.innerText(), /Formal suspension took effect/);
    assert.match(await panel.innerText(), /asked Nasdaq to suspend trading/);
    assert.equal(await panel.getByText("One transfer matched in two FEC filings").count(), 0);
    await page.getByLabel("Known by date").fill("2026-07-20");
    await picker.selectOption("dredging");
    await panel.getByText("One transfer matched in two FEC filings").waitFor();
    assert.equal(await panel.getByText("US$15,907.68", { exact: true }).count(), 1);
    assert.equal(await panel.getByRole("link", { name: "Download the Blood reproduction" }).count(), 0);
    await page.goto(base + path + "?case=venezuela&view=data&through=2026-11-30#ce-nabep-suppliers");
    await picker.selectOption("dredging");
    await panel.getByLabel("Market event").selectOption("deme-20261128");
    assert.deepEqual(await panel.getByLabel("Trading window").locator("option").allTextContents(), ["1 session"]);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Starlink traces reported service and payments without leaking later filings into the replay", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-05-20#ce-starlink-access");
  try {
    const panel = page.getByRole("region", { name: "Could Starlink sell service in Cuba?" });
    const chooser = panel.getByLabel("Follow the evidence");
    await panel.getByRole("heading", { name: "The April delegation proposed Starlink" }).waitFor();
    await chooser.selectOption("business");
    await panel.getByText("KREY reported more than 300 customers in March").waitFor();
    assert.doesNotMatch(await panel.innerText(), /November interview|later State Department talks/);
    assert.equal(new URL(page.url()).searchParams.get("connectivity"), "business");
    assert.ok((await chooser.boundingBox()).height >= 44);
    await chooser.selectOption("authority");
    await panel.getByText("May 10, 2026", { exact: true }).waitFor();
    assert.equal(await panel.getByText("Cuba signed its terminal rule before the April talks").count(), 0);
    await page.getByLabel("Known by date").fill("2026-05-21");
    await chooser.selectOption("authority");
    await panel.getByText("Cuba signed its terminal rule before the April talks").waitFor();

    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-29#ce-starlink-access");
    await chooser.selectOption("business");
    await panel.getByText("10,000,000 shares", { exact: true }).waitFor();
    assert.equal(await panel.getByText("4,112,128 shares", { exact: true }).count(), 0);
    assert.equal(await panel.getByText("The federal buying records we checked").count(), 0);
    await page.getByLabel("Known by date").fill("2026-12-30");
    await chooser.selectOption("business");
    await panel.getByText("14,112,128", { exact: true }).waitFor();
    assert.equal(await panel.getByText("Starlink’s country data had no announced Cuban retail start").count(), 0);
    await page.getByLabel("Known by date").fill("2027-01-01");
    await chooser.selectOption("business");
    await panel.getByText("The federal buying records we checked").waitFor();
    assert.match(await panel.innerText(), /Fourteen contracts met both search criteria, leaving 52 distinct awards/);
    assert.match(await panel.innerText(), /performance\s+0[\s\S]*\$45,467\.50[\s\S]*no outlay figure/);

    await chooser.selectOption("authority");
    const start = panel.getByLabel("Hypothetical day an eligible provider began service");
    assert.ok((await start.boundingBox()).height >= 44);
    await start.fill("2026-07-01");
    await panel.getByText("Jul 31, 2026", { exact: true }).waitFor();
    assert.equal(await panel.getByText("Jan 15, 2027", { exact: true }).count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Follow these relationships in 3D" }).tap();
    await page.locator(".ce-node.is-selected[data-entity='starlink']").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Starlink evidence includes an exact Cuba Gazette passage with an original page citation", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=documents");
  try {
    const query = page.getByRole("searchbox", { name: "Search document text" });
    await query.fill('"acuerdos entre sus proveedores"');
    const source = page.getByRole("button", { name: "Cuban Gazette, Resolution 1/2026 on terminal imports" });
    await source.tap();
    const hit = page.locator("[data-ce-passage]:focus");
    await hit.locator("mark").waitFor();
    assert.match(await hit.locator("mark").innerText(), /acuerdos entre sus proveedores/i);
    assert.match(await hit.getByRole("link", { name: "Original PDF page 3" }).getAttribute("href"),
      /goc-2026-ex66\.pdf#page=3$/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Cuba wallet settlement compares cash receipts, selection and chained balances on mobile", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2027-01-01#ce-fresh-settlement");
  try {
    const region = page.getByRole("region", { name: "What did the new wallets receive?" });
    const selection = region.getByLabel("Wallet selection");
    const horizon = region.getByLabel("Observe cash through");
    await region.getByText("105,901.63 pUSD", { exact: true }).waitFor();
    assert.match(await region.innerText(), /67,941.25 pUSD[\s\S]*37,634.40 pUSD/);
    assert.match(await region.innerText(), /93,230.76 collateral units/);
    for (const input of [selection, horizon, region.getByLabel("Position measured before")]) {
      assert.ok((await input.boundingBox()).height >= 44);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    for (const input of [selection, horizon, region.getByLabel("Position measured before")]) {
      const fits = await input.evaluate((select) => {
        const style = getComputedStyle(select);
        const context = document.createElement("canvas").getContext("2d");
        context.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
        const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
        // Allow for the native picker arrows and inset on mobile WebKit.
        return Array.from(select.options).every((option) =>
          context.measureText(option.text).width + padding + 32 <= select.clientWidth);
      });
      assert.ok(fits, "Every wallet option fits at 390px including native picker space");
    }
    await page.setViewportSize({ width: 320, height: 740 });

    await horizon.selectOption("three");
    await region.getByText("37,922.42", { exact: true }).waitFor();
    assert.match(await region.innerText(), /10 sold after the selected clock · 0 redeemed/);
    await region.getByText("Cash accounting and original records").tap();
    await region.getByText("The balance reconciles to the Polygon checkpoint.").waitFor();
    assert.match(await region.getByRole("link", { name: "Polygon checkpoint block 99826178" }).getAttribute("href"),
      /polygonscan.com\/block\/99826178$/);
    await selection.selectOption("earlier");
    await region.getByText("249,057.55 pUSD", { exact: true }).waitFor();
    await horizon.selectOption("end");
    await region.getByText("353.209", { exact: true }).waitFor();
    assert.match(await region.innerText(), /199,338.42 collateral units/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);

    await page.getByLabel("Known by date").fill("2026-12-31");
    await page.getByText("This analysis was unavailable by the selected date.", { exact: true }).waitFor();
    assert.equal(await region.count(), 0);

    await page.goto(base + path + "?case=cuba&view=data&through=2027-01-01#ce-fresh-settlement");
    await region.getByRole("link", { name: "Follow Polymarket’s relationships in 3D" }).tap();
    await page.locator(".ce-node.is-selected[data-entity='polymarket']").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The searchable BETINT source preserves the publisher’s projected payout wording", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=documents");
  try {
    await page.getByRole("searchbox", { name: "Search document text" }).fill('"on track to pay about"');
    await page.getByRole("button", { name: "BETINT screen of newly opened Cuba strike accounts" }).tap();
    const match = page.locator("[data-ce-passage]:focus");
    await match.locator("mark").waitFor();
    assert.match(await match.innerText(), /on track to pay about \$143K/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Cayo Santa María keeps the reported proposal, legal authority and cash separate", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-06-16#ce-cayo-resort");
  try {
    const panel = page.getByRole("region", { name: "What became of the Cayo Santa María proposal?" });
    const chooser = panel.getByLabel("Records to inspect");
    await panel.getByRole("heading", { name: "Who can authorize a development?" }).waitFor();
    assert.equal(await panel.getByText("Letter reported", { exact: true }).count(), 0);
    assert.equal(await panel.getByRole("link", { name: /reported contacts in 3D/ }).count(), 0);
    assert.ok((await chooser.boundingBox()).height >= 44);
    await page.getByLabel("Known by date").fill("2026-06-17");
    await panel.getByText("Letter reported", { exact: true }).waitFor();
    await chooser.selectOption("branding");
    await panel.getByRole("heading", { name: "Developer describes a naming-rights approach" }).waitFor();
    assert.equal(await panel.getByText(/2008-0571/).count(), 0);
    assert.equal(new URL(page.url()).searchParams.get("resort"), "branding");
    await page.getByLabel("Known by date").fill("2026-06-30");
    await panel.getByText(/2008-0571/).waitFor();
    await chooser.selectOption("payments");
    await panel.getByRole("heading", { name: "Developer says the budget was open" }).waitFor();
    assert.equal(await panel.getByText("Unverified", { exact: true }).count(), 2);
    await chooser.selectOption("land");
    assert.equal(await panel.getByRole("heading", { name: /acknowledges the idea/ }).count(), 0);
    await page.getByLabel("Known by date").fill("2026-08-06");
    await panel.getByRole("heading", { name: /acknowledges the idea/ }).waitFor();
    assert.equal(await panel.getByRole("heading", { name: /publishes amendments/ }).count(), 0);
    await page.getByLabel("Known by date").fill("2026-09-03");
    await panel.getByRole("heading", { name: /publishes amendments/ }).waitFor();
    await chooser.selectOption("authorization");
    assert.equal(await panel.getByRole("heading", { name: /restricted-list exclusion/ }).count(), 0);
    await page.getByLabel("Known by date").fill("2026-09-30");
    await panel.getByRole("heading", { name: /restricted-list exclusion/ }).waitFor();
    assert.equal(await panel.getByRole("link", { name: /Download the Blood/ }).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: /reported contacts in 3D/ }).tap();
    await page.locator(".ce-node.is-selected[data-entity='abdulla-ali-bin-haidar-group']").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("January 1 replays four news clocks and separates the publication minute from later fills", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2027-01-01#ce-cuba-jan1-tape");
  try {
    const panel = page.getByRole("region", { name: "How did Cuba strike bets move on January 1?" });
    const first = panel.locator(".ce-news-market").filter({ has: page.getByRole("heading", { name: "New strike by January 5, 2027" }) });
    const picker = panel.getByLabel("Public report");
    await first.getByText("21.6¢", { exact: true }).waitFor();
    assert.equal(await picker.locator("option").count(), 4);
    assert.equal(await panel.getByRole("link", { name: /two-report replay/ }).getAttribute("href"),
      "/data/cuba-evidence/cuba-january-1-tape-reproduction.zip");
    assert.equal(await panel.getByRole("link", { name: /four-report replay/ }).getAttribute("href"),
      "/data/cuba-evidence/cuba-congress-late-tape-replay.zip");
    const totals = panel.locator(".ce-news-totals");
    const minutes = panel.getByLabel("Minutes on each side");
    await picker.selectOption("axios");
    assert.match(await totals.innerText(), /7,898\.24 contracts traded in 25 fills/);
    assert.equal(await panel.getByRole("link", { name: "Headline timestamps" }).count(), 1);
    await minutes.selectOption("5");
    assert.equal(await panel.getByRole("link", { name: "Headline timestamps" }).count(), 0);
    const ap = panel.getByRole("button", { name: "AP · War Powers plans" });
    await ap.tap();
    assert.equal(await ap.evaluate(el => el === document.activeElement), true);
    assert.match(await totals.innerText(), /546\.88 contracts traded in 2 fills/);
    await minutes.selectOption("30");
    assert.match(await totals.innerText(), /4,978\.44 contracts traded in 28 fills/);
    await picker.selectOption("wsj");
    assert.match(await first.innerText(), /11\.0¢[\s\S]*18,584\.27 contracts in 53 fills[\s\S]*2,880\.99 pUSD[\s\S]*0 of 48 earlier windows/);
    await first.getByText(/1 fill occurred during the publication minute/).waitFor();
    assert.match(await first.innerText(), /5,000 contracts/);
    assert.match(await panel.innerText(), /323 fills.*42,843\.10? pUSD before fees/);
    assert.ok((await panel.getByLabel("Contracts", { exact: true }).boundingBox()).width >= 176);
    assert.equal(await panel.locator(".ce-news-market").count(), 6);
    assert.ok((await picker.boundingBox()).height >= 44);
    await panel.getByLabel("Minutes on each side").selectOption("60");
    await panel.getByRole("link", { name: "AP report" }).waitFor();
    await panel.getByLabel("Minutes on each side").selectOption("30");
    assert.equal(await panel.getByRole("link", { name: "AP report" }).count(), 0);
    await picker.selectOption("nbc");
    await first.getByText("20.6¢", { exact: true }).waitFor();
    assert.match(await first.innerText(), /23\.0¢[\s\S]*3 of 48 earlier windows/);
    assert.equal(new URL(page.url()).searchParams.get("news"), "nbc");
    await panel.getByLabel("Contracts", { exact: true }).selectOption("other");
    assert.equal(await panel.locator(".ce-news-market").count(), 4);
    await panel.getByRole("heading", { name: "Moa restart authorization" }).waitFor();
    assert.equal(await panel.getByText(/0 contracts in 0 fills after/).count(), 4);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Follow the contracts in 3D", exact: true }).tap();
    await page.locator(".ce-node.is-selected[data-entity='cuba-followup-strike-contracts']").waitFor();
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-31#ce-cuba-jan1-tape");
    await page.getByText("This analysis was unavailable by the selected date.").waitFor();
    assert.equal(await picker.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Vietnam distinguishes the two companies, the fee, the trading clock and contract settlement", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=vietnam&view=data&through=2026-12-11#ce-vietnam-trade");
  try {
    const panel = page.getByRole("region", { name: "What rights and fees did the Vietnam filings disclose?" });
    const view = panel.getByLabel("Evidence to inspect");
    await panel.getByRole("heading", { name: "KBC approved dealings with its Hanoi project company" }).waitFor();
    assert.equal(await panel.getByRole("heading", { name: "AP dated the Hanoi investment approval to December 11" }).count(), 0);
    assert.ok((await view.boundingBox()).height >= 44);
    await view.selectOption("fees");
    await panel.getByText(/underlying-asset description includes a US\$4 million intercompany receivable/).waitFor();
    assert.equal(await panel.getByText(/dated Hanoi licensing to September 2024/).count(), 0);
    await page.getByLabel("Known by date").fill("2026-12-14");
    await panel.getByRole("heading", { name: "Trump Organization dated Hanoi licensing to September 2024" }).waitFor();
    await view.selectOption("trading");
    await panel.getByLabel("Market date").selectOption("approval");
    assert.match(await panel.innerText(), /December 11 is a decision-date comparison/);
    assert.ok(await panel.getByLabel("Market date").evaluate(select => {
      const cv = document.createElement("canvas").getContext("2d");
      const style = getComputedStyle(select);
      cv.font = style.fontSize + " " + style.fontFamily;
      return Array.from(select.options).every(o => cv.measureText(o.text).width + 36 < select.clientWidth);
    }));
    assert.equal(await panel.getByText("+1.90%", { exact: true }).count(), 1);
    await panel.getByText(/2,462,700 shares via order matching and 24,658,000/).waitFor();
    assert.deepEqual(await panel.getByLabel("Trading sessions").locator("option").allTextContents(), ["1"]);
    await page.getByLabel("Known by date").fill("2026-12-17");
    await panel.getByLabel("Market date").selectOption("statement");
    assert.equal(await panel.getByText("−0.75%", { exact: true }).count() + await panel.getByText("-0.75%", { exact: true }).count(), 1);
    await panel.getByLabel("Trading sessions").selectOption("3");
    await panel.getByText("-1.31%", { exact: true }).waitFor();
    await panel.getByLabel("Event contract").selectOption("666824");
    assert.equal(await panel.getByText("Exchange result: No.", { exact: true }).count(), 0);
    await page.getByLabel("Known by date").fill("2027-01-01");
    await panel.getByText("Exchange result: No.", { exact: true }).waitFor();
    await panel.getByLabel("Event contract").selectOption("KXVIETNAMDEAL-27JUL01-26DEC16");
    await panel.getByText("Exchange result: Yes.", { exact: true }).waitFor();
    await panel.getByText(/after window includes 10\.2 minutes/).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace the Hanoi developer in 3D" }).tap();
    await page.locator(".ce-node.is-selected[data-entity='trump-international-vietnam']").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("World Liberty distinguishes the amended filing, issuer statement and adjusted option contract", async () => {
  const route = "?case=uae&view=data&wl=treasury&through=";
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, route + "2026-11-30#ce-world-liberty");
  try {
    const panel = page.getByRole("region", { name: "What do records show about the World Liberty exits?" });
    const view = panel.getByLabel("World Liberty analysis");
    for (const day of ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-07", "2026-12-08"]) {
      await page.goto(new URL(route + day + "#ce-world-liberty", page.url()).href);
      const record = await panel.innerText();
      assert.ok(record.includes("$136,200,000") && record.includes("32.63%"));
      assert.ok(record.includes("343,400,000"));
      assert.doesNotMatch(record, /The filing identifies Concrete’s owner/);
      assert.equal(record.includes("AI Financial amended the Concrete and Dolomite disclosure"), day >= "2026-12-01");
      assert.equal(record.includes("AI Financial issued a separate statement about Concrete"), day >= "2026-12-02");
      assert.ok((await view.boundingBox()).height >= 44);
      await view.selectOption("equity");
      assert.equal((await panel.innerText()).includes("three-share AIFC1 deliverable"), day >= "2026-12-08");
    }
    await page.goto(new URL("?case=uae&view=documents&q=Dolomite&document=wl-ai-q3-amendment#ce-records", page.url()).href);
    await page.getByText(/Amended Note 21 disclosure of the platform.*Archived text/).first().waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("World Liberty keeps the trust transfer distinct from the later bank-parent report", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=uae&view=data&wl=ownership&through=2026-12-23#ce-world-liberty");
  try {
    const panel = page.locator("#ce-world-liberty");
    assert.match(await panel.innerText(), /UAE confirms gift/);
    assert.doesNotMatch(await panel.innerText(), /separate bank-parent exit/);
    await page.goto(new URL("?case=uae&view=data&wl=ownership&through=2026-12-24#ce-world-liberty", page.url()).href);
    assert.match(await panel.innerText(), /separate bank-parent exit/);
    assert.doesNotMatch(await panel.innerText(), /Public bank application shows two actions/);
    await page.goto(new URL("?case=uae&view=data&wl=equity&wl-event=gift#ce-world-liberty", page.url()).href);
    const equity = await panel.innerText();
    for (const value of ["-13.97%", "84,651", "11 of 30"]) assert.ok(equity.includes(value), value);
    await panel.getByRole("link", { name: "Explore AI Financial in the 3D network" }).click();
    await page.locator(".ce-node[data-entity=ai-financial]").waitFor({ state: "visible" });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Dolomite separates custody, internal collateral credits and stablecoin obligations", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=uae&view=data&wl=collateral&through=2026-12-04#ce-world-liberty");
  const panel = page.getByRole("region", { name: "What do records show about the World Liberty exits?" });
  try {
    await panel.getByText("Stablecoin deposit of 3,061,050 USDC").waitFor();
    assert.equal(await panel.getByText("Stablecoin deposit of 3,043,000 USD1").count(), 0);
    assert.equal(await panel.getByLabel("Blockchain snapshot").locator("option").count(), 1);
    assert.equal(await panel.getByRole("link", { name: "Download the Dolomite Blood replay" }).count(), 0);

    await page.goto(base + path + "?case=uae&view=data&wl=collateral#ce-world-liberty");
    const snapshot = panel.getByLabel("Blockchain snapshot");
    await snapshot.selectOption("2026-12-23");
    assert.ok((await panel.innerText()).includes("25,909,446.73"));
    await snapshot.selectOption("2027-01-01");
    await panel.getByText(/4.88 USDC credit/).waitFor();
    assert.ok((await panel.innerText()).includes("26,101,705.2"));
    assert.ok((await panel.innerText()).includes("33,400,100 WLFIcx"));
    assert.ok((await panel.innerText()).includes("310,000,000 WLFIcx"));
    assert.equal(await panel.getByRole("link", { name: /View transaction receipt/ }).count(), 4);
    assert.ok(await panel.getByRole("link", { name: "Download the Dolomite Blood replay" }).isVisible());
    assert.ok((await snapshot.boundingBox()).height >= 44);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("The USD1 replay reconciles the two withdrawals and gates the OCC testimony", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=uae&view=data&through=2026-12-04#ce-dolomite-liquidity");
  const panel = page.getByRole("region", { name: "How did USD1 move through Dolomite?" });
  try {
    await panel.getByText("The reconciled repayment window ends on December 5 UTC.").waitFor();
    assert.equal(await panel.getByLabel("Trace a balance").count(), 0);
    assert.equal(await panel.getByRole("link", { name: /December 15 Senate Banking hearing/ }).count(), 0);
    await panel.getByRole("link", { name: /Four House members/ }).waitFor();

    await page.goto(base + path + "?case=uae&view=data&through=2026-12-05#ce-dolomite-liquidity");
    const view = panel.getByLabel("Trace a balance");
    await view.waitFor();
    assert.equal(await view.inputValue(), "pool");
    await panel.getByRole("heading", { name: "USD1 balance after each transfer" }).waitFor();
    await panel.getByText(/zero|36 seconds after the repayment/).first().waitFor();
    await panel.getByRole("button", { name: "USD1 repayment reached the pool 3,049,285.43" }).tap();
    await panel.getByText("Balance 3,049,285.43 USD1").waitFor();
    const contrast = await panel.locator(".ce-liquidity-point[aria-pressed=true]").evaluate((button) => ({
      valueColor: getComputedStyle(button.querySelector(".ce-liquidity-amount")).color,
      labelColor: getComputedStyle(button).color,
    }));
    assert.equal(contrast.valueColor, contrast.labelColor);
    assert.equal(await panel.getByRole("link", { name: /Download the funding/ }).count(), 0);
    await view.selectOption("borrower-usdc");
    await panel.getByText(/3,060,999.98612/).waitFor();

    await page.goto(base + path + "?case=uae&view=data#ce-dolomite-liquidity");
    await panel.getByText("The January 1 UTC snapshot returned 0.45 USD1.").waitFor();
    await panel.getByRole("link", { name: /December 15 Senate Banking hearing/ }).waitFor();
    await panel.getByRole("link", { name: /Download the funding/ }).waitFor();
    assert.ok((await panel.getByLabel("Trace a balance").boundingBox()).height >= 44);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Mexico fuel distinguishes the affiliate receivable, dated permits and trade volume", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-04-29#ce-mexico-fuel");
  try {
    const panel = page.getByRole("region", { name: "What did Mexico sell or ship to Cuba?" });
    const period = panel.getByLabel("Accounting period");
    const deadline = panel.getByLabel("Kalshi deadline");
    await period.waitFor();
    assert.equal(await period.locator("option").count(), 2);
    for (const day of ["2026-04-30", "2026-10-11", "2026-10-12", "2026-12-30", "2027-01-01"]) {
      await page.goto(base + path + "?case=cuba&view=data&through=" + day + "#ce-mexico-fuel");
      await period.waitFor();
      assert.equal(await period.inputValue(), "2025q1");
      const text = await panel.innerText();
      assert.ok(text.includes("3,799.185") && text.includes("2,934.432") && text.includes("due from its affiliate"));
      assert.equal(text.includes("Cuba published requirements"), day >= "2026-10-12");
      assert.equal(text.includes("Asked when Mexico last sold"), day >= "2026-12-30");
      assert.equal(await deadline.count(), Number(day === "2027-01-01"));
      assert.equal(await panel.getByRole("link", { name: "Download the Blood replay" }).count(), Number(day === "2027-01-01"));
    }
    for (const [key,price] of [["feb", "14.96¢"], ["apr", "26.55¢"], ["jul", "36.38¢"]]) {
      await deadline.selectOption(key);
      assert.ok((await panel.getByRole("row", { name: /Dec 30/ }).innerText()).includes(price));
    }
    await deadline.selectOption("apr");
    assert.match(await panel.getByRole("row", { name: /Dec 31/ }).innerText(), /—/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await panel.getByRole("link", { name: "Trace the Pemex affiliate in 3D" }).click();
    await page.locator(".ce-node[data-entity=servicios-logisticos-y-recursos-estrategicos]").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Congressional editions distinguish the procedural vote, enrollment and signing", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data#ce-cuba-crs");
  try {
    const panel = page.getByRole("region", { name: "How did the congressional record change?" });
    for (const day of ["2026-04-27", "2026-04-28", "2026-12-02", "2026-12-23", "2026-12-29", "2026-12-30"]) {
      await page.goto(base + path + "?case=cuba&view=data&through=" + day + "#ce-cuba-crs");
      await panel.waitFor();
      assert.equal(await panel.locator(".ce-crs-edition").count(), Number(day >= "2026-12-02") + Number(day >= "2026-12-30"));
      for (const [name, date] of [
        ["Senate sustained a point of order, 51–47", "2026-04-28"],
        ["Congress enrolled S. 4035", "2026-12-23"],
        ["White House published the S. 4035 signing", "2026-12-30"],
      ]) {
        assert.equal(await panel.getByRole("heading", { name, exact: true }).count(), Number(day >= date), day + " " + name);
      }
    }
    await panel.getByLabel("Compare by topic").selectOption("sanctions");
    for (const name of ["PDF page 8", "PDF page 23"]) {
      assert.equal(await panel.getByRole("link", { name, exact: true }).count(), 1);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("CRS comparison keeps the topic and opens the cited text and PDF page for each edition", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 782 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-12-30#ce-cuba-crs");
  try {
    const panel = page.getByRole("region", { name: "How did the congressional record change?" });
    const topic = panel.getByLabel("Compare by topic");
    const track = panel.getByLabel("Congressional record");
    const focused = page.locator("[data-ce-passage]:focus");
    const back = page.getByRole("link", { name: "Return to the CRS comparison" });
    await track.selectOption("authority");
    for (const [key, pages] of [["use-of-force", [12, 11]], ["congressional-outlook", [13, 15]], ["sanctions", [8, 23]]]) {
      await topic.selectOption(key);
      for (const [index, number] of pages.entries()) {
        const edition = panel.locator(".ce-crs-edition").nth(index);
        const pdf = edition.getByRole("link", { name: `PDF page ${number}`, exact: true });
        const pdfURL = new URL(await pdf.getAttribute("href"), base);
        const id = index ? "cuba-crs-dec30-pdf" : "cuba-crs-dec02-pdf";
        assert.equal(pdfURL.pathname, `/data/cuba-evidence/documents/${id}.pdf`);
        assert.equal(pdfURL.hash, `#page=${number}`);
        const response = await page.request.get(pdfURL.href, { headers: { Range: "bytes=0-4" } });
        assert.ok(response.ok());
        assert.equal((await response.body()).subarray(0, 5).toString(), "%PDF-");
        await edition.getByRole("link", { name: `Read indexed page ${number}` }).tap();
        const exactPDF = focused.getByRole("link", { name: `Archived PDF page ${number}`, exact: true });
        await exactPDF.waitFor();
        assert.equal(await focused.getByRole("link", { name: "Return to the CRS comparison" }).count(), 1);
        assert.ok((await back.boundingBox()).height >= 44);
        assert.equal(new URL(await exactPDF.getAttribute("href"), base).href, pdfURL.href);
        let url = new URL(page.url());
        assert.equal(url.searchParams.get("document"), id);
        assert.equal(url.searchParams.get("through"), "2026-12-30");
        assert.equal(url.searchParams.get("crstopic"), key);
        assert.equal(url.searchParams.get("crstrack"), "authority");
        if (key === "sanctions" && index === 1) {
          await page.reload();
          await exactPDF.waitFor();
          await focused.locator("[data-ce-passage-link]").tap();
          url = new URL(page.url());
          assert.match(url.searchParams.get("citation"), /^[a-f0-9]{64}$/);
          assert.equal(url.searchParams.get("crstopic"), key);
          await back.tap();
        } else if (index === 0) {
          await page.goBack();
        } else {
          await back.tap();
        }
        assert.equal(await topic.inputValue(), key);
        assert.equal(await track.inputValue(), "authority");
        assert.equal(new URL(page.url()).searchParams.get("through"), "2026-12-30");
      }
    }
    await page.getByLabel("Known by date").fill("2026-12-29");
    await panel.getByRole("link", { name: "Read indexed page 8" }).waitFor();
    assert.equal(await panel.locator(".ce-crs-edition").count(), 1);
    await page.goto(base + path + "?case=cuba&view=documents&document=cuba-crs-dec30-pdf&through=2026-12-29&pdfpage=23#ce-records");
    await page.locator("[data-ce-list]").getByText("The archived edition is outside these filters.").waitFor();
    assert.equal(await page.getByRole("link", { name: "Archived PDF page 23" }).count(), 0);
    await page.goto(base + path + "?case=cuba&view=documents&document=cuba-crs-dec02-pdf&through=2026-12-29&pdfpage=99999#ce-records");
    await page.getByText("This PDF page has no indexed text in this edition.").waitFor();
    await page.getByRole("button", { name: "Read the available edition" }).tap();
    await page.locator("[data-ce-passage]").first().getByRole("link", { name: "Archived PDF page 1" }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Waltz dates separate the UN certification, Metis sale and two TC Energy trading calendars", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 800 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2025-11-14#ce-cuba-waltz");
  try {
    const panel = page.getByRole("region", { name: "What do Waltz’s financial disclosures show?" });
    const record = panel.getByLabel("Financial records");
    const certification = panel.getByRole("heading", { name: /signed certification/ });
    const session = panel.getByLabel("Trading session");
    await record.selectOption("disclosures");
    assert.equal(await certification.count(), 0);
    assert.equal(await session.count(), 0);
    await page.goto(base + path + "?case=cuba&view=data&through=2025-11-15#ce-cuba-waltz");
    await certification.waitFor();
    assert.match(await panel.innerText(), /Oct 8, 2025 · Public record Nov 15, 2025/);
    await record.selectOption("metis");
    await panel.getByText("US$90.271m", { exact: true }).waitFor();
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-30#ce-cuba-waltz");
    await session.selectOption("strike");
    assert.match(await panel.getByRole("row", { name: /TRP\.TO/ }).innerText(), /Closed/);
    await session.selectOption("volume");
    assert.equal(await session.locator("option[value=ex-dividend]").count(), 0);
    assert.equal(await panel.getByRole("link", { name: "Download the Blood replay" }).count(), 0);
    assert.match(await panel.locator("caption").innerText(), /NYSE volume peak/);
    assert.match(await panel.getByRole("row", { name: /^TRP\s/ }).innerText(), /6,567,500[\s\S]*0 of 60/);
    assert.match(await panel.getByRole("row", { name: /TRP\.TO/ }).innerText(), /16 of 60/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("Trump tenure market comparison separates outcomes and shows incomplete exchange sessions", async () => {
  const { context, page, errors } = await open({
    viewport: { width: 320, height: 816 }, isMobile: true, hasTouch: true,
  }, "?case=cuba&view=data&through=2026-12-28#ce-trump-office-markets");
  try {
    const panel = page.getByRole("region", { name: "How did bets on Trump’s tenure move?" });
    const kalshi = panel.locator(".ce-office-comparison").filter({ has: page.getByRole("heading", { name: "Kalshi", exact: true }) });
    const us = panel.locator(".ce-office-comparison").filter({ has: page.getByRole("heading", { name: "Polymarket US", exact: true }) });
    const prices = kalshi.locator(".ce-office-window-line strong");
    await prices.first().waitFor();
    assert.deepEqual(await prices.allTextContents(), ["59¢", "59¢"]);
    await kalshi.getByText("Daily trades and coverage").tap();
    await kalshi.getByRole("row", { name: /Dec 28.*Full day.*12,557.65.*64¢/ }).waitFor();
    await us.getByText("Daily trades and coverage").tap();
    await us.getByRole("row", { name: /Dec 28.*12:00 AM.*5:00 PM.*63¢/ }).waitFor();
    await panel.getByLabel("Political outcome").selectOption("removal");
    await panel.getByLabel("Contract deadline").selectOption("jun27");
    assert.ok((await panel.getByLabel("Contract deadline").boundingBox()).width >= 205);
    await panel.getByLabel("Minutes each side").selectOption("15");
    await kalshi.getByText("10,240.19 contracts · 6 prints").waitFor();
    await kalshi.getByText("0 of 14 prior nights matched or exceeded the later volume.").waitFor();
    assert.equal(await panel.locator(".ce-office-comparison").count(), 2);
    await us.getByText("One exchange session is available here. No same-clock reference nights.").waitFor();
    await page.reload();
    await kalshi.getByText("10,240.19 contracts · 6 prints").waitFor();
    assert.equal(await panel.getByLabel("Contract deadline").inputValue(), "jun27");
    const archive = panel.getByRole("link", { name: "Download the Blood replay" });
    assert.equal(await archive.count(), 0);
    const download = panel.getByRole("link", { name: "Download the audit data" });
    assert.equal(await download.count(), 0);
    const graph = panel.getByRole("link", { name: "Inspect the evidence network" });
    assert.match(await graph.getAttribute("href"), /item=cuba-office-kalshi-removal/);
    const late = new URL(page.url());
    late.searchParams.set("through", "2027-01-01");
    await page.goto(late.href);
    await archive.waitFor();
    assert.equal(await download.count(), 1);
    const payload = await page.request.get(new URL(await archive.getAttribute("href"), base).href);
    assert.equal((await payload.body()).subarray(0,2).toString(), "PK");
    await panel.getByRole("link", { name: "Inspect the evidence network" }).tap();
    await page.locator("[data-ce-detail]").getByText(/10,240\.19 contracts/).first().waitFor();
    assert.ok(await page.locator(".ce-edge-group").count());
    await page.goto(base + path + "?case=cuba&view=data&through=2026-12-27#ce-trump-office-markets");
    await page.locator("[data-ce-map-slot]:not([data-ce-map-pending]) .ce-map").waitFor();
    assert.equal(await panel.count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
