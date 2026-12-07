import { followRecording } from "./flubber-rhythm.mjs";
import { createSeesaw } from "./flubber-seesaw.mjs";
import { createArcade } from "./flubber-arcade.mjs";
import { createMeanMachine } from "./flubber-machine.mjs";
import { renderLens } from "./flubber-lens.mjs";
import {
  experiments,
  initialState,
  makeModel,
  moments,
  clamp,
  blend,
  stroke,
  setupLinkState,
  packState,
} from "../lib/flubber.mjs";
import { makeRng } from "../lib/distributions.mjs";
import { createScene } from "./flubber-scene.mjs";

const root = document.getElementById("flubber");
const el = (id) => document.getElementById("fl-" + id);
const rng = makeRng(crypto.getRandomValues(new Uint32Array(1))[0]);
const limit = 50000,
  keys = ["mean", "sd", "skew", "kurt"];
let state = initialState("normal"),
  model,
  timer = null,
  pinned = null,
  sampleView = false;
let draws = [],
  bins = new Array(80).fill(0),
  sampleStats = null;
let brush = 1;
let exportUrl = null,
  exportTick = 0,
  exportDirty = true;
const config = () => experiments[state.family];
const params = () =>
  state.family === "mix" ? state.blobs[state.selected] : state.params;
const number = (x) => Number(x.toFixed(2)).toString();
const display = (x) =>
  Number.isNaN(x)
    ? "Undefined"
    : x === Infinity
      ? "∞"
      : x.toFixed(2).replace(/^-0\.00$/, "0.00");
const fmtCut = (x) => number(x) + (state.family === "poll" ? "%" : "");
const percent = (x) =>
  x > 0 && x < 0.00005
    ? "<0.01%"
    : x < 1 && x > 0.99995
      ? ">99.99%"
      : (100 * x).toFixed(2) + "%";
