import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import {
  DID_SENSITIVITY_DEFAULTS,
  csvForDidSensitivity,
  didSensitivityDoFile,
  generateDidSensitivityData,
  summarizeDidSensitivity,
} from '../../src/lib/causal-practice/did-sensitivity.mjs';

const base = 'public/data/causal-practice/did-sensitivity';
const data = generateDidSensitivityData();
const csv = csvForDidSensitivity(data);
const doFile = didSensitivityDoFile('did-sensitivity-v1.csv');
const sha = (value) => createHash('sha256').update(value).digest('hex');
const generator = await readFile('src/lib/causal-practice/did-sensitivity.mjs');
const builder = await readFile('scripts/causal-practice/build-did-sensitivity-data.mjs');
const states = [...new Set(data.map((row) => row.state_id))];
const counties = [...new Set(data.map((row) => row.county_id))];
const sample = summarizeDidSensitivity(data);
const manifest = {
  schemaVersion: 1,
  id: 'did-sensitivity-v1',
  title: 'Known-truth two-period DiD with an imperfect parallel-trends counterfactual',
  version: '1.0.0',
  dataClass: 'Original synthetic teaching data; no observed people, counties, or policies',
  license: 'CC0-1.0',
  created: '2026-12-11',
  source: 'Generated deterministically by scripts/causal-practice/build-did-sensitivity-data.mjs from src/lib/causal-practice/did-sensitivity.mjs.',
  researchQuestion: 'How large would a bounded violation of parallel trends need to be before a DiD conclusion changes?',
  estimand: 'Average treatment effect on treated counties in the post period; homogeneous and equal to treatmentEffect by construction.',
  model: {
    equation: 'outcome = intercept + treated + period + treated_post + error',
    coefficient: 'The coefficient on treated_post is the two-by-two difference-in-differences contrast.',
    populationTrendViolation: 'Treated counties receive an additional trendViolation outcome change absent treatment. The finite-sample untreated trend gap is computed from the hidden potential-outcome column in the generator and may differ from that parameter because of the random state-trend shocks.',
    inference: 'OLS with state-clustered CR1 standard errors and a t(G-1) reference distribution.',
    sensitivity: 'If the absolute untreated treated-minus-control trend departure is bounded by delta, the union of conventional confidence intervals is [estimate - critical*SE - delta, estimate + critical*SE + delta]. The bound is an explicit elementary bounded-bias calculation, not the Rambachan-Roth/HonestDiD procedure.',
  },
  dataGeneratingProcess: {
    states: DID_SENSITIVITY_DEFAULTS.states,
    countiesPerState: DID_SENSITIVITY_DEFAULTS.countiesPerState,
    treatedStates: DID_SENSITIVITY_DEFAULTS.treatedStates,
    periods: [0, 1],
    treatmentEffect: DID_SENSITIVITY_DEFAULTS.treatmentEffect,
    systematicTrendViolation: DID_SENSITIVITY_DEFAULTS.trendViolation,
    realizedUntreatedTrendGap: sample.sampleTrendViolation,
    stateTrendShockStandardDeviation: DID_SENSITIVITY_DEFAULTS.stateTrendSd,
    periodNoiseStandardDeviation: DID_SENSITIVITY_DEFAULTS.periodNoiseSd,
    randomSeed: DID_SENSITIVITY_DEFAULTS.seed,
    treatmentAssignment: 'The first 16 synthetic states are designated treated for this observational DiD demonstration; this is not randomized assignment.',
  },
  sample: {
    observations: data.length,
    counties: counties.length,
    states: states.length,
    treatedStates: DID_SENSITIVITY_DEFAULTS.treatedStates,
    controlStates: DID_SENSITIVITY_DEFAULTS.states - DID_SENSITIVITY_DEFAULTS.treatedStates,
    periodsPerCounty: 2,
    referenceCellMeansAndDID: sample,
  },
  variables: [
    { name: 'state_id', type: 'integer', description: 'Synthetic state-level policy and inference cluster.' },
    { name: 'county_id', type: 'integer', description: 'Synthetic county panel identifier, observed in both periods.' },
    { name: 'treated', type: 'binary', description: 'Synthetic treated-state indicator, constant within state.' },
    { name: 'period', type: 'binary', description: 'Pre period is 0; post period is 1.' },
    { name: 'treated_post', type: 'binary', description: 'Interaction of treated and period; DiD regressor.' },
    { name: 'outcome', type: 'numeric', units: 'index points', description: 'Synthetic outcome with state and county levels, common trend, state-specific trend shocks, a systematic trend violation, treatment effect, and period noise.' },
  ],
  csv: '/data/causal-practice/did-sensitivity-v1.csv',
  doFile: '/data/causal-practice/did-sensitivity-v1.do',
  extractionScript: 'https://github.com/ihelfrich/ihelfrich.github.io/blob/main/scripts/causal-practice/build-did-sensitivity-data.mjs',
  generator: 'https://github.com/ihelfrich/ihelfrich.github.io/blob/main/src/lib/causal-practice/did-sensitivity.mjs',
  sha256: { csv: sha(csv), doFile: sha(doFile), generator: sha(generator), extractionScript: sha(builder) },
  references: [
    { citation: 'Rambachan and Roth (2023), A More Credible Approach to Parallel Trends, Review of Economic Studies 90(5), 2555–2591.', doi: '10.1093/restud/rdad018', role: 'Motivates transparent sensitivity analysis under explicit restrictions; this set does not implement their HonestDiD confidence-set procedure.' },
    { citation: 'Rambachan and Roth (2023), application to VAT incidence in France, Sections 6.1–6.2.', doi: '10.1093/restud/rdad018', role: 'Published real-data application discussed as context; the Amadeus firm-level data are not redistributed in this synthetic exercise.' },
  ],
  console: {
    route: '/learn/econometrics-kit/Console/',
    transferId: 'did-sensitivity',
    commands: [
      'count',
      'xtset county_id period',
      'regress outcome treated period treated_post, vce(cluster state_id)',
    ],
  },
  limitations: [
    'All rows are synthetic. They do not describe actual states, counties, employment, or policy effects.',
    'The interactive exposes the realized untreated trend gap only because this is a synthetic known-truth simulation; real applications do not reveal their untreated post-period outcomes.',
    'The sensitivity interval treats the stated absolute bias bound as fixed and uses a conventional t-based cluster interval. It is a transparent bounded-bias union, not a formal HonestDiD procedure or a substitute for a design-specific sensitivity analysis.',
    'A data-generated interval containing the known treatment effect demonstrates the stated bound for this draw; it does not validate parallel trends in empirical research.',
  ],
};

await writeFile(`${base}-v1.csv`, csv);
await writeFile(`${base}-v1.do`, doFile);
await writeFile(`${base}-v1.json`, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify({ files: [`${base}-v1.csv`, `${base}-v1.json`, `${base}-v1.do`], ...manifest.sample, sha256: manifest.sha256 }, null, 2));
