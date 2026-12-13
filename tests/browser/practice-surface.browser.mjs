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
          .evaluate((node) => ({
            client: node.clientWidth,
            scroll: node.scrollWidth,
            tabIndex: node.tabIndex,
            colors: [
              ...new Set(
                [...node.querySelectorAll("line")].map(
                  (line) => getComputedStyle(line).stroke,
                ),
              ),
            ],
          }));
        assert.ok(
          plot.scroll > plot.client,
          `${name} chart scrolls within its panel`,
        );
        assert.equal(plot.tabIndex, 0, `${name} chart is keyboard focusable`);
        assert.ok(
          plot.colors.includes("rgb(32, 33, 36)"),
          `${name} has a charcoal series`,
        );
        assert.ok(
          plot.colors.includes("rgb(180, 62, 28)"),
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
