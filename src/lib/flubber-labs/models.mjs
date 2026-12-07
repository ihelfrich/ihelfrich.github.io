import { DISTRIBUTIONS as D } from "../distributions.mjs";

import {
  dial,
  seq,
  mean,
  sum,
  quantile,
  fmt,
  pct,
  series,
  curve,
  marker,
  chart,
  result,
  line,
} from "./core.mjs";
export const models = [
  {
    id: "entropy",
    name: "Surprise meter",
    concept: "Shannon entropy & information",
    knobs: [dial("Heads probability (%)", 0, 100, 1, 20)],
    aim: "Give one flip exactly one bit of uncertainty.",
    run([v]) {
      const p = v / 100,
        f = (t) =>
          t === 0 || t === 1
            ? 0
            : -t * Math.log2(t) - (1 - t) * Math.log2(1 - t);
      return result(
        chart(
          [0, 1],
          [0, 1.1],
          "Heads probability",
          "Expected surprise (bits)",
          [curve("Entropy", f, 0, 1)],
          [marker(p, "Coin")],
        ),
        [
          ["Entropy", fmt(f(p), 3) + " bits"],
          ["Heads probability", pct(p)],
        ],
        "A rare outcome is individually surprising. Entropy averages that surprise over both possible outcomes. A coin that always lands on one side has zero entropy.",
        v === 50,
      );
    },
  },
  {
    id: "markov",
    name: "Two-state tide",
    concept: "Markov transitions, mixing & equilibrium",
    knobs: [
      dial("A moves to B (%)", 5, 95, 5, 20),
      dial("B moves to A (%)", 5, 95, 5, 30),
    ],
    aim: "Start everyone in A, then make the equilibrium share in B exactly 75%.",
    run([a, b]) {
      const p = a / 100,
        q = b / 100,
        pi = p / (p + q);
      let mass = 0;
      const pts = seq(21, (i) => {
        const out = [i, mass];
        mass = (1 - mass) * p + mass * (1 - q);
        return out;
      });
      return result(
        chart([0, 20], [0, 1], "Transition number", "Fraction in state B", [
          series("line", "Population share", pts),
          series("dots", "After each transition", pts, 0),
          line("Equilibrium", 0, 20, () => pi, 1),
        ]),
        [
          ["Equilibrium in B", pct(pi)],
          ["B after one step", pct(p)],
          ["Persistence factor", fmt(1 - p - q)],
        ],
        "The mass entering B from A eventually matches the mass returning from B to A. When the two transition probabilities add to more than one, the path oscillates around equilibrium.",
        Math.abs(pi - 0.75) < 1e-8,
      );
    },
  },
  {
    id: "pca",
    name: "Principal-axis spindle",
    concept: "Principal components & projected variance",
    knobs: [dial("Projection angle (degrees)", -90, 90, 1, 0)],
    aim: "Rotate the spindle until the projection captures 80% of total variance.",
    run([angle]) {
      const a = (angle * Math.PI) / 180,
        b = Math.PI / 6;
      const cloud = seq(64, (i) => {
        const t = (2 * Math.PI * i) / 64,
          x = 2 * Math.sqrt(2) * Math.cos(t),
          y = Math.sqrt(2) * Math.sin(t);
        return [
          x * Math.cos(b) - y * Math.sin(b),
          x * Math.sin(b) + y * Math.cos(b),
        ];
      });
      const ux = Math.cos(a),
        uy = Math.sin(a),
        project = ([x, y]) => {
          const v = x * ux + y * uy;
          return [v * ux, v * uy];
        },
        variance = 4 * Math.cos(a - b) ** 2 + Math.sin(a - b) ** 2;
      const proj = cloud.map(project);
      return result(
        {
          ...chart(
            [-3.3, 3.3],
            [-3.3, 3.3],
            "Horizontal coordinate",
            "Vertical coordinate",
            [
              series(
                "segments",
                "Projections",
                cloud
                  .filter((_, i) => i % 4 === 0)
                  .map((pt) => [...pt, ...project(pt)]),
                3,
              ),
              series("dots", "Beads", cloud),
              series(
                "segments",
                "Spindle",
                [[-3 * ux, -3 * uy, 3 * ux, 3 * uy]],
                1,
              ),
              series("dots", "Shadows on spindle", proj, 2),
            ],
          ),
          equalAspect: true,
        },
        [
          ["Projected variance", fmt(variance)],
          ["Share of total", pct(variance / 5)],
        ],
        "The beads carry four units of variance along the long axis and one along the short axis. Turn the spindle to maximize the variance of their shadows. Variances use equal population weights.",
        angle === 30,
      );
    },
  },
  {
    id: "ridge",
    name: "Ridge recoil",
    concept: "L2 regularization & penalized least squares",
    knobs: [dial("Penalty λ", 0, 20, 0.25, 2)],
    aim: "Shrink the least-squares coefficient exactly halfway toward zero.",
    run([lambda]) {
      const beta = 12 / (6 + lambda),
        loss = (b) => 2 + 6 * (b - 2) ** 2,
        pen = (b) => lambda * b * b,
        total = (b) => loss(b) + pen(b);
      return result(
        chart(
          [-0.2, 3],
          [0, Math.max(total(3), total(-0.2)) * 1.07],
          "Slope coefficient",
          "Objective",
          [
            curve("Penalized loss", total, -0.2, 3),
            curve("Residual sum of squares", loss, -0.2, 3, 2, "line"),
            curve("Penalty", pen, -0.2, 3, 1, "line"),
          ],
          [marker(beta, "Minimum")],
        ),
        [
          ["Penalized slope", fmt(beta)],
          ["OLS slope", "2.00"],
          ["Residual loss", fmt(loss(beta))],
        ],
        "The unpenalized loss is 2 + 6(b − 2)². Adding λb² pulls its minimum toward zero. The steeper the penalty, the farther the fitted slope recoils.",
        lambda === 6,
      );
    },
  },
  {
    id: "odds",
    name: "Odds gear",
    concept: "Logistic models, odds ratios & risk differences",
    knobs: [
      dial("Baseline risk (%)", 1, 90, 1, 10),
      dial("Odds ratio", 0.25, 5, 0.25, 2),
    ],
    aim: "Double the odds starting at 50% risk and inspect the new risk.",
    run([base, or]) {
      const p = base / 100,
        g = (x) => (or * x) / (1 - x + or * x),
        q = g(p);
      return result(
        chart([0, 1], [0, 1], "Baseline risk", "Risk after exposure", [
          curve("Adjusted risk", g, 0, 1),
          line("Equal risks", 0, 1, (x) => x, 2),
          series("dots", "Selected baseline", [[p, q]], 1),
        ]),
        [
          ["Exposed risk", pct(q)],
          ["Risk ratio", fmt(q / p)],
          ["Risk difference", fmt(100 * (q - p), 1) + " pp"],
        ],
        "Multiply the baseline odds p/(1−p) by the odds ratio, then convert back to a probability. The same odds ratio produces different risk differences at different baselines.",
        base === 50 && or === 2,
      );
    },
  },
  {
    id: "contingency",
    name: "Four-cell press",
    concept: "Contingency tables, expected counts & Pearson chi-square",
    knobs: [dial("Upper-left count", 5, 45, 1, 30)],
    aim: "Match independence exactly while preserving both margins.",
    run([a]) {
      const cells = [a, 50 - a, 50 - a, a],
        stat = sum(cells.map((n) => (n - 25) ** 2 / 25)),
        p = 1 - D.chisq.cdf(stat, { k: 1 });
      const obs = cells.map((n, i) => [i + 1 - 0.16, n]),
        exp = cells.map((_, i) => [i + 1 + 0.16, 25]);
      return result(
        chart([0.5, 4.5], [0, 51], "Cell (row order)", "Count", [
          series("bars", "Observed", obs, 0, { width: 0.29 }),
          series("bars", "Expected", exp, 1, { width: 0.29 }),
        ]),
        [
          ["Pearson χ²", fmt(stat)],
          ["Degrees of freedom", "1"],
          ["Approx. p-value", p < 0.0001 ? "< 0.0001" : fmt(p, 4)],
        ],
        "Each row and column totals 50 out of 100. Independence predicts 25 in every cell. Sum squared deviations divided by expected counts and compare with the large-sample chi-square reference.",
        a === 25,
      );
    },
  },
  {
    id: "poststratify",
    name: "Survey counterweights",
    concept: "Stratified sampling, survey weights & poststratification",
    knobs: [
      dial("Group A in sample (%)", 5, 95, 1, 55),
      dial("Group A in population (%)", 5, 95, 1, 25),
    ],
    aim: "Build a sample with a raw bias of +25 percentage points and recover the population rate by weighting.",
    run([a, w]) {
      const raw = 0.25 + (0.5 * a) / 100,
        truth = 0.25 + (0.5 * w) / 100,
        wa = w / a,
        wb = (100 - w) / (100 - a);
      return result(
        chart(
          [0.5, 3.5],
          [0, 1],
          "Estimate (raw, weighted, population)",
          "Support fraction",
          [
            series("bars", "Raw", [[1, raw]], 1, { width: 0.7 }),
            series("bars", "Weighted", [[2, truth]], 0, { width: 0.7 }),
            series("bars", "Population", [[3, truth]], 2, { width: 0.7 }),
          ],
        ),
        [
          ["Raw support", pct(raw)],
          ["Weighted support", pct(truth)],
          ["Weights A / B", fmt(wa) + " / " + fmt(wb)],
        ],
        "Within each group the sample exactly reproduces its support rate, 75% in A and 25% in B. Weighting by population share divided by sample share removes the composition error here.",
        a - w === 50,
      );
    },
  },
  {
    id: "trim",
    name: "Trimmed-mean shears",
    concept: "Robust estimation, trimming & contamination",
    knobs: [
      dial("Extreme observation", 9, 80, 1, 35),
      dial("Beads trimmed per end", 0, 4, 1, 0),
    ],
    aim: "Put the extreme observation at 60 and trim one bead from each end.",
    run([x, k]) {
      const data = [0, 1, 2, 3, 4, 5, 6, 7, 8, x],
        kept = data.slice(k, 10 - k),
        m = mean(kept),
        points = data.map((v, i) => [
          v,
          0.4 + 0.2 * (i % 3),
          i < k || i >= 10 - k ? 1 : 0,
        ]);
      return result(
        chart(
          [-2, 82],
          [0, 1.3],
          "Observation",
          "",
          [
            series(
              "dots",
              "Kept",
              points.filter((p) => !p[2]),
            ),
            series(
              "dots",
              "Trimmed",
              points.filter((p) => p[2]),
              1,
            ),
          ],
          [marker(m, "Trimmed mean", 2)],
        ),
        [
          ["Ordinary mean", fmt(mean(data))],
          ["Trimmed mean", fmt(m)],
          ["Median", fmt(quantile(data, 0.5))],
        ],
        "Trim the same count from both ends before averaging. Once the extreme bead is trimmed, stretching its value farther moves the ordinary mean without changing the trimmed mean.",
        x === 60 && k === 1,
      );
    },
  },
];
