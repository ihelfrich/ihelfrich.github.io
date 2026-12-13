import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { medicaidDidDoFile, readMedicaidDidPanel } from '../../src/lib/causal-practice/medicaid-did-model.mjs';

const root = path.resolve(process.env.ECONOMETRICS_KIT_SOURCE_DIR || '.sources/econometrics-kit');
const sessionPath = path.join(root, 'src/console-session.js');
if (!fs.existsSync(sessionPath)) throw new Error('Set ECONOMETRICS_KIT_SOURCE_DIR to the pinned Econometrics Kit checkout.');
const { createConsoleSession } = await import(pathToFileURL(sessionPath).href);
const dataPath = 'public/data/causal-practice/medicaid-expansion-did-v1.csv';
const bytes = fs.readFileSync(dataPath);
const manifest = JSON.parse(fs.readFileSync('public/data/causal-practice/medicaid-expansion-did-v1.json', 'utf8'));
assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.sha256.analysisCsv);
const panel = readMedicaidDidPanel(bytes.toString('utf8'));
const lines = execFileSync('Rscript', ['--vanilla', 'scripts/causal-practice/check-medicaid-did.R', dataPath], { encoding: 'utf8' }).trim().split('\n');
assert.equal(lines.shift(), 'year,target,exp_pre,exp_post,comp_pre,comp_post,did');
assert.equal(lines.length, 12);

for (const line of lines) {
  const [yearText, target, ...values] = line.split(',');
  const year = Number(yearText);
  const weighted = target === 'adults';
  const reference = values.map(Number);
  const calculation = panel.contrast(year, weighted);
  const displayed = [calculation.expansionBefore, calculation.expansionAfter,
    calculation.comparisonBefore, calculation.comparisonAfter, calculation.did];
  for (let index = 0; index < reference.length; index++)
    assert.ok(Math.abs(displayed[index] - reference[index]) < 1e-8,
      `${year} ${target}: four-cell value ${index} differs from independent R`);

  const session = createConsoleSession();
  session.addFile('medicaid-expansion-did-v1.csv', bytes.toString('utf8'));
  const result = session.run(medicaidDidDoFile(year, weighted));
  assert.equal(result.rc, 0, `${year} ${target}: Console script failed`);
  const model = result.memory.modelAudit.models.find(entry => entry.name === 'Current');
  assert.equal(model.observations, 4400);
  assert.equal(model.covariance, 'clustered by state_fips');
  const interaction = model.coefficients.find(entry => entry.term === '1.treatment_2014#1.post_selected');
  assert.ok(interaction, `${year} ${target}: interaction is missing`);
  assert.ok(Math.abs(interaction.estimate - reference[4]) < 1e-6,
    `${year} ${target}: Console interaction differs from R four-cell contrast`);
}
console.log(`Medicaid DiD: 12 selected analyses match the pinned CSV, independent R cells, and Console interaction.`);
