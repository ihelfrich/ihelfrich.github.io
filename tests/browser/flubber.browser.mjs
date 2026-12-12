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
  await p.waitForFunction(
    () => document.querySelector("#fl-track").currentTime > 0.1,
  );
  assert.equal(await track.evaluate((audio) => audio.loop), true);
  await p.locator("#fl-jiggle").click();
  assert.equal(await track.evaluate((audio) => audio.paused), false);
  await music.click();
  assert.equal(await track.evaluate((audio) => audio.paused), true);
  assert.equal(await music.getAttribute("aria-expanded"), "false");
  const stoppedAt = await track.evaluate((audio) => audio.currentTime);
  await music.click();
  await p.waitForFunction(
    (time) => document.querySelector("#fl-track").currentTime > time + 0.1,
    stoppedAt,
  );
  await music.click();
});

test("recording drives the spring at the measured phase, recovers after seeking, and honors stop and reduced motion", async (t) => {
  const p = await visit(t);
  await p.locator("#fl-music-toggle").scrollIntoViewIfNeeded();
  const still = await p.locator("#fl-canvas").evaluate((c) => c.toDataURL());
  await p.evaluate(() => {
    window.pulses = [];
    document.addEventListener("flubber-beat", (e) =>
      window.pulses.push(e.detail),
    );
  });
  await p.locator("#fl-music-toggle").click();
  await p.waitForFunction(() => window.pulses.length >= 3);
  assert.notEqual(
    await p.locator("#fl-canvas").evaluate((c) => c.toDataURL()),
    still,
  );
  assert.equal(await p.locator("#fl-mean").innerText(), "0.00");
  await p.locator("#fl-beat-sample").check();
  await p.waitForFunction(() =>
    document.querySelector("#fl-count").textContent.includes("of 1 "),
  );
  await p.locator("#fl-beat-sample").uncheck();
  const beats = await p.evaluate(() => window.pulses.slice(-3));
  for (const beat of beats) {
    const late = beat.time - (0.08 + 0.6 * beat.beat);
    assert.ok(late >= -0.001 && late < 0.12);
  }
  assert.ok(beats[2].beat > beats[0].beat);
  assert.match(await p.locator("#fl-beat-rate").innerText(), /100 BPM/);
  await p.locator("#fl-beat-stop").click();
  const stopped = await p.evaluate(() => window.pulses.length);
  await p.waitForTimeout(780);
  assert.equal(await p.evaluate(() => window.pulses.length), stopped);
  await p.locator("#fl-beat-auto").click();
  await p.evaluate(() => {
    document.querySelector("#fl-track").currentTime = 35.5;
  });
  await p.waitForFunction(() => window.pulses.at(-1)?.time > 35.5, null, {
    timeout: 4500,
  });
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForFunction(() =>
    document.querySelector("#fl-beat-rate").textContent.includes("Reduced"),
  );
  assert.equal(await p.locator("#js-beat-drop").isDisabled(), true);
  const quiet = await p.evaluate(() => window.pulses.length);
  await p.waitForTimeout(730);
  assert.equal(await p.evaluate(() => window.pulses.length), quiet);
  assert.equal(await p.locator("#fl-track").evaluate((a) => a.paused), false);
  await p.locator("#fl-music-toggle").click();
  assert.equal(await p.locator("#fl-track").evaluate((a) => a.paused), true);
});

test("all Jelly Lab rooms render and grade on a phone; trails, predictions, sharing and keyboard work", async (t) => {
  const p = await visit(t, {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await p.locator("#fl-studio").scrollIntoViewIfNeeded();
  const wing = p.locator("#js-wing"),
    room = p.locator("#js-room");
  let count = 0;
  for (const value of await wing
    .locator("option")
    .evaluateAll((es) => es.map((e) => e.value))) {
    await wing.selectOption(value);
    for (const id of await room
      .locator("option")
      .evaluateAll((es) => es.map((e) => e.value))) {
      await room.selectOption(id);
      assert.ok((await p.locator("#js-metrics dd").count()) >= 2, id);
      assert.ok(
        await p
          .locator(id === "galton" ? "#js-pegs" : "#js-canvas")
          .isVisible(),
        id,
      );
      await p.locator("#js-check").click();
      assert.ok((await p.locator("#js-feedback").innerText()).length > 10, id);
      count++;
    }
  }
  assert.ok(count >= 91);
  await p.locator("#js-trail").selectOption("first");
  assert.equal(await room.inputValue(), "galton");
  await p.locator("#js-fifty").click();
  assert.match(
    await p.locator("#js-landed").innerText(),
    /50 landed · 0 in flight/,
  );
  await p.locator("#js-next").click();
  assert.equal(await room.inputValue(), "binning");
  await p.locator("#js-prev").click();
  assert.equal(await room.inputValue(), "galton");
  await p.locator("#js-find").fill("Welch");
  await p.locator("#js-results button").click();
  assert.equal(await room.inputValue(), "welch");
  await setRange(p, "#js-dial-0", 1);
  await setRange(p, "#js-dial-1", 20);
  await p.locator("#js-check").click();
  assert.match(
    await p.locator("#js-feedback").innerText(),
    /meets the challenge/,
  );
  await p.locator("#js-predict").click();
  assert.match(await p.locator("#js-question").innerText(), /will change/);
  await p.locator('#js-prediction [data-direction="1"]').click();
  assert.match(await p.locator("#js-feedback").innerText(), /went from/);
  await p.locator("#js-reset").click();
  await p.locator("#js-dial-0").focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.locator("#js-dial-0").inputValue(), "2.55");
  await p
    .context()
    .grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: new URL(url).origin,
    });
  await p.locator("#js-link").click();
  await p.waitForFunction(
    () => document.querySelector("#js-feedback").textContent.length > 0,
  );
  const feedback = await p.locator("#js-feedback").innerText();
  assert.match(feedback, /Copied|Experiment link/);
  const link = feedback.startsWith("Experiment link")
    ? feedback.slice("Experiment link: ".length)
    : await p.evaluate(() => navigator.clipboard.readText());
  const params = new URL(link).searchParams;
  assert.equal(params.get("lab"), "welch");
  assert.match(params.get("dials"), /2.55,12/);
  await p.goto(link);
  assert.equal(await room.inputValue(), "welch");
  assert.equal(await p.locator("#js-dial-0").inputValue(), "2.55");
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
});

