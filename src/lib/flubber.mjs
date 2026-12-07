// The polling axis is in percentage points. The underlying random variable is an integer count.
import { DISTRIBUTIONS } from "./distributions.mjs";

export const experiments = {
  normal: {
    domain: [-5, 5],
    cutoff: 1,
    ticks: [-4, -2, 0, 2, 4],
    step: 0.01,
    controls: [
      ["mu", "Mean", -2, 2, 0.05, 0],
      ["sigma", "Standard deviation", 0.6, 1.8, 0.05, 1],
    ],
    title: "Catch one drop in twenty",
    task: "Keep the standard bell at mean 0 and spread 1. Where should the right-hand gate go to catch 5% of the drops?",
    gesture:
      "Drag sideways to shift the mean. Pull up to narrow it, or spread two fingers to widen it.",
    model:
      "The horizontal axis measures the value of a single draw. The height of the bell is probability density. Widening the bell lowers its peak because the total area stays one.",
  },
  t: {
    domain: [-6, 6],
    cutoff: 2,
    ticks: [-6, -4, -2, 0, 2, 4, 6],
    step: 0.01,
    controls: [["df", "Degrees of freedom", 1, 40, 1, 4]],
    title: "Split five percent between two tails",
    task: "With four degrees of freedom, catch the most extreme 5% of t statistics. Count equally distant results on both sides of zero.",
    gesture:
      "Pull sideways to change the degrees of freedom. Grab the violet gate to move it.",
    model:
      "When a normal sample supplies its own estimate of the standard error, the standardized mean follows Student’s t with n − 1 degrees of freedom. Smaller samples put more probability far from zero.",
  },
  chisq: {
    domain: [0, 16],
    cutoff: 2,
    ticks: [0, 4, 8, 12, 16],
    step: 0.01,
    controls: [["k", "Degrees of freedom", 1, 8, 1, 1]],
    title: "How unusual is a table?",
    task: "Suppose two categories are independent. In a large 2 × 2 table the test statistic follows a one-degree-of-freedom chi-square curve approximately. Find the cutoff that leaves 5% to its right.",
    gesture:
      "Drag right to add degrees of freedom. Move the violet gate to measure a tail.",
    model:
      "A Pearson statistic adds up (observed − expected)² / expected across cells. Larger values mean a bigger discrepancy. A 2 × 2 independence test uses the right tail of a chi-square reference distribution with one degree of freedom. At one degree of freedom the density rises without bound near zero. The plot averages density within narrow horizontal bins.",
  },
  poll: {
    domain: [10, 90],
    cutoff: 60,
    ticks: [10, 30, 50, 70, 90],
    step: 1,
    controls: [
      ["n", "People per poll", 20, 200, 10, 50],
      ["support", "Population support (%)", 10, 90, 1, 50],
    ],
    title: "Make a poll twice as precise",
    task: "A poll of 50 independent voters has a standard error of 7.07 percentage points at a tie. Keep support at 50% and change the number of voters until the standard error is half as large.",
    gesture:
      "Pull right to interview more people per poll. Each drop is one entire poll.",
    model:
      "In this invented election each voter independently supports the candidate with the probability p set by the population slider. Each column is one possible sample percentage. Its height gives the exact binomial probability of that outcome. Standard error in percentage points is 100 × √(p × (1 − p) / n).",
  },
};

