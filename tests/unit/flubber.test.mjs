import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../../src/lib/distributions.mjs";
import {
  blend,
  initialState,
  makeModel,
  moments,
  packState,
  setupLinkState,
  stroke,
} from "../../src/lib/flubber.mjs";

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(
    Math.abs(actual - expected) < tolerance,
    actual + " vs " + expected,
  );
}
test("normal, t and one-df Pearson reference tails at their five-percent gates", () => {
  for (const [family, side, cut] of [
    ["normal", "right", 1.644853627],
    ["t", "both", 2.776445105],
    ["chisq", "right", 3.841458821],
  ]) {
    near(makeModel({ ...initialState(family), side, cut }).probability, 0.05);
  }
});
test("polling thresholds include atoms, both tails meet once at the center, and SE halves at n=200", () => {
  const s = initialState("poll");
  s.params.n = 20;
  s.cut = 50;
  near(makeModel(s).probability, 0.5880985260009766);
  s.side = "both";
  near(makeModel(s).probability, 1);
  s.cut = 60;
  near(makeModel(s).probability, 0.5034446716308594);
  s.params.n = 50;
  const sd = moments(s).sd;
  s.params.n = 200;
  near(moments(s).sd, sd / 2);
});
test("undefined and infinite moments stay distinct", () => {
  const s = initialState("t");
  s.params.df = 1;
  assert.ok(Number.isNaN(moments(s).mean));
  s.params.df = 2;
  assert.equal(moments(s).sd, Infinity);
  s.params.df = 3;
  assert.ok(Number.isNaN(moments(s).skew));
  assert.equal(moments(s).kurt, Infinity);
  s.params.df = 5;
  near(moments(s).kurt, 9);
  assert.deepEqual(moments(initialState("chisq")), {
    mean: 1,
    sd: Math.SQRT2,
    skew: Math.sqrt(8),
    kurt: 15,
  });
});
test("mixture moments include within-blob variance and fourth moments", () => {
  const s = initialState("mix");
  s.blobs = [
    { mu: -1, sigma: 1, mass: 1 },
    { mu: 1, sigma: 1, mass: 1 },
  ];
  const m = moments(s);
  near(m.mean, 0);
  near(m.sd, Math.SQRT2);
  near(m.skew, 0);
  near(m.kurt, 2.5);
  s.blobs = blend("comet");
  assert.ok(moments(s).skew > 1);
  const model = makeModel(s),
    rng = makeRng(43);
  let hits = 0;
  for (let i = 0; i < 50000; i++) hits += model.contains(model.sample(rng));
  near(hits / 50000, model.probability, 0.006);
});
test("balanced distant brush strokes increase kurtosis while preserving the mean", () => {
  const s = initialState("paint");
  stroke(s.blobs, -4, 1);
  stroke(s.blobs, 4, 1);
  near(moments(s).mean, 0);
  assert.ok(moments(s).kurt > 5);
  const restored = setupLinkState(JSON.parse(JSON.stringify(packState(s))));
  near(moments(restored).kurt, moments(s).kurt, 1e-6);
  for (let i = 0; i < 500; i++) stroke(s.blobs, 0, -1);
  assert.ok(s.blobs.every((b) => b.mass >= 0));
  assert.ok(Number.isFinite(moments(s).sd));
});
test("shared links reject unknown models and bound invalid shape inputs", () => {
  assert.equal(setupLinkState({ family: "toString" }), null);
  const s = setupLinkState({
    family: "poll",
    params: { n: -200 },
    cut: 500,
    side: "outside",
  });
  assert.equal(s.params.n, 20);
  assert.equal(s.cut, 90);
  assert.equal(s.side, "right");
});
