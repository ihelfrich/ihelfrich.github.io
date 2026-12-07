import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { serve } from "../helpers/serve-dist.mjs";

let browser, site, url;
before(async () => {
  browser = await chromium.launch(
    process.env.HG_CHROME
      ? { executablePath: process.env.HG_CHROME }
      : { channel: "chrome" },
  );
  if (process.env.FLUBBER_URL) url = process.env.FLUBBER_URL;
  else {
    site = await serve();
    url = site.base + "/teaching/flubber/";
  }
});
after(async () => {
  await browser?.close();
  site?.server.close();
});
async function visit(t, options = {}) {
  const p = await browser.newPage(options),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(async () => {
    await p.close();
    assert.deepEqual(errors, []);
  });
  await p.route("**/*", (route) => {
    const target = new URL(route.request().url());
    if (target.protocol === "blob:" || target.origin === new URL(url).origin)
      return route.continue();
    return route.abort();
  });
  await p.goto(url);
  await p.locator("#fl-mean").filter({ hasText: "0.00" }).waitFor();
  return p;
}
async function setRange(page, id, value) {
  await page.locator(id).evaluate((input, v) => {
    input.value = v;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, String(value));
}
test("dragging the actual gel changes the model; tail gates, sampling and pinning remain independent", async (t) => {
  const p = await visit(t, { viewport: { width: 1280, height: 900 } });
  assert.equal(await p.locator("#fl-prob").innerText(), "15.87%");
  await p.locator("#fl-canvas").scrollIntoViewIfNeeded();
  const box = await p.locator("#fl-canvas").boundingBox(),
    x = box.x + box.width * 0.49,
    y = box.y + box.height * 0.7;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + box.width * 0.12, y - 32, { steps: 8 });
  await p.mouse.up();
  assert.ok(Number(await p.locator("#fl-param-mu").inputValue()) > 0.7);
  await p.locator("#fl-pin").click();
  assert.ok(await p.locator("#fl-pinned").isVisible());
  await p.locator("#fl-drop").click();
  assert.match(await p.locator("#fl-count").innerText(), /of 50/);
  await p.locator("#fl-source").click();
  assert.match(await p.locator("#fl-moment-note").innerText(), /50 draws/);
  await setRange(p, "#fl-cut", 0);
  assert.match(await p.locator("#fl-count").innerText(), /of 50/);
  await p.locator("#fl-rain").click();
  await p.waitForFunction(
    () => !document.querySelector("#fl-count").textContent.includes("of 50 "),
  );
  await p.locator("#fl-rain").click();
  await p.locator("#fl-reset").click();
  await setRange(p, "#fl-cut", 1.65);
  await p.locator("#fl-check").click();
  assert.match(await p.locator("#fl-feedback").innerText(), /You found/);
});
test("phone layout and keyboard controls complete polling, chi-square, t and fingerpaint experiments", async (t) => {
  const p = await visit(t, {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  for (const [family, key, val] of [
    ["t", "df", 4],
    ["chisq", "k", 1],
    ["poll", "n", 200],
  ]) {
    await p.locator('[data-family="' + family + '"]').tap();
    await setRange(p, "#fl-param-" + key, val);
    if (family === "t") {
      await p.locator('[data-side="both"]').tap();
      await setRange(p, "#fl-cut", 2.78);
    }
    if (family === "chisq") {
      await setRange(p, "#fl-cut", 3.84);
      assert.equal(await p.locator("#fl-kurt").innerText(), "15.00");
    }
    await p.locator("#fl-check").tap();
    assert.match(await p.locator("#fl-feedback").innerText(), /You found/);
  }
  await p.locator('[data-family="paint"]').tap();
  for (const at of [-4, 4]) {
    await setRange(p, "#fl-position", at);
    await p.locator("#fl-stamp").press("Enter");
  }
  await p.locator("#fl-check").tap();
  assert.match(await p.locator("#fl-feedback").innerText(), /You found/);
  await p.locator("#fl-lens").selectOption("kurt");
  assert.ok(await p.locator("#fl-lens-chart").isVisible());
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
});
test("custom blobs can be added, removed, shared and restored", async (t) => {
  const p = await visit(t);
  await p.locator('[data-family="mix"]').click();
  await p.locator("#fl-preset").selectOption("comet");
  await p.locator("#fl-add").click();
  assert.equal(await p.locator("#fl-blobs button").count(), 3);
  await p.locator("#fl-remove").click();
  await p.locator("#fl-check").click();
  assert.match(await p.locator("#fl-feedback").innerText(), /You found/);
  const skew = await p.locator("#fl-skew").innerText();
  await p.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (v) => {
          window.flubberTestLink = v;
        },
      },
    }),
  );
  await p.locator("#fl-share").click();
  const link = await p.evaluate(() => window.flubberTestLink);
  await p.goto("about:blank");
  await p.goto(link);
  await p.locator('[data-family="mix"][aria-pressed="true"]').waitFor();
  assert.equal(await p.locator("#fl-skew").innerText(), skew);
  assert.equal(
    await p.locator('[data-family="mix"]').getAttribute("aria-pressed"),
    "true",
  );
});

