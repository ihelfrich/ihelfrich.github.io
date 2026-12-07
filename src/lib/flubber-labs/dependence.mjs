import {
  dial,
  seq,
  mean,
  fmt,
  pct,
  series,
  marker,
  chart,
  result,
  scatter,
  ols,
  line,
  extent,
} from "./core.mjs";

export const dependence = [
  {
    id: "persistence",
    name: "Echo spring",
    concept: "AR(1), autocorrelation & stationarity",
    random: "Release new shocks",
    knobs: [dial("Persistence", -0.95, 0.95, 0.05, 0.25)],
    aim: "Make neighboring deviations alternate signs in expectation, with a lag-two correlation of 0.64.",
    run([r], rng) {
      let x = rng.normal();
      const pts = seq(100, (i) => {
        if (i) x = r * x + Math.sqrt(1 - r * r) * rng.normal();
        return [i, x];
      });
      return result(
        chart([0, 99], extent(pts.map((p) => p[1])), "Time step", "State", [
          series("line", "Stationary path", pts),
          line("Long-run mean", 0, 99, () => 0, 2),
        ]),
        [
          ["Lag 1 correlation", fmt(r)],
          ["Lag 2 correlation", fmt(r * r)],
          ["Marginal variance", "1.00"],
        ],
        "The spring carries a fraction of its old displacement into the next step. Fresh shocks shrink as persistence increases in magnitude, keeping marginal variance fixed.",
        Math.abs(r + 0.8) < 0.001,
      );
    },
  },
  {
    id: "smoothing",
    name: "Ripple filter",
    concept: "Moving averages, noise reduction & lag",
    random: "Generate new noise",
    knobs: [dial("Trailing window", 1, 25, 1, 3)],
    aim: "Cut the noise SD to one third of its original value while using the shortest possible window.",
    run([k], rng) {
      const data = seq(110, (i) => (i < 55 ? 0 : 3) + rng.normal()),
        path = data.map((v, i) => [i, v]),
        smoothed = seq(data.length - k + 1, (i) => [
          i + k - 1,
          mean(data.slice(i, i + k)),
        ]);
      return result(
        chart([0, 109], extent([...data, 0, 3]), "Time step", "Signal", [
          series("line", "Noisy reading", path, 3),
          series("line", "Trailing average", smoothed),
          series(
            "line",
            "True step",
            [
              [0, 0],
              [55, 0],
              [55, 3],
              [109, 3],
            ],
            1,
          ),
        ]),
        [
          ["Noise SD after averaging", fmt(1 / Math.sqrt(k))],
          ["Points to fully reflect step", k],
        ],
        "The signal jumps from zero to three. A longer trailing average quiets independent noise on each plateau and takes longer to catch up after the jump.",
        k === 9,
      );
    },
  },
  {
    id: "survival",
    name: "Survival staircase",
    concept: "Kaplan–Meier, censoring & risk sets",
    knobs: [dial("One bead leaves observation at", 1, 11, 1, 7)],
    aim: "Censor the bead before the first event and leave 20% surviving just after time 8.",
    run([c]) {
      const events = [2, 4, 6, 8, 10],
        pts = [[0, 1]],
        marks = [];
      let s = 1,
        risk = 6,
        after8 = 0;
      for (let t = 1; t <= 11; t++) {
        if (events.includes(t)) {
          pts.push([t, s]);
          s *= 1 - 1 / risk;
          pts.push([t, s]);
          risk--;
        }
        if (c === t) {
          marks.push([t, s]);
          risk--;
        }
        if (t === 8) after8 = s;
      }
      pts.push([11, s]);
      return result(
        chart([0, 11], [0, 1.1], "Follow-up time", "Estimated survival", [
          series("line", "Kaplan–Meier", pts),
          series("dots", "Censoring", marks, 1),
        ]),
        [
          ["Survival after time 8", pct(after8)],
          ["Events", "5"],
          ["Censored", "1"],
        ],
        "Five event times stay fixed. The sixth bead leaves observation alive. Censoring shrinks later risk sets without dropping the curve at that moment. Tied events use the risk set before censoring.",
        c === 1,
      );
    },
  },
  {
    id: "attenuation",
    name: "Smudged ruler",
    concept: "Measurement error & attenuation",
    random: "Draw new measurements",
    knobs: [dial("Measurement-error SD", 0, 3, 0.05, 0.35)],
    aim: "Halve the population regression slope by adding classical measurement error.",
    run([s], rng) {
      const pts = seq(75, () => {
          const x = rng.normal(),
            error = rng.normal(),
            noise = rng.normal();
          return [x + s * error, 2 * x + 0.6 * noise];
        }),
        f = ols(pts),
        slope = 2 / (1 + s * s),
        xrange = extent(pts.map((p) => p[0]));
      return result(
        scatter(
          pts,
          [line("Population observed slope", ...xrange, (x) => slope * x, 1)],
          "Measured x",
          "Outcome",
        ),
        [
          ["True slope", "2.00"],
          ["Population observed slope", fmt(slope)],
          ["Sample slope", fmt(f.slope)],
        ],
        "The true predictor has variance 1. Independent noise smears its horizontal position. That added variation carries no signal about the outcome and flattens the population regression.",
        Math.abs(s - 1) < 0.001,
      );
    },
  },
  {
    id: "regression-mean",
    name: "Second-try rebound",
    concept: "Regression to the mean & noisy selection",
    random: "Draw new pairs of scores",
    knobs: [
      dial("First-score gate", -0.5, 2, 0.05, 0.5),
      dial("Score correlation", 0.1, 0.95, 0.05, 0.5),
    ],
    aim: "Set a one-SD gate and a correlation of 0.5, then compare average first and second scores among the selected beads.",
    run([t, r], rng) {
      const pts = seq(180, () => {
          const x = rng.normal();
          return [
            x,
            r * x + Math.sqrt(1 - r * r) * rng.normal(),
            x >= t ? 1 : 0,
          ];
        }),
        sel = pts.filter((p) => p[2]),
        plot = scatter(
          pts,
          [line("Expected second score", -3.5, 3.5, (x) => r * x, 2)],
          "First score",
          "Second score",
        );
      plot.markers = [marker(t, "Select above")];
      for (const s of plot.series)
        if (s.type === "dots") s.label = s.color ? "Selected" : "Other scores";
      return result(
        plot,
        [
          ["Selected", sel.length],
          ["Mean first", sel.length ? fmt(mean(sel.map((p) => p[0]))) : "—"],
          ["Mean second", sel.length ? fmt(mean(sel.map((p) => p[1]))) : "—"],
        ],
        "Both rounds have the same population distribution. Selecting on a high first score also selects some lucky noise. The expected second score for a first score x is the correlation times x.",
        Math.abs(r - 0.5) < 0.001 && Math.abs(t - 1) < 0.001,
      );
    },
  },
  {
    id: "collider",
    name: "Admission gate",
    concept: "Conditioning on a collider & selection-induced correlation",
    random: "Draw new applicants",
    knobs: [dial("Minimum combined score", 0, 1.75, 0.025, 0.45)],
    aim: "Select a subset with a correlation below −0.3 while the population skills are independent.",
    run([t], rng) {
      const pts = seq(280, () => {
          const x = rng.next(),
            y = rng.next();
          return [x, y, +(x + y >= t)];
        }),
        sel = pts.filter((p) => p[2]),
        r = sel.length >= 3 ? ols(sel).r : null,
        plot = scatter(
          pts,
          [line("Admission boundary", 0, 1, (x) => t - x, 2)],
          "Skill A",
          "Skill B",
        );
      plot.x = plot.y = [0, 1];
      for (const s of plot.series)
        if (s.type === "dots") s.label = s.color ? "Admitted" : "Outside gate";
      return result(
        plot,
        [
          ["Selected", sel.length + " / 280"],
          ["Selected r", r === null ? "—" : fmt(r)],
          ["Population r", "0.00"],
        ],
        "Either skill can compensate for the other at the gate. Once the analysis is restricted to admitted applicants, low values of one skill often come with high values of the other.",
        r !== null && r < -0.3,
      );
    },
  },
];
