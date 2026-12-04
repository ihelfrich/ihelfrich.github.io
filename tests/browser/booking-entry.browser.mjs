import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { serve } from "../helpers/serve-dist.mjs";

const fixture = JSON.parse(await readFile(new URL("../../src/data/booking-fixture-v2.json", import.meta.url)));
fixture.step = 15;
const consult = fixture.types.find(type => type.id === "consulting-intro");
consult.lengths.find(length => length.minutes === 30).runs = [["2026-12-09T16:15:00Z", "2026-12-09T16:15:00Z"]];
const introLength = fixture.types.find(type => type.id === "tutoring-intro").lengths[0];
introLength.runs = [];
introLength.extraStarts = ["2026-12-09T16:20:00Z"];
let browser, site;
before(async () => {
  browser = await chromium.launch(process.env.HG_CHROME ? { executablePath: process.env.HG_CHROME } : { channel: "chrome" });
  site = await serve();
});
after(async () => { await browser?.close(); site?.server.close(); });

for (const [source, intent, type, minutes] of [
  ["/job-market/", "job-market", "job-market", 30],
  ["/work/", "consulting", "consulting-intro", 30],
  ["/teaching/", "intro", "tutoring-intro", 20],
]) {
  test(source + " opens the appropriate booking", async t => {
    const page = await browser.newPage({ timezoneId: "America/Chicago" });
    t.after(() => page.close());
    await page.clock.setFixedTime(new Date(fixture.generated));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === site.base) return route.continue();
      if (url.hostname === "script.google.com") return route.fulfill({ json: url.searchParams.has("check")
        ? { version: 2, check: true, ok: true, available: true, checkedAt: fixture.generated }
        : fixture });
      return route.abort();
    });
    await page.goto(site.base + source);
    await page.locator('a[href="/book/?for=' + intent + '"]').first().click();
    await page.locator('.board-types input[value="' + type + '"]:checked').waitFor({ state: "attached" });
    assert.equal(await page.locator(".board-segment input:checked").inputValue(), String(minutes));
    if (intent === "intro") {
      const checked = page.waitForRequest(request => new URL(request.url()).searchParams.get("check") === "tutoring-intro");
      await page.locator('.board-soon[data-start="2026-12-09T16:20:00.000Z"]').press("Enter");
      assert.equal(Date.parse(new URL((await checked).url()).searchParams.get("start")), Date.parse(introLength.extraStarts[0]));
      const link = page.locator(".board-confirm-button");
      await link.waitFor();
      assert.equal(new URL(await link.getAttribute("href")).pathname, "/meet/ianhelfrich/tutoring-intro");
    }
    if (intent === "consulting") {
      await page.locator(".board-zone-change").click();
      await page.locator(".board-zone-chooser select").selectOption("America/New_York");
      await page.locator('.board-soon[data-start="2026-12-09T16:15:00.000Z"]').press("Enter");
      const link = page.locator(".board-confirm-button");
      await link.waitFor();
      const dest = new URL(await link.getAttribute("href"));
      assert.equal(dest.origin, "https://app.usemotion.com");
      assert.equal(dest.pathname, "/meet/ianhelfrich/consulting-intro");
      assert.equal(dest.searchParams.get("date"), "12-09-2026");
    }
  });
}

test("a failed feed leaves the direct Motion links usable", async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route("**/*", route => new URL(route.request().url()).origin === site.base ? route.continue() : route.abort());
  await page.goto(site.base + "/book/");
  const links = page.locator("[data-booking-links] a[href^='https://app.usemotion.com/meet/']");
  await links.first().waitFor();
  // Each Motion link offers one length, so every length the board offers needs its own link here.
  const offered = fixture.types.flatMap(type => type.lengths.map(length => length.href)).sort();
  const listed = [...new Set(await links.evaluateAll(nodes => nodes.map(node => node.href)))].sort();
  assert.deepEqual(listed, offered);
  for (const index of [...Array(await links.count()).keys()]) assert.ok(await links.nth(index).isVisible());
});