test("a two-finger stretch widens a bell; a connected paint stroke changes its moments", async (t) => {
  const p = await visit(t, {
    viewport: { width: 660, height: 850 },
    hasTouch: true,
    isMobile: true,
  });
  const client = await p.context().newCDPSession(p);
  await p.locator("#fl-canvas").scrollIntoViewIfNeeded();
  const box = await p.locator("#fl-canvas").boundingBox(),
    x = box.x + box.width * 0.48,
    y = box.y + box.height * 0.68;
  const touch = (type, points) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y, id]) => ({ x, y, id })),
    });
  await touch("touchStart", [
    [x - 22, y, 1],
    [x + 22, y, 2],
  ]);
  await touch("touchMove", [
    [x - 45, y, 1],
    [x + 45, y, 2],
  ]);
  await touch("touchEnd", []);
  assert.ok(Number(await p.locator("#fl-param-sigma").inputValue()) > 1.25);
  await p.goto(url + "?mode=paint&lens=kurt");
  await p.locator('[data-family="paint"][aria-pressed="true"]').waitFor();
  await p.locator("#fl-canvas").scrollIntoViewIfNeeded();
  const c = await p.locator("#fl-canvas").boundingBox(),
    drawY = c.y + 0.58 * c.height;
  await touch("touchStart", [[c.x + c.width * 0.75, drawY, 1]]);
  await touch("touchMove", [[c.x + c.width * 0.81, drawY, 1]]);
  await touch("touchEnd", []);
  assert.ok(Number(await p.locator("#fl-mean").textContent()) > 0);
  assert.ok(await p.locator("#fl-lens-chart").isVisible());
  // Bring the controls fully into the viewport before switching from a raw two-finger
  // CDP gesture sequence to a tap. Check the actual hit target on a mobile viewport.
  const dropControl = p.locator("#fl-drop");
  await dropControl.evaluate((button) =>
    button.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await p.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  const dropBox = await dropControl.boundingBox();
  const at = [dropBox.x + dropBox.width / 2, dropBox.y + dropBox.height / 2, 1];
  assert.equal(
    await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, at),
    "fl-drop",
  );
  await p.evaluate(() => {
    window.flubberTouchTrace = [];
    for (const type of ["pointerdown", "pointerup", "pointercancel", "click"]) {
      document.addEventListener(
        type,
        (e) =>
          window.flubberTouchTrace.push([
            e.type,
            e.target.id,
            e.clientX,
            e.clientY,
          ]),
        true,
      );
    }
  });
  await touch("touchStart", [at]);
  await touch("touchEnd", []);
  try {
    await p
      .locator("#fl-count")
      .filter({ hasText: "of 50" })
      .waitFor({ timeout: 3000 });
  } catch (error) {
    const info = await p.evaluate(() => ({
      events: window.flubberTouchTrace,
      scale: visualViewport.scale,
      offset: [visualViewport.offsetLeft, visualViewport.offsetTop],
      count: document.querySelector("#fl-count").textContent,
    }));
    throw new Error(
      "Touch sample control: " + JSON.stringify({ at, ...info }),
      { cause: error },
    );
  }
  await p.locator("#fl-export[href^='blob:']").waitFor();
});

test("a phone can download the generated sample from a painted distribution", async (t) => {
  const p = await visit(t, {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await p.locator('[data-family="paint"]').tap();
  await setRange(p, "#fl-position", 4);
  await p.locator("#fl-stamp").tap();
  await p.locator("#fl-drop").tap();
  await p.locator("#fl-export[href^='blob:']").waitFor();
  assert.match(await p.locator("#fl-count").innerText(), /of 50/);
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    p.locator("#fl-export").tap(),
  ]);
  assert.equal(download.suggestedFilename(), "flubber-paint-draws.csv");
  const stream = await download.createReadStream();
  let csv = "";
  for await (const chunk of stream) csv += chunk;
  assert.equal(csv.split("\n").length, 51);
});

