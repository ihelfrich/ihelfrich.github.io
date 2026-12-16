import test from "node:test";
import assert from "node:assert/strict";
import { serve } from "../helpers/serve-dist.mjs";

let browser, site, skip;
try {
  const { chromium } = await import("playwright-core");
  browser = await chromium.launch(
    process.env.HG_CHROME
      ? { executablePath: process.env.HG_CHROME }
      : { channel: "chrome" },
  );
  site = await serve();
} catch (error) {
  skip = `no browser to drive (${String(error.message || error).split("\n")[0]})`;
}
const when = skip ? { skip } : {};
test.after(async () => {
  await browser?.close();
  site?.server.close();
});

const phone = async (route) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${site.base}/econometrics/practice/${route}`, {
    waitUntil: "networkidle",
  });
  return { page, errors };
};

test("the course and practice navigation open the working Console on phone", when, async () => {
  for (const route of ["/econometrics/", "/econometrics/practice/rct/"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      await page.goto(`${site.base}${route}`, { waitUntil: "networkidle" });
      const link = page.locator(".ea-header nav .ea-console-link");
      await link.scrollIntoViewIfNeeded();
      assert.ok(await link.isVisible(), `${route} exposes Console`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await link.click();
      await page.waitForURL("**/learn/econometrics-kit/Console/");
      assert.ok(await page.locator("#console-source").isVisible());
      assert.deepEqual(errors, [], `${route} raised no page errors`);
    } finally {
      await page.close();
    }
  }
});

test("the Kit keeps the host breadcrumb to one phone row", when, async () => {
  for (const width of [320, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    try {
      await page.goto(`${site.base}/learn/econometrics-kit/Console/`, {
        waitUntil: "networkidle",
      });
      const bar = page.locator(".sv-site-nav");
      assert.ok((await bar.boundingBox()).height <= 45, `${width}px breadcrumb height`);
      assert.ok((await page.locator(".app-header").boundingBox()).height <= 70, `${width}px Kit header height`);
      assert.ok(await bar.getByRole("link", { name: "Ian Helfrich" }).isVisible());
      assert.ok(await bar.getByRole("link", { name: "Teaching" }).isVisible());
      assert.ok(await bar.getByText("Site navigation").isVisible());
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        `${width}px site width`,
      );
    } finally {
      await page.close();
    }
  }
});

test("the Medicaid DiD lesson exposes its four cells and transfers the chosen analysis", when, async () => {
  const { page, errors } = await phone("medicaid-did/");
  try {
    await page.waitForFunction(() => document.querySelector('[data-md-did]')?.textContent === '0.12');
    assert.equal(await page.locator('[data-md-expansion-before]').innerText(), '419.23');
    assert.equal(await page.locator('[data-md-county-did]').innerText(), '+0.12');
    assert.equal(await page.locator('[data-md-adult-did]').innerText(), '−2.56');
    await page.locator('[data-md-weight]').selectOption('weighted');
    assert.equal(await page.locator('[data-md-did]').innerText(), '−2.56');
    assert.match(await page.locator('[data-md-word-equation]').innerText(), /expansion-state change.*minus the comparison-state change/);
    await page.locator('[data-md-year]').fill('2019');
    assert.match(page.url(), /target=adults.*year=2019/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page fits phone width');
    const table = await page.locator('.ea-md-table').boundingBox();
    assert.ok(table.width <= 390, 'the four-cell table fits phone width');
    await page.locator('[data-md-console]').click();
    await page.waitForURL('**/learn/econometrics-kit/Console/?practice=medicaid-did');
    const transfer = await page.evaluate(() => JSON.parse(sessionStorage.getItem('causal-practice.console.transfer')));
    assert.deepEqual(transfer.parameters, { year: 2019, target: 'adults' });
    assert.match(transfer.doFile, /clear asdouble/);
    assert.match(transfer.doFile, /year == 2019/);
    assert.match(transfer.doFile, /\[pweight=population_weight_2013\]/);
    assert.match(await page.locator('.sv-transfer a').first().getAttribute('href'), /target=adults.*year=2019/);
    await page.locator('.sv-transfer button').click();
    await page.locator('.sv-transfer[data-state="ready"]').waitFor();
    assert.match(await page.locator('#console-source').inputValue(), /pweight=population_weight_2013/);
    await page.locator('#console-run').click();
    await page.waitForFunction(() => document.querySelector('#console-output')?.textContent?.includes('Linear regression'));
    const output = await page.locator('#console-output').innerText();
    assert.match(output, /Std\. err\. adjusted for 39 clusters in state_fips/);
    assert.match(output, /1 1\s+\|\s+1\.786656/);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("corn heat and NSW matching carry their analyses into Console and back", when, async () => {
  for (const item of [
    { route: "corn-heat", id: "acdc-corn-heat", button: "[data-acdc-console]", command: "regress corn_yield_bu_acre", result: "corn_yield_bu_acre" },
    { route: "nsw-matching", id: "nsw-matching", button: "[data-nsw-console]", command: "logit treat age educ", result: "Use common support and balance diagnostics" },
  ]) {
    const { page, errors } = await phone(`${item.route}/`);
    try {
      if (item.id === 'acdc-corn-heat') {
        await page.locator('[data-acdc-threshold]').selectOption('30.5');
        await page.locator('[data-acdc-county-fe]').uncheck();
      } else {
        await page.locator('[data-nsw-sample]').selectOption('NSW_RCT');
        await page.locator('[data-nsw-caliper]').evaluate(input => {
          input.value = '0.10';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
      }
      await page.locator(item.button).click();
      await page.waitForURL(`**/learn/econometrics-kit/Console/?practice=${item.id}*`);
      const bar = page.locator('.sv-transfer');
      const returnPath = await bar.locator('a').first().getAttribute('href');
      assert.ok(returnPath.startsWith(`/econometrics/practice/${item.route}/?`));
      await bar.locator('button').click();
      await page.locator('.sv-transfer[data-state="ready"]').waitFor();
      assert.match(await page.locator('#console-source').inputValue(), new RegExp(item.command));
      await page.locator('#console-run').click();
      await page.waitForFunction(marker => document.querySelector('#console-output')?.textContent?.includes(marker), item.result);
      await bar.locator('a').first().click();
      await page.waitForURL(`**/econometrics/practice/${item.route}/?*`);
      if (item.id === 'acdc-corn-heat') {
        assert.equal(await page.locator('[data-acdc-threshold]').inputValue(), '30.5');
        assert.equal(await page.locator('[data-acdc-county-fe]').isChecked(), false);
      } else {
        assert.equal(await page.locator('[data-nsw-sample]').inputValue(), 'NSW_RCT');
        assert.equal(await page.locator('[data-nsw-caliper]').inputValue(), '0.1');
      }
      assert.deepEqual(errors, [], `${item.id} raised no page errors`);
    } finally {
      await page.close();
    }
  }
});

test("data-dependent Console handoffs stay unavailable when their dataset fails to load", when, async () => {
  for (const item of [
    { route: "card-proximity-iv", file: "card-proximity-v1.csv", button: "[data-card-console]", error: "[data-card-status]" },
    { route: "corn-heat", file: "acdc-corn-heat-v1.csv", button: "[data-acdc-console]", error: "[data-acdc-error]" },
    { route: "acs-wage-selection", file: "acs-wage-selection-v1.csv", button: "[data-acs-console]", error: "[data-acs-error]" },
    { route: "nsw-matching", file: "nsw-matching-v1.csv", button: "[data-nsw-console]", error: "[data-nsw-status]", status: 200, body: "" },
  ]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    try {
      await page.route(`**/data/causal-practice/${item.file}`, (route) => route.fulfill({ status: item.status || 503, body: item.body ?? "Temporarily unavailable" }));
      await page.goto(`${site.base}/econometrics/practice/${item.route}/`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction((selector) => /could not|failed|unavailable/i.test(document.querySelector(selector)?.textContent || ""), item.error);
      assert.equal(await page.locator(item.button).isDisabled(), true, `${item.route} must not hand off an empty or unready sample`);
      assert.equal(new URL(page.url()).pathname, `/econometrics/practice/${item.route}/`);
    } finally {
      await page.close();
    }
  }
});

test("network assignment, analysis, and return keep the same chosen experiment", when, async () => {
  const { page, errors } = await phone("network-interference/");
  try {
    for (const [selector, value] of [
      ["[data-ni-direct]", "2.5"],
      ["[data-ni-spillover]", "1.8"],
      ["[data-ni-interaction]", "0.5"],
    ]) {
      await page.locator(selector).evaluate((input, next) => {
        input.value = next;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }, value);
    }
    await page.locator("[data-ni-redraw]").click();
    await page.locator("[data-ni-cluster]").selectOption("3");
    await page.locator("[data-ni-console]").click();
    await page.waitForURL("**/learn/econometrics-kit/Console/?practice=network-interference");
    const transfer = await page.evaluate(() => JSON.parse(sessionStorage.getItem("causal-practice.console.transfer")));
    assert.equal(transfer.csvName, "network-interference-2303.csv");
    assert.equal(transfer.doName, "network-interference-2303.do");
    assert.match(transfer.doFile, /import delimited using "network-interference-2303.csv"/);
    assert.deepEqual(
      [transfer.parameters.directEffect, transfer.parameters.spilloverEffect, transfer.parameters.interaction],
      [2.5, 1.8, 0.5],
    );
    const bar = page.locator(".sv-transfer");
    assert.match(await bar.locator("a").first().getAttribute("href"), /seed=2303.*cluster=3/);
    await bar.locator("button").click();
    await page.locator('.sv-transfer[data-state="ready"]').waitFor();
    assert.match(await page.locator("#console-memory").innerText(), /96 observations, 9 variables/);
    assert.match(await page.locator("#console-source").inputValue(), /margins treated#high_peer/);
    await page.locator("#console-run").click();
    await page.waitForFunction(() => document.querySelector("#console-output")?.textContent?.includes("Std. err. adjusted for 12 clusters"));
    assert.doesNotMatch(await page.locator("#console-status").innerText(), /Stopped at an error/);
    await bar.locator("a").first().click();
    await page.waitForURL("**/econometrics/practice/network-interference/?*");
    assert.match(await page.locator("[data-ni-seed]").innerText(), /2303/);
    assert.equal(await page.locator("[data-ni-direct]").inputValue(), "2.5");
    assert.equal(await page.locator("[data-ni-spillover]").inputValue(), "1.8");
    assert.equal(await page.locator("[data-ni-interaction]").inputValue(), "0.5");
    assert.equal(await page.locator("[data-ni-cluster]").inputValue(), "3");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("network handoff keeps the exercise usable when browser storage refuses it", when, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "causal-practice.console.transfer")
        throw new DOMException("storage full", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`${site.base}/econometrics/practice/network-interference/`, { waitUntil: "networkidle" });
    await page.locator("[data-ni-console]").click();
    assert.match(page.url(), /econometrics\/practice\/network-interference/);
    assert.match(await page.locator("[data-ni-feedback]").innerText(), /could not hold the sample/);
    assert.ok(await page.locator("[data-ni-download-csv]").isVisible());
    assert.ok(await page.locator("[data-ni-download-do]").isVisible());
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("an incomplete practice transfer cannot replace Console data or script", when, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`${site.base}/learn/econometrics-kit/Console/`, { waitUntil: "networkidle" });
    await page.evaluate(() => sessionStorage.setItem("causal-practice.console.transfer", JSON.stringify({
      id: "network-interference",
      csvName: "network-interference.csv",
      csv: "x\n1\n2\n",
      doFile: 'import delimited using "network-interference.csv", clear\n',
    })));
    await page.goto(`${site.base}/learn/econometrics-kit/Console/?practice=network-interference`, { waitUntil: "networkidle" });
    await page.locator("#console-source").fill("clear\nset obs 2\ngenerate x = _n\n");
    await page.locator("#console-run").click();
    await page.waitForFunction(() => document.querySelector("#console-memory")?.textContent?.includes("2 observations,"));
    const script = await page.locator("#console-source").inputValue();
    await page.locator(".sv-transfer button").click();
    await page.locator('.sv-transfer[data-state="error"]').waitFor();
    assert.match(await page.locator(".sv-transfer-feedback").innerText(), /did not provide usable data and do-file names/);
    assert.match(await page.locator("#console-memory").innerText(), /2 observations,/);
    assert.equal(await page.locator("#console-source").inputValue(), script);
    assert.equal(await page.locator(".console-tab", { hasText: "undefined" }).count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("other practice samples open and run through their own Console handoffs", when, async () => {
  for (const item of [
    { route: "attrition", id: "attrition", button: "[data-at-console]", model: /regress|summarize/ },
    { route: "card-proximity-iv", id: "card-proximity-iv", button: "[data-card-console]", model: /ivregress/ },
    { route: "small-cluster-rct", id: "small-cluster-rct", button: "[data-small-cluster-load-console]", model: /regress/ },
    { route: "acs-wage-selection", id: "acs-wage-selection", button: "[data-acs-console]", model: /regress/ },
  ]) {
    const { page, errors } = await phone(`${item.route}/`);
    try {
      await page.waitForFunction((selector) => {
        const button = document.querySelector(selector);
        return button && !button.disabled;
      }, item.button);
      await page.locator(item.button).click();
      await page.waitForURL(`**/learn/econometrics-kit/Console/?practice=${item.id}`);
      const transfer = await page.evaluate(() => JSON.parse(sessionStorage.getItem("causal-practice.console.transfer")));
      assert.equal(transfer.id, item.id);
      assert.ok(typeof transfer.csv === "string" || typeof transfer.csvUrl === "string");
      assert.ok(transfer.csvName.endsWith(".csv"));
      assert.ok(transfer.doName.endsWith(".do"));
      assert.match(transfer.doFile, item.model);
      const bar = page.locator(".sv-transfer");
      await bar.locator("button").click();
      await page.locator('.sv-transfer[data-state="ready"]').waitFor();
      assert.equal(await page.locator("#console-source").inputValue(), transfer.doFile);
      await page.locator("#console-run").click();
      await page.waitForFunction(() => /Ran \d+ commands?\b|Stopped at an error/.test(document.querySelector("#console-status")?.textContent || ""));
      assert.doesNotMatch(await page.locator("#console-status").innerText(), /Stopped at an error/, `${item.id} script runs`);
      await bar.locator("a").first().click();
      await page.waitForURL(`**/econometrics/practice/${item.route}/`);
      assert.deepEqual(errors, [], `${item.id} raised no page errors`);
    } finally {
      await page.close();
    }
  }
});

test("the Medicaid handoff keeps the selected year and recovers from storage and fetch failures", when, async () => {
  for (const mode of ["normal", "quota", "blocked", "fetch-fail"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const errors = [];
    if (mode !== "normal")
      await context.addInitScript((failure) => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === "causal-practice.console.transfer" &&
              (failure === "blocked" || String(value).length > 100_000))
            throw new DOMException("storage full", "QuotaExceededError");
          return original.call(this, key, value);
        };
      }, mode);
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      await page.goto(`${site.base}/econometrics/practice/medicaid-heterogeneity/`, { waitUntil: "networkidle" });
      await page.waitForFunction(() => document.querySelector("[data-mh-pre-difference]")?.textContent === "−14.39");
      assert.equal(await page.locator("[data-mh-pre-low]").innerText(), "−1.78");
      assert.equal(await page.locator("[data-mh-pre-high]").innerText(), "−16.17");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "pre-period check fits a phone");
      await page.locator("[data-mh-year]").selectOption("2019");
      await page.locator(".ea-mh-intro [data-mh-console]").click();
      if (mode === "blocked") {
        assert.match(page.url(), /econometrics\/practice\/medicaid-heterogeneity/);
        assert.match(await page.locator("[data-mh-transfer-status]").innerText(), /could not store the handoff/);
        assert.equal(await page.locator("[data-mh-transfer-status] a").getAttribute("download"), "medicaid-baseline-2019.do");
      } else {
        await page.waitForURL("**/learn/econometrics-kit/Console/?practice=medicaid-heterogeneity");
        const transfer = await page.evaluate(() => JSON.parse(sessionStorage.getItem("causal-practice.console.transfer")));
        assert.equal(transfer.parameters.year, 2019);
        assert.match(transfer.doFile, /estimates store pretrend/);
        assert.equal(typeof transfer.csv === "string", mode === "normal");
        assert.match(await page.locator(".sv-transfer-title").innerText(), /Medicaid subgroup practice · 2019/);
        assert.equal(await page.locator(".sv-transfer").evaluate((bar) => getComputedStyle(bar).backgroundColor), "rgb(244, 209, 70)");
        assert.equal(await page.locator(".sv-transfer button").evaluate((button) => getComputedStyle(button).backgroundColor), "rgb(25, 35, 40)");
        assert.ok((await page.locator(".sv-transfer button").evaluate((button) => button.getBoundingClientRect().height)) >= 44);
        if (mode === "fetch-fail")
          await page.route("**/data/causal-practice/medicaid-baseline-heterogeneity-v1.csv", (route) => route.abort());
        await page.locator(".sv-transfer button").click();
        await page.waitForFunction(() => !document.querySelector(".sv-transfer button").textContent.includes("Loading"));
        if (mode === "fetch-fail") {
          assert.match(await page.locator(".sv-transfer-feedback").innerText(), /Check your connection and retry/);
          assert.match(await page.locator(".sv-transfer button").innerText(), /Retry loading/);
          assert.equal(await page.evaluate(() => !!sessionStorage.getItem("causal-practice.console.transfer")), true);
          await page.unroute("**/data/causal-practice/medicaid-baseline-heterogeneity-v1.csv");
          await page.locator(".sv-transfer button").click();
          await page.waitForFunction(() => document.querySelector(".sv-transfer button").textContent.includes("Files added to Console"));
        } else
          assert.match(await page.locator(".sv-transfer button").innerText(), /Files added to Console/);
        assert.match(await page.locator(".sv-transfer-feedback").innerText(), /Review it before you run/);
        assert.equal(await page.evaluate(() => scrollY), 0, "the handoff receipt is visible after loading");
        await page.locator(".sv-transfer-review").click();
        assert.equal(new URL(page.url()).hash, "#console-editor");
        assert.match(await page.locator("#console-source").inputValue(), /year == 2019/);
        assert.equal(await page.evaluate(() => sessionStorage.getItem("causal-practice.console.transfer")), null);
      }
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("the practice index gives questions the phone width", when, async () => {
  const { page, errors } = await phone("");
  try {
    assert.equal(
      await page.locator("body").getAttribute("data-surface"),
      "kit-practice",
    );
    const row = await page
      .locator(".ea-practice-list li")
      .first()
      .evaluate((node) => {
        const title = node.querySelector("h2").getBoundingClientRect();
        const button = node.querySelector(".ea-button").getBoundingClientRect();
        return {
          titleWidth: title.width,
          buttonBelow: button.top >= title.bottom,
        };
      });
    assert.ok(row.titleWidth > 250, "the question has most of the phone width");
    assert.ok(row.buttonBelow, "Open set follows the question");
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("the practice finder searches method context and keeps the sequence usable", when, async () => {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      await page.goto(`${site.base}/econometrics/practice/`, {
        waitUntil: "networkidle",
      });
      const cards = page.locator(".ea-practice-list li:visible");
      assert.equal(await cards.count(), 26);
      const search = page.locator("#practice-search");
      const entry = await page.evaluate(() => {
        const finder = document.querySelector(".ea-practice-finder");
        const detail = document.querySelector(".ea-practice-intro-detail");
        const label = finder.querySelector('label[for="practice-search"]');
        const parse = (value) => value.match(/[\d.]+/g).slice(0, 3).map(Number);
        const luminance = (value) => {
          const [r, g, b] = parse(value).map((channel) => {
            const x = channel / 255;
            return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const a = luminance(getComputedStyle(label).color);
        const b = luminance(getComputedStyle(finder).backgroundColor);
        return {
          contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
          searchTop: document.querySelector("#practice-search").getBoundingClientRect().top,
          finderTop: finder.getBoundingClientRect().top,
          detailTop: detail.getBoundingClientRect().top,
        };
      });
      assert.ok(entry.contrast >= 4.5, "finder text remains readable on its light card");
      if (width === 390) {
        assert.ok(entry.searchTop < 844, "the search field appears on the first phone screen");
        assert.ok(entry.finderTop < entry.detailTop, "find a question before the long introduction");
      }
      await search.fill("difference-in-differences");
      assert.ok((await cards.count()) >= 5);
      assert.match(await page.locator("#practice-search-status").innerText(), /of 26 investigations match/);
      await search.fill("Medicaid");
      assert.equal(await cards.count(), 2);
      assert.equal(await page.locator("#practice-sequence").isVisible(), false);
      assert.equal(await page.locator("#practice-sequence-more").isVisible(), true);
      await search.fill("no matching design here");
      assert.equal(await cards.count(), 0);
      assert.equal(await page.locator("#practice-no-results").isVisible(), true);
      await page.locator("#practice-search-clear").click();
      assert.equal(await cards.count(), 26);
      assert.equal(await page.locator("#practice-no-results").isVisible(), false);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
});

test("the practice index keeps direct routes when scripting is unavailable", when, async () => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    await page.goto(`${site.base}/econometrics/practice/`);
    assert.equal(await page.locator(".ea-practice-list li:visible").count(), 26);
    assert.equal(await page.locator("#practice-suggestions a").count(), 3);
    assert.equal(await page.locator("#practice-search").isVisible(), false);
  } finally {
    await context.close();
  }
});

test(
  "foundation plots keep readable, scrollable lines on phones",
  when,
  async () => {
    for (const name of ["ovb", "rct", "did"]) {
      const { page, errors } = await phone(`${name}/`);
      try {
        await page.locator(`[data-${name}-plot] svg`).waitFor();
        const plot = await page
          .locator(`[data-${name}-plot]`)
          .evaluate((node) => {
            const swatch = document.createElement('span');
            node.append(swatch);
            const color = token => {
              swatch.style.color = `var(${token})`;
              return getComputedStyle(swatch).color;
            };
            const ink = color('--kit-ink');
            const action = color('--kit-action');
            swatch.remove();
            return {
              client: node.clientWidth,
              scroll: node.scrollWidth,
              tabIndex: node.tabIndex,
              ink,
              action,
              colors: [...new Set([...node.querySelectorAll('line')].map(line => getComputedStyle(line).stroke))],
            };
          });
        assert.ok(
          plot.scroll > plot.client,
          `${name} chart scrolls within its panel`,
        );
        assert.equal(plot.tabIndex, 0, `${name} chart is keyboard focusable`);
        assert.ok(
          plot.colors.includes(plot.ink),
          `${name} has a charcoal series`,
        );
        assert.ok(
          plot.colors.includes(plot.action),
          `${name} has a vermilion series`,
        );
        assert.equal(
          await page.locator(".ea-chart-scroll-hint").isVisible(),
          true,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    }
  },
);

test("the minimum-wage lab updates its question and model", when, async () => {
  const { page, errors } = await phone("dlr-minwage/");
  try {
    assert.equal(
      await page.locator("[data-dlr-estimate]").innerText(),
      "-0.211",
    );
    assert.equal(await page.locator("[data-dlr-plot] svg").count(), 1);
    assert.match(
      await page.locator("[data-dlr-question]").innerText(),
      /Total private-sector employment/,
    );
    await page.locator("[data-dlr-outcome]").selectOption("earnings");
    await page.locator("[data-dlr-specification]").selectOption("1");
    assert.equal(
      await page.locator("[data-dlr-estimate]").innerText(),
      "0.217",
    );
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("student worksheets retain the white print surface", when, async () => {
  const { page, errors } = await phone("rct-handout/");
  try {
    assert.equal(
      await page.locator("body").getAttribute("data-surface"),
      "course",
    );
    await page.emulateMedia({ media: "print" });
    assert.equal(
      await page
        .locator("body")
        .evaluate((node) => getComputedStyle(node).backgroundColor),
      "rgb(255, 255, 255)",
    );
    assert.equal(
      await page
        .locator(".ea-header")
        .evaluate((node) => getComputedStyle(node).display),
      "none",
    );
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});
