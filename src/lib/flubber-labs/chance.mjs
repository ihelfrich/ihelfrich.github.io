import { DISTRIBUTIONS as D } from "../distributions.mjs";
import {
  dial,
  seq,
  sum,
  fmt,
  pct,
  series,
  curve,
  marker,
  chart,
  result,
} from "./core.mjs";

function twoGroups(w, a, b, labels) {
  return chart([0, 1], [0, 1], "Population share", "Fraction within group", [
    series("tiles", labels[0], [[0, 0, w, a]], 0),
    series("tiles", labels[1], [[w, 0, 1, b]], 1),
    series(
      "tiles",
      "Remainder",
      [
        [0, a, w, 1],
        [w, b, 1, 1],
      ],
      3,
    ),
  ]);
}
export const chance = [
  {
    id: "bayes",
    name: "The base-rate sieve",
    concept: "Bayes’ rule, sensitivity & false positives",
    knobs: [
      dial("Prevalence (%)", 1, 65, 1, 5),
      dial("False positive rate (%)", 1, 35, 1, 10),
    ],
    aim: "Make more than 80% of the positive results true positives.",
    run([p, f]) {
      const w = p / 100,
        fp = ((1 - w) * f) / 100,
        tp = w * 0.9,
        ppv = tp / (tp + fp);
      return result(
        twoGroups(w, 0.9, f / 100, ["True positive", "False positive"]),
        [
          ["True positives / 10,000", Math.round(tp * 10000)],
          ["False positives / 10,000", Math.round(fp * 10000)],
          ["True among positives", pct(ppv)],
        ],
        "The green patch holds the 90% of actual cases that test positive. The gold patch holds positive results from people without the condition. Compare their areas to see what a positive result tells you.",
        ppv > 0.8,
      );
    },
  },
  {
    id: "conditional",
    name: "Independence tiles",
    concept: "Conditional probability, intersections & independence",
    knobs: [
      dial("P(B given A), %", 0, 100, 1, 70),
      dial("Share in A (%)", 10, 90, 5, 40),
    ],
    aim: "Level the two bright patches so learning A tells you nothing about B.",
    run([a, p]) {
      const w = p / 100,
        b = 0.3,
        marg = (w * a) / 100 + (1 - w) * b;
      return result(
        twoGroups(w, a / 100, b, ["A and B", "Outside A and in B"]),
        [
          ["P(B | A)", pct(a / 100)],
          ["P(B)", pct(marg)],
          ["P(A ∩ B)", pct((w * a) / 100)],
        ],
        "Width represents the share in A. Height represents the chance of B within each group. Area gives the joint probability.",
        a === 30,
      );
    },
  },
  {
    id: "birthday",
    name: "Birthday collision",
    concept: "Complements & dependent pair comparisons",
    knobs: [dial("People in the room", 2, 60, 1, 15)],
    aim: "Find the smallest room with a better-than-even chance of a shared birthday.",
    run([n]) {
      function collision(k) {
        let distinct = 1;
        for (let i = 1; i < k; i++) distinct *= 1 - i / 365;
        return 1 - distinct;
      }
      return result(
        chart(
          [1, 60],
          [0, 1.05],
          "People",
          "Collision probability",
          [
            series(
              "line",
              "At least one shared birthday",
              seq(60, (i) => [i + 1, collision(i + 1)]),
            ),
            series("dots", "Your room", [[n, collision(n)]], 1),
          ],
          [marker(n, "Room")],
        ),
        [
          ["Shared birthday", pct(collision(n))],
          ["Pairs", (n * (n - 1)) / 2],
        ],
        "With 365 equally likely birthdays and independent people, it is easier to count the chance that every birthday differs. Subtract that product from one.",
        n === 23,
      );
    },
  },
  {
    id: "dice",
    name: "Dice tumbler",
    concept: "Convolution & sums of independent variables",
    knobs: [dial("Six-sided dice", 1, 8, 1, 2)],
    aim: "Find the first sum whose mean exceeds 13 and whose support has 21 distinct totals.",
    run([n]) {
      let p = [1];
      for (let j = 0; j < n; j++) {
        const q = Array(p.length + 6).fill(0);
        p.forEach((v, i) => {
          for (let k = 1; k <= 6; k++) q[i + k] += v / 6;
        });
        p = q;
      }
      const points = seq(5 * n + 1, (i) => [n + i, p[n + i]]);
      return result(
        chart(
          [n - 0.7, 6 * n + 0.7],
          [0, Math.max(...p) * 1.12],
          "Sum of the faces",
          "Probability",
          [series("bars", "Exact mass", points, 0, { width: 0.9 })],
          [marker(n * 3.5, "Mean")],
        ),
        [
          ["Mean", fmt(n * 3.5, 1)],
          ["SD", fmt(Math.sqrt((n * 35) / 12))],
          ["Possible totals", points.length],
        ],
        "Each extra die makes six shifted copies of the old mound and mixes them equally. Middle totals have many more ways to occur.",
        n === 4,
      );
    },
  },
  {
    id: "poisson",
    name: "Arrival catcher",
    concept: "Poisson counts, rates & zero events",
    knobs: [
      dial("Arrivals per minute", 0.25, 6, 0.25, 2),
      dial("Minutes observed", 1, 5, 1, 1),
    ],
    aim: "Tune the window until the chance of zero arrivals lies between 4% and 6%.",
    run([rate, t]) {
      const lambda = rate * t,
        stop = Math.ceil(lambda + 5 * Math.sqrt(lambda) + 3),
        points = seq(stop + 1, (k) => [k, D.poisson.pdf(k, { lambda })]);
      return result(
        chart(
          [-0.6, stop + 0.6],
          [0, Math.max(...points.map((p) => p[1])) * 1.13],
          "Count in the window",
          "Probability",
          [series("bars", "Poisson mass", points, 0, { width: 0.85 })],
          [marker(lambda, "Mean")],
        ),
        [
          ["Expected count", fmt(lambda)],
          ["Variance", fmt(lambda)],
          ["P(no arrivals)", pct(Math.exp(-lambda))],
        ],
        "Independent arrivals at a constant rate give the window a Poisson count. Doubling the rate and doubling the observation time have the same effect on its shape.",
        Math.exp(-lambda) > 0.04 && Math.exp(-lambda) < 0.06,
      );
    },
  },
  {
    id: "waiting",
    name: "The waiting puddle",
    concept: "Exponential survival & memorylessness",
    knobs: [
      dial("Time already waited", 0, 8, 0.25, 2),
      dial("Extra time", 0.25, 5, 0.25, 1),
    ],
    aim: "Find an extra wait that about 37% of survivors will outlast.",
    run([t, d]) {
      const s = (x) => Math.exp(-x / 2);
      return result(
        chart(
          [0, 14],
          [0, 1.05],
          "Minutes since start",
          "Fraction still waiting",
          [curve("Survival", s, 0, 14)],
          [marker(t, "Waited", 2), marker(t + d, "Later")],
        ),
        [
          ["Survive to first gate", pct(s(t))],
          ["Survive both", pct(s(t + d))],
          ["Later given earlier", pct(s(d))],
        ],
        "The mean wait is two minutes. Divide the survivors at the second gate by the survivors at the first. Sliding both gates together leaves this conditional chance alone.",
        Math.abs(s(d) - 0.37) < 0.01,
      );
    },
  },
  {
    id: "urn",
    name: "The finite bead bag",
    concept: "Sampling without replacement & hypergeometric probabilities",
    knobs: [dial("Draws from 20", 1, 20, 1, 5)],
    aim: "Draw enough beads to make zero purple beads impossible for the first time.",
    run([n]) {
      function choose(a, b) {
        if (b < 0 || b > a) return 0;
        let c = 1;
        for (let i = 1; i <= b; i++) c = (c * (a - i + 1)) / i;
        return c;
      }
      const points = seq(Math.min(8, n) + 1, (k) => [
        k,
        (choose(8, k) * choose(12, n - k)) / choose(20, n),
      ]);
      return result(
        chart(
          [-0.6, 8.6],
          [0, Math.max(...points.map((p) => p[1])) * 1.13],
          "Purple beads drawn",
          "Probability",
          [series("bars", "Without replacement", points, 0, { width: 0.85 })],
          [marker(0.4 * n, "Mean")],
        ),
        [
          ["P(zero purple)", pct(points[0][1])],
          ["Mean", fmt(0.4 * n)],
          ["SD", fmt(Math.sqrt((n * 0.4 * 0.6 * (20 - n)) / 19))],
        ],
        "The bag holds eight purple and twelve green beads. Removing a bead changes the next draw. Empty the whole bag and the count becomes certain.",
        n === 13,
      );
    },
  },
];
