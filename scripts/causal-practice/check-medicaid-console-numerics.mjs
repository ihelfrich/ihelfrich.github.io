import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(process.env.ECONOMETRICS_KIT_SOURCE_DIR || '.sources/econometrics-kit');
const source = path.join(root, 'src/console-session.js');
if (!fs.existsSync(source)) throw new Error('Set ECONOMETRICS_KIT_SOURCE_DIR to an Econometrics Kit source checkout.');
const { createConsoleSession } = await import(pathToFileURL(source).href);
const { projectZip, readProjectZip } = await import(pathToFileURL(path.join(root, 'src/console-project.js')).href);
const file = 'medicaid-baseline-heterogeneity-v1.csv';
const dataPath = path.resolve('public/data/causal-practice', file);
const bytes = fs.readFileSync(dataPath);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const manifest = JSON.parse(fs.readFileSync('public/data/causal-practice/medicaid-baseline-heterogeneity-v1.json', 'utf8'));
assert.equal(sha256, manifest.derived_file.sha256);
const doFile = fs.readFileSync('public/data/causal-practice/medicaid-baseline-heterogeneity-v1.do', 'utf8');
assert.match(doFile, /clear asdouble/);
const session = createConsoleSession();
session.addFile(file, bytes.toString('utf8'));
const start = performance.now();
const result = session.run(doFile);
assert.equal(result.rc, 0, result.output.filter(record => record.rc).map(record => record.lines?.join('\n')).join('\n'));
const elapsedMs = Math.round(performance.now() - start);
const models = new Map(result.memory.modelAudit.models.map(model => [model.name, model]));
const reference = execFileSync('Rscript', ['--vanilla', 'scripts/causal-practice/check-medicaid-heterogeneity.R'], { encoding: 'utf8' }).trim().split('\n').slice(1);
const checked = [];
for (const line of reference) {
  const [name, term, n, clusters, estimate, standardError] = line.split(',');
  const model = models.get(name);
  assert.ok(model, `Missing stored model ${name}`);
  assert.equal(model.observations, Number(n));
  assert.equal(model.covariance, 'clustered by state_fips');
  const coefficient = model.coefficients?.find(entry => entry.term === term);
  assert.ok(coefficient, `Missing ${term} in ${name}`);
  for (const [label, actual, expected] of [
    ['estimate', coefficient.estimate, Number(estimate)],
    ['standard error', coefficient.standardError, Number(standardError)],
  ]) assert.ok(Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected)), `${name} ${term} ${label}: ${actual} vs ${expected}`);
  checked.push({ model: name, term, n: Number(n), clusters: Number(clusters), estimate: coefficient.estimate, standardError: coefficient.standardError });
}
assert.deepEqual(result.memory.modelAudit.comparisons.map(({ a, b, overlap, onlyA, onlyB }) => ({ a, b, overlap, onlyA, onlyB })), [
  { a: 'pooled', b: 'subgroup', overlap: 4400, onlyA: 0, onlyB: 0 },
  { a: 'pooled', b: 'high', overlap: 2200, onlyA: 2200, onlyB: 0 },
  { a: 'subgroup', b: 'high', overlap: 2200, onlyA: 2200, onlyB: 0 },
]);
const archive = projectZip([{ name: 'main.do', text: doFile }], [{ name: file, data: bytes }]);
const reopened = readProjectZip(archive);
assert.equal(reopened.scripts[0].text, doFile);
assert.deepEqual(reopened.files.map(entry => entry.name), [file]);
assert.equal(createHash('sha256').update(reopened.files[0].data).digest('hex'), sha256);
const fresh = createConsoleSession();
fresh.addFile(file, reopened.files[0].data);
const rerun = fresh.run(reopened.scripts[0].text);
assert.equal(rerun.rc, 0);
assert.deepEqual(rerun.memory.modelAudit, result.memory.modelAudit);
const commit = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const dirty = execFileSync('git', ['-C', root, 'status', '--porcelain'], { encoding: 'utf8' }).trim() !== '';
console.log(JSON.stringify({ result: 'passed', engineCommit: commit, engineDirty: dirty, dataSha256: sha256, archiveBytes: archive.length, archiveReopen: 'same data SHA-256, do-file, and model audit after clean rerun', tolerance: '1e-9 relative with unit scale near zero', elapsedMs, checked }));
