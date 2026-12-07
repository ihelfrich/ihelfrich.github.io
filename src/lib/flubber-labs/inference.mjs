import { normPdf, normSf, normQuantile } from "../special-functions.mjs";
import { DISTRIBUTIONS as D } from "../distributions.mjs";
import {
  dial,
  seq,
  mean,
  sum,
  fmt,
  pct,
  series,
  curve,
  marker,
  chart,
  result,
  hist,
  histogramPlot,
  extent,
} from "./core.mjs";

export const inference = [
  {
    id: "coverage",
    name: "Confidence net",
    concept: "Repeated-sample confidence interval coverage",
    random: "Cast 60 new nets",
    knobs: [
      dial("Confidence level (%)", 50, 99, 1, 90),
      dial("Observations per net", 4, 100, 1, 16),
    ],
    aim: "Make a 95% interval whose half-width is less than half a unit.",
    run([level, n], rng) {
      const se = 2 / Math.sqrt(n),
        radius = normQuantile(0.5 + level / 200) * se,
        means = seq(60, () => rng.normal() * se),
        hits = [],
        miss = [];
      means.forEach((m, i) =>
        (Math.abs(m) <= radius ? hits : miss).push([
          m - radius,
          i + 1,
          m + radius,
          i + 1,
        ]),
      );
      const lim = Math.max(...means.map(Math.abs)) + radius + 0.05;
      return result(
        chart(
          [-lim, lim],
          [0, 61],
          "Candidate population mean",
          "Sample number",
          [
            series("segments", "Covers zero", hits),
            series("segments", "Misses zero", miss, 1),
          ],
          [marker(0, "True mean", 2)],
        ),
        [
          ["This batch", hits.length + " / 60"],
          ["Long-run coverage", pct(level / 100, 0)],
          ["Half-width", fmt(radius)],
        ],
        "Each strand is a fresh normal sample’s interval for the same fixed mean, using known SD 2. The gold misses show how a valid procedure can still miss on a particular draw.",
        level === 95 && radius < 0.5,
      );
    },
  },
  {
    id: "pvalue",
    name: "Null-tail gate",
    concept: "Two-sided p-values & extremeness",
    knobs: [dial("Observed z", -4, 4, 0.05, 1.2)],
    aim: "Slide the observation into a two-sided p-value between 0.045 and 0.055.",
    run([z]) {
      const a = Math.abs(z),
        p = 2 * normSf(a);
      const plot = chart(
        [-4.5, 4.5],
        [0, 0.44],
        "Standardized result under the null",
        "Density",
        [
          curve("Null density", normPdf, -4.5, 4.5),
          curve("Left tail", normPdf, -4.5, -a, 1),
          curve("Right tail", normPdf, a, 4.5, 1),
        ],
        [marker(z, "Observed")],
      );
      return result(
        plot,
        [
          ["Observed z", fmt(z)],
          ["Two-sided p", fmt(p, 4)],
          ["At α = .05", p <= 0.05 ? "Reject" : "Retain"],
        ],
        "Under a standard normal null, add both tails at least as far from zero as the observed result. Moving to its mirror image leaves the p-value unchanged.",
        p > 0.045 && p < 0.055,
      );
    },
  },
  {
    id: "power",
    name: "Signal detector",
    concept: "Power, Type I & Type II errors",
    knobs: [
      dial("True effect (SD)", 0, 1.5, 0.05, 0.35),
      dial("Sample size", 4, 100, 1, 16),
    ],
    aim: "Give a one-sided 5% test at least 80% power for an effect of 0.35 SD.",
    run([d, n]) {
      const shift = d * Math.sqrt(n),
        gate = normQuantile(0.95),
        power = normSf(gate - shift),
        hi = Math.max(5, shift + 4);
      return result(
        chart(
          [-4, hi],
          [0, 0.45],
          "Test statistic z",
          "Density",
          [
            curve("Null", normPdf, -4, hi, 2),
            curve("Alternative", (v) => normPdf(v - shift), -4, hi),
            curve(
              "Detected under alternative",
              (v) => normPdf(v - shift),
              gate,
              hi,
              1,
            ),
          ],
          [marker(gate, "Reject above")],
        ),
        [
          ["Type I error", "5%"],
          ["Power", pct(power)],
          ["Type II error", pct(1 - power)],
        ],
        "The null curve holds still. The test rejects beyond the gate. As the alternative slides right, more of its mass clears the same gate.",
        Math.abs(d - 0.35) < 0.001 && power >= 0.8,
      );
    },
  },
  {
    id: "multiplicity",
    name: "False-alarm cascade",
    concept: "Multiple testing, familywise error & Bonferroni",
    knobs: [
      dial("Independent tests", 1, 80, 1, 12),
      dial("Divide 5% by", 1, 80, 1, 1),
    ],
    aim: "Protect a family of 20 tests by using its Bonferroni cutoff.",
    run([n, k]) {
      const a = 0.05 / k,
        fam = (m) => -Math.expm1(m * Math.log1p(-a));
      return result(
        chart(
          [1, 80],
          [0, 1],
          "Independent true nulls tested",
          "Chance of any false alarm",
          [
            curve("Familywise error", fam, 1, 80),
            series(
              "line",
              "5% target",
              [
                [1, 0.05],
                [80, 0.05],
              ],
              1,
            ),
          ],
          [marker(n, "Family")],
        ),
        [
          ["Per-test cutoff", pct(a, 3)],
          ["Any false alarm", pct(fam(n))],
        ],
        "Every null here is true. Independent tests give the exact curve. Dividing 5% by the number of tests also bounds the familywise error when tests depend on each other.",
        n === 20 && k === 20,
      );
    },
  },
  {
    id: "permutation",
    name: "Label shaker",
    concept: "Exact randomization tests & exchangeability",
    knobs: [dial("Shift the four treated beads", 0, 8, 0.25, 1)],
    aim: "Move the observed difference beyond a two-sided 5% randomization threshold.",
    run([d]) {
      const vals = [0, 1, 2, 3, 0 + d, 1 + d, 2 + d, 3 + d],
        total = sum(vals),
        diffs = [];
      for (let a = 0; a < 5; a++)
        for (let b = a + 1; b < 6; b++)
          for (let c = b + 1; c < 7; c++)
            for (let e = c + 1; e < 8; e++)
              diffs.push(
                (2 * (vals[a] + vals[b] + vals[c] + vals[e]) - total) / 4,
              );
      const p = diffs.filter((x) => Math.abs(x) >= d - 1e-9).length / 70;
      return result(
        histogramPlot(
          hist(diffs, ...extent(diffs), 23, "All 70 assignments"),
          "Difference in group means",
          [marker(d, "Observed")],
        ),
        [
          ["Observed difference", fmt(d)],
          ["Exact two-sided p", fmt(p, 4)],
          ["Assignments", "70"],
        ],
        "Under the sharp null, each bead keeps its outcome under either treatment. Four of eight labels were assigned at random. Count all equally likely assignments at least as extreme as the observed one.",
        p <= 0.05,
      );
    },
  },
  {
    id: "posterior",
    name: "Bayesian clay",
    concept: "Beta-binomial updating, priors & credible intervals",
    knobs: [
      dial("Heads in 20 tosses", 0, 20, 1, 15),
      dial("Prior pseudocount per side", 1, 20, 1, 2),
    ],
    aim: "After 15 heads, shrink the posterior mean to exactly 0.625.",
    run([h, k]) {
      const prior = { a: k, b: k },
        post = { a: k + h, b: k + 20 - h },
        lo = D.beta.quantile(0.025, post),
        hi = D.beta.quantile(0.975, post),
        m = D.beta.mean(post),
        f = (x) => D.beta.pdf(x, post),
        g = (x) => D.beta.pdf(x, prior);
      const top = Math.max(
        ...seq(101, (i) => Math.max(f(i / 100), g(i / 100))),
      );
      return result(
        chart(
          [0, 1],
          [0, top * 1.1],
          "Coin probability",
          "Density",
          [curve("Prior", g, 0, 1, 2), curve("Posterior", f, 0, 1)],
          [marker(lo, "2.5%"), marker(hi, "97.5%")],
        ),
        [
          ["Posterior mean", fmt(m, 3)],
          ["95% credible interval", fmt(lo) + " to " + fmt(hi)],
        ],
        "The symmetric beta prior contributes equal pseudocounts to both sides. The 20 tosses update those counts. The two gates enclose 95% of posterior probability.",
        h === 15 && k === 10,
      );
    },
  },
  {
    id: "likelihood",
    name: "Likelihood peak",
    concept: "Likelihood, maximum likelihood & information",
    knobs: [
      dial("Proposed heads probability (%)", 1, 99, 1, 50),
      dial("Batches of 10 tosses", 1, 12, 1, 2),
    ],
    aim: "Find the probability that maximizes the likelihood of seven heads per ten tosses.",
    run([p, b]) {
      const ll = (x) => 7 * b * Math.log(x) + 3 * b * Math.log1p(-x),
        f = (x) => (x === 0 || x === 1 ? 0 : Math.exp(ll(x) - ll(0.7)));
      return result(
        chart(
          [0, 1],
          [0, 1.12],
          "Proposed probability",
          "Relative likelihood",
          [curve("Likelihood relative to its maximum", f, 0, 1)],
          [marker(p / 100, "Proposal")],
        ),
        [
          ["Relative likelihood", fmt(f(p / 100), 3)],
          ["Heads / tosses", 7 * b + " / " + 10 * b],
        ],
        "Hold the observed heads and tails fixed and move the proposed probability. Repeating the same observed proportion sharpens the peak without moving it.",
        p === 70,
      );
    },
  },
];
