import { makeRng } from "../distributions.mjs";
export { makeRng };
export const dial = (label, min, max, step, start) => ({
  label,
  min,
  max,
  step,
  start,
});
export const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const sum = (a) => a.reduce((s, v) => s + v, 0);
export const mean = (a) => sum(a) / a.length;
// Most sample summaries use this single-pass centered sum.
export function sd(a) {
  const m = mean(a);
  return Math.sqrt(sum(a.map((v) => (v - m) ** 2)) / (a.length - 1));
}
export function quantile(sorted, p) {
  const i = (sorted.length - 1) * p,
    j = Math.floor(i);
  return (
    sorted[j] +
    (i - j) * (sorted[Math.min(j + 1, sorted.length - 1)] - sorted[j])
  );
}
export const asc = (a, b) => a - b;
export const fmt = (v, n = 2) =>
  Number.isFinite(v) ? v.toFixed(n).replace(/^-0\.00$/, "0.00") : "undefined";
export const pct = (v, n = 1) => fmt(100 * v, n) + "%";
export const series = (type, label, points, color = 0, extra = {}) => ({
  type,
  label,
  points,
  color,
  ...extra,
});
export const curve = (label, fn, lo, hi, color = 0, type = "gel") =>
  series(
    type,
    label,
    seq(161, (i) => {
      const x = lo + ((hi - lo) * i) / 160;
      return [x, fn(x)];
    }),
    color,
  );
export const marker = (x, label, color = 1) => ({ x, label, color });
export function chart(x, y, xLabel, yLabel, series, markers = []) {
  return { x, y, xLabel, yLabel, series, markers };
}
export function result(plot, metrics, note, reached) {
  return { plot, metrics, note, reached };
}
export function extent(values, padding = 0.08) {
  const min = Math.min(...values),
    max = Math.max(...values),
    pad = (max - min || 1) * padding;
  return [min - pad, max + pad];
}
export function hist(values, lo, hi, bins, label = "Frequency", color = 0) {
  const counts = Array(bins).fill(0),
    width = (hi - lo) / bins;
  for (const v of values)
    if (v >= lo && v <= hi)
      counts[Math.min(bins - 1, Math.floor((v - lo) / width))]++;
  return series(
    "bars",
    label,
    counts.map((n, i) => [lo + (i + 0.5) * width, n]),
    color,
    { width },
  );
}
export function ols(points) {
  const xbar = mean(points.map((p) => p[0])),
    ybar = mean(points.map((p) => p[1]));
  let xx = 0,
    xy = 0,
    yy = 0;
  for (const [x, y] of points) {
    xx += (x - xbar) ** 2;
    xy += (x - xbar) * (y - ybar);
    yy += (y - ybar) ** 2;
  }
  const slope = xx ? xy / xx : 0;
  return {
    slope,
    intercept: ybar - slope * xbar,
    r: xx * yy ? xy / Math.sqrt(xx * yy) : 0,
    xbar,
    ybar,
    xx,
    yy,
  };
}
export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
export function scatter(points, lines = [], xLabel = "x", yLabel = "y") {
  const groups = [...new Set(points.map((p) => p[2] ?? 0))];
  return chart(
    extent(points.map((p) => p[0])),
    extent(points.map((p) => p[1])),
    xLabel,
    yLabel,
    [
      ...lines,
      ...groups.map((i) =>
        series(
          "dots",
          groups.length > 1 ? "Group " + (i + 1) : "Observations",
          points.filter((p) => (p[2] ?? 0) === i),
          i,
        ),
      ),
    ],
  );
}
export const line = (label, lo, hi, fn, color = 1) =>
  series(
    "line",
    label,
    [
      [lo, fn(lo)],
      [hi, fn(hi)],
    ],
    color,
  );
export function histogramPlot(h, xLabel, markers = []) {
  const b = h.points,
    w = h.width;
  return chart(
    [b[0][0] - w / 2, b.at(-1)[0] + w / 2],
    [0, Math.max(1, ...b.map((p) => p[1])) * 1.12],
    xLabel,
    "Count",
    [h],
    markers,
  );
}