const inputs = new Map();
let plucking = false;
const scene = createScene(el("canvas"), {
  cut(x, upper) {
    setCut(x, upper);
  },
  paint(x) {
    applyBrush(x);
  },
  sweep(from, to) {
    const steps = Math.min(50, Math.ceil(Math.abs(to - from) / 0.2));
    for (let j = 1; j <= steps; j++)
      stroke(
        state.blobs,
        clamp(from + ((to - from) * j) / steps, -5, 5),
        brush,
        0.045,
      );
    el("position").value = clamp(to, -5, 5);
    el("brush-value").textContent = number(Number(el("position").value));
    resetDraws();
    refresh(true);
  },
  stretch(sigma) {
    if (arcade.lockControls()) return;
    edit({ sigma });
  },
  pick(x) {
    let nearest = state.selected;
    for (let i = 0; i < state.blobs.length; i++)
      if (
        Math.abs(state.blobs[i].mu - x) < Math.abs(state.blobs[nearest].mu - x)
      )
        nearest = i;
    selectBlob(nearest);
  },
  shape(dx, dy, start) {
    if (arcade.lockControls()) return;
    const { family } = state;
    if (family === "normal" || family === "mix") {
      edit({
        mu: start.mu + dx * (family === "mix" ? 14 : 10),
        sigma: start.sigma * Math.exp(-1.4 * dy),
      });
    } else {
      const [key, , min, max] = config().controls[0];
      edit({ [key]: start[key] + dx * (max - min) * 1.5 });
    }
  },
});
const machine = createMeanMachine(
  el,
  makeRng(crypto.getRandomValues(new Uint32Array(1))[0]),
);
const arcade = createArcade(el, {
  state: () => state,
  load: loadExperiment,
  target: (m) => scene.target(m),
  jiggle: () => scene.jiggle(),
  refresh: () => refresh(false),
  clearDraws: resetDraws,
  rain() {
    stopRain();
    resetDraws();
    drop(100);
    return draws.reduce((n, x) => n + Number(model.contains(x)), 0);
  },
});
function snap(v, min, max, step) {
  return Number(
    clamp(min + Math.round((v - min) / step) * step, min, max).toFixed(6),
  );
}
function edit(changes) {
  let changed = false;
  for (const [key, , min, max, step] of config().controls)
    if (key in changes) {
      const v = snap(changes[key], min, max, step);
      if (v !== params()[key]) {
        params()[key] = v;
        changed = true;
      }
    }
  if (changed) {
    arcade.changed();
    resetDraws();
    refresh(true);
  }
}
function stopRain() {
  clearInterval(timer);
  timer = null;
  el("count").setAttribute("aria-live", "polite");
  el("rain").setAttribute("aria-pressed", "false");
  el("rain").textContent = "Rain";
}
function resetDraws() {
  draws = [];
  bins = new Array(80).fill(0);
  sampleStats = null;
  scene.clear();
}
function setCut(x, upper = false) {
  const [a, b] = config().domain;
  if (upper) {
    state.upper = Math.max(state.cut, snap(x, a, b, config().step));
    refresh(false);
    return;
  }
  const next = snap(
    x,
    a,
    state.side === "interval" ? state.upper : b,
    config().step,
  );
  if (next !== state.cut) arcade.changed();
  state.cut = next;
  refresh(false);
}
function showBlobs() {
  if (state.family !== "mix") return;
  el("blobs").replaceChildren(
    ...state.blobs.map((b, i) => {
      const button = document.createElement("button");
      button.textContent = String(i + 1);
      button.setAttribute("aria-label", "Blob " + (i + 1));
      button.setAttribute("aria-pressed", String(i === state.selected));
      button.onclick = () => selectBlob(i);
      return button;
    }),
  );
  el("add").disabled = state.blobs.length >= 6;
  el("remove").disabled = state.blobs.length <= 1;
}
function selectBlob(i) {
  state.selected = i;
  el("blobs")
    .querySelectorAll("button")
    .forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
  refresh(false);
}
function controls() {
  inputs.clear();
  el("parameters").replaceChildren(
    ...config().controls.map(([key, name, min, max, step]) => {
      const label = document.createElement("label"),
        caption = document.createElement("span"),
        out = document.createElement("output"),
        input = document.createElement("input");
      label.className = "fl-range";
      caption.append(name, out);
      input.type = "range";
      input.id = "fl-param-" + key;
      input.min = min;
      input.max = max;
      input.step = step;
      input.setAttribute("aria-label", name);
      out.htmlFor = input.id;
      input.oninput = () => edit({ [key]: Number(input.value) });
      label.append(caption, input);
      inputs.set(key, { input, out });
      return label;
    }),
  );
  const c = config();
  el("cut").min = c.domain[0];
  el("cut").max = c.domain[1];
  el("cut").step = c.step;
  el("brush").hidden = state.family !== "paint";
  el("mixer").hidden = state.family !== "mix";
  el("preset").value = "twins";
  showBlobs();
  el("task-title").textContent = c.title;
  el("task").textContent = c.task;
  el("model").textContent = c.model;
  el("gesture").textContent = c.gesture;
  root
    .querySelectorAll("[data-family]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.family === state.family)),
    );
  root.querySelector('[data-side="both"]').hidden = state.family === "chisq";
}
function sampleMoments() {
  if (!draws.length) return null;
  const mean = draws.reduce((a, b) => a + b, 0) / draws.length;
  let sum2 = 0,
    sum3 = 0,
    sum4 = 0;
  for (const x of draws) {
    const d = x - mean;
    sum2 += d * d;
    sum3 += d ** 3;
    sum4 += d ** 4;
  }
  const v = sum2 / draws.length;
  return {
    mean,
    sd: Math.sqrt(v),
    skew: v ? sum3 / draws.length / v ** 1.5 : NaN,
    kurt: v ? sum4 / draws.length / v ** 2 : NaN,
  };
}
function updateMoments() {
  el("mode-label").textContent = sampleView
    ? "Sample moments"
    : "Model moments";
  const m = sampleView ? sampleStats : moments(state);
  for (const key of keys) {
    el(key).textContent = m ? display(m[key]) : "—";
    el("ref-" + key).textContent = pinned
      ? "Pinned " + display(pinned[key])
      : "";
  }
  const note = sampleView
    ? draws.length
      ? "Empirical moments of " +
        draws.length.toLocaleString() +
        " draws. Each draw has weight 1/n."
      : "Drop a batch to measure the moments of the sample."
    : state.family === "t"
      ? "At low degrees of freedom, some t moments are undefined or infinite. Symmetry alone does not give a finite third moment."
      : state.family === "poll"
        ? "The mean is percent support. Standard deviation is the standard error of a poll, in percentage points."
        : "The mean is the balance point. Standard deviation measures spread, and skewness records which tail pulls farther.";
  el("moment-note").textContent =
    note +
    " Kurtosis is the standardized fourth moment (normal = 3). It gives extra weight to far-out draws.";
}
function countDraws() {
  exportDirty = true;
  const hits = draws.reduce((n, x) => n + Number(model.contains(x)), 0);
  const link = el("export");
  link.setAttribute("aria-disabled", String(draws.length === 0));
  if (!draws.length) {
    clearTimeout(exportTick);
    link.removeAttribute("href");
    releaseExport();
  } else if (!link.hasAttribute("href")) prepareExport();
  else {
    clearTimeout(exportTick);
    exportTick = setTimeout(prepareExport, 200);
  }
  el("count").textContent = draws.length
    ? hits.toLocaleString() +
      " of " +
      draws.length.toLocaleString() +
      " in violet (" +
      percent(hits / draws.length) +
      ")."
    : "Drop a batch to count how many land in violet.";
}
function refresh(reshape) {
  model = makeModel(state);
  for (const [key, { input, out }] of inputs) {
    input.value = params()[key];
    out.textContent = number(params()[key]);
  }
  const interval = state.side === "interval";
  el("upper-wrap").hidden = !interval;
  el("cut-label").textContent = interval ? "Lower endpoint" : "Cutoff";
  if (interval) {
    el("upper").min = state.cut;
    el("upper").max = config().domain[1];
    el("upper").step = config().step;
    el("upper").value = state.upper;
    el("uval").textContent = fmtCut(state.upper);
  }
  el("cut").max = interval ? state.upper : config().domain[1];
  el("cut").value = state.cut;
  el("cval").textContent = fmtCut(state.cut);
  root
    .querySelectorAll("[data-side]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.side === state.side)),
    );
  const v = state.family === "poll" ? "p̂" : "X";
  el("equation").textContent = interval
    ? "P(" + fmtCut(state.cut) + " ≤ " + v + " ≤ " + fmtCut(state.upper) + ")"
    : state.side === "both"
      ? v + " ≤ " + fmtCut(model.low) + " or " + v + " ≥ " + fmtCut(model.high)
      : "P(" +
        v +
        (state.side === "left" ? " ≤ " : " ≥ ") +
        fmtCut(state.cut) +
        ")";
  const blind = arcade.mask(),
    locked = arcade.lockControls();
  el("prob").textContent = blind ? "Your guess" : percent(model.probability);
  el("tank-math").hidden = blind;
  const familyMath = {
    normal: "For a normal draw, subtract μ and divide by σ to get z. The probability below the gate is Φ(z), the area under the standard normal curve up to z.",
    t: "A t draw is Z/√(V/ν), where Z is standard normal and V is an independent chi-square draw with ν degrees of freedom. A small denominator can put the draw far into a tail.",
    chisq: "Add k independent squared standard normal draws. Their sum has mean k and variance 2k. Its probability below the gate is the area under the chi-square density from zero to the gate.",
    poll: "If K of n independent voters support the proposal, the plotted value is 100K/n. For k supporters the probability is C(n,k)pᵏ(1−p)ⁿ⁻ᵏ. Add the probabilities for the counts inside the gates.",
    mix: "Normalize each blob’s mass to a weight wᵢ. The chance below x is Σwᵢ Φ((x−μᵢ)/σᵢ). A blob contributes its probability in the selected region multiplied by its share of the total mass.",
    paint: "Each stroke changes the weights of small normal curves of width 0.35. Divide each mass by total mass and add the weighted probabilities inside the region."
  };
  el("family-math").textContent=familyMath[state.family];
  const regionMath = state.side==="interval" ? "Add the probabilities between both endpoints, including their mass." :
    state.side==="both" ? "Add the two disjoint outer tails, counting the whole distribution when the gates meet." :
    state.side==="right" ? "Subtract the probability strictly below the cutoff from one." : "Accumulate probability up to and including the cutoff.";
  el("region-math").textContent=regionMath+" "+el("equation").textContent+" = "+percent(model.probability)+".";
  el("prob-label").textContent = blind
    ? "Set the gate before the rain"
    : "Probability in violet";
  for (const { input } of inputs.values()) input.disabled = locked;
  root.querySelectorAll("[data-side]").forEach((b) => (b.disabled = locked));
  el("practice").hidden = arcade.active;
  el("reset").textContent = arcade.active
    ? "Return to free play"
    : "↺ Reset experiment";
  el("pluck").disabled = locked;
  if (locked)
    el("gesture").textContent =
      "Slide the gate to make your prediction. Release a batch to see what it catches.";
  scene.blind(blind, locked);
  if (reshape) machine.modelChanged(state, model);
  renderLens(el("lens-chart"), el("lens-note"), el("lens").value, state, model);
  el("feedback").textContent = "";
  scene.update(state, model, reshape);
  countDraws();
  updateMoments();
}
function drop(n) {
  n = Math.min(n, limit - draws.length);
  if (n === 0) {
    stopRain();
    return;
  }
  const batch = Array.from({ length: n }, () => model.sample(rng));
  draws.push(...batch);
  const [a, b] = config().domain;
  for (const x of batch)
    if (x >= a && x <= b)
      bins[
        Math.min(bins.length - 1, Math.floor(((x - a) / (b - a)) * bins.length))
      ]++;
  scene.addSamples(batch, bins);
  sampleStats = sampleMoments();
  countDraws();
  if (sampleView) updateMoments();
  if (draws.length === limit) {
    stopRain();
    el("count").textContent += " Clear to start another batch.";
  }
}
function unpin() {
  pinned = null;
  scene.pin(null);
  el("pin").setAttribute("aria-pressed", "false");
  el("pin").textContent = "Pin model";
  el("pinned").hidden = true;
}
function start(family) {
  if (arcade.active) arcade.leave(false);
  loadExperiment(initialState(family));
}
function loadExperiment(next) {
  stopRain();
  unpin();
  resetDraws();
  state = next;
  plucking = false;
  scene.pluck(false);
  el("pluck").setAttribute("aria-pressed", "false");
  controls();
  refresh(true);
}
root
  .querySelectorAll("[data-family]")
  .forEach((b) => (b.onclick = () => start(b.dataset.family)));
