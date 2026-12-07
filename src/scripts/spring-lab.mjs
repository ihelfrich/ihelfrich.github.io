import { simulate, presets, dt, duration } from "../lib/spring-motion.mjs";
const el = (id) => document.getElementById("sl-" + id);
const buttons = (key) => [...document.querySelectorAll("[data-" + key + "]")];
const num = (n) => Number(n.toFixed(3)).toString();
const fixed = (n) => (Math.abs(n) < 0.0005 ? 0 : n).toFixed(3);
let model = { ...presets[0] },
  run,
  positionScale,
  step = 0,
  time = 0,
  playing = false,
  lastTick;
const term = (n, s) =>
  n === 0 ? "" : " + " + (n === 1 && s ? "" : num(n)) + s;
function equation() {
  const { b, k, F, w } = model;
  const ode = "x″" + term(b, "x′") + term(k, "x");
  el("eq").textContent =
    ode + " = " + (F ? (F === 1 ? "" : num(F)) + " cos(" + num(w) + "t)" : "0");
  const coefficient = (n) => (n === 1 ? "" : num(n));
  el("term-1").textContent = b ? coefficient(b) + "x′" : "0";
  el("term-2").textContent = coefficient(k) + "x";
  el("sub-1").textContent = b ? coefficient(b) + "r eʳᵗ" : "0";
  el("sub-2").textContent = coefficient(k) + "eʳᵗ";
  const poly = "r²" + term(b, "r") + term(k, "");
  const disc = b * b - 4 * k;
  const roots =
    disc < 0
      ? "r ≈ " + num(-b / 2) + " ± " + num(Math.sqrt(-disc) / 2) + "i"
      : disc === 0
        ? "r = " + num(-b / 2) + " (double root)"
        : "r₁ ≈ " +
          num((-b + Math.sqrt(disc)) / 2) +
          ",  r₂ ≈ " +
          num((-b - Math.sqrt(disc)) / 2);
  const meaning =
    disc < 0
      ? b === 0
        ? "The imaginary roots give repeated swings of constant amplitude in free motion."
        : "The real part is negative, so the free oscillation shrinks. The imaginary part sets its angular frequency."
      : disc === 0
        ? "The two roots coincide. Free motion has the form (A + Bt) exp(rt) and can return to equilibrium without repeated swings."
        : "Two negative real roots give two decaying exponentials. Free motion returns toward equilibrium without repeated swings.";
  const rows = [
    [
      "x = eʳᵗ   →   x′ = r eʳᵗ   →   x″ = r² eʳᵗ",
      "Each derivative brings down one factor of r. Two derivatives give r × r.",
    ],
    [
      "r² eʳᵗ" + term(b, "r eʳᵗ") + term(k, "eʳᵗ") + " = 0",
      "Replace each term in " +
        ode +
        " = 0 with its exponential expression. The coefficients stay where they are.",
    ],
    [
      "eʳᵗ (" + poly + ") = 0",
      "Every term contains the same exponential. Divide by it to obtain " +
        poly +
        " = 0.",
    ],
    [roots, meaning],
  ];
  el("formula").textContent = rows[step][0];
  el("reason").textContent = rows[step][1];
  buttons("step").forEach((b, i) => b.setAttribute("aria-pressed", i === step));
}
function surface(id) {
  const canvas = el(id),
    width = canvas.clientWidth,
    height = canvas.clientHeight,
    dpr = window.devicePixelRatio || 1;
  if (
    canvas.width !== Math.round(width * dpr) ||
    canvas.height !== Math.round(height * dpr)
  ) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  const g = canvas.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, width, height);
  g.font = "12px system-ui";
  return { g, width, height };
}
function path(g, points, color, thickness = 1) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = color;
  g.lineWidth = thickness;
  g.stroke();
}
function dot(g, x, y) {
  g.beginPath();
  g.arc(x, y, 5, 0, 2 * Math.PI);
  g.fillStyle = "#bd4827";
  g.fill();
}
function drawTrack(x, scale = positionScale) {
  const { g, width, height } = surface("track"),
    center = width * 0.54,
    y = height * 0.48;
  const ball = center + (x / scale) * width * 0.3,
    wall = width * 0.08,
    end = ball - 17;
  g.setLineDash([4, 4]);
  path(
    g,
    [
      [center, 16],
      [center, height - 24],
    ],
    "#718480",
  );
  g.setLineDash([]);
  path(
    g,
    [
      [wall, y - 32],
      [wall, y + 32],
    ],
    "#244740",
    5,
  );
  // A helical wire viewed obliquely. Its radius stays fixed as the pitch changes.
  const coilLength = end - wall - 12;
  const coil = [
    [wall, y],
    [wall + 6, y],
  ];
  for (let i = 0; i <= 176; i++) {
    const u = i / 176,
      angle = u * 11 * Math.PI * 2;
    coil.push([
      wall + 6 + coilLength * u + 3 * (1 - Math.cos(angle)),
      y + 9 * Math.sin(angle),
    ]);
  }
  coil.push([end, y]);
  path(g, coil, "#315b61", 3.4);
  path(g, coil, "#73b9af", 1.4);
  path(
    g,
    [
      [wall - 4, y + 20],
      [width - 12, y + 20],
    ],
    "#9daca6",
    2,
  );
  const finish = g.createLinearGradient(0, y - 17, 0, y + 17);
  finish.addColorStop(0, "#f9bd8d");
  finish.addColorStop(0.45, "#e99b67");
  finish.addColorStop(1, "#b96741");
  g.fillStyle = finish;
  g.beginPath();
  g.roundRect(end, y - 17, 34, 34, 4);
  g.fill();
  g.strokeStyle = "#805338";
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = "#314c49";
  g.textAlign = "center";
  g.fillText("equilibrium", center, height - 8);
}
let chart;
function updateChart() {
  const mode = el("view").value,
    phase = mode === "phase";
  const ys = run.samples.map((s) => (phase ? s.v : s[mode]));
  const limit = Math.max(0.01, ...ys.map(Math.abs)) * 1.12;
  chart = { mode, phase, limit, low: mode === "energy" ? 0 : -limit };
}
function drawPlot(s) {
  const { g, width, height } = surface("plot"),
    { mode, phase, limit, low } = chart;
  const left = 48,
    right = width - 18,
    top = 17,
    bottom = height - 38;
  const X = (v) =>
    left +
    (right - left) * (phase ? (v / positionScale + 1) / 2 : v / duration);
  const Y = (v) => bottom - ((bottom - top) * (v - low)) / (limit - low);
  const point = (p) => [X(phase ? p.x : p.t), Y(phase ? p.v : p[mode])];
  if (chart.width !== g.canvas.width || chart.height !== g.canvas.height) {
    g.fillStyle = "#344e49";
    g.textAlign = "right";
    for (const n of new Set([low, 0, limit])) {
      path(
        g,
        [
          [left, Y(n)],
          [right, Y(n)],
        ],
        n === 0 ? "#718480" : "#dce4df",
      );
      g.fillText(num(n), left - 5, Y(n) + 4);
    }
    g.textAlign = "center";
    const ticks = phase ? [-positionScale, 0, positionScale] : [0, 3, 6, 9, 12];
    for (const n of ticks) g.fillText(num(n), X(n), bottom + 15);
    g.fillText(
      phase ? "position (m)" : "time (s)",
      (left + right) / 2,
      height - 3,
    );

    path(g, run.samples.filter((_, i) => i % 4 === 0).map(point), "#19756d", 2);

    chart.backdrop = document.createElement("canvas");
    chart.backdrop.width = chart.width = g.canvas.width;
    chart.backdrop.height = chart.height = g.canvas.height;
    chart.backdrop.getContext("2d").drawImage(g.canvas, 0, 0);
  } else {
    g.drawImage(chart.backdrop, 0, 0, width, height);
  }
  const [px, py] = point(s);
  if (!phase)
    path(
      g,
      [
        [px, top],
        [px, bottom],
      ],
      "#bd4827",
    );
  dot(g, px, py);
}
let trackScale = 1;
function render() {
  const index = Math.min(run.samples.length - 2, Math.floor(time / dt)),
    a = run.samples[index],
    b = run.samples[index + 1];
  const f = Math.min(1, Math.max(0, (time - a.t) / dt));
  const s = { t: time };
  for (const key of ["x", "v", "energy"])
    s[key] = a[key] + (b[key] - a[key]) * f;
  trackScale = Math.max(trackScale, Math.abs(s.x));
  drawTrack(s.x, trackScale);
  drawPlot(s);
  el("clock").textContent = time.toFixed(2) + " s";
  el("time").value = time;
  for (const [key, unit] of [
    ["x", " m"],
    ["v", " m/s"],
    ["energy", " J"],
  ])
    el(key).textContent = fixed(s[key]) + unit;
}
let frame;
function pause() {
  playing = false;
  cancelAnimationFrame(frame);
  el("play").textContent = "Play";
}
function tick(now) {
  if (!playing) return;
  if (lastTick !== null)
    time = Math.min(duration, time + Math.max(0, now - lastTick) / 1000);
  lastTick = now;
  render();
  if (time >= duration) pause();
  else frame = requestAnimationFrame(tick);
}
function configure(releaseScale) {
  pause();
  time = 0;
  run = simulate(model);
  positionScale =
    Math.max(0.25, ...run.samples.map((s) => Math.abs(s.x))) * 1.08;
  trackScale = releaseScale ?? positionScale;
  for (const [key, value] of Object.entries(model)) {
    el(key).value = value;
    el("out-" + key).textContent = num(value);
  }
  buttons("preset").forEach((button, i) =>
    button.setAttribute(
      "aria-pressed",
      Object.keys(model).every((k) => model[k] === presets[i][k]),
    ),
  );
  el("turn-note").textContent = "";
  equation();
  updateChart();
  render();
}
for (const key of Object.keys(model))
  el(key).oninput = () => {
    const resume = playing,
      at = time;
    model[key] = Number(el(key).value);
    configure();
    time = at;
    render();
    if (resume) el("play").click();
  };