test("beat-fed pinball lands real branches, stops spawning on mute, and the surface drag changes the model", async (t) => {
  const p = await visit(t);
  await p.locator("#js-trail").selectOption("first");
  await p.locator("#js-pegs").scrollIntoViewIfNeeded();
  await setRange(p, "#js-dial-0", 100);
  await p.locator("#js-beat-drop").check();
  await p.locator("#js-music").click();
  await p.waitForFunction(
    () => Number.parseInt(document.querySelector("#js-landed").textContent) > 0,
  );
  await p.locator("#js-music").click();
  await p.waitForFunction(() =>
    document.querySelector("#js-landed").textContent.includes("0 in flight"),
  );
  const landed = await p.locator("#js-landed").innerText();
  assert.match(landed, /mean pocket 8.00/);
  await p.waitForTimeout(700);
  assert.equal(await p.locator("#js-landed").innerText(), landed);
  await p.locator("#js-find").fill("z-score");
  await p.locator("#js-results button").first().click();
  const canvas = p.locator("#js-canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  await p.mouse.move(box.x + box.width * 0.52, box.y + box.height * 0.62);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.52, {
    steps: 8,
  });
  await p.mouse.up();
  assert.ok(Number(await p.locator("#js-dial-0").inputValue()) > 61);
});

test("math, a real statistical package run, do-file download, and native Console round trip preserve a lab", async t => {
  const p = await visit(t);
  const lab = new URL(url);
  lab.search = "lab=wald&dials=0.25,0.5&seed=73";
  lab.hash = "fl-studio";
  await p.goto(lab.href);
  assert.equal(await p.locator("#js-math").getAttribute("open"), null);
  await p.locator("#js-math > summary").click();
  await p.locator("#js-derivation").filter({hasText:/take-up jump/}).waitFor();
  assert.match(await p.locator("#js-math-values").innerText(), /4.000/);
  await p.locator("#js-math > summary").click();
  assert.equal(await p.locator("#js-derivation").isVisible(), false);
  await p.locator("#js-econometrics-kit > summary").click();
  await p.locator("#js-run").click();
  await p.locator("#js-econometrics-kit-output").filter({hasText:/Wald ratio = 4/}).waitFor();
  const download = p.waitForEvent("download");
  await p.locator("#js-download").click();
  assert.equal((await download).suggestedFilename(), "flubber-wald.do");
  await p.locator("#js-console").click();
  await p.locator("#console-source").waitFor();
  await p.getByRole("button",{name:"Import Flubber do-file"}).click();
  await p.waitForFunction(()=>document.querySelector("#console-source")?.value.includes("Encouragement lever"));
  await p.getByRole("link",{name:"Return to this Flubber experiment"}).click();
  await p.waitForFunction(()=>document.querySelector("#js-room")?.value==="wald");
  assert.match(await p.locator("#js-metrics").innerText(),/4.000/);
  assert.equal(new URL(p.url()).searchParams.get("seed"),"73");
});
test("site search finds an experiment and the mobile page directory opens a named Econometrics Kit concept", async t => {
  const p=await visit(t,{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const base=new URL(url).origin;
  await p.goto(base+"/");
  await p.keyboard.press("Control+k");
  await p.locator("[data-index-query]").fill("encouragement lever");
  await p.locator("[data-index-results] a:visible").filter({hasText:"Encouragement lever"}).click();
  await p.waitForFunction(()=>document.querySelector("#js-room")?.value==="wald");
  await p.locator(".nav-toggle").click();
  await p.locator("#primary-nav a.site-map-link").click();
  await p.locator("a[href='#all-pages']").first().click();
  await p.locator("#directory-search").fill("endogeneity");
  const concept=p.locator(".page-directory li:visible a").filter({hasText:/^Endogeneity$/});
  await concept.click();
  await p.locator("h1[data-concept-title]").filter({hasText:"Endogeneity"}).waitFor();
  await p.locator(".sv-site-menu summary").click();
  await p.locator(".sv-site-menu a").filter({hasText:"All pages"}).click();
  assert.equal(new URL(p.url()).hash,"#all-pages");
});
