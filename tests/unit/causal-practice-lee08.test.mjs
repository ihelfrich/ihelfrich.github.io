import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { sitemapStaticRoutes } from '../../src/data/navigation.mjs';
import { lee08DoFile, parseLee08Csv, plotLee08, summarizeLee08 } from '../../src/lib/causal-practice/lee08.mjs';

const csvPath = 'public/data/causal-practice/lee08-close-election-v1.csv';

test('the hosted Lee data match the source-derived manifest and retain both documented fields', async () => {
  const csv = await readFile(csvPath);
  const manifest = JSON.parse(await readFile('public/data/causal-practice/lee08-close-election-v1.json', 'utf8'));
  const doFile = await readFile('public/data/causal-practice/lee08-close-election-v1.do');
  const extraction = await readFile('public/data/causal-practice/build-lee08-data.R');
  const rows = parseLee08Csv(csv.toString('utf8'));
  assert.equal(createHash('sha256').update(csv).digest('hex'), manifest.sha256);
  assert.deepEqual(manifest.artifacts.csv, { path: '/data/causal-practice/lee08-close-election-v1.csv', bytes: csv.byteLength, sha256: manifest.sha256 });
  assert.equal(createHash('sha256').update(doFile).digest('hex'), manifest.artifacts.stata_do_file.sha256);
  assert.equal(createHash('sha256').update(extraction).digest('hex'), manifest.artifacts.extraction_script.sha256);
  assert.equal(manifest.provenance.source_archive_sha256, '0a1e370e1300b9d5a2771b71ffd8eed8c17d3bf5e777839a872e96fd36e3d73e');
  assert.equal(rows.length, 6558);
  assert.equal(manifest.observations, rows.length);
  assert.deepEqual(Object.keys(rows[0]), ['margin', 'voteshare', 'dem_win']);
  assert.equal(rows.filter(row => row.margin === 0).length, 0);
  assert.equal(rows.filter(row => row.dem_win === 0).length, 2740);
  assert.equal(rows.filter(row => row.dem_win === 1).length, 3818);
});

test('local linear bandwidth estimates and sample sizes reproduce the documented calculations', async () => {
  const rows = parseLee08Csv(await readFile(csvPath, 'utf8'));
  const expected = [
    [0.5, 57, 10.50871],
    [1, 106, 9.56121],
    [2, 231, 9.776309],
    [5, 610, 4.861299],
    [10, 1209, 6.056774],
    [20, 2265, 7.817671]
  ];
  for (const [bandwidth, n, estimate] of expected) {
    const result = summarizeLee08(rows, { bandwidth, degree: 1 }).local;
    assert.equal(result.n, n);
    assert.ok(Math.abs(result.estimate - estimate) < 0.00001, 'bandwidth ' + bandwidth);
  }
});

test('full-sample side-specific polynomial jumps reproduce the sensitivity values', async () => {
  const rows = parseLee08Csv(await readFile(csvPath, 'utf8'));
  const expected = [11.82333, 5.186846, 11.14956, 7.658522];
  for (let degree = 1; degree <= 4; degree++) {
    const result = summarizeLee08(rows, { bandwidth: 2, degree }).global;
    assert.equal(result.n, 6558);
    assert.ok(Math.abs(result.estimate - expected[degree - 1]) < 0.00001, 'degree ' + degree);
  }
});

test('the statistical package handoff uses the selected local window and a separate full-sample polynomial', () => {
  const doFile = lee08DoFile({ bandwidth: 5, degree: 3 });
  assert.match(doFile, /import delimited using "lee08-close-election-v1\.csv", clear asdouble/);
  assert.match(doFile, /regress voteshare dem_win margin win_margin if abs\(margin\) <= 5, vce\(robust\)/);
  assert.match(doFile, /generate double x3 = x\^3/);
  assert.match(doFile, /generate double dem_x3 = dem_win \* x3/);
  assert.match(doFile, /regress voteshare dem_win x x2 x3 dem_x dem_x2 dem_x3, vce\(robust\)/);
  assert.match(doFile, /no district or election identifiers/);
  assert.throws(() => lee08DoFile({ bandwidth: 0, degree: 1 }), /Bandwidth/);
  assert.throws(() => lee08DoFile({ bandwidth: 2, degree: 5 }), /degree/);
});

test('the plot shows the observed close-election data and both sides of the local fit', async () => {
  const rows = parseLee08Csv(await readFile(csvPath, 'utf8'));
  const summary = summarizeLee08(rows, { bandwidth: 2, degree: 2 });
  const svg = plotLee08(rows, summary, 2);
  assert.match(svg, /role="img"/);
  assert.match(svg, /Democratic margin in current election/);
  assert.match(svg, /stroke-dasharray="5 4"/);
  assert.match(svg, /local jump/);
});

test('the public practice sequence indexes the Lee reanalysis route', () => {
  assert.ok(sitemapStaticRoutes().includes('/econometrics/practice/lee08-close-elections/'));
});

test('the dataset record preserves the package license and reduced-sample limits', async () => {
  const page = await readFile('src/content/datasets/lee08-close-election-v1.md', 'utf8');
  assert.match(page, /license: "GPL-3/);
  assert.match(page, /not a full reproduction/);
  assert.match(page, /district identifiers, and election identifiers/);
  assert.match(page, /RDHonest 1\.0\.3/);
});
