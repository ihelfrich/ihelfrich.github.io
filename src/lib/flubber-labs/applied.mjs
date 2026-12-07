import {
  chart,
  curve,
  dial,
  extent,
  fmt,
  line,
  marker,
  result,
  series,
} from "./core.mjs";

// Trace the estimand as the first dial moves, holding the second fixed.
function counterfactual({
  id,
  name,
  concept,
  knobs,
  label,
  benchmark,
  value,
  equation,
  stata,
  note,
  aim,
  passes,
  hint,
}) {
  return {
    id,
    name,
    concept,
    knobs,
    aim,
    equation,
    stata,
    hint,
    runLabel: label,
    run([x, b]) {
      const { min, max } = knobs[0];
      const trace = curve(label, (t) => value(t, b), min, max, 0, "line");
      const y = value(x, b),
        reference = benchmark(b);
      const domain = extent([...trace.points.map((p) => p[1]), reference]);
      return result(
        chart(
          [min, max],
          domain,
          knobs[0].label,
          label,
          [
            trace,
            line("Reference", min, max, () => reference, 2),
            series("dots", "Current setting", [[x, y]], 1),
          ],
          [marker(x, "Your setting", 1)],
        ),
        [
          [label, fmt(y, 3)],
          ["Reference", fmt(reference, 3)],
          ["Difference", fmt(y - reference, 3)],
        ],
        note,
        passes(x, b),
      );
    },
  };
}
export const applied = [
  {
    id: "wald",
    name: "Encouragement lever",
    concept: "Instrumental variables, compliance & exclusion",
    knobs: [
      dial("Complier share", 0.1, 1, 0.05, 0.5),
      dial("Direct effect of offer", 0, 1, 0.05, 0.3),
    ],
    label: "Wald ratio",
    benchmark: () => 2,
    value: (p, d) => (2 * p + d) / p,
    equation:
      "ΔD = p. With a treatment gain of 2 for compliers and a direct offer effect d, ΔY = 2p + d. Dividing the outcome jump by the take-up jump gives 2 + d/p.",
    stata: (p, d) => `(2*${p}+${d})/${p}`,
    note: "The randomly assigned offer moves treatment for compliers only. A direct effect of the offer contaminates the ratio, especially when few people take it up.",
    aim: "Make the first stage one quarter and the Wald ratio recover the complier gain of two.",
    passes: (p, d) => p === 0.25 && d === 0,
    hint: "Set compliance to one quarter. Which other path from offer to outcome must disappear?",
  },
  {
    id: "within",
    name: "Two-town slopes",
    concept: "Fixed effects, within variation & pooled regression",
    knobs: [
      dial("Town intercept difference", 0, 8, 0.25, 2),
      dial("Within-town x variance", 0.25, 4, 0.25, 1),
    ],
    label: "Pooled slope",
    benchmark: () => 1,
    value: (d, v) => 1 + d / (2 * (1 + v)),
    equation:
      "Town means of x are −1 and 1, equally weighted. Their intercepts differ by d. Cov(x, intercept) = d/2 and Var(x) = 1 + v, so the pooled slope is 1 + d/[2(1 + v)]. Demeaning within town leaves slope 1.",
    stata: (d, v) => `1+${d}/(2*(1+${v}))`,
    note: "Within each town one more unit of x adds one to y. Pooling also picks up the difference between towns.",
    aim: "With within-town variance one, make the pooled slope twice the within slope.",
    passes: (d, v) => v === 1 && d === 4,
    hint: "At variance one the pooling bias is one quarter of the intercept gap.",
  },
  {
    id: "rd",
    name: "Cutoff microscope",
    concept: "Regression discontinuity, bandwidth & local comparisons",
    knobs: [
      dial("Window half-width", 0.1, 2, 0.1, 1),
      dial("Untreated slope", 0, 2, 0.25, 1),
    ],
    label: "Window mean difference",
    benchmark: () => 2,
    value: (h, b) => 2 + b * h,
    equation:
      "Scores are uniform from −h to h. Their average is h/2 above the cutoff and −h/2 below. With untreated slope b and a jump of 2, the window difference equals 2 + bh.",
    stata: (h, b) => `2+${b}*${h}`,
    note: "The cutoff jump stays at two. A comparison of group means across a wide window also counts the background slope.",
    aim: "Keep the slope at one and bring the window bias down to 0.1.",
    passes: (h, b) => h === 0.1 && b === 1,
    hint: "At slope one the excess over the jump equals the half-width.",
  },
  {
    id: "overlap",
    name: "Weight seesaw",
    concept: "Propensity scores, overlap & effective sample size",
    knobs: [
      dial("Low treatment probability", 0.05, 0.5, 0.05, 0.25),
      dial("People per stratum", 20, 100, 20, 40),
    ],
    label: "Weighted effective n",
    benchmark: (n) => n,
    value: (p, n) => 4 * n * p * (1 - p),
    equation:
      "Each of two strata contains n people. Treated counts are np and n(1−p), with weights 1/p and 1/(1−p). Effective n = (Σw)²/Σw² = 4np(1−p).",
    stata: (p, n) => `4*${n}*${p}*(1-${p})`,
    note: "The two treatment probabilities sum to one. The treated sample has n people, but a few heavily weighted observations can dominate its mean.",
    aim: "With 60 people per stratum, recover the information of 60 equally weighted treated observations.",
    passes: (p, n) => p === 0.5 && n === 60,
    hint: "Equal treatment probabilities give every treated person the same weight.",
  },
  {
    id: "logit-margin",
    name: "Probability switchback",
    concept: "Logistic response & marginal effects",
    knobs: [
      dial("Linear predictor", -4, 4, 0.25, -1),
      dial("Log-odds slope", 0.25, 3, 0.25, 1),
    ],
    label: "Local probability slope",
    benchmark: () => 0,
    value: (x, b) => {
      const p = 1 / (1 + Math.exp(-x));
      return b * p * (1 - p);
    },
    equation:
      "If p = 1/(1 + exp(−η)) and η = α + βx, the chain rule gives dp/dx = βp(1−p). The response is steepest at p = ½.",
    stata: (x, b) => `${b}*exp(-(${x}))/(1+exp(-(${x})))^2`,
    note: "A constant slope on the log-odds scale produces a different probability change at each starting risk.",
    aim: "Make the local slope 0.5 at an even chance of success.",
    passes: (x, b) => x === 0 && b === 2,
    hint: "Halfway up the logistic curve the probability slope is one quarter of the log-odds slope.",
  },
  {
    id: "exposure",
    name: "Person-time counter",
    concept: "Poisson rates, exposures & offsets",
    knobs: [
      dial("Exposure time", 1, 20, 1, 5),
      dial("Rate per time unit", 0.25, 3, 0.25, 1),
    ],
    label: "Expected events",
    benchmark: () => 0,
    value: (t, r) => r * t,
    equation:
      "A constant rate r over exposure t gives E[N] = rt. Taking logs gives log E[N] = log r + log t. The exposure term enters with coefficient one.",
    stata: (t, r) => `${r}*${t}`,
    note: "Twice as much person-time gives twice the expected count even when the underlying rate stays fixed.",
    aim: "Accumulate 12 expected events at a rate of 0.75 per unit.",
    passes: (t, r) => t === 16 && r === 0.75,
    hint: "Divide the target count by the rate to find the exposure.",
  },
  {
    id: "misclassification",
    name: "Imperfect detector",
    concept: "Prevalence, specificity & measurement bias",
    knobs: [
      dial("True prevalence (%)", 0, 100, 1, 20),
      dial("Specificity (%)", 50, 100, 1, 90),
    ],
    label: "Positive tests (%)",
    benchmark: () => 50,
    value: (p, s) => 0.8 * p + (100 - s) * (1 - p / 100),
    equation:
      "Of 100 people, p have the condition and 100−p do not. Expected positives = 0.8p + (1−specificity)(100−p), with specificity expressed as a fraction.",
    stata: (p, s) => `0.8*${p}+(100-${s})*(1-${p}/100)`,
    note: "The detector catches four fifths of true cases. In a low-prevalence population, even a small false-positive rate can account for many positive tests. The line marks 50 positive tests per 100.",
    aim: "With prevalence 10%, remove false positives and get eight positive tests per hundred.",
    passes: (p, s) => p === 10 && s === 100,
    hint: "Raise specificity until every positive comes from the ten true cases.",
  },
  {
    id: "reliability",
    name: "Parallel-test press",
    concept: "Reliability, test length & the Spearman–Brown formula",
    knobs: [
      dial("Parallel test forms", 1, 12, 1, 2),
      dial("Single-form reliability", 0.1, 0.9, 0.05, 0.5),
    ],
    label: "Combined reliability",
    benchmark: (r) => r,
    value: (k, r) => (k * r) / (1 + (k - 1) * r),
    equation:
      "Parallel forms share true-score variance T and have independent error variance E. Averaging k forms leaves error E/k. Substituting r = T/(T+E) gives kr/[1+(k−1)r].",
    stata: (k, r) => `${k}*${r}/(1+(${k}-1)*${r})`,
    note: "Independent measurement errors average out. All forms measure the same underlying quantity.",
    aim: "Raise reliability from one half to 0.8 using parallel forms.",
    passes: (k, r) => k === 4 && r === 0.5,
    hint: "Starting at one half the expression simplifies to k/(k+1).",
  },
  {
    id: "risks",
    name: "Competing clocks",
    concept: "Competing risks & cumulative incidence",
    knobs: [
      dial("Time observed", 0, 10, 0.25, 3),
      dial("Competing event rate", 0, 1, 0.05, 0.3),
    ],
    label: "Cause-one incidence",
    benchmark: () => 0,
    value: (t, b) => (0.2 / (0.2 + b)) * (1 - Math.exp(-(0.2 + b) * t)),
    equation:
      "With constant hazards a = 0.2 and b, survival to u is exp[−(a+b)u]. Accumulate cause-one events among survivors by integrating a exp[−(a+b)u] from 0 to t.",
    stata: (t, b) => `0.2/(0.2+${b})*(1-exp(-(0.2+${b})*${t}))`,
    note: "Only the first event counts. Increasing the competing rate removes people from the risk set before cause one can occur.",
    aim: "At five time units, remove the competing cause to recover ordinary exponential failure probability.",
    passes: (t, b) => t === 5 && b === 0,
    hint: "The competing clock must have rate zero.",
  },
  {
    id: "equivalence",
    name: "Equivalence gate",
    concept: "Equivalence testing & two one-sided tests",
    knobs: [
      dial("Estimated difference", -1, 1, 0.05, 0.4),
      dial("Known standard error", 0.05, 0.4, 0.05, 0.2),
    ],
    label: "Farthest interval endpoint |x|",
    benchmark: () => 0.5,
    value: (d, s) => Math.abs(d) + 1.64485362695147 * s,
    equation:
      "For two one-sided 5% normal tests, the 90% interval is d ± 1.64485 SE. Both endpoints lie inside (−0.5, 0.5) exactly when |d| + 1.64485 SE < 0.5.",
    stata: (d, s) => `abs(${d})+1.64485362695147*${s}`,
    note: "A small estimated difference can still leave clinically important differences compatible with the data. The reference marks the prespecified equivalence margin.",
    aim: "Center the estimate at zero and find the largest available SE that still establishes equivalence.",
    passes: (d, s) => d === 0 && s === 0.3,
    hint: "At a centered estimate, divide the margin by 1.645 and round down to an available standard error.",
  },
].map(counterfactual);
