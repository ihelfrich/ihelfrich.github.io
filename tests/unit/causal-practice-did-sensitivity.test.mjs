import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  DID_SENSITIVITY_DEFAULTS,
  analyzeDidSensitivity,
  csvForDidSensitivity,
  didSensitivityDoFile,
  generateDidSensitivityData,
  parseDidSensitivityCsv,
  summarizeDidSensitivity,
} from '../../src/lib/causal-practice/did-sensitivity.mjs';

const csv = await readFile('public/data/causal-practice/did-sensitivity-v1.csv', 'utf8');
const doFile = await readFile('public/data/causal-practice/did-sensitivity-v1.do', 'utf8');
const manifest = JSON.parse(await readFile('public/data/causal-practice/did-sensitivity-v1.json', 'utf8'));
const rows = parseDidSensitivityCsv(csv);

test('the deterministic synthetic panel has the stated treatment effect and observable-to-the-generator trend gap', () => {
  const generated = generateDidSensitivityData();
  assert.deepEqual(generated, generateDidSensitivityData());
  assert.equal(rows.length, 480);
  assert.equal(new Set(rows.map((row) => row.county_id)).size, 240);
  assert.equal(new Set(rows.map((row) => row.state_id)).size, 40);
  assert.equal(new Set(rows.filter((row) => row.treated).map((row) => row.state_id)).size, 16);
  const sample = summarizeDidSensitivity(generated);
  assert.ok(Math.abs(sample.estimate - (DID_SENSITIVITY_DEFAULTS.treatmentEffect + sample.sampleTrendViolation)) < 1e-10);
  assert.ok(Math.abs(sample.estimate - 0.674521366966) < 1e-9);
  assert.ok(Math.abs(sample.sampleTrendViolation - 0.324521366966) < 1e-9);
  assert.ok(csvForDidSensitivity(generated) === csv, 'the hosted student CSV is regenerated exactly');
  assert.ok(rows.every((row) => !Object.hasOwn(row, 'untreatedOutcome')), 'the observed student file does not disclose the missing potential outcome');
});

test('the hosted manifest hashes the exact data, do-file, generator, and builder', async () => {
  const hash = (value) => createHash('sha256').update(value).digest('hex');
  const generator = await readFile('src/lib/causal-practice/did-sensitivity.mjs');
  const builder = await readFile('scripts/causal-practice/build-did-sensitivity-data.mjs');
  assert.equal(manifest.sha256.csv, hash(csv));
  assert.equal(manifest.sha256.doFile, hash(doFile));
  assert.equal(manifest.sha256.generator, hash(generator));
  assert.equal(manifest.sha256.extractionScript, hash(builder));
  assert.equal(manifest.dataClass, 'Original synthetic teaching data; no observed people, counties, or policies');
  assert.match(manifest.model.sensitivity, /not.*HonestDiD/i);
  assert.deepEqual(manifest.sample.referenceCellMeansAndDID, summarizeDidSensitivity(generateDidSensitivityData()));
});

test('state-clustered DID inference matches the four-cell regression and the Econometrics Kit command workspace specification', () => {
  const result = analyzeDidSensitivity(rows);
  const means = summarizeDidSensitivity(rows);
  assert.equal(result.observations, 480);
  assert.equal(result.states, 40);
  assert.equal(result.treatedStates, 16);
  assert.equal(result.df, 39);
  assert.ok(Math.abs(result.estimate - means.estimate) < 1e-10);
  assert.ok(Math.abs(result.estimate - 0.674521366966) < 1e-9);
  assert.ok(Math.abs(result.se - 0.1461333) < 1e-6);
  assert.ok(Math.abs(result.pValue - 0.0000417522) < 1e-7);
  assert.match(doFile, /regress outcome treated period treated_post, vce\(cluster state_id\)/);
  assert.match(didSensitivityDoFile(), /xtset county_id period/);
});

test('the bounded-bias interval expands by delta and the tipping point is where zero enters', () => {
  const zero = analyzeDidSensitivity(rows, 0);
  const bound = analyzeDidSensitivity(rows, 0.35);
  assert.equal(bound.sensitivity.lower, bound.conventional.lower - 0.35);
  assert.equal(bound.sensitivity.upper, bound.conventional.upper + 0.35);
  assert.ok(bound.sensitivity.lower < bound.conventional.lower);
  assert.ok(bound.sensitivity.upper > bound.conventional.upper);
  assert.ok(Math.abs(bound.tippingPoint - bound.conventional.lower) < 1e-12);
  assert.ok(bound.sensitivity.lower > 0);
  assert.ok(analyzeDidSensitivity(rows, bound.tippingPoint + 1e-8).sensitivity.lower < 0);
  assert.ok(zero.sensitivity.lower === zero.conventional.lower);
  assert.throws(() => analyzeDidSensitivity(rows, -0.1), RangeError);
  assert.throws(() => parseDidSensitivityCsv('bad header\n'), /header/);
});

test('the worksheet, key, live handoff, and public sequence name the same exercise', async () => {
  const [page, handout, key, handoff, pdf, index, navigation, catalog] = await Promise.all([
    readFile('src/pages/econometrics/practice/did-sensitivity.astro', 'utf8'),
    readFile('src/pages/econometrics/practice/did-sensitivity-handout.astro', 'utf8'),
    readFile('src/pages/econometrics/practice/did-sensitivity-key.astro', 'utf8'),
    readFile('public/causal-practice-import.js', 'utf8'),
    readFile('scripts/causal-practice/render-pdfs.mjs', 'utf8'),
    readFile('src/pages/econometrics/practice/index.astro', 'utf8'),
    readFile('src/data/navigation.mjs', 'utf8'),
    readFile('src/content/datasets/did-sensitivity-v1.md', 'utf8'),
  ]);
  assert.match(page, /data-did-sensitivity/);
  assert.match(page, /undergraduate/i);
  assert.match(page, /graduate/i);
  assert.match(page, /PhD/);
  assert.match(page, /not implement.*HonestDiD/i);
  assert.match(handout, /Graduate and PhD extension/);
  assert.match(key, /0\.6745/);
  assert.match(handoff, /'did-sensitivity': '\/econometrics\/practice\/did-sensitivity\/'/);
  assert.match(handoff, /'did-sensitivity': 'Return to DiD trend sensitivity practice'/);
  assert.match(pdf, /did-sensitivity-handout\/.+did-sensitivity-student-v1\.pdf/);
  assert.match(pdf, /did-sensitivity-key\/.+did-sensitivity-key-v1\.pdf/);
  assert.match(index, /did-sensitivity/);
  assert.match(navigation, /"\/econometrics\/practice\/did-sensitivity\/"/);
  assert.match(catalog, /unobserved untreated post-treatment outcomes are not included/);
});
