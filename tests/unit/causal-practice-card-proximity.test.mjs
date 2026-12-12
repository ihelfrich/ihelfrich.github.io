import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseCardCsv, summarizeCardProximity, renderCardCoefficientPlot, cardProximityDoFile } from '../../src/lib/causal-practice/card-proximity.mjs';

const csv = await readFile('public/data/causal-practice/card-proximity-v1.csv', 'utf8');
const rows = parseCardCsv(csv);

test('author extract retains all rows and identifies the wage-observed analytic sample', () => {
  assert.equal(rows.length, 3613);
  assert.equal(rows[0].id, 2);
  assert.equal(rows.at(-1).id, 5225);
  assert.equal(rows.filter(row => Number.isFinite(row.lwage76)).length, 3010);
  assert.equal(rows.filter(row => Number.isFinite(row.wage76)).length, 3017);
  assert.equal(rows.filter(row => row.lwage76 === null).length, 603);
});

test('Card baseline reconstruction matches the published Table 2 and Table 4 estimates', () => {
  const result = summarizeCardProximity(rows, true);
  assert.equal(result.observations, 3010);
  assert.ok(Math.abs(result.ols.estimate - 0.073) < 0.001);
  assert.ok(Math.abs(result.ols.se - 0.004) < 0.001);
  assert.ok(Math.abs(result.cardPublishedIv.estimate - 0.132) < 0.001);
  assert.ok(Math.abs(result.cardPublishedIv.se - 0.049) < 0.001);
  assert.ok(Math.abs(result.firstStage.estimate - 0.322) < 0.001);
  assert.ok(Math.abs(result.reducedForm.estimate - 0.045) < 0.001);
});

test('single-instrument Panel A estimate equals the adjusted Wald ratio', () => {
  const result = summarizeCardProximity(rows, true);
  assert.ok(Math.abs(result.singleIv.estimate - result.waldRatio.estimate) < 1e-8);
  assert.ok(Math.abs(result.waldRatio.estimate - 0.1404) < 0.001);
  assert.ok(Math.abs(result.singleIv.estimate - result.cardPublishedIv.estimate) > 0.005);
});

test('family-control switch recomputes each estimator from source rows', () => {
  const withFamily = summarizeCardProximity(rows, true);
  const withoutFamily = summarizeCardProximity(rows, false);
  assert.ok(Math.abs(withFamily.ols.estimate - withoutFamily.ols.estimate) > 0.001);
  assert.ok(Math.abs(withFamily.firstStage.estimate - withoutFamily.firstStage.estimate) > 0.001);
  assert.ok(Math.abs(withFamily.cardPublishedIv.estimate - withoutFamily.cardPublishedIv.estimate) > 0.005);
});

test('the statistical package handoff includes the source-sample audit and Card instrument set', () => {
  assert.match(cardProximityDoFile, /import delimited using "card-proximity-v1\.csv"/);
  assert.match(cardProximityDoFile, /count if !missing\(lwage76\)/);
  assert.match(cardProximityDoFile, /regress ed76 nearc4[^\n]+if !missing\(lwage76\)/);
  assert.match(cardProximityDoFile, /regress lwage76 nearc4[^\n]+if !missing\(lwage76\)/);
  assert.match(cardProximityDoFile, /ivregress 2sls lwage76 \(ed76 exp76 exp762 = nearc4 age76 age762\)/);
  assert.match(cardProximityDoFile, /do not read the continuous-schooling estimate as the binary-treatment LATE/i);
});

test('coefficient graphic labels uncertainty and the actual three estimates', () => {
  const plot = renderCardCoefficientPlot(summarizeCardProximity(rows, true));
  assert.match(plot, /homoskedastic 95 percent intervals/i);
  assert.match(plot, /Panel A · Wald \/ 2SLS/);
  assert.match(plot, /Card baseline · 2SLS/);
});
