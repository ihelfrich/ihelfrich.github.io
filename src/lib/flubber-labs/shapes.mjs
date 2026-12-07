import { normCdf, normPdf, normQuantile } from "../special-functions.mjs";
import {
  dial,
  seq,
  mean,
  quantile,
  fmt,
  pct,
  series,
  curve,
  marker,
  chart,
  result,
  hist,
  histogramPlot,
} from "./core.mjs";

export const shapes = [
  {
    id: "standardize",
    name: "The z-score stretch",
    concept: "Standardization & percentiles",
    knobs: [
      dial("Raw score", 20, 80, 1, 55),
      dial("Population SD", 3, 15, 1, 10),
    ],
    aim: "Put the score exactly two standard deviations above 50.",
    run([x, s]) {
      const z = (x - 50) / s;
      return result(
        chart(
          [10, 90],
          [0, (normPdf(0) / s) * 1.12],
          "Raw score",
          "Density",
          [
            curve(
              "Normal population",
              (v) => normPdf((v - 50) / s) / s,
              10,
              90,
            ),
          ],
          [marker(50, "Mean", 2), marker(x, "Score")],
        ),
        [
          ["z-score", fmt(z)],
          ["Percentile", pct(normCdf(z))],
        ],
        "The gold gate stays on your raw score. Squeezing the bell changes how many standard deviations separate it from 50.",
        Math.abs(z - 2) < 0.02,
      );
    },
  },
  {
    id: "quartiles",
    name: "Quartile comb",
    concept: "Quartiles, IQR & resistant summaries",
    knobs: [dial("Largest bead", 8, 80, 1, 12)],
    aim: "Double the range from 10 to 20 while keeping the IQR at 4.",
    run([max]) {
      const vals = [2, 3, 4, 5, 6, 7, 8, 8, max],
        q1 = quantile(vals, 0.25),
        q3 = quantile(vals, 0.75);
      return result(
        chart(
          [0, 82],
          [0, 2],
          "Bead value",
          "",
          [
            series("segments", "Middle half", [[q1, 1, q3, 1]], 2),
            series(
              "dots",
              "Nine beads",
              vals.map((v, i) => [v, 0.38 + 0.22 * (i % 3)]),
            ),
          ],
          [marker(q1, "Q1", 2), marker(q3, "Q3", 2)],
        ),
        [
          ["IQR", fmt(q3 - q1, 0)],
          ["Range", fmt(max - 2, 0)],
          ["Median", "6"],
        ],
        "Nine ordered beads place the quartiles at the third and seventh observations. The extreme bead can travel a long way without moving either quartile.",
        max === 22,
      );
    },
  },
  {
    id: "binning",
    name: "Histogram bellows",
    concept: "Bin width & frequency",
    random: "Draw 80 new beads",
    knobs: [dial("Number of bins", 3, 40, 1, 8)],
    aim: "Make exactly one unit of the measurement scale fit inside each bin.",
    run([k], rng) {
      const v = seq(80, () => rng.next() * 6 + (rng.next() < 0.5 ? 0 : 4)),
        h = hist(v, 0, 10, k);
      return result(
        histogramPlot(h, "Measurement"),
        [
          ["Bin width", fmt(10 / k)],
          ["Observations", "80"],
          ["Tallest bin", Math.max(...h.points.map((p) => p[1]))],
        ],
        "Keep your eye on the tallest mound. Changing the bins redistributes the same 80 observations among columns.",
        k === 10,
      );
    },
  },
  {
    id: "ecdf",
    name: "Staircase gate",
    concept: "Empirical CDF & ties",
    knobs: [dial("Gate", 0, 10, 0.25, 4)],
    aim: "Catch exactly three quarters of the eight drops.",
    run([x]) {
      const data = [1, 2, 2, 3, 5, 6, 8, 9],
        caught = data.filter((v) => v <= x).length;
      let pts = [[0, 0]];
      for (let i = 0; i < data.length; i++)
        pts.push([data[i], i / 8], [data[i], (i + 1) / 8]);
      pts.push([10, 1]);
      return result(
        chart(
          [0, 10],
          [0, 1.08],
          "Gate value",
          "Fraction ≤ gate",
          [
            series("line", "Empirical CDF", pts, 0),
            series(
              "dots",
              "Included endpoints",
              Array.from(new Set(data), (v) => [
                v,
                data.filter((q) => q <= v).length / 8,
              ]),
              2,
            ),
          ],
          [marker(x, "Gate")],
        ),
        [
          ["Caught", caught + " / 8"],
          ["F(x)", pct(caught / 8, 1)],
        ],
        "Each bead adds one eighth at its value. The two beads at 2 lift the staircase together.",
        caught === 6,
      );
    },
  },
  {
    id: "mixture",
    name: "Two-bowl mixture",
    concept: "Mixture weights & total expectation",
    knobs: [dial("Share in right bowl (%)", 0, 100, 1, 30)],
    aim: "Balance the mixture at a mean of +1.",
    run([percent]) {
      const w = percent / 100,
        fn = (x) => (1 - w) * normPdf(x + 2) + w * normPdf(x - 2),
        m = 4 * w - 2;
      return result(
        chart(
          [-6, 6],
          [0, 0.45],
          "Outcome",
          "Density",
          [
            curve("Mixture", fn, -6, 6),
            curve(
              "Right contribution",
              (x) => w * normPdf(x - 2),
              -6,
              6,
              2,
              "line",
            ),
          ],
          [marker(m, "Mean")],
        ),
        [
          ["Mean", fmt(m)],
          ["Variance", fmt(1 + 16 * w * (1 - w))],
        ],
        "Even though each bowl has variance 1, mixing beads from bowls with different centers introduces a second source of spread. See how much the variance rises when both bowls contribute equally.",
        Math.abs(m - 1) < 0.001,
      );
    },
  },
  {
    id: "quantile",
    name: "Middle-mass mold",
    concept: "Central intervals & inverse CDF",
    knobs: [dial("Middle mass (%)", 20, 99, 1, 68)],
    aim: "Trap 95% of the standard normal between the two gates.",
    run([p]) {
      const z = normQuantile(0.5 + p / 200);
      return result(
        chart(
          [-4, 4],
          [0, 0.45],
          "Standard deviations",
          "Density",
          [curve("Normal density", normPdf, -4, 4)],
          [marker(-z, "Lower"), marker(z, "Upper")],
        ),
        [
          ["Gate distance", "±" + fmt(z)],
          ["Each tail", pct((100 - p) / 200)],
        ],
        "As you widen the middle region, the gates move outward together and split the remaining probability equally between the two tails.",
        p === 95,
      );
    },
  },
];