export const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
export function initialState(family) {
  const config = experiments[family];
  return {
    family,
    ...(family === "paint" ? { blobs: paintBed() } : {}),
    ...(family === "mix" ? { blobs: blend("twins"), selected: 0 } : {}),
    params: Object.fromEntries(
      config.controls.map(([key, , , , , v]) => [key, v]),
    ),
    cut: config.cutoff,
    side: "right",
  };
}
function region(state, center, cdf, survival) {
  const { side, cut } = state;
  const radius = Math.abs(cut - center);
  const low = side === "both" ? center - radius : cut;
  const high =
    side === "both"
      ? center + radius
      : side === "interval"
        ? Math.max(cut, state.upper ?? cut)
        : cut;
  let probability;
  if (side === "interval") probability = cdf(high) + survival(low) - 1;
  else if (side === "both")
    probability = radius === 0 ? 1 : cdf(low) + survival(high);
  else probability = side === "left" ? cdf(cut) : survival(cut);
  return {
    center,
    low,
    high,
    cdf,
    probability: clamp(probability, 0, 1),
    contains(x) {
      if (side === "interval") return x >= low - 1e-10 && x <= high + 1e-10;
      return (
        (side !== "right" && x <= low + 1e-10) ||
        (side !== "left" && x >= high - 1e-10)
      );
    },
  };
}
export function makeModel(state) {
  if (state.family === "mix" || state.family === "paint") return mixture(state);
  const { family, params } = state;
  const discrete = family === "poll";
  const dist = DISTRIBUTIONS[discrete ? "binomial" : family];
  const support = params.support ?? 50;
  const args = discrete ? { n: params.n, p: support / 100 } : params;
  const center = discrete ? support : (params.mu ?? 0);
  const count = (x) => (x * args.n) / 100;
  const left = (x) =>
    dist.cdf(discrete ? Math.floor(count(x) + 1e-10) : x, args);
  const right = (x) =>
    1 - dist.cdf(discrete ? Math.ceil(count(x) - 1e-10) - 1 : x, args);
  return {
    discrete,
    n: params.n,
    ...region(state, center, left, right),
    sample(rng) {
      const v = dist.sample(rng, args);
      return discrete ? (100 * v) / args.n : v;
    },
    height(x, dx) {
      if (discrete) return dist.pdf(Math.round(count(x)), args);
      if (family === "chisq") {
        const a = Math.max(0, x - dx / 2);
        return (
          (dist.cdf(x + dx / 2, args) - dist.cdf(a, args)) / (x + dx / 2 - a)
        );
      }
      return dist.pdf(x, args);
    },
  };
}

export const presets = {
  twins: [
    [-1.65, 0.7, 1],
    [1.65, 0.7, 1],
  ],
  comet: [
    [-1, 0.72, 4],
    [2.4, 1, 1],
  ],
  heavy: [
    [0, 0.52, 4],
    [0, 2.25, 1],
  ],
  bell: [[0, 1, 1]],
};
export const blend = (name) =>
  presets[name].map(([mu, sigma, mass]) => ({ mu, sigma, mass }));
experiments.mix = {
  domain: [-7, 7],
  ticks: [-6, -4, -2, 0, 2, 4, 6],
  step: 0.01,
  cutoff: 2.7,
  controls: [
    ["mu", "Blob center", -5, 5, 0.05, 0],
    ["sigma", "Blob width", 0.3, 2.5, 0.05, 1],
    ["mass", "Blob weight", 0.25, 6, 0.25, 1],
  ],
  title: "Build a comet tail",
  task: "Give the shape positive skewness above 1. Can you do it by moving a small blob far to the right of a larger one?",
  gesture:
    "Grab a blob near its center. Slide it sideways or pinch with two fingers to change its width.",
  model:
    "Each blob is a normal distribution. A blob with weight 2 is twice as likely to supply the next draw as a blob with weight 1. The green and violet gel shows their combined density. Small circles on the gel mark the component centers.",
};
export function moments(state) {
  const { family, params: p } = state;
  if (family === "normal") return { mean: p.mu, sd: p.sigma, skew: 0, kurt: 3 };
  if (family === "poll") {
    const share = (p.support ?? 50) / 100,
      pq = share * (1 - share);
    return {
      mean: share * 100,
      sd: 100 * Math.sqrt(pq / p.n),
      skew: (1 - 2 * share) / Math.sqrt(p.n * pq),
      kurt: 3 + (1 - 6 * pq) / (p.n * pq),
    };
  }
  if (family === "chisq")
    return {
      mean: p.k,
      sd: Math.sqrt(2 * p.k),
      skew: Math.sqrt(8 / p.k),
      kurt: 3 + 12 / p.k,
    };
  if (family === "t") {
    const d = p.df;
    return {
      mean: d > 1 ? 0 : NaN,
      sd: d > 2 ? Math.sqrt(d / (d - 2)) : d > 1 ? Infinity : NaN,
      skew: d > 3 ? 0 : NaN,
      kurt: d > 4 ? 3 + 6 / (d - 4) : d > 2 ? Infinity : NaN,
    };
  }
  const blobs = state.blobs,
    total = blobs.reduce((a, b) => a + b.mass, 0);
  const average = (fn) =>
    blobs.reduce((a, b) => a + (b.mass * fn(b)) / total, 0);
  const mean = average((b) => b.mu);
  const variance = average((b) => b.sigma ** 2 + (b.mu - mean) ** 2);
  const m3 = average(
    (b) => (b.mu - mean) ** 3 + 3 * (b.mu - mean) * b.sigma ** 2,
  );
  const m4 = average(
    (b) =>
      (b.mu - mean) ** 4 +
      6 * (b.mu - mean) ** 2 * b.sigma ** 2 +
      3 * b.sigma ** 4,
  );
  return {
    mean,
    sd: Math.sqrt(variance),
    skew: m3 / variance ** 1.5,
    kurt: m4 / variance ** 2,
  };
}
function mixture(state) {
  const { blobs } = state,
    center = moments(state).mean;
  const total = blobs.reduce((acc, b) => acc + b.mass, 0),
    norm = DISTRIBUTIONS.normal;
  const avg = (fn) =>
    blobs.reduce((acc, b) => acc + (b.mass * fn(b)) / total, 0);
  const cdf = (x) => avg((b) => norm.cdf(x, b));
  return {
    discrete: false,
    ...region(state, center, cdf, (x) => 1 - cdf(x)),
    height: (x) => avg((b) => norm.pdf(x, b)),
    sample(rng) {
      let u = rng.next() * total;
      for (const b of blobs) {
        u -= b.mass;
        if (u <= 0) return norm.sample(rng, b);
      }
      return norm.sample(rng, blobs.at(-1));
    },
  };
}