buttons("preset").forEach(
  (button, i) =>
    (button.onclick = () => {
      model = { ...presets[i] };
      configure();
    }),
);
buttons("step").forEach(
  (button, i) =>
    (button.onclick = () => {
      step = i;
      equation();
    }),
);
el("play").onclick = () => {
  if (playing) {
    pause();
    return;
  }
  stopPhase();
  if (time >= duration) time = 0;
  playing = true;
  lastTick = null;
  el("turn-note").textContent = "";
  el("play").textContent = "Pause";
  frame = requestAnimationFrame(tick);
};
el("reset").onclick = () => {
  pause();
  time = 0;
  el("turn-note").textContent = "";
  render();
};
el("time").oninput = () => {
  pause();
  time = Number(el("time").value);
  el("turn-note").textContent = "";
  render();
};
el("turn").onclick = () => {
  pause();
  const next = run.turns.find((t) => t > time + 0.00001);
  if (next === undefined) {
    el("turn-note").textContent =
      "No further reversal in the displayed interval.";
    return;
  }
  time = next;
  el("turn-note").textContent = "Velocity changes sign here.";
  render();
};
el("view").onchange = () => {
  updateChart();
  render();
};
configure();
new ResizeObserver(render).observe(el("track"));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pause();
    stopPhase();
  }
});

