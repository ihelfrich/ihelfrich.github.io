import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import {
  SMALL_CLUSTER_DEFAULTS,
  SMALL_CLUSTER_DEFAULT_ASSIGNMENT,
  generateSmallClusterData,
  summarizeSmallClusterData,
  csvForSmallCluster,
  smallClusterDoFile,
} from '../../src/lib/causal-practice/small-cluster-rct.mjs';

const csvPath = 'public/data/causal-practice/small-cluster-rct-known-truth-v1.csv';
const jsonPath = 'public/data/causal-practice/small-cluster-rct-known-truth-v1.json';
const doPath = 'public/data/causal-practice/small-cluster-rct-v1.do';
const data = generateSmallClusterData();
const defaultAssignment = [...SMALL_CLUSTER_DEFAULT_ASSIGNMENT];
const csv = csvForSmallCluster(data, defaultAssignment);
const doFile = smallClusterDoFile('small-cluster-rct-known-truth-v1.csv');
const sha = (value) => createHash('sha256').update(value).digest('hex');
const clusterCount = new Set(data.map((row) => row.school_id)).size;
const choose = (n, k) => {
  let value = 1;
  for (let i = 1; i <= k; i++) value = (value * (n - k + i)) / i;
  return Math.round(value);
};
const assignmentCount = choose(clusterCount, defaultAssignment.length);
const generatorSource = await readFile('src/lib/causal-practice/small-cluster-rct.mjs');
const builderSource = await readFile('scripts/causal-practice/build-small-cluster-data.mjs');
const manifest = {
  id: 'small-cluster-rct-known-truth-v1',
  title: 'Few clusters in a cluster-randomized experiment',
  version: '1.0.0',
  dataClass: 'Original synthetic teaching data; no observed trial participants',
  license: 'CC0-1.0',
  generated: '2026-12-11',
  source: 'Generated deterministically by scripts/causal-practice/build-small-cluster-data.mjs from src/lib/causal-practice/small-cluster-rct.mjs.',
  dataGeneratingProcess: {
    outcome: 'outcome_ig = 50 + school_shock_g + student_shock_ig; the treatment effect is exactly zero for every student and school.',
    assignment: 'Complete randomization: choose exactly 3 of 8 schools uniformly; every student in a school shares that school assignment.',
    schoolShockStandardDeviation: SMALL_CLUSTER_DEFAULTS.clusterShockSd,
    studentShockStandardDeviation: SMALL_CLUSTER_DEFAULTS.studentShockSd,
    randomSeed: SMALL_CLUSTER_DEFAULTS.seed,
    referenceAssignment: defaultAssignment,
  },
  researchQuestion: 'How should uncertainty be assessed when a cluster-randomized experiment has only a few independent assignment units?',
  estimand: 'Finite-sample average treatment effect across the 160 students; zero by construction.',
  inferentialTargets: {
    exactRandomization: 'Fisher sharp null that treatment changes no student outcome, under the stated uniform complete-randomization mechanism.',
    clusterRobustRegression: 'Large-number-of-clusters approximation for the average treatment effect; the t(G-1) reference used by the Econometrics Kit command workspace does not guarantee accurate few-cluster size.',
  },
  sample: summarizeSmallClusterData(data),
  observations: data.length,
  variables: [
    { name: 'student_id', type: 'integer', description: 'Synthetic student identifier.' },
    { name: 'school_id', type: 'integer', description: 'Synthetic school; the cluster-randomized assignment unit.' },
    { name: 'treated', type: 'binary', description: 'Assigned treatment indicator, constant within school; 3 of 8 schools in the reference assignment.' },
    { name: 'outcome', type: 'numeric', units: 'arbitrary score units', description: 'Synthetic outcome under a sharp zero-effect null, with shared school shocks and student-level noise.' },
  ],
  csv: '/data/causal-practice/small-cluster-rct-known-truth-v1.csv',
  doFile: '/data/causal-practice/small-cluster-rct-v1.do',
  randomizationSupport: { assignmentUnit: 'school_id', scheme: 'complete randomization with fixed treated-cluster count', treatedClusters: defaultAssignment.length, assignmentCount, assignmentProbability: 1 / assignmentCount },
  extractionScript: 'https://github.com/ihelfrich/ihelfrich.github.io/blob/main/scripts/causal-practice/build-small-cluster-data.mjs',
  generator: 'https://github.com/ihelfrich/ihelfrich.github.io/blob/main/src/lib/causal-practice/small-cluster-rct.mjs',
  sha256: { csv: sha(csv), doFile: sha(doFile), generator: sha(generatorSource), extractionScript: sha(builderSource) },
  methodsReferences: [
    { citation: 'MacKinnon and Webb (2018), The wild bootstrap for few (treated) clusters, The Econometrics Journal 21(2), 114–135.', doi: '10.1111/ectj.12107' },
    { citation: 'Young (2019), Channeling Fisher: Randomization Tests and the Statistical Insignificance of Seemingly Significant Experimental Results, Quarterly Journal of Economics 134(2), 557–598.', doi: '10.1093/qje/qjy029' },
  ],
  console: {
    route: '/learn/econometrics-kit/Console/',
    transferId: 'small-cluster-rct',
    commands: [
      'regress outcome treated',
      'regress outcome treated, vce(robust)',
      'regress outcome treated, vce(cluster school_id)',
    ],
  },
  runtimeVerification: {
    date: '2026-12-11',
    environment: 'Econometrics Kit browser Console preview at /learn/econometrics-kit/Console/ in the built site preview.',
    transferId: 'small-cluster-rct',
    status: 'passed',
    run: 'Loaded the selected assignment CSV and do-file through the practice-page handoff; ran import, count, school tabulation, IID OLS, HC1, and school-clustered CR1.',
    observations: 160,
    clusters: 8,
    treatedSchools: [1, 4, 5],
    coefficient: -2.82495,
    standardErrors: { iid: 0.7223787, hc1: 0.7140603, schoolClusterCR1: 0.975707 },
    regressionPValuesDisplayed: { iid: '<0.001 (Console display rounded to 0.000)', hc1: '<0.001 (Console display rounded to 0.000)' },
    clusterReference: 'F(1, 7)',
    clusterPValue: 0.0231,
    limitation: 'The Console reports rounded regression output and is a browser teaching interpreter; exact randomization inference is calculated by the interactive, not by the Console.'
  },
  limitations: [
    'Synthetic outcomes illustrate one declared design; they are not evidence about an actual school program.',
    'Exact randomization inference tests the Fisher sharp null here. It is not automatically an exact test of a weak zero-average-effect null under heterogeneous effects.',
    'The CR1 rejection frequency shown by the interactive is conditional on this fixed outcome panel and assignment mechanism, not a universal estimate of test size.',
    'Wild cluster bootstrap and other few-treated-cluster methods are discussed in the readings but are not executed by this set.',
  ],
};

await writeFile(csvPath, csv);
await writeFile(doPath, doFile);
await writeFile(jsonPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify({ rows: data.length, sample: manifest.sample, assignmentCount, files: [csvPath, jsonPath, doPath], hashes: manifest.sha256 }, null, 2));
