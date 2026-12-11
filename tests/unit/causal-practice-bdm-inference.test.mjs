import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import {
  csvForBdmPlacebo,
  drawPlaceboLaw,
  fitPlaceboDid,
  simulatePlaceboLaws,
  stataDoFile,
  studentTwoSidedP,
} from '../../src/lib/causal-practice/bdm-inference.mjs';

const csvText = await fs.readFile('public/data/causal-practice/bdm-cps-state-year-v1.csv', 'utf8');
const manifest = JSON.parse(await fs.readFile('public/data/causal-practice/bdm-cps-state-year-v1.json', 'utf8'));
const [headerLine, ...lines] = csvText.trimEnd().split('\n');
const header = headerLine.split(',').map(value => value.replace(/^"|"$/g, ''));
const rows = lines.map(line => Object.fromEntries(line.split(',').map((value, index) => [
  header[index], index === 1 ? value.replace(/^"|"$/g, '') : Number(value),
])));

test('CPS state-year panel checksum, sample, and source boundary match the manifest', () => {
  assert.equal(createHash('sha256').update(csvText).digest('hex'), manifest.sha256);
  assert.equal(Buffer.byteLength(csvText), manifest.bytes);
  assert.equal(rows.length, 1050);
  assert.equal(new Set(rows.map(row => row.state)).size, 50);
  assert.equal(new Set(rows.map(row => row.year)).size, 21);
  assert.equal(rows.filter(row => row.year === 1979).length, 50);
  assert.equal(rows.filter(row => row.year === 1999).length, 50);
  assert.equal(Math.min(...rows.map(row => row.women_in_cell)), 111);
  assert.equal(Math.max(...rows.map(row => row.women_in_cell)), 2053);
  assert.equal(manifest.sample.individual_records, 490509);
  assert.equal(manifest.sample.weights, 'Unweighted; the prepared upstream extract contains no CPS earnings weights.');
  assert.match(manifest.limits.join(' '), /not a reproduction.*Table II/i);
  assert.match(manifest.provenance.upstream_replication.redistribution_note, /permission/i);
  assert.equal(manifest.provenance.upstream_replication.commit, '3803fef98c1355c0e1d5402ffbbd8b4df86216a9');
});

test('Student-t tails match reference values', () => {
  assert.equal(studentTwoSidedP(0, 49), 1);
  assert.ok(Math.abs(studentTwoSidedP(1, 1) - 0.5) < 1e-12);
  assert.ok(Math.abs(studentTwoSidedP(2, 1) - 0.2951672353008665) < 1e-12);
  assert.ok(Math.abs(studentTwoSidedP(2.009575, 49) - 0.05) < 2e-6);
});

test('seed 1 model matches independent R OLS and clustered-variance checks', () => {
  const law = drawPlaceboLaw(rows, { treatedStates: 25, firstYear: 1985, lastYear: 1995, seed: 1 });
  assert.equal(law.adoptionYear, 1994);
  assert.equal(law.treatedStates.length, 25);
  const fit = fitPlaceboDid(rows, 'age_adjusted_log_weekly_earnings', law.assignment);
  assert.equal(fit.observations, 1050);
  assert.equal(fit.states, 50);
  assert.equal(fit.years, 21);
  assert.equal(fit.df, 979);
  assert.equal(fit.dfCluster, 49);
  assert.ok(Math.abs(fit.estimate - (-0.03669651655531549)) < 1e-12);
  assert.ok(Math.abs(fit.seIid - 0.008134951603705086) < 1e-12);
  assert.ok(Math.abs(fit.seHC1 - 0.008158931200344182) < 1e-12);
  assert.ok(Math.abs(fit.seCluster - 0.0184520961414421) < 1e-12);
  assert.ok(fit.pIid < 0.05);
  assert.ok(fit.pCluster > 0.05);
});

test('500 placebo laws show the inference contrast and finite Monte Carlo uncertainty', () => {
  const result = simulatePlaceboLaws(rows, { reps: 500, seed: 1 });
  assert.deepEqual(result.rates, { iid: 0.424, hc1: 0.418, stateCluster: 0.048 });
  assert.equal(result.observed.permutationExceedances, 36);
  assert.ok(Math.abs(result.observed.riP - 37 / 501) < 1e-15);
  assert.ok(result.intervals.stateCluster[0] < result.rates.stateCluster);
  assert.ok(result.intervals.stateCluster[1] > result.rates.stateCluster);
  assert.ok(result.intervals.stateCluster[1] < result.intervals.iid[0]);
});

test('Console handoff retains the drawn law and runs conventional, HC1, and state-clustered models', () => {
  const assigned = csvForBdmPlacebo(rows, { treatedStates: 25, firstYear: 1985, lastYear: 1995, seed: 1 });
  assert.equal(assigned.trimEnd().split('\n').length, 1051);
  assert.match(assigned.split('\n')[0], /law_post$/);
  assert.equal(assigned.trimEnd().split('\n').slice(1).filter(line => line.endsWith(',1')).length, 25 * 6);
  const commands = stataDoFile('example.csv');
  assert.equal((commands.match(/^areg /gm) || []).length, 3);
  assert.match(commands, /vce\(robust\)/);
  assert.match(commands, /law_post.*vce\(cluster state\)/);
  assert.match(commands, /not a Table II replication/i);
});

test('model rejects duplicate, unbalanced, and unsupported placebo inputs', () => {
  assert.throws(() => fitPlaceboDid(rows.slice(1), 'age_adjusted_log_weekly_earnings', Array(rows.length - 1).fill(0)), /balanced/);
  const duplicate = [...rows, rows[0]];
  assert.throws(() => fitPlaceboDid(duplicate, 'age_adjusted_log_weekly_earnings', Array(duplicate.length).fill(0)), /balanced|one row/);
  assert.throws(() => drawPlaceboLaw(rows, { treatedStates: 1, seed: 1 }), /at least two/);
  assert.throws(() => drawPlaceboLaw(rows, { treatedStates: 25, seed: -1 }), /seed/);
});

test('the public lab is indexable while student worksheet and answer key stay noindex', async () => {
  const { sitemapStaticRoutes } = await import('../../src/data/navigation.mjs');
  const lab = await fs.readFile('src/pages/econometrics/practice/bdm-inference.astro', 'utf8');
  const handout = await fs.readFile('src/pages/econometrics/practice/bdm-inference-handout.astro', 'utf8');
  const key = await fs.readFile('src/pages/econometrics/practice/bdm-inference-key.astro', 'utf8');
  assert.ok(sitemapStaticRoutes().includes('/econometrics/practice/bdm-inference/'));
  assert.ok(!sitemapStaticRoutes().includes('/econometrics/practice/bdm-inference-handout/'));
  assert.ok(!sitemapStaticRoutes().includes('/econometrics/practice/bdm-inference-key/'));
  assert.match(lab, /does not reproduce Table II|not a Table II/i);
  assert.match(handout, /noindex/);
  assert.match(key, /noindex/);
});