// Keep the displacement scale fixed while the user is holding the block.
const track = el("track");
let pull = null;
function pointerX(event) {
  return event.clientX - track.getBoundingClientRect().left;
}
track.onpointerdown = (event) => {
  if (pull || event.button !== 0) return;
  const x = Number(el("x").textContent.split(" ")[0]);
  const pixels = (track.clientWidth * 0.3) / trackScale;
  const block = track.clientWidth * 0.54 + x * pixels;
  const y = event.clientY - track.getBoundingClientRect().top;
  if (
    Math.abs(pointerX(event) - block) > 25 ||
    Math.abs(y - track.clientHeight * 0.48) > 26
  )
    return;
  pause();
  pull = {
    id: event.pointerId,
    offset: pointerX(event) - block,
    scale: trackScale,
    x,
  };
  track.setPointerCapture(event.pointerId);
  drawTrack(x, pull.scale);
};
track.onpointermove = (event) => {
  if (!pull || pull.id !== event.pointerId) return;
  pull.x = Math.max(
    -Math.min(2, pull.scale),
    Math.min(
      Math.min(2, pull.scale),
      ((pointerX(event) - pull.offset - track.clientWidth * 0.54) *
        pull.scale) /
        (track.clientWidth * 0.3),
    ),
  );
  drawTrack(pull.x, pull.scale);
};
track.onpointerup = (event) => {
  if (!pull || pull.id !== event.pointerId) return;
  const releaseScale = pull.scale;
  model.x0 = Math.round(pull.x * 1000) / 1000;
  model.v0 = 0;
  pull = null;
  configure(releaseScale);
  el("play").click();
};
track.onpointercancel = () => {
  pull = null;
  render();
};

