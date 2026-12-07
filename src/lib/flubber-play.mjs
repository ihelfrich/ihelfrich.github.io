import { initialState, makeModel, moments, clamp } from "./flubber.mjs";

export const rounds = [
  {
    name: "Catch a quarter",
    family: "normal",
    kind: "gate",
    goal: 0.25,
    side: "right",
    prompt:
      "Slide the violet gate until one drop in four should land to its right.",
    explain:
      "The gate is the 75th percentile. Three quarters of the bell lies to its left.",
  },
  {
    name: "The lost twin",
    family: "mix",
    kind: "mold",
    start: [
      [-1.6, 0.7, 1],
      [0.3, 1.35, 1],
    ],
    target: [
      [-1.6, 0.7, 1],
      [2, 0.65, 1],
    ],
    prompt:
      "The amber mold has two peaks. Grab the second blob, move it right and pinch it until it fits.",
    explain:
      "Moving a component changes its location. Narrowing it makes its peak taller while preserving its share of the mixture.",
  },
  {
    name: "Two escape hatches",
    family: "t",
    kind: "gate",
    goal: 0.1,
    side: "both",
    prompt:
      "Catch the most extreme 10% of draws from a t distribution with four degrees of freedom. Both gates move together.",
    explain:
      "Each tail holds 5%. With four degrees of freedom the gates sit about 2.13 units from zero.",
  },
  {
    name: "A faraway moon",
    family: "mix",
    kind: "mold",
    start: [
      [-1, 0.8, 4],
      [0.2, 0.65, 1],
    ],
    target: [
      [-1, 0.8, 4],
      [3, 0.8, 0.5],
    ],
    prompt:
      "A small moon sits far from the main blob. Move the second blob into the amber mold and adjust its weight.",
    explain:
      "A light, distant component can give a distribution substantial positive skewness.",
  },
  {
    name: "The chi-square escape",
    family: "chisq",
    kind: "gate",
    goal: 0.05,
    side: "right",
    prompt:
      "Find the right-hand gate that lets one draw in twenty escape when there is one degree of freedom.",
    explain:
      "For one degree of freedom, the upper 5% starts near 3.84. Large Pearson statistics are the ones that challenge independence.",
  },
];
const asBlobs = (rows) =>
  rows.map(([mu, sigma, mass]) => ({ mu, sigma, mass }));
export function roundState(round, target = false) {
  const s = initialState(round.family);
  if (round.kind === "mold") {
    s.blobs = asBlobs(target ? round.target : round.start);
    s.selected = 1;
  } else {
    s.cut = round.family === "chisq" ? 1 : 0.35;
    s.side = round.side;
  }
  return s;
}
// Compare bin probabilities on the real line, including both offscreen bins.
export function binMasses(model, lo = -7, hi = 7, n = 90) {
  let previous = model.cdf(lo);
  const bins = [previous];
  for (let i = 1; i <= n; i++) {
    const next = model.cdf(lo + ((hi - lo) * i) / n);
    bins.push(Math.max(0, next - previous));
    previous = next;
  }
  bins.push(Math.max(0, 1 - previous));
  return bins;
}
export function overlap(a, b) {
  return clamp(
    a.reduce((sum, p, i) => sum + Math.min(p, b[i]), 0),
    0,
    1,
  );
}
export function evaluateRound(round, state, targetBins) {
  const m = makeModel(state);
  if (round.kind === "mold") {
    const match = overlap(binMasses(m), targetBins);
    return { won: match >= 0.965, match };
  }
  const error = m.probability - round.goal;
  return { won: Math.abs(error) <= 0.0075, error, prob: m.probability };
}
export function drawGroup(model, n, rng) {
  const values = Array.from({ length: n }, () => model.sample(rng));
  const mean = values.reduce((s, x) => s + x, 0) / n;
  return { values, mean };
}
export function meanReference(state, n) {
  const { sd, mean } = moments(state);
  return { mean, se: Number.isFinite(sd) ? sd / Math.sqrt(n) : NaN };
}

export function seesaw(wild) {
  const fixed = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5];
  const values = [...fixed, wild],
    sorted = [...values].sort((a, b) => a - b);
  const mean = wild / 8,
    median = (sorted[3] + sorted[4]) / 2;
  const variance = values.reduce((s, x) => s + (x - mean) ** 2, 0) / 8;
  const sd = Math.sqrt(variance);
  return {
    fixed,
    mean,
    median,
    sd,
    skew: values.reduce((s, x) => s + ((x - mean) / sd) ** 3, 0) / 8,
    kurt: values.reduce((s, x) => s + ((x - mean) / sd) ** 4, 0) / 8,
  };
}