root.querySelectorAll("[data-side]").forEach(
  (b) =>
    (b.onclick = () => {
      if (b.dataset.side === "interval" && state.side !== "interval") {
        const half =
          Math.abs(state.cut - model.center) ||
          (config().domain[1] - config().domain[0]) * 0.1;
        state.cut = snap(
          model.center - half,
          ...config().domain,
          config().step,
        );
        state.upper = snap(
          model.center + half,
          ...config().domain,
          config().step,
        );
      }
      state.side = b.dataset.side;
      refresh(false);
    }),
);
el("upper").oninput = (e) => setCut(Number(e.target.value), true);
el("cut").oninput = (e) => setCut(Number(e.target.value));
// Some touch browsers suppress the compatibility click after a drag. Accept a
// deliberate finger release directly, and count its following click only once.
const dropButton = el("drop");
let press = null,
  lastTouchDrop = -Infinity;
dropButton.addEventListener("pointerdown", (e) => {
  press =
    e.pointerType === "touch"
      ? { id: e.pointerId, x: e.clientX, y: e.clientY }
      : null;
});
dropButton.addEventListener("pointercancel", () => {
  press = null;
});
dropButton.addEventListener("pointerup", (e) => {
  if (
    press?.id === e.pointerId &&
    Math.hypot(e.clientX - press.x, e.clientY - press.y) < 12 &&
    dropButton.contains(document.elementFromPoint(e.clientX, e.clientY))
  ) {
    lastTouchDrop = performance.now();
    drop(50);
  }
  press = null;
});
dropButton.onclick = (e) => {
  if (
    e.detail > 0 &&
    e.pointerType !== "mouse" &&
    performance.now() - lastTouchDrop < 800
  )
    return;
  drop(50);
};
el("rain").onclick = () => {
  if (timer) {
    stopRain();
    return;
  }
  if (draws.length === limit) return;
  el("count").setAttribute("aria-live", "off");
  el("rain").setAttribute("aria-pressed", "true");
  el("rain").textContent = "Stop rain";
  drop(5);
  if (draws.length < limit) timer = setInterval(() => drop(5), 180);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopRain();
});
el("jiggle").onclick = () => scene.jiggle();
el("material").onchange = (e) => scene.material(e.target.value);
el("pluck").onclick = () => {
  plucking = !plucking;
  scene.pluck(plucking);
  el("pluck").setAttribute("aria-pressed", String(plucking));
  el("gesture").textContent = plucking
    ? "Pull the skin and let go. The dashed line stays on the model."
    : config().gesture;
};
root.querySelectorAll("[data-moment]").forEach(
  (b) =>
    (b.onclick = () => {
      el("lens").value = b.dataset.moment;
      drawLens();
      el("microscope").scrollIntoView({ block: "center", behavior: "instant" });
      el("lens").focus({ preventScroll: true });
    }),
);
function releaseExport() {
  if (exportUrl) URL.revokeObjectURL(exportUrl);
  exportUrl = null;
}
function prepareExport() {
  clearTimeout(exportTick);
  if (!exportDirty) return;
  exportDirty = false;
  if (!draws.length) return;
  const column = state.family === "poll" ? "support_percent" : "value";
  const csv = [
    "draw," + column + ",in_selected_region",
    ...draws.map((x, i) => [i + 1, x, Number(model.contains(x))].join(",")),
  ].join("\n");
  releaseExport();
  exportUrl = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = el("export");
  link.href = exportUrl;
  link.download = "flubber-" + state.family + "-draws.csv";
}
el("export").addEventListener("pointerdown", prepareExport);
el("export").addEventListener("focus", prepareExport);
el("clear").onclick = () => {
  stopRain();
  resetDraws();
  countDraws();
  updateMoments();
};
el("reset").onclick = () => {
  if (arcade.active) arcade.leave();
  else start(state.family);
};
el("source").onclick = () => {
  sampleView = !sampleView;
  el("source").textContent = sampleView
    ? "Show model moments"
    : "Show sample moments";
  el("source").setAttribute("aria-pressed", String(sampleView));
  updateMoments();
};
el("pin").onclick = () => {
  if (pinned) unpin();
  else {
    const copy = structuredClone(state);
    pinned = moments(copy);
    scene.pin(makeModel(copy));
    el("pin").textContent = "Unpin model";
    el("pin").setAttribute("aria-pressed", "true");
    el("pinned").hidden = false;
    el("pinned").textContent =
      "Amber is the pinned shape. Change a parameter to compare the two models.";
  }
  updateMoments();
};
function rebuildMixture() {
  arcade.changed();
  resetDraws();
  showBlobs();
  refresh(true);
}
el("preset").onchange = (e) => {
  state.blobs = blend(e.target.value);
  state.selected = 0;
  rebuildMixture();
};
el("add").onclick = () => {
  if (state.blobs.length >= 6) return;
  state.blobs.push({
    mu: clamp(params().mu + 1.2, -5, 5),
    sigma: 0.65,
    mass: 1,
  });
  state.selected = state.blobs.length - 1;
  rebuildMixture();
};
el("remove").onclick = () => {
  if (state.blobs.length <= 1) return;
  state.blobs.splice(state.selected, 1);
  state.selected = Math.min(state.selected, state.blobs.length - 1);
  rebuildMixture();
};
el("check").onclick = () => {
  const { family, side, params: p } = state;
  let ok, hint, why;
  if (family === "paint") {
    const m = moments(state);
    ok = Math.abs(m.mean) < 0.25 && m.kurt > 5;
    hint =
      "Add a small dab near each end. A little distant mass changes kurtosis more than a large second mound.";
    why =
      "Small deposits far from the mean raise the fourth moment. Equal deposits on opposite sides preserve the mean.";
  } else if (family === "mix") {
    ok = moments(state).skew > 1;
    hint =
      "Leave most of the weight in a compact left blob. Move a lighter blob farther right.";
    why =
      "A few distant draws on the right pull the third central moment above zero.";
  } else if (family === "poll") {
    ok = p.n === 200 && p.support === 50;
    hint =
      p.support !== 50
        ? "Return population support to 50% for the tied election."
        : "The square root of the sample size is in the denominator. How much must n grow to double its square root?";
    why =
      "Four times as many people halves the standard error, from 7.07 to 3.54 percentage points.";
  } else {
    const correctShape =
      family === "normal"
        ? p.mu === 0 && p.sigma === 1
        : family === "t"
          ? p.df === 4
          : p.k === 1;
    const correctSide = side === (family === "t" ? "both" : "right");
    ok =
      correctShape &&
      correctSide &&
      Math.abs(model.probability - 0.05) < 0.0015;
    hint = !correctShape
      ? "Set the parameters named in the challenge first."
      : !correctSide
        ? "Check which tail or tails the question asks you to count."
        : model.probability > 0.05
          ? "Too many drops get through. Move the gate farther into the tail."
          : "Too few drops get through. Bring the gate closer to the center.";
    why =
      family === "t"
        ? "At about ±2.776, each tail holds 2.5% of the model."
        : family === "chisq"
          ? "At about 3.84, one in twenty null statistics lies farther right."
          : "At about 1.645, one standard-normal draw in twenty lies farther right.";
  }
  el("feedback").textContent = ok ? "You found it. " + why : hint;
  if (ok) scene.jiggle();
};
function applyBrush(x) {
  x = clamp(x, -5, 5);
  el("position").value = x;
  el("brush-value").textContent = number(x);
  if (stroke(state.blobs, x, brush)) {
    resetDraws();
    refresh(true);
  }
}
root.querySelectorAll("[data-brush]").forEach(
  (b) =>
    (b.onclick = () => {
      brush = Number(b.dataset.brush);
      root
        .querySelectorAll("[data-brush]")
        .forEach((item) =>
          item.setAttribute("aria-pressed", String(item === b)),
        );
      el("stamp").textContent = brush === 1 ? "Pour here" : "Scoop here";
    }),
);
el("position").oninput = (e) => {
  el("brush-value").textContent = e.target.value;
};
el("stamp").onclick = () => applyBrush(Number(el("position").value));
function drawLens() {
  root
    .querySelectorAll("[data-moment]")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.moment === el("lens").value),
      ),
    );
  renderLens(el("lens-chart"), el("lens-note"), el("lens").value, state, model);
}
el("lens").onchange = drawLens;
new ResizeObserver(drawLens).observe(el("microscope"));
el("share").onclick = async () => {
  const link = new URL(location.href);
  link.searchParams.delete("play");
  link.searchParams.set("mode", state.family);
  if (el("lens").value !== "off")
    link.searchParams.set("lens", el("lens").value);
  else link.searchParams.delete("lens");
  link.hash = new URLSearchParams({
    setup: JSON.stringify(packState(state)),
  }).toString();
  try {
    await navigator.clipboard.writeText(link.href);
    el("share-state").textContent = "Setup link copied.";
  } catch {
    el("share-state").replaceChildren();
    const a = document.createElement("a");
    a.href = link.href;
    a.textContent = "Open this setup link";
    el("share-state").append(a);
  }
};
function sharedSetup() {
  try {
    const raw = new URLSearchParams(location.hash.slice(1)).get("setup");
    return raw && raw.length < 5000 ? setupLinkState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
window.addEventListener("hashchange", () => {
  const shared = sharedSetup();
  if (shared) {
    if (arcade.active) arcade.leave(false);
    stopRain();
    unpin();
    resetDraws();
    state = shared;
    controls();
    refresh(true);
  }
});
const options = new URLSearchParams(location.search);
const requestedMode = options.get("mode");
state =
  sharedSetup() ??
  (Object.hasOwn(experiments, requestedMode)
    ? initialState(requestedMode)
    : state);
if (keys.includes(options.get("lens"))) el("lens").value = options.get("lens");
controls();
refresh(true);
if (options.get("play") === "arcade") arcade.start();
if (location.hash === "#fl-machine")
  el("machine").scrollIntoView({ block: "start", behavior: "instant" });
for (const button of root.querySelectorAll("[data-family]")) {
  const key = button.dataset.family,
    initial = initialState(key),
    m = makeModel(initial),
    canvas = button.querySelector("canvas");
  const ctx = canvas.getContext("2d"),
    [lo, hi] = experiments[key].domain;
  const ys = Array.from({ length: 55 }, (_, i) =>
    m.height(lo + ((hi - lo) * i) / 54, (hi - lo) / 54),
  );
  const peak = Math.max(...ys);
  ctx.fillStyle = "#936ae9";
  ctx.strokeStyle = "#bc9df4";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(1, 29);
  for (let i = 0; i < 55; i++) {
    const x = 1 + (i * 68) / 54,
      y = 29 - (25 * ys[i]) / peak;
    if (key === "poll" && i % 3 === 0) ctx.fillRect(x, y, 2, 29 - y);
    ctx.lineTo(x, y);
  }
  if (key !== "poll") {
    ctx.lineTo(69, 29);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

const seesaw = createSeesaw(el);
function showBench(key) {
  for (const b of root.querySelectorAll("[data-bench]"))
    b.setAttribute("aria-pressed", String(b.dataset.bench === key));
  el("balance").hidden = key !== "balance";
  el("machine").hidden = key !== "machine";
  if (key === "balance") seesaw.draw();
  else seesaw.stop();
}
root
  .querySelectorAll("[data-bench]")
  .forEach((b) => (b.onclick = () => showBench(b.dataset.bench)));
root
  .querySelector('a[href="#fl-balance"]')
  .addEventListener("click", () => showBench("balance"));
root
  .querySelector('a[href="#fl-machine"]')
  .addEventListener("click", () => showBench("machine"));
if (location.hash === "#fl-balance") {
  showBench("balance");
  el("balance").scrollIntoView({ block: "start", behavior: "instant" });
}
el("eyes").onchange = (e) => scene.eyes(e.target.checked);

followRecording(el, (strength, beat) => {
  scene.dance(strength, beat);
  if (el("beat-sample").checked && !arcade.active && draws.length < limit) drop(1);
});
