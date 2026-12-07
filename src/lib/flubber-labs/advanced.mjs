import { normPdf, normQuantile, lgamma } from "../special-functions.mjs";
import {
  dial,
  seq,
  sum,
  mean,
  sd,
  fmt,
  pct,
  series,
  curve,
  marker,
  chart,
  result,
  line,
  scatter,
  ols,
  extent,
} from "./core.mjs";

function dot(a, b) {
  return sum(a.map((value, i) => value * b[i]));
}
// Discrete orthogonal polynomials avoid the ill-conditioned normal equations of monomial fits.
function fitPolynomial(x, y, degree) {
  const bases = [],
    unitVectors = [],
    coefs = [];
  for (let j = 0; j <= degree; j++) {
    const powers = seq(j + 1, (k) => +(k === j)),
      vals = x.map((t) => t ** j);
    for (let k = 0; k < j; k++) {
      const proj = dot(vals, unitVectors[k]);
      unitVectors[k].forEach((v, i) => {
        vals[i] -= proj * v;
      });
      bases[k].forEach((v, i) => {
        powers[i] -= proj * v;
      });
    }
    const size = Math.sqrt(dot(vals, vals));
    unitVectors.push(vals.map((v) => v / size));
    bases.push(powers.map((v) => v / size));
    coefs.push(dot(y, unitVectors[j]));
  }
  return (x) =>
    sum(
      bases.map(
        (b, i) => coefs[i] * b.reduceRight((running, c) => running * x + c, 0),
      ),
    );
}
export const advanced = [
  {
    id: "bandwidth",
    name: "Density smoothing comb",
    concept: "Kernel density estimation & bandwidth",
    random: "Draw new observations",
    knobs: [dial("Kernel bandwidth", 0.1, 3, 0.05, 0.45)],
    aim: "Smooth the separate clumps into a single peak.",
    run([h], rng) {
      const beads = seq(24, (i) => (i % 2 ? 1.7 : -1.7) + 0.55 * rng.normal()),
        k = (v, x) => normPdf((x - v) / h) / h,
        density = (x) => mean(beads.map((v) => k(v, x)));
      const smooth = curve("Kernel estimate", density, -6, 6),
        peak = Math.max(...smooth.points.map((p) => p[1]));
      const peaks = smooth.points.filter(
        (p, i, a) =>
          i > 0 &&
          i < a.length - 1 &&
          p[1] > a[i - 1][1] &&
          p[1] >= a[i + 1][1],
      ).length;
      const plot = chart(
        [-6, 6],
        [0, peak * 1.14],
        "Measurement",
        "Estimated density",
        [
          smooth,
          curve(
            "One bead’s contribution",
            (x) => k(beads[0], x) / 24,
            -6,
            6,
            1,
            "line",
          ),
          series(
            "dots",
            "Observed beads",
            beads.map((v) => [v, 0.008]),
            2,
          ),
        ],
      );
      return result(
        plot,
        [
          ["Bandwidth", fmt(h)],
          ["Peak density", fmt(peak, 3)],
          ["Visible peaks", peaks],
        ],
        "Center a normal kernel on each observed bead, give each one twenty-fourth of the total mass, and add their heights. Narrow kernels show local detail. Wide kernels can merge nearby modes.",
        peaks === 1,
      );
    },
  },
  {
    id: "ranks",
    name: "Rank-preserving bend",
    concept: "Spearman rank vs Pearson linear correlation",
    knobs: [dial("Power", 1, 8, 0.25, 1.5)],
    aim: "Keep the rank correlation perfect while pushing the linear correlation below 0.8.",
    run([power]) {
      const pts = seq(35, (i) => {
          const x = (i + 1) / 35;
          return [x, x ** power];
        }),
        pearson = ols(pts).r;
      return result(
        scatter(pts, [
          curve("Monotone relation", (x) => x ** power, 0, 1, 2, "line"),
        ]),
        [
          ["Pearson r", fmt(pearson, 3)],
          ["Spearman ρ", "1.000"],
        ],
        "Every larger x still has a larger y, so the two rankings agree exactly. Bending the relationship pulls its shape away from a straight line.",
        pearson < 0.8,
      );
    },
  },
  {
    id: "clusters",
    name: "Cluster harness",
    concept: "Intracluster correlation, design effect & effective sample size",
    knobs: [
      dial("Intracluster correlation", 0, 0.95, 0.025, 0.2),
      dial("People per cluster", 2, 30, 1, 8),
    ],
    aim: "Give ten clusters of eleven people a design effect of 3.",
    run([rho, m]) {
      const design = 1 + (m - 1) * rho,
        n = 10 * m,
        se = Math.sqrt(design / n);
      return result(
        chart(
          [0, 1],
          [0, m * 1.05],
          "Within-cluster correlation",
          "Design effect",
          [curve("Variance inflation", (r) => 1 + (m - 1) * r, 0, 1)],
          [marker(rho, "Correlation")],
        ),
        [
          ["Design effect", fmt(design)],
          ["People", n],
          ["Effective n", fmt(n / design, 1)],
          ["Model SE", fmt(se, 3)],
        ],
        "Ten independent clusters each carry equal-sized groups with unit marginal variance and exchangeable within-cluster correlation. Closely tethered observations add less information than independent ones.",
        m === 11 && Math.abs(design - 3) < 0.001,
      );
    },
  },
  {
    id: "allocation",
    name: "Stratified scoop",
    concept: "Neyman allocation & stratified sampling variance",
    knobs: [dial("Of 60 draws, allocate to A", 1, 59, 1, 30)],
    aim: "Allocate the sixty independent draws to minimize the variance of the stratified mean.",
    run([n]) {
      const varAt = (k) => 0.25 * (9 / k + 1 / (60 - k)),
        points = seq(59, (i) => [i + 1, Math.sqrt(varAt(i + 1))]);
      return result(
        chart([1, 59], [0, 1.6], "Draws allocated to A", "Standard error", [
          series("line", "SE of weighted mean", points),
          series("dots", "Your allocation", [[n, Math.sqrt(varAt(n))]], 1),
        ]),
        [
          ["A / B draws", n + " / " + (60 - n)],
          ["Model SE", fmt(Math.sqrt(varAt(n)), 3)],
        ],
        "The two strata are equally large, draws cost the same, and SDs are 3 in A and 1 in B. To minimize variance, give the noisier stratum three times as many draws. Sampling here is with replacement.",
        n === 45,
      );
    },
  },
  {
    id: "vif",
    name: "Collinearity clamp",
    concept: "Multicollinearity & variance inflation factors",
    knobs: [dial("Predictor correlation", -0.95, 0.95, 0.01, 0.3)],
    aim: "Keep the coefficient variance inflation around 2.8 by bringing |r| to 0.8.",
    run([r]) {
      const f = (v) => 1 / (1 - v * v);
      return result(
        chart(
          [-0.96, 0.96],
          [0, 12],
          "Correlation between two predictors",
          "Slope variance multiplier",
          [curve("VIF", f, -0.95, 0.95)],
          [marker(r, "Design")],
        ),
        [
          ["VIF", fmt(f(r))],
          ["SE multiplier", fmt(Math.sqrt(f(r)))],
          ["Unique x variance", pct(1 - r * r)],
        ],
        "After holding the other predictor fixed, only the residual variation in x identifies its slope. Compare designs at the same sample size, marginal x variation and error variance.",
        Math.abs(Math.abs(r) - 0.8) < 0.001,
      );
    },
  },
  {
    id: "pooling",
    name: "Small-town shrinker",
    concept: "Normal hierarchical models & partial pooling",
    knobs: [
      dial("Within-town sample size", 1, 64, 1, 5),
      dial("Between-town SD", 0.25, 3, 0.25, 1),
    ],
    aim: "Give each town's observed mean and the grand mean equal posterior weight.",
    run([n, tau]) {
      const means = [-2.3, -0.6, 0.4, 1.2, 3.1],
        se = 2 / Math.sqrt(n),
        weight = (tau * tau) / (tau * tau + se * se),
        p = means.map((v) => v * weight);
      return result(
        chart([0.5, 5.5], [-3.5, 3.5], "Town", "Estimated mean", [
          series(
            "segments",
            "Shrinkage",
            means.map((v, i) => [i + 1, v, i + 1, p[i]]),
            2,
          ),
          series(
            "dots",
            "Observed means",
            means.map((v, i) => [i + 1, v]),
            1,
          ),
          series(
            "dots",
            "Posterior means",
            p.map((v, i) => [i + 1, v]),
          ),
          line("Grand mean", 0.5, 5.5, () => 0, 3),
        ]),
        [
          ["Weight on town", pct(weight)],
          ["Weight on grand mean", pct(1 - weight)],
          ["Posterior SD", fmt(Math.sqrt(1 / (1 / (tau * tau) + n / 4)))],
        ],
        "Treat each observed town mean as a normal measurement with known individual SD 2. A normal prior centers towns at zero. Smaller towns or a tighter prior pull the posterior farther toward the grand mean.",
        Math.abs(weight - 0.5) < 0.001,
      );
    },
  },
  {
    id: "validation",
    name: "Overfitting loom",
    concept: "Training error, held-out error & model complexity",
    random: "Draw new training and test noise",
    knobs: [dial("Polynomial degree", 0, 10, 1, 1)],
    aim: "Find the degree with the lowest held-out error for this split.",
    run([d], rng) {
      const f = (x) => 0.4 + 1.1 * x - 1.7 * x * x,
        tx = seq(15, (i) => -1 + (2 * i) / 14),
        ty = tx.map((x) => f(x) + 0.43 * rng.normal()),
        vx = seq(120, (i) => -1 + (2 * i) / 119),
        vy = vx.map((x) => f(x) + 0.43 * rng.normal());
      const MSE = (xs, ys, fit) =>
        mean(xs.map((x, i) => (ys[i] - fit(x)) ** 2));
      const fits = seq(11, (j) => fitPolynomial(tx, ty, j)),
        fit = fits[d],
        hold = fits.map((f) => MSE(vx, vy, f)),
        best = hold.indexOf(Math.min(...hold));
      const shaped = curve("Fitted curve", fit, -1, 1, 0, "line"),
        rngY = extent([...ty, ...shaped.points.map((p) => p[1])]);
      return {
        trainingErrors: tx.map((x, i) => [ty[i], fit(x)]),
        ...result(
          chart([-1.05, 1.05], rngY, "Predictor", "Response", [
            shaped,
            curve("Generating mean", f, -1, 1, 2, "line"),
            series(
              "dots",
              "Training points",
              tx.map((x, i) => [x, ty[i]]),
              1,
            ),
          ]),
          [
            ["Training MSE", fmt(MSE(tx, ty, fit), 3)],
            ["Held-out MSE", fmt(hold[d], 3)],
            ["Degree", d],
          ],
          "Fit on 15 training beads, then score on 120 separate noisy outcomes. Training error cannot increase as degree rises. Choosing a degree on the held-out set uses that set for validation. A fresh test set would evaluate the final choice.",
          d === best,
        ),
      };
    },
  },
  {
    id: "predictive",
    name: "Tomorrow’s bead jar",
    concept: "Posterior predictive distributions & parameter uncertainty",
    knobs: [
      dial("Prior counts per side", 1, 25, 1, 2),
      dial("Future flips", 2, 30, 1, 10),
    ],
    aim: "With 12 future flips, set the beta-binomial variance to twice the plug-in binomial variance.",
    run([a, n]) {
      const logB = (u, v) => lgamma(u) + lgamma(v) - lgamma(u + v),
        pmf = seq(n + 1, (k) => {
          const lc = lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);
          return [k, Math.exp(lc + logB(a + k, a + n - k) - logB(a, a))];
        });
      const plug = seq(n + 1, (k) => [
          k,
          Math.exp(
            lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) - n * Math.log(2),
          ),
        ]),
        ratio = (2 * a + n) / (2 * a + 1);
      return result(
        chart(
          [-0.6, n + 0.6],
          [
            0,
            Math.max(...plug.map((p) => p[1]), ...pmf.map((p) => p[1])) * 1.1,
          ],
          "Future heads",
          "Probability",
          [
            series("bars", "Beta-binomial predictive", pmf, 0, { width: 0.9 }),
            series("dots", "Plug-in binomial", plug, 1),
          ],
        ),
        [
          ["Future mean", fmt(n / 2)],
          ["Predictive variance", fmt((n * ratio) / 4)],
          ["Variance ratio", fmt(ratio)],
        ],
        "Future flips share one unknown heads probability, distributed Beta(a,a) given current information. Mixing over that uncertainty spreads the predictive counts more widely than fixing the probability at one half.",
        n === 12 && a === 5,
      );
    },
  },
  {
    id: "peeking",
    name: "Repeated-look alarm",
    concept: "Optional stopping, exact binomial tests & Type I error",
    knobs: [dial("Last look (coin flips)", 6, 60, 1, 20)],
    aim: "Find a horizon where the false-alarm chance from repeated looks exceeds 10%.",
    run([n]) {
      let survivors = [1],
        crossed = 0;
      const ever = [],
        fixed = [];
      for (let t = 1; t <= n; t++) {
        const next = Array(t + 1).fill(0),
          mass = Array(t + 1);
        survivors.forEach((v, k) => {
          next[k] += 0.5 * v;
          next[k + 1] += 0.5 * v;
        });
        for (let k = 0; k <= t; k++)
          mass[k] = Math.exp(
            lgamma(t + 1) - lgamma(k + 1) - lgamma(t - k + 1) - t * Math.log(2),
          );
        let tail = 0,
          alpha = 0;
        for (let k = t; k >= 0; k--) {
          tail += mass[k];
          if (tail <= 0.05 + 1e-12) {
            crossed += next[k];
            next[k] = 0;
            alpha += mass[k];
          }
        }
        survivors = next;
        ever.push([t, crossed]);
        fixed.push([t, alpha]);
      }
      return result(
        chart(
          [1, n],
          [0, Math.max(0.12, crossed) * 1.1],
          "Number of flips",
          "Null false-alarm probability",
          [
            series("line", "Look after every flip", ever),
            series("line", "One look at the end", fixed, 1),
            line("Nominal 5%", 1, n, () => 0.05, 2),
          ],
        ),
        [
          ["Any repeated alarm", pct(crossed)],
          ["Single final alarm", pct(fixed.at(-1)[1])],
        ],
        "The coin is fair. At each look the rule rejects for an exact one-sided binomial tail of at most 5%. The green curve accounts for paths that already triggered an alarm and stopped.",
        crossed > 0.1,
      );
    },
  },
  {
    id: "calibration",
    name: "Forecast thermostat",
    concept: "Calibration, discrimination & Brier score",
    knobs: [dial("Forecast confidence (%)", 51, 99, 1, 90)],
    aim: "Calibrate both risk groups to their true event rates and minimize the expected Brier score.",
    run([q]) {
      const a = q / 100,
        ps = [0.25, 0.75],
        f = [1 - a, a],
        loss = mean(
          ps.map((v, i) => v * (1 - f[i]) ** 2 + (1 - v) * f[i] ** 2),
        );
      return result(
        chart([0, 1], [0, 1], "Forecast probability", "True event frequency", [
          line("Calibrated forecasts", 0, 1, (x) => x, 2),
          series(
            "segments",
            "Calibration gaps",
            f.map((x, i) => [x, x, x, ps[i]]),
            1,
          ),
          series(
            "dots",
            "Two equally common groups",
            f.map((x, i) => [x, ps[i]]),
          ),
        ]),
        [
          ["Expected Brier score", fmt(loss, 4)],
          ["Mean absolute group gap", pct(Math.abs(a - 0.75))],
        ],
        "The two equally common groups have event rates of 25% and 75%. For forecasts above 50% confidence the ordering stays the same, yet the probabilities can be badly calibrated.",
        q === 75,
      );
    },
  },
  {
    id: "missingness",
    name: "Missing-bead trap",
    concept: "Missing outcomes, complete cases & sensitivity analysis",
    knobs: [
      dial("Missing-group yes rate (%)", 0, 100, 1, 30),
      dial("Missing share (%)", 5, 65, 5, 20),
    ],
    aim: "With 20% missing, find the missing-group rate that makes the overall yes rate exactly 50%.",
    run([q, m]) {
      const w = m / 100,
        obs = 0.6,
        p = obs * (1 - w) + (w * q) / 100,
        lo = obs * (1 - w),
        hi = lo + w;
      return result(
        chart(
          [0, 1],
          [0, 1],
          "Full-population yes proportion",
          "",
          [
            series(
              "segments",
              "Possible with these missing outcomes",
              [[lo, 0.5, hi, 0.5]],
              2,
            ),
            series("dots", "Assumed overall rate", [[p, 0.5]]),
            series("dots", "Complete-case estimate", [[obs, 0.7]], 1),
          ],
          [marker(lo, "Min"), marker(hi, "Max")],
        ),
        [
          ["Complete-case rate", "60%"],
          ["Overall under assumption", pct(p)],
          ["Bounds", pct(lo) + " to " + pct(hi)],
        ],
        "The observed group is 60% yes. Its data alone cannot identify the yes rate among missing outcomes. Move that assumption through its full range to see which overall rates the evidence permits.",
        m === 20 && q === 10,
      );
    },
  },
  {
    id: "agreement",
    name: "Agreement mirror",
    concept: "Bland–Altman agreement vs correlation",
    random: "Measure 36 new pairs",
    knobs: [
      dial("Method B offset", -3, 3, 0.1, 1),
      dial("Difference noise SD", 0.1, 2, 0.05, 0.6),
    ],
    aim: "Remove the systematic offset and make the population 95% limits of agreement narrower than ±0.5.",
    run([bias, s], rng) {
      const pairs = seq(36, () => {
          const a = 4 * rng.normal(),
            b = a + bias + s * rng.normal();
          return [a, b];
        }),
        pts = pairs.map(([a, b]) => [(a + b) / 2, b - a]),
        q = normQuantile(0.975),
        lo = bias - q * s,
        hi = bias + q * s,
        xrange = extent(pts.map((p) => p[0]));
      return result(
        chart(
          xrange,
          extent([...pts.map((p) => p[1]), lo, hi]),
          "Average of A and B",
          "Difference B − A",
          [
            line("Population mean difference", ...xrange, () => bias, 2),
            line("Population limits", ...xrange, () => lo, 1),
            line("", ...xrange, () => hi, 1),
            series("dots", "Paired readings", pts),
          ],
        ),
        [
          ["Sample correlation", fmt(ols(pairs).r, 3)],
          ["Mean offset", fmt(bias)],
          ["Population limits", fmt(lo) + " to " + fmt(hi)],
        ],
        "A shared subject value can keep the correlation high while one instrument reads systematically higher. Plot the differences to see the offset. The lines are model limits for individual normal differences.",
        Math.abs(bias) < 0.001 && q * s < 0.5,
      );
    },
  },
];
