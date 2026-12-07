import { setupNotebook } from "./flubber-notebook.mjs";
import { hints } from "../lib/flubber-labs/hints.mjs";
import { trails } from "../lib/flubber-labs/trails.mjs";
import { wings, labs, byId } from "../lib/flubber-labs/index.mjs";
import { createPinball } from "./flubber-pinball.mjs";
import { nextPrediction } from "../lib/flubber-labs/predictions.mjs";
import { makeRng } from "../lib/flubber-labs/core.mjs";
import { createLabCanvas, inks } from "./flubber-lab-canvas.mjs";
const el = (id) => document.getElementById("js-" + id);
const roomSelect = el("room"),
  wingSelect = el("wing"),
  canvas = el("canvas"),
  stage = createLabCanvas(canvas);
const url = new URL(location.href);
const pinball = createPinball(
  el("pegs"),
  el("landed"),
  el("pocket"),
  el("pocket-stats"),
);
el("one").onclick = () => pinball.launch();
el("fifty").onclick = () => pinball.launch(50);
el("empty").onclick = () => pinball.clear();
let room,
  values,
  seed,
  lastResult,
  drag = null,
  selectedKnob = 0,
  sliders = [];
const renderNotebook = setupNotebook(() => ({room,values,seed,result:lastResult}));
let plucking = false;
document
  .getElementById("fl-material")
  .addEventListener("change", (e) => stage.material(e.target.value));
el("pluck").onclick = () => {
  plucking = !plucking;
  el("pluck").setAttribute("aria-pressed", String(plucking));
  canvas.classList.toggle("is-plucking", plucking);
  updateGrip(selectedKnob);
  stage.kick(1.6);
};
let prediction = null,
  predictionTurn = 0;
