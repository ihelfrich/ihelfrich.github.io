import test from "node:test";
import assert from "node:assert/strict";
import { hints } from "../../src/lib/flubber-labs/hints.mjs";
import { labs, byId } from "../../src/lib/flubber-labs/index.mjs";
import { makeRng } from "../../src/lib/flubber-labs/core.mjs";
import { pegPath } from "../../src/lib/flubber-labs/galton.mjs";
import { trails } from "../../src/lib/flubber-labs/trails.mjs";
import { nextPrediction } from "../../src/lib/flubber-labs/predictions.mjs";
const answers = {
  wald:[0.25,0], within:[4,1], rd:[0.1,1], overlap:[0.5,60], "logit-margin":[0,2], exposure:[16,0.75], misclassification:[10,100], reliability:[4,0.5], risks:[5,0], equivalence:[0,0.3],
  bandwidth: [3],
  ranks: [8],
  clusters: [0.2, 11],
  allocation: [45],
  vif: [0.8],
  pooling: [4, 1],
  validation: [2],
  predictive: [5, 12],
  peeking: [60],
  calibration: [75],
  missingness: [10, 20],
  agreement: [0, 0.2],
  standardize: [70, 10],
  quartiles: [22],
  binning: [10],
  ecdf: [6],
  mixture: [75],
  quantile: [95],
  "degrees-freedom": [1, 2],
  robust: [13.25],
  galton: [75, 8],
  bayes: [50, 5],
  conditional: [30, 40],
  birthday: [23],
  dice: [4],
  poisson: [3, 1],
  waiting: [1, 2],
  urn: [13],
  union: [0],
  "monte-carlo": [1500],
  "family-uniform": [4],
  "family-geometric": [20],
  "family-negbin": [50],
  "family-gamma": [2],
  "family-weibull": [1],
  "family-lognormal": [1.25],
  "family-pareto": [1.5],
  "family-cauchy": [2],
  "family-f": [5],
  "family-t": [3],
  "family-chisq": [8],
  lln: [400, 50],
  clt: [16],
  bootstrap: [60],
  response: [55, 55],
  shrinkage: [50, 4],
  coverage: [95, 81],
  pvalue: [1.95],
  power: [0.35, 64],
  multiplicity: [20, 20],
  permutation: [5],
  posterior: [15, 10],
  likelihood: [70, 2],
  "ci-proportion": [0, 20],
  welch: [1, 20],
  correlation: [-1],
  "least-squares": [0.75],
  leverage: [10, -5],
  noise: [0.5],
  prediction: [0, 60],
  auc: [1.5, 3],
  simpson: [10, 90],
  confounding: [1, 0],
  randomize: [20, 2],
  paired: [0.75],
  anova: [3, 1],
  did: [0, 1.5],
  persistence: [-0.8],
  smoothing: [9],
  survival: [1],
  attenuation: [1],
  "regression-mean": [1, 0.5],
  collider: [1.25],
  entropy: [50],
  markov: [60, 20],
  pca: [30],
  ridge: [6],
  odds: [50, 2],
  contingency: [25],
  poststratify: [75, 25],
  trim: [60, 1],
};
function run(id, values, seed = 41709) {
  return byId.get(id).run(values, makeRng(seed));
}
function close(v, target, eps = 1e-8) {
  assert.ok(Math.abs(v - target) < eps, v + " vs " + target);
}
test("each experiment has a reachable challenge, finite graph, and a reproducible prediction", () => {
  assert.equal(byId.size, labs.length);
  assert.deepEqual(Object.keys(hints).sort(), labs.map((l) => l.id).sort());
  assert.deepEqual(Object.keys(answers).sort(), labs.map((l) => l.id).sort());
  for (const lab of labs) {
    const solution = answers[lab.id];
    assert.equal(solution.length, lab.knobs.length);
    solution.forEach((v, i) => {
      const k = lab.knobs[i];
      assert.ok(v >= k.min && v <= k.max, lab.id);
      close((v - k.min) / k.step, Math.round((v - k.min) / k.step));
    });
    assert.equal(run(lab.id, solution).reached, true, lab.id);
    const start = lab.knobs.map((k) => k.start);
    assert.equal(run(lab.id, start).reached, false, lab.id);
    for (const v of [
      start,
      solution,
      ...Array.from({ length: 2 ** lab.knobs.length }, (_, j) =>
        lab.knobs.map((k, i) => (j & (1 << i) ? k.max : k.min)),
      ),
    ]) {
      const out = run(lab.id, v);
      assert.ok(
        out.plot.x[1] > out.plot.x[0] && out.plot.y[1] > out.plot.y[0],
        lab.id,
      );
      for (const series of out.plot.series) {
        assert.ok(
          series.points.every((row) => row.every(Number.isFinite)),
          lab.id,
        );
      }
      assert.ok(out.metrics.length >= 2 && out.note && lab.aim, lab.id);
    }
    const q = nextPrediction(lab, start, 41709, makeRng, 0);
    assert.ok(q, lab.id);
    assert.notDeepEqual(q.changed, start, lab.id);
    assert.equal(q.direction, Math.sign(q.after.n - q.before.n));
    assert.deepEqual(run(lab.id, start), run(lab.id, start), lab.id);
  }
  for (const trail of trails)
    for (const id of trail.ids) assert.ok(byId.has(id), id);
});
test("pinball follows one Bernoulli branch per peg and matches its model", () => {
  const rng = makeRng(3168);
  for (const [n, p] of [
    [3, 0],
    [12, 1],
    [8, 0.75],
    [7, 0.25],
  ]) {
    const mass = run("galton", [100 * p, n]).plot.pegboard.mass,
      counts = Array(n + 1).fill(0);
    close(
      mass.reduce((a, b) => a + b, 0),
      1,
    );
    for (let j = 0; j < 20000; j++) {
      const path = pegPath(n, p, rng);
      assert.equal(path.length, n + 1);
      for (let k = 1; k < path.length; k++)
        assert.ok(path[k] === path[k - 1] || path[k] === path[k - 1] + 1);
      counts[path.at(-1)]++;
    }
    counts.forEach((v, k) => close(v / 20000, mass[k], 0.016));
  }
});
test("sampling, selection and inference agree with numerical reference examples", () => {
  const m = (id, settings, i) => run(id, settings).metrics[i][1];
  assert.equal(m("bayes", [10, 10], 2), "50.0%");
  assert.equal(m("birthday", [23], 0), "50.7%");
  assert.equal(m("simpson", [10, 90], 2), "49.5% / 75.5%");
  assert.equal(m("survival", [1], 0), "20.0%");
  assert.equal(m("survival", [11], 0), "33.3%");
  assert.equal(m("ci-proportion", [0, 20], 2), "0.0% to 16.1%");
  assert.equal(m("welch", [1, 20], 1), "38.0");
  assert.equal(m("welch", [1, 20], 2), "0.0654");
  assert.equal(m("pvalue", [1.95], 1), "0.0512");
  assert.equal(m("permutation", [8], 1), "0.0286");
  assert.equal(m("family-pareto", [1.5], 3), "∞");
  assert.equal(m("family-pareto", [1], 2), "∞");
  assert.equal(m("family-pareto", [1], 3), "Undefined");
  assert.equal(m("family-cauchy", [2], 2), "Undefined");
  assert.equal(m("posterior", [15, 10], 0), "0.625");
  assert.equal(m("auc", [1.5, 3], 2), "0.983");
  assert.equal(m("pca", [30], 1), "80.0%");
  assert.equal(m("pca", [-60], 1), "20.0%");
  assert.equal(m("did", [0.5, 1.5], 0), "2.00");
  assert.equal(m("attenuation", [1], 1), "1.00");
  assert.equal(m("degrees-freedom", [1, 2], 2), "7.00");
  assert.equal(m("ridge", [6], 0), "1.00");
  assert.equal(m("ci-proportion", [0, 0], 2), "No observations");
});
test("confidence nets cover at their stated rate and their endpoints explain the color", () => {
  let hits = 0,
    total = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const res = run("coverage", [95, 25], seed);
    for (const series of res.plot.series)
      for (const [lo, , hi] of series.points) {
        const covered = lo <= 0 && hi >= 0;
        assert.equal(covered, series.color === 0);
        if (covered) hits++;
        total++;
      }
  }
  close(hits / total, 0.95, 0.008);
});
test("design and prediction models match analytic targets and exact stopped paths", () => {
  const m = (id, v, i) => run(id, v).metrics[i][1];
  assert.equal(m("allocation", [45], 1), "0.258");
  assert.equal(m("vif", [0.8], 0), "2.78");
  assert.equal(m("clusters", [0.2, 11], 2), "36.7");
  assert.equal(m("pooling", [4, 1], 0), "50.0%");
  assert.equal(m("predictive", [5, 12], 2), "2.00");
  assert.equal(m("calibration", [75], 0), "0.1875");
  const model = run("predictive", [5, 12]).plot.series[0].points;
  close(
    model.reduce((sum, [, p]) => sum + p, 0),
    1,
  );
  close(
    model.reduce((sum, [k, p]) => sum + (k - 6) ** 2 * p, 0),
    6,
  );
  for (const n of [6, 10, 14]) {
    let cross = 0;
    for (let i = 0; i < 2 ** n; i++) {
      let heads = 0;
      for (let j = 1; j <= n; j++) {
        heads += (i >> (j - 1)) & 1;
        let choose = 1,
          tail = 0;
        for (let k = 0; k <= j; k++) {
          if (k >= heads) tail += choose / 2 ** j;
          choose = (choose * (j - k)) / (k + 1);
        }
        if (tail <= 0.05) {
          cross++;
          break;
        }
      }
    }
    close(run("peeking", [n]).plot.series[0].points.at(-1)[1], cross / 2 ** n);
  }
  const training = Array.from({ length: 11 }, (_, d) =>
    Number(m("validation", [d], 0)),
  );
  training.slice(1).forEach((loss, i) => assert.ok(loss <= training[i]));
});
