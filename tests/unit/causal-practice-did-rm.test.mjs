import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  analyzeDidRm,
  csvForDidRm,
  didRmDoFile,
  DID_RM_DEFAULTS,
  fitDidRmEventStudy,
  generateDidRmData,
  parseDidRmCsv,
  summarizeDidRmData,
} from "../../src/lib/causal-practice/did-relative-magnitude.mjs";

const csv = await readFile("public/data/causal-practice/did-rm-sensitivity-v1.csv", "utf8");
const doFile = await readFile("public/data/causal-practice/did-rm-sensitivity-v1.do", "utf8");
const manifest = JSON.parse(await readFile("public/data/causal-practice/did-rm-sensitivity-v1.json", "utf8"));
const rows = parseDidRmCsv(csv);

test("the deterministic event-study data have known truth and omit potential outcomes from the student file", () => {
  const generated = generateDidRmData();
  assert.deepEqual(generated, generateDidRmData());
  assert.equal(rows.length, 480);
  assert.equal(new Set(rows.map((row) => row.county_id)).size, 240);
  assert.equal(new Set(rows.map((row) => row.state_id)).size, 48);
  assert.equal(new Set(rows.filter((row) => row.treated).map((row) => row.state_id)).size, 20);
  assert.ok(generated.every((row) => Object.hasOwn(row, "untreated_change")));
  assert.ok(rows.every((row) => !Object.hasOwn(row, "untreated_change") && !Object.hasOwn(row, "treatment_effect")));
  assert.equal(csvForDidRm(generated), csv);
  const truth = summarizeDidRmData(generated);
  assert.ok(Math.abs(truth.betaPre - truth.samplePreTrendGap) < 1e-10);
  assert.ok(Math.abs(truth.betaPost - (truth.sampleTreatmentEffect + truth.samplePostTrendGap)) < 1e-10);
  assert.ok(truth.sampleMbarTruth > 0);
  assert.ok(DID_RM_DEFAULTS.treatmentEffect === 0.75);
});

test("the hosted manifest records exact hashes, the one-pre/one-post restriction, and the conservative method ceiling", async () => {
  const hash = (value) => createHash("sha256").update(value).digest("hex");
  const generator = await readFile("src/lib/causal-practice/did-relative-magnitude.mjs");
  const builder = await readFile("scripts/causal-practice/build-did-rm-data.mjs");
  assert.equal(manifest.sha256.csv, hash(csv));
  assert.equal(manifest.sha256.doFile, hash(doFile));
  assert.equal(manifest.sha256.generator, hash(generator));
  assert.equal(manifest.sha256.extractionScript, hash(builder));
  assert.match(manifest.model.sensitivity, /Mbar/);
  assert.match(manifest.model.inference, /not the HonestDiD package/i);
  assert.equal(manifest.sample.observations, 480);
});

test("the event-study regression and reported post coefficient use the same state-clustered model as the browser do-file", () => {
  const fit = fitDidRmEventStudy(rows);
  const cells = summarizeDidRmData(rows);
  assert.equal(fit.observations, 480);
  assert.equal(fit.counties, 240);
  assert.equal(fit.states, 48);
  assert.equal(fit.treatedStates, 20);
  assert.equal(fit.df, 47);
  assert.ok(Math.abs(fit.betaPre - cells.betaPre) < 1e-8);
  assert.ok(Math.abs(fit.betaPost - cells.betaPost) < 1e-8);
  assert.match(doFile, /regress change_y treated post treated_post, vce\(cluster state_id\)/);
  assert.match(doFile, /lincom treated \+ treated_post/);
  assert.match(didRmDoFile(), /isid county_id post/);
});

test("the relative-magnitude set is beta-post plus or minus Mbar times the pre-period gap", () => {
  const fit = fitDidRmEventStudy(rows);
  const zero = analyzeDidRm(rows, 0);
  const one = analyzeDidRm(rows, 1);
  const two = analyzeDidRm(rows, 2);
  assert.equal(zero.plugIn.lower, fit.betaPost);
  assert.equal(zero.plugIn.upper, fit.betaPost);
  assert.ok(Math.abs(one.plugIn.lower - (fit.betaPost - Math.abs(fit.betaPre))) < 1e-12);
  assert.ok(Math.abs(two.plugIn.upper - (fit.betaPost + 2 * Math.abs(fit.betaPre))) < 1e-12);
  assert.ok(two.plugIn.lower <= one.plugIn.lower);
  assert.ok(two.plugIn.upper >= one.plugIn.upper);
  assert.ok(one.projected.lower <= one.plugIn.lower);
  assert.ok(one.projected.upper >= one.plugIn.upper);
  assert.ok(Math.abs(zero.projected.lower - zero.postRectangle.lower) < 1e-12);
  assert.ok(Math.abs(zero.projected.upper - zero.postRectangle.upper) < 1e-12);
  assert.equal(one.inferenceLabel.includes("not the HonestDiD package"), true);
  assert.throws(() => analyzeDidRm(rows, -0.1), RangeError);
  assert.throws(() => parseDidRmCsv("not the header\n"), /header/);
});
