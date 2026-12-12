import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const root = 'public/data/causal-practice';
const inputs = {
  frequency_cells: 'hope-georgia-frequency-cells-v1.csv',
  equal_state_cells: 'hope-georgia-equal-state-v1.csv',
  inference: 'hope-georgia-inference-v1.json',
  commands: 'hope-georgia-small-clusters-v1.do',
};
const files = {};
for (const [key, name] of Object.entries(inputs)) {
  const bytes = await readFile(`${root}/${name}`);
  files[key] = {
    file: `/data/causal-practice/${name}`,
    bytes: bytes.byteLength,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}

const manifest = {
  title: 'Georgia HOPE and inference with one treated state',
  version: '1.0.0',
  source: {
    paper: 'Conley, Timothy G., and Christopher R. Taber. 2011. Inference with “Difference in Differences” with a Small Number of Policy Changes. Review of Economics and Statistics 93(1): 113–125.',
    doi: '10.1162/REST_a_00049',
    article_url: 'https://doi.org/10.1162/REST_a_00049',
    data: 'Official Harvard Dataverse, Conley and Taber replication files, DOI 10.7910/DVN/GCBK24, file reg.raw (file ID 2408173).',
    data_url: 'https://doi.org/10.7910/DVN/GCBK24',
    source_file_url: 'https://dataverse.harvard.edu/api/access/datafile/2408173',
    source_file_md5: '48f43499c8ed4fa3b4ca7f00c2ed9012',
    license: 'CC0-1.0, as recorded by the official Dataverse dataset metadata.',
    author_script: 'ga.do and ga_ew.do in the archived replication files.',
  },
  transformation: {
    script: '/scripts/causal-practice/build-hope-small-clusters.R',
    manifest_builder: '/scripts/causal-practice/build-hope-small-clusters-manifest.mjs',
    source_rows_retained: 34907,
    source_table_reported_n: 34902,
    source_discrepancy: 'The archive file contains 34,907 complete rows; the paper table reports 34,902. This extract retains all complete source-file rows and does not silently reconcile the five-row difference.',
    policy: 'Georgia HOPE merit scholarship, state code 58, beginning in 1993.',
    usable_years: { first: 1989, last: 2000, count: 12 },
    states: 42,
    controls: 41,
    person_level_columns: ['college', 'hope', 'male', 'black', 'asian', 'year', 'state'],
    frequency_cell_rows: 2108,
    equal_state_year_rows: 504,
    steps: [
      'Aggregate the binary college-enrollment outcome by state, year, the HOPE indicator, and the three demographic regressors; retain each cell count as an integer frequency weight.',
      'For equal-state estimates, fit a cell-count-weighted model with state-year indicators and shared demographic slopes, retain the demographic-adjusted state-year coefficients, and give each state-year cell equal weight in the second-stage regression.',
      'Reconstruct the authors’ one-treated-state placebo intervals from the Georgia policy-time path and the 41 control-state slopes.',
    ],
  },
  estimand: 'Selected Table I linear-probability estimate of the change in college enrollment among Georgia residents ages 18–19 after the HOPE program, relative to the corresponding state and year comparison structure. A causal interpretation requires a credible untreated counterfactual for Georgia.',
  methods: {
    population_weighted: 'Individual-level linear probability model with state and year fixed effects and controls for sex and the paper’s race indicators; the hosted frequency cells exactly preserve the individual-level point estimate and state-clustered score sandwich.',
    equal_state: 'Equal-weight regression over demographic-adjusted state-year coefficients, following the authors’ ga_ew.do construction.',
    conventional_inference: 'CR1 state-clustered standard error with a t reference using 41 degrees of freedom.',
    few_treated_inference: 'Conley–Taber finite-support placebo interval formed from the 41 control-state slopes under the paper’s distributional assumptions. This is not policy randomization inference.',
  },
  files,
  variables: [
    { name: 'state', meaning: 'Integer state identifier used in the authors’ source archive; code 58 is Georgia. This is not a modern FIPS code.' },
    { name: 'year', meaning: 'Calendar year, 1989–2000.' },
    { name: 'hope', meaning: 'Georgia × indicator for year 1993 or later.' },
    { name: 'male', meaning: 'Source-file indicator for male.' },
    { name: 'black', meaning: 'Source-file indicator for Black.' },
    { name: 'asian', meaning: 'Source-file indicator for Asian.' },
    { name: 'college_rate', meaning: 'Mean of the source binary college-enrollment outcome in the state-year-demographic cell.' },
    { name: 'cell_n', meaning: 'Number of person records represented by the frequency cell; use as an integer frequency weight.' },
    { name: 'adjusted_beta', meaning: 'Demographic-adjusted state-year coefficient from the saturated first stage used in the equal-state method.' },
  ],
  limitations: [
    'This is a reconstruction of selected Table I estimators, not a complete replication of every paper specification or result.',
    'There is one policy-changing state. Conventional cluster-robust asymptotics based on many treated clusters do not apply in their usual form.',
    'The placebo procedure needs assumptions about how the treated state’s untreated error component relates to those in control states. It does not make Georgia’s policy assignment random.',
    'Inference does not repair failures of identification, anticipation, spillovers, or an unsuitable comparison set.',
    'The paper itself describes the HOPE exercise as a methodological illustration; the estimate should not be presented as a definitive full evaluation of the program.',
  ],
};

await writeFile(`${root}/hope-georgia-small-clusters-v1.json`, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Wrote manifest for ${files.frequency_cells.bytes} bytes of frequency cells and ${files.equal_state_cells.bytes} bytes of equal-state data.`);
