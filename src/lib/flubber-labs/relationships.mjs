import { normCdf, normQuantile } from "../special-functions.mjs";
import {
  dial,
  seq,
  mean,
  sd,
  sum,
  fmt,
  pct,
  series,
  curve,
  marker,
  chart,
  result,
  extent,
  ols,
  scatter,
  line,
} from "./core.mjs";

export const relationships = [
  {
    id: "correlation",
    name: "Correlation putty",
    concept: "Correlation, covariance & direction",
    random: "Scatter new beads",
    knobs: [dial("Correlation", -1, 1, 0.05, 0.45)],
    aim: "Squeeze the cloud into a perfect descending line.",
    run([r], rng) {
      const n = 55,
        raw = seq(n, () => rng.normal()),
        noise = seq(n, () => rng.normal()),
        m = mean(raw),
        s = sd(raw),
        x = raw.map((v) => (v - m) / s);
      const fit = ols(x.map((v, i) => [v, noise[i]])),
        u = noise.map((v, i) => v - fit.intercept - fit.slope * x[i]),
        su = sd(u),
        pts = x.map((v, i) => [v, r * v + (Math.sqrt(1 - r * r) * u[i]) / su]);
      return result(
        scatter(pts),
        [
          ["Pearson r", fmt(ols(pts).r)],
          ["Sample covariance", fmt(r)],
          ["R²", fmt(r * r)],
        ],
        "Both coordinates have unit sample variance. Pulling the bead cloud changes their covariance. At either extreme all the beads sit on one line.",
        r === -1,
      );
    },
  },
  {
    id: "least-squares",
    name: "Residual strings",
    concept: "OLS, residuals & sum of squared errors",
    random: "Draw a new cloud",
    knobs: [dial("Line slope", -1.5, 3, 0.025, 0)],
    aim: "Get the sum of squared errors within 1% of its least-squares minimum.",
    run([b], rng) {
      const pts = seq(26, (i) => {
          const x = (i - 12.5) / 6;
          return [x, 1 + 0.9 * x + 0.7 * rng.normal()];
        }),
        fit = ols(pts),
        pred = (x) => fit.ybar + b * (x - fit.xbar),
        sse = sum(pts.map(([x, y]) => (y - pred(x)) ** 2)),
        best = sum(
          pts.map(([x, y]) => (y - fit.intercept - fit.slope * x) ** 2),
        );
      const plot = scatter(pts, [
        series(
          "segments",
          "Residual strings",
          pts.map(([x, y]) => [x, y, x, pred(x)]),
          2,
        ),
        line("Your line", -2.1, 2.1, pred, 1),
      ]);
      plot.y = extent([...pts.map((p) => p[1]), pred(-2.1), pred(2.1)]);
      return result(
        plot,
        [
          ["Your SSE", fmt(sse)],
          ["Minimum SSE", fmt(best)],
          ["Line slope", fmt(b, 3)],
        ],
        "Each string connects an observed outcome to its fitted value at the same x. The line pivots around the sample means. Long strings cost disproportionately when lengths are squared.",
        sse <= best * 1.01,
      );
    },
  },
  {
    id: "leverage",
    name: "Leverage tether",
    concept: "Leverage, influence & regression sensitivity",
    knobs: [
      dial("Violet point x", 0, 10, 0.1, 1),
      dial("Violet point y", -5, 8, 0.1, 3),
    ],
    aim: "Use one bead to reverse the original positive slope.",
    run([x, y]) {
      const base = [
          [-2, -1.8],
          [-1.5, -0.9],
          [-1, -1.25],
          [-0.5, 0.2],
          [0, -0.1],
          [0.5, 0.9],
          [1, 0.55],
          [1.5, 1.6],
          [2, 1.9],
        ],
        pts = [...base, [x, y, 1]],
        orig = ols(base),
        f = ols(pts),
        h = 1 / pts.length + (x - f.xbar) ** 2 / f.xx;
      const lo = -2.2,
        hi = Math.max(2.5, x + 0.3);
      const plot = scatter(pts, [
        line("Before", lo, hi, (v) => orig.intercept + orig.slope * v, 2),
        line("With bead", lo, hi, (v) => f.intercept + f.slope * v, 1),
      ]);
      plot.x = [lo, hi];
      plot.y = extent([...pts.map((p) => p[1]), f.intercept + f.slope * hi]);
      plot.series.at(-2).label = "Original beads";
      plot.series.at(-1).label = "Movable bead";
      return result(
        plot,
        [
          ["Original slope", fmt(orig.slope)],
          ["New slope", fmt(f.slope)],
          ["Point leverage", fmt(h)],
        ],
        "Pull the bead sideways to give it leverage. Moving it away from the original line then lets it rotate the fit.",
        f.slope < 0,
      );
    },
  },
  {
    id: "noise",
    name: "Noise funnel",
    concept: "Heteroskedasticity & conditional variance",
    random: "Draw new errors",
    knobs: [dial("Fan growth", 0, 2, 0.05, 0.2)],
    aim: "Give the right edge four times the error variance at the left edge.",
    run([k], rng) {
      const s = (x) => 0.5 + k * x,
        pts = seq(100, (i) => {
          const x = i / 99;
          return [x, 1 + x + s(x) * rng.normal()];
        });
      return result(
        scatter(pts, [
          line("Conditional mean", 0, 1, (x) => 1 + x, 1),
          line("Mean + 1 SD", 0, 1, (x) => 1 + x + s(x), 2),
          line("Mean − 1 SD", 0, 1, (x) => 1 + x - s(x), 2),
        ]),
        [
          ["Left variance", "0.25"],
          ["Right variance", fmt(s(1) ** 2)],
          ["Variance ratio", fmt((s(1) / s(0)) ** 2)],
        ],
        "The center line keeps its slope. Widening the funnel changes how tightly outcomes cluster around the mean as x rises.",
        Math.abs(k - 0.5) < 0.001,
      );
    },
  },
  {
    id: "prediction",
    name: "Twin prediction sleeves",
    concept: "Mean-response confidence vs individual prediction intervals",
    knobs: [
      dial("Prediction location", -4, 4, 0.1, 1),
      dial("Training points", 5, 80, 1, 12),
    ],
    aim: "Get a mean-response half-width below 0.3 while the individual half-width stays above 1.9.",
    run([x, n]) {
      const xx = sum(seq(n, (i) => (-2 + (4 * i) / (n - 1)) ** 2)),
        q = normQuantile(0.975),
        m = (v) => 0.6 * v,
        h = (v) => 1 / n + (v * v) / xx,
        r1 = (v) => q * Math.sqrt(h(v)),
        r2 = (v) => q * Math.sqrt(1 + h(v));
      const plot = chart(
        [-4, 4],
        [-8, 8],
        "Predictor",
        "Response",
        [
          series(
            "band",
            "New individual",
            seq(81, (i) => {
              const t = -4 + i / 10;
              return [t, m(t) - r2(t), m(t) + r2(t)];
            }),
            1,
          ),
          series(
            "band",
            "Mean response",
            seq(81, (i) => {
              const t = -4 + i / 10;
              return [t, m(t) - r1(t), m(t) + r1(t)];
            }),
            0,
          ),
          line("Fitted mean", -4, 4, m, 2),
        ],
        [marker(x, "Predict here")],
      );
      return result(
        plot,
        [
          ["Mean half-width", fmt(r1(x))],
          ["Individual half-width", fmt(r2(x))],
        ],
        "Both sleeves use 95% normal intervals with known error SD 1 and training x values spread from −2 to 2. A new individual brings fresh noise even when the mean is estimated precisely.",
        r1(x) < 0.3 && r2(x) > 1.9,
      );
    },
  },
  {
    id: "auc",
    name: "Classifier crossing",
    concept: "ROC, sensitivity, specificity & AUC",
    knobs: [
      dial("Decision threshold", -3, 5, 0.05, 1),
      dial("Class separation", 0, 4, 0.1, 1.5),
    ],
    aim: "Make both sensitivity and specificity at least 90%.",
    run([t, d]) {
      const fpr = 1 - normCdf(t),
        sens = 1 - normCdf(t - d),
        roc = seq(161, (i) => {
          const v = 8 - i / 10;
          return [1 - normCdf(v), 1 - normCdf(v - d)];
        });
      return result(
        chart([0, 1], [0, 1], "False positive rate", "True positive rate", [
          series("line", "ROC", roc),
          line("Chance", 0, 1, (x) => x, 2),
          series("dots", "Decision threshold", [[fpr, sens]], 1),
        ]),
        [
          ["Sensitivity", pct(sens)],
          ["Specificity", pct(1 - fpr)],
          ["AUC", fmt(normCdf(d / Math.SQRT2), 3)],
        ],
        "Two normal score distributions have equal SD. Changing the threshold moves one operating point. Separating the classes bends the whole curve toward the upper-left corner.",
        sens >= 0.9 && 1 - fpr >= 0.9,
      );
    },
  },
];
