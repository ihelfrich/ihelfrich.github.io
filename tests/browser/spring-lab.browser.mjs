import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { serve } from "../helpers/serve-dist.mjs";

test("the phase dial, spring and graphs agree, and release starts at a valid time", async (t) => {
  const site = await serve();
  t.after(() => site.server.close());
  const browser = await chromium.launch(
    process.env.HG_CHROME
      ? { executablePath: process.env.HG_CHROME }
      : { channel: "chrome" },
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(site.base + "/teaching/spring-lab/");
  await page.getByRole("button", { name: "First turn", exact: true }).click();
  const t1 = Math.atan(2) / 2;
  const tip = await page.locator("#phase-tip").getAttribute("cy");
  const displacement = 0.5 * Math.exp(-t1) * Math.sin(2 * t1);
  assert.ok(Math.abs((138 - Number(tip)) / 174 - displacement) < 1e-9);
  assert.equal(
    Number(await page.locator(".q9-plots circle").nth(1).getAttribute("cy")),
    62,
  );
  await page.getByRole("button", { name: "Sine crest", exact: true }).click();
  assert.equal(await page.locator("#phase-sine").textContent(), "1.000");
  assert.match(await page.locator("#q9-status").textContent(), /x′ = -0\.228/);
  await page.locator("#q9-sim").click();
  await page.locator("#sl-reset").click();
  // The browser can supply a first frame stamped before the click handler ran.
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      window.requestAnimationFrame = raf;
      return raf((timestamp) => cb(timestamp - 50));
    };
    document.getElementById("sl-play").click();
  });
  await page.waitForFunction(
    () => parseFloat(document.querySelector("#sl-clock").textContent) > 0.1,
  );
  assert.deepEqual(errors, []);
});
