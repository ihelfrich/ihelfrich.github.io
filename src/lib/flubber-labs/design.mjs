import {
  dial,
  seq,
  mean,
  sd,
  sum,
  fmt,
  pct,
  series,
  chart,
  result,
  scatter,
  line,
  extent,
  ols,
  shuffle,
} from "./core.mjs";

export const design = [
  {
    id: "simpson",
    name: "Simpson’s mixing bowls",
    concept: "Aggregation, standardization & Simpson’s paradox",
    knobs: [
      dial("Easy cases in A (%)", 5, 95, 1, 50),
      dial("Easy cases in B (%)", 5, 95, 1, 50),
    ],
    aim: "Make A lose overall even though A wins within both difficulty groups.",
    run([a, b]) {
      const A = 0.45 + (0.45 * a) / 100,
        B = 0.35 + (0.45 * b) / 100,
        ptsA = [
          [1, 0.9],
          [2, 0.45],
          [3, A],
        ],
        ptsB = [
          [1, 0.8],
          [2, 0.35],
          [3, B],
        ];
      return result(
        chart([0.4, 3.6], [0, 1], "Case mix", "Success rate", [
          series(
            "bars",
            "Method A",
            ptsA.map(([x, y]) => [x - 0.18, y]),
            0,
            { width: 0.32 },
          ),
          series(
            "bars",
            "Method B",
            ptsB.map(([x, y]) => [x + 0.18, y]),
            1,
            { width: 0.32 },
          ),
        ]),
        [
          ["Easy, A vs B", "90% / 80%"],
          ["Hard, A vs B", "45% / 35%"],
          ["Overall, A vs B", pct(A) + " / " + pct(B)],
        ],
        "The three pairs are easy cases, hard cases, and all cases. Changing the mix changes the overall rates. Within each difficulty level A keeps its ten-point advantage.",
        A < B,
      );
    },
  },
  {
    id: "confounding",
    name: "Hidden-current tank",
    concept: "Common causes & omitted-variable bias",
    random: "Stir a new population",
    knobs: [
      dial("Common-cause strength", 0, 2, 0.05, 0.2),
      dial("Direct effect", -1, 1, 0.05, 0),
    ],
    aim: "Create a positive raw slope above 0.6 with the direct effect set to zero.",
    run([k, b], rng) {
      const data = seq(100, () => {
          const z = rng.normal(),
            u = rng.normal(),
            e = rng.normal(),
            x = k * z + u;
          return [x, b * x + 1.5 * z + e, z];
        }),
        pts = data.map(([x, y, z]) => [x, y, z >= 0 ? 1 : 0]),
        r = ols(pts),
        model = b + (1.5 * k) / (1 + k * k);
      const plot = scatter(pts, [
        line(
          "Raw sample fit",
          ...extent(pts.map((p) => p[0])),
          (v) => r.intercept + r.slope * v,
          2,
        ),
      ]);
      for (const series of plot.series)
        if (series.type === "dots")
          series.label =
            series.color === 1 ? "High common cause" : "Low common cause";
      return result(
        plot,
        [
          ["Direct effect", fmt(b)],
          ["Population raw slope", fmt(model)],
          ["Sample raw slope", fmt(r.slope)],
        ],
        "The hidden current pushes both x and y. Color marks the sign of that common cause. Turning up the current can tilt the cloud even when changing x itself has no effect.",
        b === 0 && model > 0.6,
      );
    },
  },
  {
    id: "randomize",
    name: "Random assignment drum",
    concept: "Potential outcomes & randomization variability",
    random: "Shuffle treatment assignments",
    knobs: [
      dial("Treated out of 40", 2, 38, 1, 8),
      dial("Effect per bead", -2, 3, 0.1, 1),
    ],
    aim: "Balance the groups and set the common causal effect to two units.",
    run([n, t], rng) {
      const base = seq(40, (i) => 4 * Math.sin(i * 2.4) + 0.08 * i),
        order = shuffle(
          seq(40, (i) => i),
          rng,
        ),
        treated = new Set(order.slice(0, n)),
        g = [[], []],
        pts = base.map((v, i) => {
          const group = +treated.has(i),
            y = v + t * group;
          g[group].push(y);
          return [group + ((i % 7) - 3) * 0.035, y, group];
        }),
        diff = mean(g[1]) - mean(g[0]);
      const plot = scatter(
        pts,
        [
          series(
            "segments",
            "Group means",
            [
              [-0.19, mean(g[0]), 0.19, mean(g[0])],
              [0.81, mean(g[1]), 1.19, mean(g[1])],
            ],
            2,
          ),
        ],
        "Assigned group",
        "Observed outcome",
      );
      plot.series.find((s) => s.type === "dots" && s.color === 0).label =
        "Control";
      plot.series.find((s) => s.type === "dots" && s.color === 1).label =
        "Treatment";
      plot.x = [-0.4, 1.4];
      return result(
        plot,
        [
          ["True effect", fmt(t)],
          ["Difference in means", fmt(diff)],
          ["Randomization SE", fmt(sd(base) * Math.sqrt(1 / n + 1 / (40 - n)))],
        ],
        "Each bead gains the same amount if treated. Shuffling changes which potential outcome we get to see. With this fixed population and a constant effect, equal groups minimize the randomization variance.",
        n === 20 && t === 2,
      );
    },
  },
  {
    id: "paired",
    name: "Twin-bead tether",
    concept: "Pairing, covariance & standard errors",
    random: "Draw 24 new pairs",
    knobs: [dial("Within-pair correlation", -0.9, 0.95, 0.05, 0.3)],
    aim: "Reduce the paired standard error to half the independent-groups benchmark.",
    run([r], rng) {
      const pts = seq(24, () => {
          const a = rng.normal();
          return [a, 0.5 + r * a + Math.sqrt(1 - r * r) * rng.normal()];
        }),
        se = Math.sqrt((2 * (1 - r)) / 24);
      const all = pts.flat();
      return result(
        chart(
          [-0.25, 1.25],
          extent(all),
          "First and second measurement",
          "Outcome",
          [
            series(
              "segments",
              "Paired observations",
              pts.map(([a, b]) => [0, a, 1, b]),
              2,
            ),
            series(
              "dots",
              "First",
              pts.map(([a]) => [0, a]),
            ),
            series(
              "dots",
              "Second",
              pts.map(([, b]) => [1, b]),
              1,
            ),
          ],
        ),
        [
          ["Paired model SE", fmt(se, 3)],
          ["Independent benchmark", fmt(Math.sqrt(2 / 24), 3)],
          ["Mean difference", fmt(mean(pts.map(([a, b]) => b - a)))],
        ],
        "Each tether belongs to one subject. Positive within-pair covariance cancels when one measurement is subtracted from the other. Negative covariance makes pairing noisier here.",
        Math.abs(r - 0.75) < 0.001,
      );
    },
  },
  {
    id: "anova",
    name: "Between-bowl spring",
    concept: "ANOVA, within-group spread & F ratio",
    random: "Draw three new groups",
    knobs: [
      dial("Group separation", 0, 4, 0.05, 0.75),
      dial("Within-group SD", 0.3, 2, 0.05, 1),
    ],
    aim: "Separate the three bowls until the observed F statistic exceeds 12.",
    run([d, s], rng) {
      const groups = seq(3, (j) => seq(12, () => j * d + s * rng.normal())),
        av = groups.map(mean),
        grand = mean(av),
        msb = (12 * sum(av.map((v) => (v - grand) ** 2))) / 2,
        msw =
          sum(groups.flatMap((g, i) => g.map((v) => (v - av[i]) ** 2))) / 33;
      const plot = chart(
        [0.5, 3.5],
        extent(groups.flat()),
        "Group",
        "Outcome",
        groups.flatMap((g, j) => [
          series(
            "dots",
            "Group " + (j + 1),
            g.map((v, i) => [j + 1 + (i - 5.5) * 0.024, v]),
            j,
          ),
          series("segments", "", [[j + 0.75, av[j], j + 1.25, av[j]]], j),
        ]),
      );
      return result(
        plot,
        [
          ["Between MS", fmt(msb)],
          ["Within MS", fmt(msw)],
          ["F(2, 33)", fmt(msb / msw)],
        ],
        "Each bowl has twelve observations. Sliding their centers apart increases the between-group mean square. The denominator measures scatter around each group's own mean.",
        msb / msw > 12,
      );
    },
  },
];
