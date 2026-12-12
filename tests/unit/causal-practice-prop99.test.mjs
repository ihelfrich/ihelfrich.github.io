import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { sitemapStaticRoutes } from '../../src/data/navigation.mjs';
import { parseProp99Csv, plotProp99, prop99DoFile, PROP99_PUBLISHED_WEIGHTS, summarizeProp99 } from '../../src/lib/causal-practice/prop99.mjs';

const dataPath = 'public/data/causal-practice/smoking-prop99-v1.csv';

test('the archived panel has 39 balanced state histories and preserves source missingness', async () => {
  const csv = await readFile(dataPath, 'utf8');
  const rows = parseProp99Csv(csv);
  assert.equal(rows.length, 1209);
  assert.deepEqual([...new Set(rows.map(row => row.year))], Array.from({ length: 31 }, (_, i) => 1970 + i));
  assert.equal(new Set(rows.map(row => row.state)).size, 39);
  assert.equal(rows.filter(row => row.state === 'California').length, 31);
  assert.equal(rows.filter(row => row.cigsale === null).length, 0);
  assert.equal(rows.filter(row => row.lnincome === null).length, 195);
  assert.equal(rows.filter(row => row.beer === null).length, 663);
  assert.equal(rows.filter(row => row.age15to24 === null).length, 390);
  assert.ok(Math.abs(rows.find(row => row.state === 'New Hampshire' && row.year === 1970).cigsale - 265.700012207031) < 1e-10);
});

test('published Table 2 weights reproduce the online baseline', async () => {
  const rows = parseProp99Csv(await readFile(dataPath, 'utf8'));
  assert.equal(Object.values(PROP99_PUBLISHED_WEIGHTS).reduce((sum, value) => sum + value, 0), 1);
  const result = summarizeProp99(rows);
  assert.ok(Math.abs(result.preRmse - 1.7576117495) < 1e-8);
  assert.ok(Math.abs(result.averagePostGap + 18.9703497461) < 1e-8);
  assert.ok(Math.abs(result.gap2000 + 25.7257011719) < 1e-8);
  assert.ok(Math.abs(result.postPreMspeRatio - 128.383267209) < 1e-8);
  assert.equal(result.series.find(row => row.year === 1988).year, 1988);
  assert.equal(result.series.find(row => row.year === 1989).year, 1989);
  const shifted = summarizeProp99(rows, { Colorado: 0.4, Connecticut: 0.1, Montana: 0.1, Nevada: 0.2, Utah: 0.2 });
  assert.notEqual(shifted.preRmse, result.preRmse);
  assert.notEqual(shifted.averagePostGap, result.averagePostGap);
  assert.ok(Math.abs(Object.values(shifted.weights).reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
  assert.throws(() => summarizeProp99(rows, { Colorado: 0, Connecticut: 0, Montana: 0, Nevada: 0, Utah: 0 }), /positive weight/);
});

test('published-weight statistical package code builds the counterfactual without claiming a placebo re-estimation', async () => {
  const script = prop99DoFile();
  assert.match(script, /import delimited using "smoking-prop99-v1\.csv", clear stringcols\(1\) asdouble/);
  assert.match(script, /replace donor_weight = 0\.164000000000 if state == "Colorado"/);
  assert.match(script, /bysort year: egen double synthetic_cigsale = total\(weighted_sales\)/);
  assert.match(script, /generate double gap = california - synthetic_cigsale/);
  assert.match(script, /not a re-estimation of the predictor-weight optimization or the paper placebo tests/);
  assert.match(plotProp99(summarizeProp99(parseProp99Csv(await readFile(dataPath, 'utf8')))), /aria-label="California and synthetic California/);
});

test('the manifest verifies data and code and states the upstream license boundary', async () => {
  const csv = await readFile(dataPath);
  const manifest = JSON.parse(await readFile('public/data/causal-practice/smoking-prop99-v1.json', 'utf8'));
  const doFile = await readFile('public/data/causal-practice/smoking-prop99-v1.do');
  const extraction = await readFile('public/data/causal-practice/build-prop99-data.R');
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  assert.equal(hash(csv), manifest.sha256);
  assert.equal(manifest.artifacts.csv.bytes, csv.byteLength);
  assert.equal(hash(doFile), manifest.artifacts.stata_do_file.sha256);
  assert.equal(hash(extraction), manifest.artifacts.extraction_script.sha256);
  assert.equal(manifest.provenance.source_archive_sha256, '046b416b437dd2f3d5610ac6a594db1c941c3cf9c208becfdfed0a76ce553281');
  assert.match(manifest.provenance.upstream_data_terms, /not independently verified/);
  assert.deepEqual(manifest.research.published_donor_weights, PROP99_PUBLISHED_WEIGHTS);
  assert.equal(manifest.research.paper_inference, 'The paper reports that California’s post/pre MSPE ratio is about 130 and exceeds all 38 in-space placebo ratios: 1/39 = 0.026. This set does not recompute the paper’s 39 synthetic-control optimizations or permutation statistic.');
});

test('practice routes, handouts, and level-specific design tasks are connected', async () => {
  assert.ok(sitemapStaticRoutes().includes('/econometrics/practice/prop99-synthetic-control/'));
  const page = await readFile('src/pages/econometrics/practice/prop99-synthetic-control.astro', 'utf8');
  const handout = await readFile('src/pages/econometrics/practice/prop99-synthetic-control-handout.astro', 'utf8');
  const key = await readFile('src/pages/econometrics/practice/prop99-synthetic-control-key.astro', 'utf8');
  const record = await readFile('src/content/datasets/smoking-prop99-v1.md', 'utf8');
  assert.match(page, /15 \/ Real-data case study/);
  assert.match(page, /data-prop99-weight/);
  assert.match(page, /Econometrics Kit command workspace/);
  assert.match(page, /does not recompute those 39 optimizations/);
  assert.match(handout, /Graduate and PhD design audit/);
  assert.match(handout, /1,209/);
  assert.match(key, /rank has p = 1\/\(38 \+ 1\)/);
  assert.match(record, /independent upstream data reuse terms not separately verified/);
});
