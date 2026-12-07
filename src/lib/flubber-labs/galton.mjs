import { dial, seq, fmt, series, marker, chart, result } from "./core.mjs";
export function pegPath(rows, p, rng) {
  let rights = 0;
  return [
    0,
    ...seq(rows, () => {
      rights += rng.next() < p ? 1 : 0;
      return rights;
    }),
  ];
}
export const galton = {
  id: "galton",
  name: "Jelly pinball",
  concept: "Bernoulli trials, Pascal’s triangle & the binomial distribution",
  knobs: [
    dial("Right-bounce chance (%)", 0, 100, 5, 50),
    dial("Rows of pegs", 3, 12, 1, 8),
  ],
  aim: "Tune the board so the expected pocket is six and the pocket variance is 1.5.",
  run([percent, n]) {
    const p = percent / 100;
    let mass = [1];
    for (let j = 0; j < n; j++) {
      const next = Array(j + 2).fill(0);
      mass.forEach((v, k) => {
        next[k] += v * (1 - p);
        next[k + 1] += v * p;
      });
      mass = next;
    }
    const plot = chart(
      [-0.55, n + 0.55],
      [0, Math.max(...mass) * 1.18],
      "Pocket = number of right bounces",
      "Pocket probability",
      [
        series(
          "bars",
          "Model pocket probabilities",
          mass.map((v, i) => [i, v]),
          0,
          { width: 0.88 },
        ),
      ],
      [marker(n * p, "Expected pocket")],
    );
    plot.pegboard = { rows: n, p, mass };
    return result(
      plot,
      [
        ["Expected pocket", fmt(n * p)],
        ["Pocket variance", fmt(n * p * (1 - p))],
        ["Chance of all right", fmt(100 * p ** n, 2) + "%"],
      ],
      "Every peg sends a bead one step left or right, independently. Several paths can end in the same pocket. The green mounds show exact probabilities and the gold bars track the fraction of landed beads.",
      n === 8 && p === 0.75,
    );
  },
};
