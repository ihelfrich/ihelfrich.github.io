import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  analyzeSmallClusterExperiment,
  csvForSmallCluster,
  drawClusterAssignment,
  enumerateClusterAssignments,
  fitSmallClusterRegression,
  generateSmallClusterData,
  parseSmallClusterCsv,
  smallClusterDoFile,
  summarizeSmallClusterData,
} from '../../src/lib/causal-practice/small-cluster-rct.mjs';

const csv = await readFile('public/data/causal-practice/small-cluster-rct-known-truth-v1.csv', 'utf8');
const manifest = JSON.parse(await readFile('public/data/causal-practice/small-cluster-rct-known-truth-v1.json', 'utf8'));
const rows = parseSmallClusterCsv(csv);
const treated = [...new Set(rows.filter((row) => row.treated === 1).map((row) => row.school_id))];

test('the hosted fixture is a reproducible, balanced, zero-effect synthetic design', () => {
  assert.equal(rows.length, 160);
  assert.equal(manifest.dataClass, 'Original synthetic teaching data; no observed trial participants');
  assert.equal(manifest.sample.clusters, 8);
  assert.equal(manifest.sample.studentsPerCluster, 20);
  assert.equal(manifest.sample.treatedClusters, 3);
  assert.deepEqual(generateSmallClusterData(), generateSmallClusterData());
  assert.equal(csvForSmallCluster(generateSmallClusterData(), [1, 4, 5]), csv);
  for (let school = 1; school <= 8; school++) assert.equal(rows.filter((row) => row.school_id === school).length, 20);
  assert.equal(rows.filter((row) => row.treated === 1).length, 60);
  for (let school = 1; school <= 8; school++) assert.equal(new Set(rows.filter((row) => row.school_id === school).map((row) => row.treated)).size, 1);
});

test('manifest hashes match the exact generated files and source code', async () => {
  const hash = (value) => createHash('sha256').update(value).digest('hex');
  const doFile = await readFile('public/data/causal-practice/small-cluster-rct-v1.do');
  const generator = await readFile('src/lib/causal-practice/small-cluster-rct.mjs');
  const builder = await readFile('scripts/causal-practice/build-small-cluster-data.mjs');
  assert.equal(manifest.sha256.csv, hash(csv));
  assert.equal(manifest.sha256.doFile, hash(doFile));
  assert.equal(manifest.sha256.generator, hash(generator));
  assert.equal(manifest.sha256.extractionScript, hash(builder));
  assert.equal(manifest.randomizationSupport.assignmentCount, 56);
  assert.equal(manifest.randomizationSupport.assignmentProbability, 1 / 56);
  assert.equal(manifest.inferentialTargets.exactRandomization.includes('Fisher sharp null'), true);
});

test('complete randomization enumerates each allocation once at the cluster level', () => {
  const clusters = [1, 2, 3, 4, 5, 6, 7, 8];
  const allocations = enumerateClusterAssignments(clusters, 3);
  assert.equal(allocations.length, 56);
  assert.equal(new Set(allocations.map((assignment) => assignment.join(','))).size, 56);
  assert.equal(enumerateClusterAssignments(clusters, 1).length, 8);
  assert.equal(enumerateClusterAssignments(clusters, 2).length, 28);
  assert.equal(enumerateClusterAssignments(clusters, 4).length, 70);
  assert.deepEqual(drawClusterAssignment(clusters, 3, 1), drawClusterAssignment(clusters, 3, 1));
  assert.equal(drawClusterAssignment(clusters, 3, 1).length, 3);
});

test('statistical package estimator uses the same point estimate and cluster count as the row-level design', () => {
  const fit = fitSmallClusterRegression(rows, treated);
  assert.equal(fit.observations, 160);
  assert.equal(fit.clusters, 8);
  assert.equal(fit.treatedClusters, 3);
  assert.equal(fit.dfCluster, 7);
  assert.ok(Math.abs(fit.estimate - (-2.8249497295)) < 1e-8);
  assert.ok(Math.abs(fit.clusterSe - 0.9757069926) < 1e-8);
  assert.ok(Math.abs(fit.clusterP - 0.02314106) < 1e-7);
});

test('exact Fisher p-value is the full-support sharp-null tail probability', () => {
  const result = analyzeSmallClusterExperiment(rows, treated);
  assert.equal(result.assignmentCount, 56);
  assert.equal(result.riP, 7 / 56);
  assert.equal(result.assignments.filter((fit) => fit.riP <= 0.05).length, 2);
  assert.equal(result.assignments.filter((fit) => fit.clusterP <= 0.05).length, 8);
  assert.equal(result.rejectionRates.exactRI, 2 / 56);
  assert.equal(result.rejectionRates.clusterCR1, 8 / 56);
  assert.equal(result.exactNull, 'sharp no-effect null for every student in every cluster');
});

test('nonrandomized exact test stays at or below its size over each enumerated support', () => {
  const clusters = [1, 2, 3, 4, 5, 6, 7, 8];
  for (const treatedCount of [1, 2, 3, 4, 5, 6, 7]) {
    const allocation = drawClusterAssignment(clusters, treatedCount, treatedCount + 20);
    const result = analyzeSmallClusterExperiment(rows, allocation, 0.05);
    assert.ok(result.rejectionRates.exactRI <= 0.05 + 1e-12, `${treatedCount} treated clusters: ${result.rejectionRates.exactRI}`);
    assert.equal(result.assignmentCount, enumerateClusterAssignments(clusters, treatedCount).length);
  }
});

test('CSV parser, selected assignment export, and Console do-file preserve cluster assignment', async () => {
  const exported = parseSmallClusterCsv(csvForSmallCluster(rows, [2, 6, 8]));
  assert.deepEqual([...new Set(exported.filter((row) => row.treated).map((row) => row.school_id))], [2, 6, 8]);
  assert.equal(summarizeSmallClusterData(exported).clusters, 8);
  const doFile = smallClusterDoFile('small-cluster-rct-assignment.csv');
  assert.match(doFile, /import delimited using "small-cluster-rct-assignment\.csv"/);
  assert.match(doFile, /regress outcome treated, vce\(cluster school_id\)/);
  assert.match(doFile, /zero treatment effect by construction/i);
  const handoff = await readFile('public/causal-practice-import.js', 'utf8');
  assert.match(handoff, /'small-cluster-rct': '\/econometrics\/practice\/small-cluster-rct\/'/);
  assert.match(handoff, /'small-cluster-rct': 'Return to few-cluster inference practice'/);
});