// The worked example keeps its exact solution when a free-play preset changes.
const moments = [...document.querySelectorAll("[data-q9-event]")];
let exampleTime = 0;
const phaseElement = (id) => document.getElementById("phase-" + id);
const phasePlay = phaseElement("play"),
  phaseTime = phaseElement("time"),
  phaseSpeed = phaseElement("speed");
const scene = Object.fromEntries(
  [
    "envelope",
    "hand",
    "unit",
    "tip",
    "angle",
    "guide",
    "coil",
    "mass",
    "read",
    "sine",
    "decay",
    "pos",
  ].map((id) => [id, phaseElement(id)]),
);
const markers = [...document.querySelectorAll(".q9-plots svg")].map((svg) => ({
  line: svg.querySelector("[data-q9-cursor]"),
  dot: svg.querySelector("circle"),
  clip: svg.querySelector("[data-trace-width]"),
  limit: Number(svg.dataset.limit),
}));
let phaseFrame = 0,
  previousTimestamp = null;
function setAttributes(node, attrs) {
  for (const [key, value] of Object.entries(attrs))
    node.setAttribute(key, value);
}
function paintPhase(t) {
  exampleTime = t;
  const theta = 2 * t,
    sin = Math.sin(theta),
    cos = Math.cos(theta),
    decay = Math.exp(-t);
  const ux = 156 + 87 * cos,
    uy = 138 - 87 * sin;
  const px = 156 + 87 * decay * cos,
    py = 138 - 87 * decay * sin;
  const x = 0.5 * decay * sin,
    v = decay * (cos - 0.5 * sin);
  setAttributes(scene.unit, { cx: ux, cy: uy });
  setAttributes(scene.hand, { x2: ux, y2: uy });
  setAttributes(scene.tip, { cx: px, cy: py });
  scene.envelope.setAttribute("r", 87 * decay);
  const angle = theta % (2 * Math.PI);
  scene.angle.setAttribute(
    "d",
    "M178 138 A22 22 0 " +
      (angle > Math.PI ? 1 : 0) +
      " 0 " +
      (156 + 22 * cos) +
      " " +
      (138 - 22 * sin),
  );
  scene.guide.setAttribute("d", "M" + px + " " + py + "H419");
  scene.mass.setAttribute("transform", "translate(0 " + (py - 138) + ")");
  const top = py + 13,
    bottom = 247;
  let wire = "M451 " + top + "v4";
  for (let j = 0; j < 14; j++) {
    const pitch = (bottom - top - 8) / 14;
    const y = top + 4 + j * pitch;
    wire +=
      " Q469 " +
      (y + pitch * 0.25) +
      " 451 " +
      (y + pitch * 0.5) +
      " Q433 " +
      (y + pitch * 0.75) +
      " 451 " +
      (y + pitch);
  }
  scene.coil.setAttribute("d", wire + "V247");
  const cursor = 62 + (438 * t) / 4;
  markers.forEach(({ line, dot, clip, limit }, i) => {
    clip.setAttribute("width", cursor - 62);
    setAttributes(line, { x1: cursor, x2: cursor });
    setAttributes(dot, { cx: cursor, cy: 62 - (47 * (i ? v : x)) / limit });
  });
  scene.sine.textContent = fixed(sin);
  scene.decay.textContent = fixed(decay);
  scene.pos.textContent = fixed(x) + " m";
  phaseTime.value = t;
  const degrees = (theta * 180) / Math.PI;
  scene.read.textContent =
    "θ = " + degrees.toFixed(1) + "° · t = " + t.toFixed(3) + " s";
  return (
    t.toFixed(3) + " s · x = " + fixed(x) + " m · x′ = " + fixed(v) + " m/s."
  );
}
function stopPhase() {
  cancelAnimationFrame(phaseFrame);
  phaseFrame = 0;
  previousTimestamp = null;
  phasePlay.textContent = exampleTime >= 4 ? "Replay motion" : "Play motion";
}
function reportPhase(note = "") {
  const strong = document.createElement("strong");
  strong.textContent = paintPhase(exampleTime) + " ";
  document.getElementById("q9-status").replaceChildren(strong, note);
}
function clearMoment() {
  moments.forEach((b) => b.setAttribute("aria-pressed", "false"));
}
function advancePhase(timestamp) {
  if (previousTimestamp !== null)
    exampleTime = Math.min(
      4,
      exampleTime +
        (timestamp - previousTimestamp) * 0.001 * Number(phaseSpeed.value),
    );
  previousTimestamp = timestamp;
  paintPhase(exampleTime);
  if (exampleTime >= 4) {
    stopPhase();
    reportPhase();
    return;
  }
  phaseFrame = requestAnimationFrame(advancePhase);
}
phasePlay.onclick = () => {
  if (phaseFrame) {
    stopPhase();
    reportPhase();
    return;
  }
  pause();
  clearMoment();
  if (exampleTime >= 4) exampleTime = 0;
  document.getElementById("q9-status").textContent =
    "The two graph markers follow the same instant as the rotating point and the mass.";
  phasePlay.textContent = "Pause motion";
  phaseFrame = requestAnimationFrame(advancePhase);
};
phaseTime.oninput = () => {
  exampleTime = Number(phaseTime.value);
  stopPhase();
  clearMoment();
  reportPhase();
};
for (const moment of moments) {
  moment.onclick = () => {
    exampleTime = Number(moment.dataset.time);
    stopPhase();
    moments.forEach((b) =>
      b.setAttribute("aria-pressed", String(b === moment)),
    );
    reportPhase(moment.dataset.note);
  };
}
paintPhase(0);
document.getElementById("q9-sim").onclick = () => {
  stopPhase();
  model = { ...presets[0] };
  el("view").value = "x";
  configure();
  time = exampleTime;
  render();
  el("play").focus({ preventScroll: true });
  document
    .getElementById("spring-experiments")
    .scrollIntoView({ block: "start" });
};

// Convert pointer coordinates through the SVG viewport, including its letterboxing.
const dial = phaseElement("dial");
let dialPointer = null;
function seekAngle(event, newGesture = false) {
  const matrix = dial.getScreenCTM();
  if (!matrix) return;
  const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(
    matrix.inverse(),
  );
  const dx = pt.x - 156,
    dy = 138 - pt.y;
  if (Math.hypot(dx, dy) < 8) return;
  const tau = Math.PI * 2,
    angle = (Math.atan2(dy, dx) + tau) % tau;
  let unwrapped = angle + tau * Math.round((2 * exampleTime - angle) / tau);
  if (newGesture && (unwrapped < 0 || unwrapped > 8)) unwrapped = angle;
  exampleTime = Math.max(0, Math.min(4, unwrapped / 2));
  clearMoment();
  reportPhase();
}
dial.onpointerdown = (e) => {
  if (e.button !== 0 || dialPointer !== null) return;
  stopPhase();
  dialPointer = e.pointerId;
  dial.setPointerCapture(e.pointerId);
  seekAngle(e, true);
};
dial.onpointermove = (e) => {
  if (e.pointerId === dialPointer) seekAngle(e);
};
dial.onlostpointercapture = () => {
  dialPointer = null;
};