let solved = new Set();
const axisDials = new Set([
  "standardize",
  "ecdf",
  "birthday",
  "shrinkage",
  "pvalue",
  "likelihood",
  "prediction",
  "pca",
  "entropy",
  "odds",
  "regression-mean",
  "leverage",
  "waiting",
]);
function cancelPrediction() {
  prediction = null;
  el("prediction").hidden = true;
}
function closeSearch() {
  el("find").value = "";
  el("results").hidden = true;
}
el("find").oninput = () => {
  const q = el("find").value.trim().toLowerCase(),
    box = el("results");
  box.hidden = !q;
  box.replaceChildren();
  if (!q) return;
  const words = q.split(/\s+/),
    matches = labs.filter((l) =>
      words.every((word) =>
        (l.name + " " + l.concept + " " + l.id + " " + l.aim)
          .toLowerCase()
          .includes(word),
      ),
    );
  for (const lab of matches) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = lab.name + " · " + lab.concept;
    btn.onclick = () => {
      closeSearch();
      selectRoom(lab.id);
      roomSelect.focus();
    };
    box.append(btn);
  }
  if (!matches.length)
    box.textContent =
      "No matching experiment. Try a topic such as probability, sampling, or regression.";
};
el("find").onkeydown = (e) => {
  if (e.key === "Escape") closeSearch();
  if (e.key === "Enter") el("results").querySelector("button")?.click();
};
try {
  const ids = JSON.parse(
    localStorage.getItem("flubber-lab-challenges") || "[]",
  );
  solved = new Set(ids.filter((id) => byId.has(id)));
} catch {}
let trail = trails.find((t) => t.id === url.searchParams.get("trail")) ?? null;
function trailNav() {
  const i = trail?.ids.indexOf(room.id) ?? -1;
  if (i < 0) trail = null;
  el("trail").value = trail?.id || "";
  el("trail-nav").hidden = !trail;
  el("trail-count").textContent = trail
    ? "Experiment " + (i + 1) + " of " + trail.ids.length
    : "";
  if (trail) {
    el("prev").disabled = i === 0;
    el("next").disabled = i === trail.ids.length - 1;
  }
}
el("trail").onchange = () => {
  trail = trails.find((t) => t.id === el("trail").value) ?? null;
  if (trail) selectRoom(trail.ids[0]);
  else trailNav();
};
el("prev").onclick = () => {
  if (trail) selectRoom(trail.ids[trail.ids.indexOf(room.id) - 1]);
};
el("next").onclick = () => {
  if (trail) selectRoom(trail.ids[trail.ids.indexOf(room.id) + 1]);
};
const defaultSeed = 41709;
function cleanValue(v, k) {
  if (!Number.isFinite(v)) return k.start;
  const clipped = Math.min(k.max, Math.max(k.min, v));
  return +Math.min(
    k.max,
    Math.max(k.min, k.min + Math.round((clipped - k.min) / k.step) * k.step),
  ).toFixed(6);
}
function showProgress() {
  el("progress").textContent =
    solved.size + " / " + labs.length + " challenges";
}
function syncUI() {
  sliders.forEach(({ input, out }, i) => {
    input.value = String(values[i]);
    out.value = String(values[i]);
  });
  lastResult = room.run(values, makeRng(seed));
  renderNotebook();
  const board = lastResult.plot.pegboard;
  el("pluck").hidden = Boolean(board);
  el("pinball").hidden = !board;
  canvas.parentElement.hidden = Boolean(board);
  if (board) pinball.reset(board, seed);
  const categories = {
    simpson: { 1: "Easy", 2: "Hard", 3: "Overall" },
    paired: { 0: "First", 1: "Second" },
    randomize: { 0: "Control", 1: "Treated" },
    did: { 0: "Before", 1: "After" },
    poststratify: { 1: "Raw", 2: "Weighted", 3: "Population" },
    contingency: { 1: "A / Yes", 2: "A / No", 3: "B / Yes", 4: "B / No" },
    anova: { 1: "Bowl 1", 2: "Bowl 2", 3: "Bowl 3" },
  };
  lastResult.plot.categories = categories[room.id];
  stage.update(lastResult.plot);
  const entries = lastResult.metrics.map(([label, value]) => {
    const wrap = document.createElement("div"),
      dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = String(value);
    wrap.append(dt, dd);
    return wrap;
  });
  el("metrics").replaceChildren(...entries);
  el("note").textContent = lastResult.note;
  const legends = [],
    seen = new Set();
  for (const s of lastResult.plot.series) {
    if (!s.label || seen.has(s.label)) continue;
    seen.add(s.label);
    const item = document.createElement("span"),
      swatch = document.createElement("i");
    swatch.style.backgroundColor = inks[s.color];
    item.append(swatch, document.createTextNode(s.label));
    legends.push(item);
  }
  if (board) {
    const obs = document.createElement("span"),
      i = document.createElement("i");
    i.style.backgroundColor = inks[1];
    obs.append(i, "Landed fractions");
    legends.push(obs);
  }
  el("legend").replaceChildren(...legends);
}
function setValue(i, v, amount = 0.65) {
  const next = cleanValue(v, room.knobs[i]);
  if (next === values[i]) return;
  cancelPrediction();
  values[i] = next;
  el("feedback").textContent = "";
  syncUI();
  stage.kick(
    amount,
    (next - room.knobs[i].min) / (room.knobs[i].max - room.knobs[i].min),
  );
}
function updateGrip(i) {
  selectedKnob = i;
  if (room.id === "galton") {
    el("gesture").textContent =
      "Tap the pegs to drop a bead or a pocket to inspect its catch.";
    return;
  }
  if (plucking) {
    el("gesture").textContent =
      "Pull the surface and release. The model settings stay fixed.";
    return;
  }
  if (i === 0 && room.id === "pca") {
    el("gesture").textContent = "Drag around the center to rotate the spindle.";
    return;
  }
  if (room.id === "leverage") {
    el("gesture").textContent =
      "Drag the movable bead horizontally and vertically.";
    return;
  }
  el("gesture").textContent =
    "Drag across the gel to change " + room.knobs[i].label.toLowerCase() + ".";
}
function selectRoom(id, raw = [], nextSeed = defaultSeed) {
  cancelPrediction();
  closeSearch();
  predictionTurn = 0;
  room = byId.get(id) || byId.get("coverage");
  values = room.knobs.map((k, i) => cleanValue(raw[i], k));
  seed = nextSeed >>> 0;
  drag = null;
  const wi = wings.findIndex((w) => w.labs.includes(room));
  wingSelect.value = String(wi);
  roomSelect.replaceChildren(
    ...wings[wi].labs.map((l) => new Option(l.name, l.id)),
  );
  roomSelect.value = room.id;
  el("name").textContent = room.name;
  el("concept").textContent = room.concept;
  el("aim").textContent = room.aim;
  el("feedback").textContent = solved.has(room.id)
    ? "You’ve solved this challenge."
    : "";
  el("reroll").hidden = !room.random;
  el("reroll").textContent = room.random || "Draw again";
  const controls = el("controls");
  controls.replaceChildren();
  sliders = [];
  room.knobs.forEach((k, i) => {
    const label = document.createElement("label"),
      name = document.createElement("span"),
      out = document.createElement("output"),
      input = document.createElement("input");
    input.type = "range";
    input.id = "js-dial-" + i;
    input.min = k.min;
    input.max = k.max;
    input.step = k.step;
    input.value = values[i];
    label.htmlFor = input.id;
    out.htmlFor.add(input.id);
    name.textContent = k.label;
    input.setAttribute("aria-label", k.label);
    input.addEventListener("input", () => setValue(i, Number(input.value)));
    input.addEventListener("focus", () => updateGrip(i));
    label.append(name, out, input);
    controls.append(label);
    sliders.push({ input, out });
  });
  updateGrip(0);
  syncUI();
  stage.kick(1);
  showProgress();
  trailNav();
}
wingSelect.onchange = () =>
  selectRoom(wings[Number(wingSelect.value)].labs[0].id);
