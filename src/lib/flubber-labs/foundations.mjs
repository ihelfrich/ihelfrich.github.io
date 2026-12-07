import { DISTRIBUTIONS as D } from "../distributions.mjs";
import { normQuantile } from "../special-functions.mjs";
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
  quantile,
  line,
} from "./core.mjs";

export const foundations = [
  {
    id: "degrees-freedom",
    name: "Last-bead leash",
    concept: "Degrees of freedom, centering & sample variance",
    knobs: [
      dial("First deviation", -4, 4, 0.1, -1),
      dial("Second deviation", -4, 4, 0.1, 2),
    ],
    aim: "Move the free beads so the third deviation is −3 and the sample variance is 7.",
    run([a, b]) {
      const c = -(a + b),
        v = [a, b, c],
        ss = sum(v.map((x) => x * x));
      return result(
        chart(
          [-8.5, 8.5],
          [0, 1],
          "Deviation from mean",
          "",
          [
            series("dots", "Free beads", [
              [a, 0.25],
              [b, 0.5],
            ]),
            series("dots", "Constrained bead", [[c, 0.75]], 1),
          ],
          [marker(0, "Center", 2)],
        ),
        [
          ["Last deviation", fmt(c)],
          ["Sum of deviations", fmt(sum(v))],
          ["Sample variance", fmt(ss / 2)],
        ],
        "Three centered observations must sum to zero. Place the first two anywhere and the third is already fixed. The sample variance divides their squared deviations by the two free dimensions.",
        Math.abs(c + 3) < 0.001 && Math.abs(ss / 2 - 7) < 0.001,
      );
    },
  },
  {
    id: "union",
    name: "Overlapping puddles",
    concept: "Unions, intersections & mutual exclusivity",
    knobs: [dial("Overlap (%)", 0, 35, 1, 10)],
    aim: "Separate the events completely, then read how much probability belongs to either one.",
    run([v]) {
      const o = v / 100,
        a = 0.45,
        b = 0.35,
        left = a - o,
        pts = [
          [0, 0, left, 1],
          [left, 0, a, 1],
          [a, 0, a + b - o, 1],
          [a + b - o, 0, 1, 1],
        ];
      return result(
        chart([0, 1], [0, 1], "Probability mass", "", [
          series("tiles", "A only", [pts[0]], 0),
          series("tiles", "Both", [pts[1]], 2),
          series("tiles", "B only", [pts[2]], 1),
          series("tiles", "Neither", [pts[3]], 3),
        ]),
        [
          ["P(A ∪ B)", pct(a + b - o)],
          ["P(A ∩ B)", pct(o)],
          ["P(neither)", pct(1 - a - b + o)],
        ],
        "A always covers 45% and B covers 35%. Their shared material counts once in the union. With no overlap, observing A rules out B entirely.",
        v === 0,
      );
    },
  },
  {
    id: "ci-proportion",
    name: "Poll interval clamp",
    concept: "Wilson score intervals for proportions",
    knobs: [
      dial("Number of yes votes", 0, 40, 1, 4),
      dial("No votes", 0, 60, 1, 16),
    ],
    aim: "Observe zero yes votes and 20 no votes, then inspect how much uncertainty remains.",
    run([yes, no]) {
      const n = yes + no,
        z = normQuantile(0.975),
        p = n ? yes / n : 0,
        k = z * z,
        center = n ? (p + k / (2 * n)) / (1 + k / n) : 0.5,
        r = n
          ? (z * Math.sqrt((p * (1 - p)) / n + k / (4 * n * n))) / (1 + k / n)
          : 0.5,
        lo = Math.max(0, center - r),
        hi = Math.min(1, center + r);
      const plot = chart(
        [0, 1],
        [0, 1],
        "Population yes proportion",
        "",
        [
          series(
            "segments",
            "95% Wilson interval",
            n ? [[lo, 0.5, hi, 0.5]] : [],
            2,
          ),
          series("dots", "Observed share", n ? [[p, 0.5]] : [], 0),
        ],
        n ? [marker(lo, "Lower"), marker(hi, "Upper")] : [],
      );
      return result(
        plot,
        [
          ["Yes / total", yes + " / " + n],
          ["Observed share", n ? pct(p) : "—"],
          [
            "Wilson interval",
            n ? pct(lo) + " to " + pct(hi) : "No observations",
          ],
        ],
        "The Wilson interval inverts a two-sided score test. With no yes votes in a nonempty sample, its upper endpoint remains positive. These are approximate frequentist bounds for independent binary observations.",
        yes === 0 && no === 20,
      );
    },
  },
  {
    id: "welch",
    name: "Unequal-variance bridge",
    concept: "Welch’s two-sample t test & Satterthwaite df",
    knobs: [
      dial("Second sample SD", 0.25, 5, 0.05, 2.5),
      dial("Second sample size", 3, 80, 1, 12),
    ],
    aim: "Set both sample sizes to 20 and both SDs to one. Find the resulting degrees of freedom.",
    run([s, n]) {
      const v1 = 1 / 20,
        v2 = (s * s) / n,
        se = Math.sqrt(v1 + v2),
        df = (v1 + v2) ** 2 / ((v1 * v1) / 19 + (v2 * v2) / (n - 1)),
        t = 0.6 / se,
        p = 2 * D.t.cdf(-Math.abs(t), { df }),
        crit = D.t.quantile(0.975, { df });
      return result(
        chart(
          [-6, 6],
          [0, 0.45],
          "Welch t under the null",
          "Reference density",
          [curve("Approximate t reference", (x) => D.t.pdf(x, { df }), -6, 6)],
          [
            marker(-crit, "Lower 2.5%", 2),
            marker(crit, "Upper 2.5%", 2),
            marker(t, "Observed"),
          ],
        ),
        [
          ["Welch SE", fmt(se, 3)],
          ["Approximate df", fmt(df, 1)],
          ["Two-sided p", fmt(p, 4)],
        ],
        "The means differ by 0.6. The first sample has 20 observations and SD 1. Welch’s standard error adds the two estimated mean variances, allowing each group its own variance.",
        s === 1 && n === 20,
      );
    },
  },
  {
    id: "did",
    name: "Parallel-trends rails",
    concept: "Difference-in-differences & counterfactual trends",
    knobs: [
      dial("Treated group's extra untreated trend", -2, 2, 0.1, 0.5),
      dial("Treatment effect", -2, 3, 0.1, 1),
    ],
    aim: "Restore parallel untreated trends with a true effect of 1.5.",
    run([g, t]) {
      const y0 = 3,
        y1 = 4 + g + t,
        cf = 4 + g;
      return result(
        chart(
          [-0.12, 1.12],
          [-0.2, 9.5],
          "Period (0 before, 1 after)",
          "Group mean",
          [
            series(
              "line",
              "Control",
              [
                [0, 1],
                [1, 2],
              ],
              2,
            ),
            series("line", "Treated, observed", [
              [0, y0],
              [1, y1],
            ]),
            series(
              "line",
              "Treated, if untreated",
              [
                [0, y0],
                [1, cf],
              ],
              1,
            ),
            series("dots", "Observed endpoints", [
              [0, y0],
              [1, y1],
            ]),
          ],
        ),
        [
          ["Difference-in-differences", fmt(t + g)],
          ["True effect", fmt(t)],
          ["Bias", fmt(g)],
        ],
        "The control grows by one. The gold rail shows how the treated group would have grown without treatment. That counterfactual is visible in this simulation. Subtracting removes a baseline level gap and preserves a trend gap.",
        g === 0 && Math.abs(t - 1.5) < 0.001,
      );
    },
  },
  {
    id: "robust",
    name: "Boxplot fences",
    concept: "Tukey fences, outliers & whiskers",
    knobs: [dial("Last bead", 9, 26, 0.25, 11)],
    aim: "Find the first quarter-unit setting where the last bead falls strictly beyond the upper fence.",
    run([v]) {
      const data = [1, 2, 3, 4, 5, 6, 7, 8, v],
        q1 = 3,
        q3 = 7,
        lo = -3,
        hi = 13,
        flag = v > hi,
        w = flag ? 8 : v;
      return result(
        chart(
          [-4, 27],
          [0, 1],
          "Observation",
          "",
          [
            series(
              "segments",
              "Whiskers",
              [
                [1, 0.5, q1, 0.5],
                [q3, 0.5, w, 0.5],
              ],
              2,
            ),
            series("tiles", "Box (middle half)", [[q1, 0.35, q3, 0.65]]),
            series(
              "dots",
              "Beads",
              data.map((x, i) => [x, 0.14 + 0.03 * (i % 2)]),
            ),
          ],
          [marker(5, "Median", 2), marker(hi, "Upper fence")],
        ),
        [
          ["Upper fence", "13"],
          ["Upper whisker", fmt(w)],
          ["Flagged beads", flag ? 1 : 0],
        ],
        "The quartiles are 3 and 7, so the upper fence sits six units beyond 7. The whisker reaches the farthest actual observation inside the fence. A flagged observation is a cue to investigate.",
        v === 13.25,
      );
    },
  },
  {
    id: "monte-carlo",
    name: "Area rain",
    concept: "Monte Carlo integration & simulation uncertainty",
    random: "Rain a new sequence",
    knobs: [dial("Raindrops", 25, 1500, 25, 150)],
    aim: "Get the model standard error of the area estimate below 0.0125.",
    run([n], rng) {
      const pts = seq(n, () => {
          const x = rng.next(),
            y = rng.next();
          return [x, y, +(y <= x * x)];
        }),
        inside = sum(pts.map((p) => p[2])),
        se = Math.sqrt(((1 / 3) * (2 / 3)) / n);
      return result(
        chart([0, 1], [0, 1], "Uniform x", "Uniform y", [
          series(
            "dots",
            "Above",
            pts.filter((p) => !p[2]),
            3,
          ),
          series(
            "dots",
            "Below parabola",
            pts.filter((p) => p[2]),
          ),
          curve("y = x²", (x) => x * x, 0, 1, 1, "line"),
        ]),
        [
          ["Estimated area", fmt(inside / n, 3)],
          ["Exact area", "1/3"],
          ["Model SE", fmt(se, 4)],
        ],
        "Each uniform drop is a Bernoulli trial for landing below the curve. The fraction below estimates the integral of x² on the unit interval. Four times as many drops halves the standard error.",
        se < 0.0125,
      );
    },
  },
];
