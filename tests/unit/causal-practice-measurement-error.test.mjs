import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { DEFAULT_MEASUREMENT_ERROR, generateMeasurementErrorData, csvForMeasurementError, summarizeMeasurementError, stataDoFile } from '../../src/lib/causal-practice/measurement-error.mjs';

test('repeated-measurement samples reproduce and the hosted schema omits latent variables', () => {
  const rows = generateMeasurementErrorData();
  assert.deepEqual(rows, generateMeasurementErrorData());
  assert.equal(rows.length, 600);
  const csv = csvForMeasurementError(rows);
  assert.deepEqual(csv.split('\n')[0].split(','), ['id', 'measurement1', 'measurement2', 'outcome']);
  assert.doesNotMatch(csv, /latentExposure|measurementError/);
});

test('classical measurement error attenuates OLS while an independent second measure identifies tau', () => {
  const p = { ...DEFAULT_MEASUREMENT_ERROR };
  const s = summarizeMeasurementError(generateMeasurementErrorData(p), p);
  assert.equal(s.olsTarget, 1);
  assert.equal(s.ivTarget, 2);
  assert.equal(s.firstStageTarget, 0.5);
  assert.ok(Math.abs(s.ols.estimate - 1) < 0.12);
  assert.ok(Math.abs(s.iv.estimate - 2) < 0.2);
  assert.ok(Math.abs(s.iv.se - 0.145281) < 0.00001, '2SLS robust SE matches Econometrics Kit command workspace output');
  assert.ok(s.iv.firstStageF > 100);
  assert.ok(s.ols.se > 0 && s.iv.se > 0);
  const noisy = { ...p, variance: 20 };
  const weak = summarizeMeasurementError(generateMeasurementErrorData(noisy), noisy);
  assert.ok(weak.iv.firstStageF < 5);
  assert.ok(weak.iv.se > s.iv.se * 5);
});

test('correlated measurement errors violate exclusion and change the IV target', () => {
  const p = { ...DEFAULT_MEASUREMENT_ERROR, variance: 2, rho: 0.5 };
  const s = summarizeMeasurementError(generateMeasurementErrorData(p), p);
  assert.equal(s.olsTarget, 2 / 3);
  assert.equal(s.ivTarget, 1);
  assert.equal(s.firstStageTarget, 2 / 3);
  assert.ok(Math.abs(s.iv.estimate - 1) < 0.15);
});

test('statistical package code uses actual 2SLS and reports the first stage separately', () => {
  const code = stataDoFile();
  assert.match(code, /regress outcome measurement1, vce\(robust\)/);
  assert.match(code, /regress measurement1 measurement2, vce\(robust\)/);
  assert.match(code, /ivregress 2sls outcome \(measurement1 = measurement2\), vce\(robust\)/);
  assert.throws(() => generateMeasurementErrorData({ variance: 0 }), /variance/);
  assert.throws(() => generateMeasurementErrorData({ rho: 0.9 }), /correlation/);
});

test('hosted dataset manifest checksum matches the observed CSV', async () => {
  const csv = await fs.readFile('public/data/causal-practice/measurement-error-known-truth-v1.csv');
  const manifest = JSON.parse(await fs.readFile('public/data/causal-practice/measurement-error-known-truth-v1.json', 'utf8'));
  assert.equal(createHash('sha256').update(csv).digest('hex'), manifest.sha256);
  assert.equal(manifest.license, 'CC0-1.0');
  assert.equal(manifest.observations, 600);
  assert.equal(manifest.omittedFromCsv.includes('latentExposure'), true);
  assert.match(manifest.populationTargets.ivSlope, /ρ/);
});

test('Console handoff, practice route, and paper-reading prompt are present', async () => {
  const bridge = await fs.readFile('public/causal-practice-import.js', 'utf8');
  assert.match(bridge, /'measurement-error': '\/econometrics\/practice\/measurement-error\//);
  assert.match(bridge, /measurement-error practice/i);
  const { sitemapStaticRoutes } = await import('../../src/data/navigation.mjs');
  assert.ok(sitemapStaticRoutes().includes('/econometrics/practice/measurement-error/'));
  const page = await fs.readFile('src/pages/econometrics/practice/measurement-error.astro', 'utf8');
  assert.match(page, /Griliches and Hausman/);
  assert.match(page, /Bound, Brown, and Mathiowetz/);
  assert.match(page, /not a reproduction/);
});
