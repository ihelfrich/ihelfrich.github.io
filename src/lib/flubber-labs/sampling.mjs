import {
  dial,
  seq,
  mean,
  sd,
  quantile,
  asc,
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

export const sampling = [
  {
    id: "lln",
    name: "The long-run trail",
    concept: "Law of large numbers & Monte Carlo error",
    random: "Flip a new sequence",
    knobs: [
      dial("Number of flips", 4, 500, 1, 30),
      dial("Heads chance (%)", 10, 90, 5, 60),
    ],
    aim: "Make the model SD of the heads fraction at most 3 percentage points.",
    run([n, p], rng) {
      const prob = p / 100;
      let heads = 0;
      const path = seq(n, (i) => {
        heads += rng.next() < prob;
        return [i + 1, heads / (i + 1)];
      });
      const se = Math.sqrt((prob * (1 - prob)) / n);
      return result(
        chart([1, n], [0, 1], "Flip number", "Cumulative heads fraction", [
          series("line", "Running fraction", path),
          series(
            "line",
            "Coin probability",
            [
              [1, prob],
              [n, prob],
            ],
            1,
          ),
        ]),
        [
          ["Running fraction", pct(heads / n)],
          ["Model SD", fmt(100 * se) + " pp"],
          ["Heads", heads],
        ],
        "Extend the same sequence one flip at a time. Its running fraction can move away from the target even as its sampling distribution narrows.",
        se <= 0.03,
      );
    },
  },
  {
    id: "clt",
    name: "Skew crusher",
    concept: "Central limit theorem & sampling skewness",
    random: "Draw 300 new handfuls",
    knobs: [dial("Drops per mean", 1, 40, 1, 2)],
    aim: "Cut the theoretical skewness of the means to one half or less.",
    run([n], rng) {
      const means = seq(300, () => {
        let s = 0;
        for (let i = 0; i < n; i++) s -= Math.log(rng.open());
        return s / n;
      });
      const h = hist(
        means,
        0,
        Math.max(1.8, ...means) * 1.001,
        32,
        "300 sample means",
      );
      return result(
        histogramPlot(h, "Mean of exponential drops", [
          marker(1, "Population mean"),
        ]),
        [
          ["Model skewness", fmt(2 / Math.sqrt(n))],
          ["Model SE", fmt(1 / Math.sqrt(n))],
          ["Observed SD", fmt(sd(means))],
        ],
        "Every drop comes from the same right-skewed exponential population. Packing more independent drops into each mean shrinks both its skewness and its standard error.",
        2 / Math.sqrt(n) <= 0.5,
      );
    },
  },
  {
    id: "bootstrap",
    name: "Bootstrap bubble bath",
    concept: "Empirical distribution, resampling & bootstrap SE",
    random: "Draw a new original sample",
    knobs: [dial("Original sample size", 5, 60, 1, 10)],
    aim: "Find a sample size where the bootstrap SE is less than 0.25.",
    run([n], rng) {
      const sample = seq(n, () => rng.normal()),
        m = mean(sample);
      const reps = seq(400, () =>
        mean(seq(n, () => sample[Math.floor(rng.next() * n)])),
      ).sort(asc);
      const lo = quantile(reps, 0.025),
        hi = quantile(reps, 0.975),
        range = extent(reps),
        h = hist(reps, ...range, 27, "400 resampled means");
      const exact = (sd(sample) * Math.sqrt((n - 1) / n)) / Math.sqrt(n);
      return {
        sample,
        ...result(
          histogramPlot(h, "Bootstrap mean", [
            marker(lo, "2.5%", 2),
            marker(hi, "97.5%", 2),
            marker(m, "Original"),
          ]),
          [
            ["Original mean", fmt(m)],
            ["Bootstrap SE", fmt(exact)],
            ["Percentile interval", fmt(lo) + " to " + fmt(hi)],
          ],
          "Each bubble draws a sample of the original size with replacement from the observed beads. The histogram uses 400 replicates. The SE readout uses the exact empirical resampling variance.",
          exact < 0.25,
        ),
      };
    },
  },
  {
    id: "response",
    name: "The missing-vote sieve",
    concept: "Selection bias & unequal response",
    knobs: [
      dial("Supporters who respond (%)", 10, 100, 1, 80),
      dial("Opponents who respond (%)", 10, 100, 1, 40),
    ],
    aim: "Build a representative responding pool with response rates below 80% in both groups.",
    run([a, b]) {
      const share = a / (a + b),
        plot = chart([0, 1], [0, 1], "Population share", "Response fraction", [
          series("tiles", "Supporter responses", [[0, 0, 0.5, a / 100]]),
          series("tiles", "Opponent responses", [[0.5, 0, 1, b / 100]], 1),
          series(
            "tiles",
            "Missing",
            [
              [0, a / 100, 0.5, 1],
              [0.5, b / 100, 1, 1],
            ],
            3,
          ),
        ]);
      return result(
        plot,
        [
          ["Population support", "50%"],
          ["Respondent support", pct(share)],
          ["Selection gap", fmt(100 * (share - 0.5), 1) + " pp"],
        ],
        "Half the population supports the proposal. The two bright patches are the people who respond. Equal response rates preserve the population split even if many people stay silent.",
        a === b && a < 80,
      );
    },
  },
  {
    id: "shrinkage",
    name: "Shrinkage slingshot",
    concept: "Bias, variance & mean squared error",
    knobs: [
      dial("Weight on sample mean (%)", 0, 100, 1, 100),
      dial("Sample size", 1, 16, 1, 4),
    ],
    aim: "With four observations, find the weight that minimizes mean squared error.",
    run([p, n]) {
      const w = p / 100,
        bias = w - 1,
        variance = (w * w * 4) / n,
        risk = (v) => (1 - v) ** 2 + (v * v * 4) / n;
      return result(
        chart(
          [0, 1],
          [0, Math.max(1, 4 / n) * 1.12],
          "Weight on sample mean",
          "Squared error units",
          [
            curve("Mean squared error", risk, 0, 1),
            curve("Variance", (v) => (v * v * 4) / n, 0, 1, 2, "line"),
            curve("Squared bias", (v) => (1 - v) ** 2, 0, 1, 1, "line"),
          ],
          [marker(w, "Weight")],
        ),
        [
          ["Bias", fmt(bias)],
          ["Variance", fmt(variance)],
          ["MSE", fmt(risk(w))],
        ],
        "The true mean is 1 and the population SD is 2. Pulling the estimate toward zero reduces variance at the price of bias. The total height adds variance and squared bias.",
        n === 4 && p === 50,
      );
    },
  },
];