experiments.paint = {
  domain: [-7, 7],
  ticks: [-6, -4, -2, 0, 2, 4, 6],
  step: 0.01,
  cutoff: 2.7,
  controls: [],
  title: "Change the tails without tilting the balance",
  task: "Pour equal amounts near −4 and +4 onto the starter mound. Can you raise kurtosis above 5 while keeping the mean within 0.25 of zero?",
  gesture:
    "Press and sweep to pour gel. Scoop removes it. Grab the violet gate to move the cutoff.",
  model:
    "Each stroke adds or removes weight from nearby little normal bells of width 0.35. Their weights always sum to one after normalization. A pair of small, distant deposits can change the fourth moment dramatically while barely moving the mean.",
};
export function paintBed() {
  return Array.from({ length: 41 }, (_, i) => {
    const mu = (i - 20) * 0.25;
    return { mu, sigma: 0.35, mass: Math.exp(-0.5 * (mu / 0.82) ** 2) };
  });
}
export function stroke(blobs, x, direction, amount = 0.09) {
  const next = blobs.map((b) =>
    Math.max(
      0,
      b.mass + direction * amount * Math.exp(-0.5 * ((x - b.mu) / 0.27) ** 2),
    ),
  );
  if (next.reduce((a, b) => a + b, 0) < 0.05) return false;
  next.forEach((mass, i) => {
    blobs[i].mass = mass;
  });
  return true;
}

// Only accept finite numbers, supported shapes and bounded component lists from a shared link.
export function setupLinkState(s) {
  if (!s || !Object.hasOwn(experiments, s.family)) return null;
  const state = initialState(s.family),
    config = experiments[s.family];
  const bounded = (v, lo, hi, fallback) =>
    Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
  state.cut = bounded(s.cut, ...config.domain, config.cutoff);
  if (
    ["left", "right", "both", "interval"].includes(s.side) &&
    !(s.family === "chisq" && s.side === "both")
  )
    state.side = s.side;
  if (state.side === "interval")
    state.upper = bounded(s.upper, state.cut, config.domain[1], state.cut);
  for (const [key, , lo, hi, step, def] of config.controls) {
    state.params[key] = Number(
      (
        lo +
        step * Math.round((bounded(s.params?.[key], lo, hi, def) - lo) / step)
      ).toFixed(5),
    );
  }
  if (
    s.family === "mix" &&
    Array.isArray(s.blobs) &&
    s.blobs.length > 0 &&
    s.blobs.length <= 6
  ) {
    state.blobs = s.blobs.map((b) => ({
      mu: bounded(b?.mu, -5, 5, 0),
      sigma: bounded(b?.sigma, 0.3, 2.5, 1),
      mass: bounded(b?.mass, 0.25, 6, 1),
    }));
    state.selected = Math.round(
      bounded(s.selected, 0, state.blobs.length - 1, 0),
    );
  }
  if (
    s.family === "paint" &&
    Array.isArray(s.weights) &&
    s.weights.length === state.blobs.length &&
    s.weights.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) &&
    s.weights.some((v) => v > 0)
  ) {
    const total = s.weights.reduce((a, b) => a + b, 0);
    state.blobs.forEach((b, i) => {
      b.mass = (10 * s.weights[i]) / total;
    });
  }
  return state;
}
export function packState(state) {
  if (state.family !== "paint") return state;
  const total = state.blobs.reduce((s, b) => s + b.mass, 0);
  return {
    family: "paint",
    cut: state.cut,
    side: state.side,
    upper: state.upper,
    weights: state.blobs.map((b) => Number((b.mass / total).toFixed(10))),
  };
}
