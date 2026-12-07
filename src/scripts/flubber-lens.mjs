import { experiments, moments } from "../lib/flubber.mjs";

const explanations = {
  mean: "Each column contributes x times its probability. Violet columns pull the mean left of zero and green columns pull it right.",
  sd: "Each column contributes its probability times squared distance from the mean. Add these contributions and take the square root to get the standard deviation.",
  skew: "Each column weights probability by cubed distance from the mean, in standard deviations. Violet contributions are negative and green ones are positive. A symmetric distribution with a finite third moment balances to zero.",
  kurt: "Each column weights probability by the fourth power of its distance in standard deviations. A draw four standard deviations out gets 256 times the weight of a draw one standard deviation out.",
};
// Each lens uses its own vertical scale so rare values can be inspected on a small screen.
export function renderLens(canvas, note, key, state, model) {
  const open = key !== "off";
  canvas.hidden = note.hidden = !open;
  if (!open) return;
  const stats = moments(state);
  if (!Number.isFinite(stats[key])) {
    canvas.hidden = true;
    note.textContent =
      "This model has no finite " +
      {
        mean: "mean",
        sd: "standard deviation",
        skew: "skewness",
        kurt: "kurtosis",
      }[key] +
      ". A finite batch can still produce a sample value.";
    return;
  }
  note.textContent =
    explanations[key] +
    " The strip covers the visible x-range and rescales its heights to fit.";
  const ctx = canvas.getContext("2d"),
    w = canvas.clientWidth,
    h = 86,
    dpr = Math.min(devicePixelRatio, 2);
  if (!w) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  const [lo, hi] = experiments[state.family].domain;
  const n = model.discrete ? state.params.n : 120;
  const dx = model.discrete ? 100 / n : (hi - lo) / n;
  const bars = [];
  for (let i = 0; i < (model.discrete ? n + 1 : n); i++) {
    const x = model.discrete ? i * dx : lo + (i + 0.5) * dx;
    if (x < lo || x > hi) continue;
    const delta = x - stats.mean,
      z = delta / stats.sd;
    const factor =
      key === "mean"
        ? x
        : key === "sd"
          ? delta ** 2
          : key === "skew"
            ? z ** 3
            : z ** 4;
    bars.push({ x, y: model.height(x, dx) * factor });
  }
  const max = Math.max(1e-14, ...bars.map((b) => Math.abs(b.y)));
  const signed = key === "mean" || key === "skew",
    base = signed ? 37 : 65,
    height = signed ? 29 : 53;
  const screen = (x) => 15 + ((x - lo) / (hi - lo)) * (w - 30);
  for (const b of bars) {
    const tip = (b.y / max) * height;
    ctx.fillStyle = b.y < 0 ? "#bb9aff" : "#c4ef51";
    ctx.fillRect(
      screen(b.x) - (dx / (hi - lo)) * (w - 30) * 0.43,
      base - tip,
      Math.max(1, (dx / (hi - lo)) * (w - 30) * 0.86),
      tip,
    );
  }
  ctx.fillStyle = "#c7c0d1";
  ctx.fillRect(12, base, w - 24, 0.7);
  ctx.font = "10px monospace";
  const suffix = model.discrete ? "%" : "";
  ctx.fillText(lo + suffix, 9, 81);
  ctx.textAlign = "right";
  ctx.fillText(hi + suffix, w - 9, 81);
}
