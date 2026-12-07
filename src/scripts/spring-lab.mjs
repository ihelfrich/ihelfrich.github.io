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
  const coil = [[wall, y]];
  for (let i = 1; i <= 32; i++)
    coil.push([wall + ((end - wall) * i) / 33, y + (i % 2 ? 9 : -9)]);
  coil.push([end, y]);
  path(g, coil, "#146a67", 2.4);
  g.fillStyle = "#d67c42";
  g.fillRect(end, y - 17, 34, 34);
  g.strokeStyle = "#6c392a";
  g.strokeRect(end, y - 17, 34, 34);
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
  const point = (p) => [X(phase ? p.x : p.t), Y(phase ? p.v : p[mode])];
  path(g, run.samples.filter((_, i) => i % 4 === 0).map(point), "#19756d", 2);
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
function render() {
  const index = Math.min(run.samples.length - 2, Math.floor(time / dt)),
    a = run.samples[index],
    b = run.samples[index + 1];
  const f = Math.min(1, Math.max(0, (time - a.t) / dt));
  const s = { t: time };
  for (const key of ["x", "v", "energy"])
    s[key] = a[key] + (b[key] - a[key]) * f;
  drawTrack(s.x);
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
  time = Math.min(duration, time + (now - lastTick) / 1000);
  lastTick = now;
  render();
  if (time >= duration) pause();
  else frame = requestAnimationFrame(tick);
}
function configure() {
  pause();
  time = 0;
  run = simulate(model);
  positionScale =
    Math.max(0.25, ...run.samples.map((s) => Math.abs(s.x))) * 1.08;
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
    model[key] = Number(el(key).value);
    configure();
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
  if (time >= duration) time = 0;
  playing = true;
  lastTick = performance.now();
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
  if (document.hidden) pause();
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
  const pixels = (track.clientWidth * 0.3) / positionScale;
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
    scale: positionScale,
    x,
  };
  track.setPointerCapture(event.pointerId);
  drawTrack(x, pull.scale);
};
track.onpointermove = (event) => {
  if (!pull || pull.id !== event.pointerId) return;
  pull.x = Math.max(
    -2,
    Math.min(
      2,
      ((pointerX(event) - pull.offset - track.clientWidth * 0.54) *
        pull.scale) /
        (track.clientWidth * 0.3),
    ),
  );
  drawTrack(pull.x, pull.scale);
};
track.onpointerup = (event) => {
  if (!pull || pull.id !== event.pointerId) return;
  model.x0 = Math.round(pull.x * 20) / 20;
  model.v0 = 0;
  pull = null;
  configure();
  el("play").click();
};
track.onpointercancel = () => {
  pull = null;
  render();
};

// The worked example keeps its exact solution when a free-play preset changes.
const moments = [...document.querySelectorAll("[data-q9-event]")];
let exampleTime = 0;
for (const moment of moments) {
  moment.onclick = () => {
    const {
      time: instant,
      cursor,
      position,
      velocity,
      positionY,
      velocityY,
      note,
    } = moment.dataset;
    exampleTime = Number(instant);
    moments.forEach((button) =>
      button.setAttribute("aria-pressed", String(button === moment)),
    );
    const plots = document.querySelectorAll(".q9-plots svg");
    plots.forEach((plot, i) => {
      const line = plot.querySelector("[data-q9-cursor]");
      line.setAttribute("x1", cursor);
      line.setAttribute("x2", cursor);
      const marker = plot.querySelector("circle");
      marker.setAttribute("cx", cursor);
      marker.setAttribute("cy", i === 0 ? positionY : velocityY);
    });
    const reading = document.createElement("strong");
    reading.textContent =
      exampleTime.toFixed(3) +
      " s · x = " +
      fixed(Number(position)) +
      " m · x′ = " +
      fixed(Number(velocity)) +
      " m/s. ";
    document.getElementById("q9-status").replaceChildren(reading, note);
  };
}
document.getElementById("q9-sim").onclick = () => {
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
