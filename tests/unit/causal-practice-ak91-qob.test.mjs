import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ak91QobArDoFile, ak91QobBrowserDoFile } from '../../src/lib/causal-practice/ak91-qob.mjs';
import { sitemapStaticRoutes } from '../../src/data/navigation.mjs';

const read = path => readFile(new URL(path, import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

test('AK QOB manifest binds the public data and replication artifacts', async () => {
  const manifest = JSON.parse((await read('../../public/data/causal-practice/ak91-qob-1930-39-v1.json')).toString());
  assert.equal(manifest.observations, 329509);
  assert.equal(manifest.provenance.archive, 'Angrist Data Archive, MIT');
  assert.equal(manifest.provenance.source_archive_sha256, '0b6c505e52fd6c9f6194c356c91688acf2f8937b5023a84e754e942c9a2f2dcc');
  for (const artifact of [manifest.artifacts.csv, manifest.artifacts.birth_year_quarter_cells, manifest.artifacts.model_results, manifest.artifacts.stata_do_file, manifest.artifacts.ar_candidate_do_file]) {
    const bytes = await read(`../../public${artifact.path}`);
    assert.equal(sha256(bytes), artifact.sha256, artifact.path);
  }
});

test('hosted individual sample retains the documented cohort and age construction', async () => {
  const csv = (await read('../../public/data/causal-practice/ak91-qob-1930-39-v1.csv')).toString();
  const [header, ...rows] = csv.trimEnd().split('\n');
  assert.equal(header, 'lwklywge,educ,yob,qob,ageq');
  assert.equal(rows.length, 329509);
  const cellCounts = new Map();
  for (const line of rows) {
    const fields = line.split(',').map(Number);
    assert.equal(fields.length, 5);
    const [wage, educ, yob, qob, ageq] = fields;
    assert.ok(Number.isFinite(wage) && Number.isFinite(educ));
    assert.ok(yob >= 30 && yob <= 39);
    assert.ok(qob >= 1 && qob <= 4);
    assert.ok(Math.abs(ageq - (80 - yob - 0.25 * (qob - 1))) < 1e-9);
    const cell = `${yob}-${qob}`;
    cellCounts.set(cell, (cellCounts.get(cell) || 0) + 1);
  }
  assert.equal(cellCounts.size, 40);
  assert.ok([...cellCounts.values()].every(count => count > 0));
});

test('reported estimates match the archived calculation results', async () => {
  const results = JSON.parse((await read('../../public/data/causal-practice/ak91-qob-1930-39-results-v1.json')).toString());
  assert.equal(results.models.common_quarter.first_stage.excluded_df, 3);
  assert.ok(Math.abs(results.models.common_quarter.first_stage.F - 32.2691768) < 1e-6);
  assert.equal(results.models.quarter_by_year.first_stage.excluded_df, 30);
  assert.ok(Math.abs(results.models.quarter_by_year.first_stage.F - 4.9070689) < 1e-6);
  assert.equal(results.models.table_v_age_adjusted.first_stage.excluded_df, 28);
  assert.ok(Math.abs(results.models.table_v_age_adjusted.first_stage.F - 1.6135323) < 1e-6);
  assert.ok(Math.abs(results.models.table_v_age_adjusted.iv.estimate - 0.0759995814) < 1e-9);
  assert.ok(Math.abs(results.models.table_v_age_adjusted.iv.se - 0.0289656119) < 1e-9);
});

test('practice, worksheet, and instructor key routes expose the intended content and indexing', async () => {
  assert.ok(sitemapStaticRoutes().includes('/econometrics/practice/ak91-qob/'));
  const [page, worksheet, key, pdfScript, registry, runtime] = await Promise.all([
    read('../../src/pages/econometrics/practice/ak91-qob.astro').then(String),
    read('../../src/pages/econometrics/practice/ak91-qob-handout.astro').then(String),
    read('../../src/pages/econometrics/practice/ak91-qob-key.astro').then(String),
    read('../../scripts/causal-practice/render-pdfs.mjs').then(String),
    read('../../src/pages/econometrics/practice/index.astro').then(String),
    read('../../src/scripts/causal-practice/ak91-qob.mjs').then(String),
  ]);
  assert.match(page, /data-ak-console/);
  assert.match(page, /data-ak-ar-console/);
  assert.match(page, /data-ak-beta-slider/);
  assert.match(page, /ak91-qob-ar-beta-008-v1\.do/);
  assert.match(worksheet, /noindex/);
  assert.match(worksheet, /Parallel|Anderson–Rubin/);
  assert.doesNotMatch(worksheet, /0\.075999|1\.613532/);
  assert.match(key, /noindex/);
  assert.match(key, /0\.075999|0\.07600/);
  assert.match(key, /28/);
  assert.match(key, /0\.01923, 0\.13277/);
  assert.match(pdfScript, /ak91-qob-key-v1\.pdf/);
  assert.match(registry, /ak91-qob/);
  assert.match(runtime, /csvUrl: AK91_QOB_CSV/);
  assert.match(runtime, /candidateBeta = Number\(event\.currentTarget\.value\)/);
  assert.match(runtime, /ak91QobArDoFile\(candidateBeta\)/);
});

test('statistical package scripts preserve the three first stages and weak-IV-robust candidate test', async () => {
  const [doFile, arFile, lib] = await Promise.all([
    read('../../public/data/causal-practice/ak91-qob-1930-39-v1.do').then(String),
    read('../../public/data/causal-practice/ak91-qob-ar-beta-008-v1.do').then(String),
    read('../../src/lib/causal-practice/ak91-qob.mjs').then(String),
  ]);
  assert.match(doFile, /ibn\.yob#ib4\.qob/);
  assert.match(doFile, /estat firststage/);
  assert.match(doFile, /estat overid/);
  assert.match(arFile, /vce\(robust\)/);
  assert.match(arFile, /testparm ibn\.yob#ib4\.qob/);
  assert.match(lib, /AK91_QOB_CSV/);
  assert.match(ak91QobBrowserDoFile('common_quarter'), /ib4\.qob/);
  assert.match(ak91QobBrowserDoFile('quarter_by_year'), /ibn\.yob#ib4\.qob/);
  assert.match(ak91QobBrowserDoFile('table_v_age_adjusted'), /ageqsq/);
  assert.match(ak91QobArDoFile(0.065), /lwklywge - \(0\.065\)\*educ/);
  assert.throws(() => ak91QobBrowserDoFile('unknown'), RangeError);
});
