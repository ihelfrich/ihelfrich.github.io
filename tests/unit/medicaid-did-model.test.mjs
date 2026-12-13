import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { readMedicaidDidPanel } from '../../src/lib/causal-practice/medicaid-did-model.mjs';

test('the displayed four-cell contrasts agree with the published-data reference', async () => {
  const csv = await fs.readFile('public/data/causal-practice/medicaid-expansion-did-v1.csv', 'utf8');
  const panel = readMedicaidDidPanel(csv);
  assert.equal(panel.countyCount, 2200);
  assert.equal(panel.rowCount, 24200);
  const county = panel.contrast(2014, false);
  const adult = panel.contrast(2014, true);
  // Independent R read.csv + mean/weighted.mean calculation on the released CSV.
  assert.ok(Math.abs(county.did - 0.1216302634388171) < 1e-9);
  assert.ok(Math.abs(adult.did - (-2.562874513833947)) < 1e-9);
  assert.ok(Math.abs(county.did - (county.expansionChange - county.comparisonChange)) < 1e-12);
  assert.ok(Math.abs(adult.did - (adult.expansionChange - adult.comparisonChange)) < 1e-12);
});

test('invalid values or duplicate county-years do not silently enter a contrast', () => {
  const header = 'county_id,year,mortality_rate,treatment_2014,population_weight_2013';
  assert.throws(() => readMedicaidDidPanel(`${header}\n1,2013,12,1,0`), /invalid value/);
  assert.throws(() => readMedicaidDidPanel(`${header}\n1,2013,12,1,100\n1,2013,13,1,100`), /repeats county/);
});
