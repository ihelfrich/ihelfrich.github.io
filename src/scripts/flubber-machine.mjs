import { experiments, clamp } from "../lib/flubber.mjs";
import { drawGroup, meanReference } from "../lib/flubber-play.mjs";

export function createMeanMachine(el, rng) {
  const canvas = el("machine-canvas"),
    ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const bins = new Uint32Array(96);
  let state,
    model,
    ref,
    n = 4,
    groups = 0,
    average = 0,
    m2 = 0,
    outside = 0,
    group = null,
    started = 0,
    frame = 0,
    shape = [];
  const fmt = (x) => (Number.isFinite(x) ? x.toFixed(2) : "undefined");
  function render(t = performance.now()) {
    if (!state) return;
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio, 2);
    if (
      canvas.width !== Math.round(width * dpr) ||
      canvas.height !== Math.round(height * dpr)
    ) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const [lo, hi] = experiments[state.family].domain,
      margin = 20,
      span = width - 2 * margin;
    const x = (v) => margin + clamp((v - lo) / (hi - lo), 0, 1) * span;
    const progress = reduce.matches ? 1 : clamp((t - started) / 1050, 0, 1);
    const upper = 85,
      lower = height - 33;
    ctx.font = "11px ui-monospace, monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "#ebe8f6";
    ctx.fillText("DRAWS FROM THIS MODEL", margin, 19);
    ctx.fillText("MEAN OF EACH HANDFUL", margin, upper + 31);
    for (const v of experiments[state.family].ticks) {
      const px = x(v);
      ctx.fillStyle = "rgba(220,213,239,.09)";
      ctx.fillRect(px, 27, 1, lower - 27);
      ctx.fillStyle = "#c7becf";
      ctx.textAlign = "center";
      ctx.fillText(v + (model.discrete ? "%" : ""), px, lower + 21);
    }
    ctx.strokeStyle = "rgba(201,245,168,.62)";
    ctx.fillStyle = "rgba(166,221,100,.2)";
    ctx.beginPath();
    if (model.discrete) {
      const cell = (span * 100) / state.params.n / (hi - lo);
      for (const p of shape) {
        ctx.fillStyle = "rgba(171,235,126,.67)";
        ctx.fillRect(
          x(p.value) - cell * 0.4,
          upper - 48 * p.height,
          cell * 0.8,
          48 * p.height,
        );
      }
    } else {
      ctx.moveTo(margin, upper);
      for (const p of shape) ctx.lineTo(x(p.value), upper - 48 * p.height);
      ctx.lineTo(width - margin, upper);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    const max = Math.max(1, ...bins),
      barWidth = span / bins.length;
    for (let i = 0; i < bins.length; i++) {
      const bh = (bins[i] / max) * Math.min(60, max * 5);
      ctx.fillStyle = "#ad89ef";
      ctx.fillRect(
        margin + i * barWidth,
        lower - bh,
        Math.max(1, barWidth - 0.6),
        bh,
      );
    }
    for (const base of [upper, lower]) {
      ctx.fillStyle = "#ada6bd";
      ctx.fillRect(margin, base, span, 1);
    }
    if (Number.isFinite(ref.se)) {
      const y = lower + 6;
      ctx.strokeStyle = "#ffc773";
      ctx.lineWidth = 2;
      ctx.beginPath();
      const a = x(ref.mean - ref.se),
        b = x(ref.mean + ref.se);
      ctx.moveTo(a, y - 3);
      ctx.lineTo(a, y);
      ctx.lineTo(b, y);
      ctx.lineTo(b, y - 3);
      ctx.stroke();
    }
    if (group) {
      const merge = clamp((progress - 0.22) / 0.57, 0, 1);
      const ease = merge * merge * (3 - 2 * merge);
      for (let i = 0; i < group.values.length; i++) {
        const v = group.values[i],
          px = x(v) + (x(group.mean) - x(v)) * ease;
        const py = (upper - 7 - (i % 3) * 5) * (1 - ease) + (upper + 48) * ease;
        ctx.beginPath();
        ctx.arc(px, py, 3.7 - ease, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(203,253,140," + (1 - ease * 0.94) + ")";
        ctx.fill();
        if ((v < lo || v > hi) && ease < 0.65) {
          ctx.textAlign = "center";
          ctx.fillText(v < lo ? "‹" : "›", px + (v < lo ? -6 : 6), py + 3);
        }
      }
      if (progress > 0.6) {
        const release = clamp((progress - 0.72) / 0.28, 0, 1);
        const py = upper + 48 + (lower - upper - 53) * release ** 2;
        ctx.fillStyle = "#ffe0a1";
        ctx.beginPath();
        ctx.arc(x(group.mean), py, 5.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (group && progress < 1 && !reduce.matches)
      frame = requestAnimationFrame(render);
    else frame = 0;
  }
  function report() {
    const unit = state.family === "poll" ? " percentage points" : "";
    el("machine-readout").textContent = groups
      ? groups.toLocaleString() +
        " handful" +
        (groups === 1 ? "" : "s") +
        " · latest mean " +
        fmt(group.mean) +
        (model.discrete ? "%" : "")
      : "Tray empty";
    el("machine-note").textContent =
      (Number.isFinite(ref.se)
        ? "The amber bracket spans one standard error on each side of the population mean. Theoretical SE = " +
          fmt(ref.se) +
          unit +
          "."
        : state.family === "t" && state.params.df === 1
          ? "At one degree of freedom the t distribution is Cauchy. Even an average of 64 independent Cauchy draws is still Cauchy. The model has no finite mean or standard error."
          : "The population variance is infinite, so these sample means have no finite standard error.") +
      (groups > 1
        ? " Across these handfuls, the observed standard deviation of the means is " +
          fmt(Math.sqrt(m2 / (groups - 1))) +
          unit +
          "."
        : "") +
      (outside
        ? " " +
          outside +
          " mean" +
          (outside === 1 ? " fell" : "s fell") +
          " outside the plotted range."
        : "");
  }
  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    groups = outside = average = m2 = 0;
    bins.fill(0);
    group = null;
    ref = meanReference(state, n);
    report();
    render();
  }
  function modelChanged(s, m) {
    state = s;
    model = m;
    const [lo, hi] = experiments[s.family].domain;
    const discrete = m.discrete,
      count = discrete ? s.params.n + 1 : 96,
      dx = (hi - lo) / (count - 1);
    shape = Array.from({ length: count }, (_, i) => {
      const value = discrete ? (100 * i) / s.params.n : lo + dx * i;
      return { value, height: m.height(value, dx) };
    }).filter((p) => p.value >= lo && p.value <= hi);
    const peak = Math.max(...shape.map((p) => p.height));
    shape.forEach((p) => (p.height /= peak));
    clear();
  }
  function run(reps) {
    const [lo, hi] = experiments[state.family].domain;
    for (let i = 0; i < reps; i++) {
      group = drawGroup(model, n, rng);
      groups++;
      const delta = group.mean - average;
      average += delta / groups;
      m2 += delta * (group.mean - average);
      if (group.mean < lo || group.mean > hi) outside++;
      else
        bins[
          Math.min(
            bins.length - 1,
            Math.floor(((group.mean - lo) / (hi - lo)) * bins.length),
          )
        ]++;
    }
    started = performance.now();
    cancelAnimationFrame(frame);
    report();
    render();
  }
  el("group-size").onchange = (e) => {
    n = Number(e.target.value);
    clear();
  };
  el("group-one").onclick = () => run(1);
  el("group-many").onclick = () => run(200);
  el("group-clear").onclick = clear;
  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    render();
  }).observe(canvas);
  return { modelChanged };
}