roomSelect.onchange = () => selectRoom(roomSelect.value);
el("draw-lab").onclick = () => {
  const choices = labs.filter((l) => l !== room && !solved.has(l.id)),
    pool = choices.length ? choices : labs.filter((l) => l !== room);
  selectRoom(pool[Math.floor(Math.random() * pool.length)].id);
};
el("reroll").onclick = () => {
  cancelPrediction();
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  el("feedback").textContent = "";
  syncUI();
  stage.kick(1.7);
};
el("reset").onclick = () => selectRoom(room.id);
el("hint").onclick = () => {
  el("feedback").textContent = hints[room.id];
};
el("check").onclick = () => {
  if (lastResult.reached) {
    solved.add(room.id);
    try {
      localStorage.setItem(
        "flubber-lab-challenges",
        JSON.stringify([...solved]),
      );
    } catch {}
    showProgress();
    stage.kick(2.5);
  }
  el("feedback").textContent = lastResult.reached
    ? "That setting meets the challenge. " +
      lastResult.metrics[0].join(" = ") +
      "."
    : hints[room.id];
};
el("predict").onclick = () => {
  prediction = nextPrediction(room, values, seed, makeRng, predictionTurn++);
  if (!prediction) {
    el("feedback").textContent =
      "Choose a different setup to make a prediction.";
    return;
  }
  const q = prediction;
  el("question").textContent =
    q.knob +
    " will change from " +
    q.from +
    " to " +
    q.to +
    ". Compared with " +
    q.before.text +
    ", will the displayed " +
    q.before.label.toLowerCase() +
    " be higher, lower, or the same?";
  el("prediction").hidden = false;
  el("feedback").textContent = "";
  el("prediction").querySelector("button").focus({ preventScroll: true });
};
el("cancel").onclick = cancelPrediction;
for (const b of el("prediction").querySelectorAll("[data-direction]"))
  b.onclick = () => {
    if (!prediction) return;
    const q = prediction;
    values = q.changed;
    cancelPrediction();
    syncUI();
    stage.kick(1.8);
    const correct = Number(b.dataset.direction) === q.direction;
    el("feedback").textContent =
      (correct ? "You called it. " : "Try comparing the two settings. ") +
      q.before.label +
      " went from " +
      q.before.text +
      " to " +
      q.after.text +
      ".";
  };
