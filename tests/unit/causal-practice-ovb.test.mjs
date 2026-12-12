import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { DEFAULT_OVB, csvForOvb, generateOvbData, plotOvb, stataDoFile, summarizeOvb } from '../../src/lib/causal-practice/ovb.mjs';

test('the baseline is reproducible and matches the documented population targets', async () => {
  const first = generateOvbData();
  assert.deepEqual(first, generateOvbData());
  const result = summarizeOvb(first, DEFAULT_OVB);
  assert.equal(result.n, 180);
  assert.equal(result.truth, 2);
  assert.equal(result.naivePopulation, 3.2);
  assert.ok(Math.abs(result.naive.estimate - 3.0254074) < 1e-7);
  assert.ok(Math.abs(result.adjusted.estimate - 1.9662714) < 1e-7);
  assert.ok(result.naive.lower < result.naive.estimate && result.naive.upper > result.naive.estimate);
  assert.ok(result.adjusted.lower < result.adjusted.estimate && result.adjusted.upper > result.adjusted.estimate);
});

test('population bias sign and magnitude equal gamma times rho', () => {
  for (const [gamma, rho, expected] of [[2, .6, 1.2], [-2, .6, -1.2], [2, -.6, -1.2], [-2, -.6, 1.2], [0, .5, 0]]) {
    const params = { tau: 1.5, gamma, rho };
    const result = summarizeOvb(generateOvbData({ ...params, n: 50000, seed: 11 }), params);
    assert.ok(Math.abs(result.naivePopulation - params.tau - expected) < 1e-12);
    assert.ok(Math.abs(result.naive.estimate - result.naivePopulation) < .04);
    assert.ok(Math.abs(result.adjusted.estimate - params.tau) < .04);
  }
});

test('the hosted CSV and manifest agree on the bytes, schema, and known truth', async () => {
  const bytes = await fs.readFile('public/data/causal-practice/ovb-known-truth-v1.csv');
  const manifest = JSON.parse(await fs.readFile('public/data/causal-practice/ovb-known-truth-v1.json', 'utf8'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.sha256);
  const lines = bytes.toString().trim().split('\n');
  assert.equal(lines.length - 1, manifest.observations);
  assert.equal(lines[0], manifest.variables.map(v => v.name).join(','));
  assert.deepEqual(manifest.population, { causalTreatmentEffect: 2, omittedRegressionSlope: 3.2 });
  assert.deepEqual(manifest.runtimeVerification.commands, ['regress outcome treatment', 'regress outcome treatment ability']);
  assert.deepEqual(manifest.runtimeVerification.results.map(row => row.coefficient), [3.025407, 1.966271]);
});

test('download and statistical package handoff reproduce the current DGP settings', () => {
  const parameters = { tau: 1.4, gamma: -2, rho: .3, seed: 99 };
  const csv = csvForOvb(generateOvbData({ ...parameters, n: 180 }));
  assert.match(csv, /^id,treatment,ability,outcome\n/);
  assert.equal(csv.trim().split('\n').length, 181);
  const code = stataDoFile(parameters);
  assert.match(code, /population omitted-regression slope = 0\.80/);
  assert.match(code, /regress outcome treatment\nregress outcome treatment ability/);
  assert.match(plotOvb(generateOvbData({ ...parameters, n: 40 }), summarizeOvb(generateOvbData({ ...parameters, n: 40 }), parameters), parameters), /<svg/);
});
