import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';

test('DLR hosted extract matches its manifest, balanced sample, and licensed source', async () => {
  const csv = await fs.readFile('public/data/causal-practice/dlr-minwage-qcew-v1.csv', 'utf8');
  const manifest = JSON.parse(await fs.readFile('public/data/causal-practice/dlr-minwage-qcew-v1.json', 'utf8'));
  const lines = csv.trimEnd().split('\n');
  const header = lines[0].split(',');
  assert.equal(createHash('sha256').update(csv).digest('hex'), manifest.sha256);
  assert.equal(Buffer.byteLength(csv), manifest.bytes);
  assert.equal(lines.length - 1, 91080);
  assert.equal(header.length, 13);
  assert.equal(manifest.source.license, 'CC0 1.0');
  assert.equal(manifest.sample.counties, 1380);
  assert.equal(manifest.period.quarters, 66);
  assert.equal(manifest.sample.state_clusters_including_dc, 51);
  assert.equal(manifest.runtime_verification.results.length, 4);
  assert.match(manifest.runtime_verification.command_family, /areg/);
  const ix = Object.fromEntries(header.map((name, i) => [name, i]));
  const counties = new Set();
  const quarters = new Set();
  let missingPrivateEmployment = 0;
  let missingPrivateWages = 0;
  for (const line of lines.slice(1)) {
    const row = line.split(',');
    counties.add(row[ix.county_id]);
    quarters.add(row[ix.period]);
    if (row[ix.lnemp_TOT] === '') missingPrivateEmployment++;
    if (row[ix.lnAWW_TOT] === '') missingPrivateWages++;
    assert.equal(row.length, 13);
    assert.equal(row[ix.nonmissing_rest_both], '66');
  }
  assert.equal(counties.size, 1380);
  assert.equal(quarters.size, 66);
  assert.equal(missingPrivateEmployment, 19);
  assert.equal(missingPrivateWages, 19);
  const catalogue = await fs.readFile('src/content/datasets/dlr-minwage-qcew-v1.md', 'utf8');
  const exercise = await fs.readFile('src/pages/econometrics/practice/dlr-minwage.astro', 'utf8');
  const model = await fs.readFile('src/scripts/causal-practice/dlr-minwage.mjs', 'utf8');
  const liveCheck = await fs.readFile('scripts/causal-practice/check-live-console.mjs', 'utf8');
  assert.match(catalogue, /CC0-1\.0/);
  assert.match(catalogue, /not the paper's contiguous-border county-pair sample/);
  assert.match(exercise, /does not support state clustering for <code>xtreg<\/code>/);
  assert.match(model, /'areg ' \+ data\.variable/);
  assert.match(liveCheck, /id: 'dlr-minwage'.*13\\s\+vars/);
});