el("link").onclick = async () => {
  const share = new URL(location.href);
  share.searchParams.set("lab", room.id);
  share.searchParams.set("dials", values.join(","));
  share.searchParams.set("seed", String(seed));
  if (trail) share.searchParams.set("trail", trail.id);
  else share.searchParams.delete("trail");
  share.hash = "fl-studio";
  try {
    await navigator.clipboard.writeText(share.href);
    el("feedback").textContent =
      room.id === "galton"
        ? "Copied the pinboard settings."
        : "Copied a link to these settings and this sample.";
  } catch {
    el("feedback").textContent = "Experiment link: " + share.href;
  }
};
const music = document.getElementById("fl-music-toggle");
el("music").onclick = () => music.click();
const copyMusicState = () => {
  el("music").textContent = music.textContent;
  el("music").setAttribute(
    "aria-pressed",
    String(music.getAttribute("aria-expanded") === "true"),
  );
};
new MutationObserver(copyMusicState).observe(music, {
  attributes: true,
  attributeFilter: ["aria-expanded"],
  childList: true,
});
copyMusicState();
canvas.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  const k = room.knobs[selectedKnob],
    box = canvas.getBoundingClientRect();
  drag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    value: values[selectedKnob],
    k,
    width: box.width,
  };
  canvas.setPointerCapture(e.pointerId);
  stage.kick(1.5, (e.clientX - box.left) / box.width);
});
canvas.addEventListener("pointermove", (e) => {
  const box = canvas.getBoundingClientRect(),
    cx = e.clientX - box.left,
    cy = e.clientY - box.top;
  stage.hover(e.pointerType === "touch" ? null : cx, cy);
  if (!drag || drag.id !== e.pointerId) return;
  if (plucking) {
    stage.grip(cx / box.width, e.clientY - drag.y);
    return;
  }
  const [x, y] = stage.coordinates(cx, cy);
  if (room.id === "leverage") {
    setValue(0, x);
    setValue(1, y);
    return;
  }
  if (selectedKnob === 0 && axisDials.has(room.id)) {
    if (room.id === "pca") {
      let angle = (Math.atan2(y, x) * 180) / Math.PI;
      if (angle > 90) angle -= 180;
      if (angle < -90) angle += 180;
      setValue(0, angle);
    } else if (["entropy", "odds", "shrinkage", "likelihood"].includes(room.id))
      setValue(0, 100 * x);
    else setValue(0, x);
    return;
  }
  setValue(
    selectedKnob,
    drag.value +
      ((e.clientX - drag.x) * (drag.k.max - drag.k.min)) / (drag.width * 0.75),
    0.55,
  );
});
for (const ev of ["pointerup", "pointercancel", "lostpointercapture"])
  canvas.addEventListener(ev, (e) => {
    if (drag?.id === e.pointerId) {
      drag = null;
      stage.grip(null, 0);
      stage.kick(0.8);
    }
  });
canvas.addEventListener("pointerleave", () => stage.hover(null));
document.addEventListener("flubber-beat", (e) => {
  stage.kick(1.05 * e.detail.accent, 0.3 + 0.4 * (e.detail.beat % 2));
  if (room.id === "galton" && pinball.visible() && el("beat-drop").checked)
    pinball.launch();
});
const dialQuery = url.searchParams.get("dials"),
  seedQuery = url.searchParams.get("seed");
selectRoom(
  url.searchParams.get("lab") || trail?.ids[0],
  dialQuery ? dialQuery.split(",").map(Number) : [],
  seedQuery !== null && /^\d{1,10}$/.test(seedQuery)
    ? Number(seedQuery)
    : defaultSeed,
);