test("arcade masks predictions, scores all five rounds once, and restores a custom free-play shape", async (t) => {
  const p = await visit(t);
  await setRange(p, "#fl-param-mu", -0.75);
  await p.locator("#fl-play").click();
  for (let i = 0; i < 5; i++) {
    assert.equal(
      await p.locator("#fl-round-count").innerText(),
      "Round " + (i + 1) + " / 5",
    );
    if ([0, 2, 4].includes(i)) {
      assert.equal(await p.locator("#fl-prob").innerText(), "Your guess");
      if (i === 0) {
        await p.locator("#fl-fire").click();
        assert.match(
          await p.locator("#fl-round-result").innerText(),
          /Too much/,
        );
        await p.locator("#fl-retry").click();
      }
      await setRange(p, "#fl-cut", i === 0 ? 0.67 : i === 2 ? 2.13 : 3.84);
    } else {
      await setRange(p, "#fl-param-mu", i === 1 ? 2 : 3);
      await setRange(p, "#fl-param-sigma", i === 1 ? 0.65 : 0.8);
      if (i === 3) await setRange(p, "#fl-param-mass", 0.5);
    }
    await p.locator("#fl-fire").click();
    assert.equal(await p.locator("#fl-retry").isVisible(), false);
    await p.locator("#fl-advance").click();
  }
  assert.equal(await p.locator("#fl-round-count").innerText(), "5 / 5 solved");
  await p.locator("#fl-exit").click();
  assert.equal(await p.locator("#fl-param-mu").inputValue(), "-0.75");
});
test("mean machine, interval gates, moment keys and outlier seesaw work in a reduced-motion phone viewport", async (t) => {
  const p = await visit(t, {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  });
  await p.locator('[data-side="interval"]').tap();
  assert.equal(await p.locator("#fl-prob").innerText(), "68.27%");
  await setRange(p, "#fl-upper", 2);
  assert.equal(await p.locator("#fl-prob").innerText(), "81.86%");
  await p.locator('[data-moment="kurt"]').tap();
  assert.equal(await p.locator("#fl-lens").inputValue(), "kurt");
  await p.locator("#fl-group-size").selectOption("16");
  await p.locator("#fl-group-many").tap();
  assert.match(
    await p.locator("#fl-machine-readout").innerText(),
    /200 handfuls/,
  );
  assert.match(await p.locator("#fl-machine-note").innerText(), /SE = 0.25/);
  await setRange(p, "#fl-param-sigma", 1.5);
  assert.equal(
    await p.locator("#fl-machine-readout").innerText(),
    "Tray empty",
  );
  await p.locator('[data-bench="balance"]').tap();
  await p.locator("#fl-launch").tap();
  assert.match(
    await p.locator("#fl-balance-readout").innerText(),
    /Mean 1.00.*Median 0.25/,
  );
  await p.locator("#fl-center").tap();
  assert.match(await p.locator("#fl-balance-readout").innerText(), /Mean 0.00/);
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
});
test("plucking deforms the drawn gel while model moments stay fixed; music only loads on request", async (t) => {
  const p = await visit(t);
  const canvas = p.locator("#fl-canvas");
  await p.locator("#fl-pluck").click();
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  const x = box.x + box.width * 0.5,
    y = box.y + box.height * 0.55;
  const image = await canvas.evaluate((c) => c.toDataURL());
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 4, y - 45, { steps: 6 });
  await p.waitForFunction(
    (before) => document.querySelector("#fl-canvas").toDataURL() !== before,
    image,
  );
  await p.mouse.up();
  assert.equal(await p.locator("#fl-mean").innerText(), "0.00");
  assert.equal(await p.locator("#fl-sd").innerText(), "1.00");
  await p.locator("#fl-material").selectOption("taffy");
  await p.locator("#fl-jiggle").click();
  const track = p.locator("#fl-track");
  const music = p.locator("#fl-music-toggle");
  assert.equal(await track.getAttribute("src"), null);
  await music.click();
  await p.waitForFunction(() => document.querySelector("#fl-track").currentTime > 0.1);
  assert.equal(await track.evaluate((audio) => audio.loop), true);
  await p.locator("#fl-jiggle").click();
  assert.equal(await track.evaluate((audio) => audio.paused), false);
  await music.click();
  assert.equal(await track.evaluate((audio) => audio.paused), true);
  assert.equal(await music.getAttribute("aria-expanded"), "false");
  const stoppedAt = await track.evaluate((audio) => audio.currentTime);
  await music.click();
  await p.waitForFunction((time) => document.querySelector("#fl-track").currentTime > time + 0.1, stoppedAt);
  await music.click();
});
