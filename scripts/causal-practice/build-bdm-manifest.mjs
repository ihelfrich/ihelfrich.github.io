import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const csvPath = process.argv[2] || 'public/data/causal-practice/bdm-cps-state-year-v1.csv';
const manifestPath = process.argv[3] || 'public/data/causal-practice/bdm-cps-state-year-v1.json';
const csv = await readFile(csvPath);
const text = csv.toString('utf8');
const lines = text.trimEnd().split('\n');
const header = lines[0].split(',').map(value => value.replace(/^"|"$/g, ''));
const expected = ['state', 'state_name', 'year', 'women_in_cell', 'mean_log_weekly_earnings', 'age_adjusted_log_weekly_earnings'];
if (JSON.stringify(header) !== JSON.stringify(expected)) throw new Error('Unexpected BDM adaptation CSV schema.');
if (lines.length !== 1051) throw new Error(`Expected 1,050 state-year rows; found ${lines.length - 1}.`);
const rows = lines.slice(1).map(line => line.split(','));
const ix = Object.fromEntries(header.map((name, i) => [name, i]));
const stateIds = new Set(rows.map(row => row[ix.state]));
const years = new Set(rows.map(row => Number(row[ix.year])));
const cellSizes = rows.map(row => Number(row[ix.women_in_cell]));
if (stateIds.size !== 50 || years.size !== 21 || Math.min(...cellSizes) !== 111 || Math.max(...cellSizes) !== 2053) {
  throw new Error('The prepared panel no longer matches the documented 50-state, 21-year sample and cell-size range.');
}

const manifest = {
  title: 'CPS MORG state-year earnings panel for a serial-correlation DiD exercise',
  version: '1.0.0',
  file: '/data/causal-practice/bdm-cps-state-year-v1.csv',
  sha256: createHash('sha256').update(csv).digest('hex'),
  bytes: csv.byteLength,
  rows: 1050,
  license: 'Derived aggregate from public-use CPS MORG records; see provenance and reuse note',
  provenance: {
    paper: {
      citation: 'Bertrand, Marianne, Esther Duflo, and Sendhil Mullainathan. 2004. How Much Should We Trust Differences-in-Differences Estimates? Quarterly Journal of Economics 119(1): 249–275.',
      doi: '10.1162/003355304772839588',
      url: 'https://doi.org/10.1162/003355304772839588',
    },
    upstream_replication: {
      repository: 'andreasolden/simulate_triple_difference',
      commit: '3803fef98c1355c0e1d5402ffbbd8b4df86216a9',
      archive: 'r_scripts/data/cleaned_data/df_strip.7z',
      url: 'https://github.com/andreasolden/simulate_triple_difference/tree/3803fef98c1355c0e1d5402ffbbd8b4df86216a9',
      archive_url: 'https://github.com/andreasolden/simulate_triple_difference/raw/3803fef98c1355c0e1d5402ffbbd8b4df86216a9/r_scripts/data/cleaned_data/df_strip.7z',
      archive_sha256: 'a0c1eb97a40df90c845c21ae020301ebcd5d2d5675e552d63d7b25599312e27d',
      prepared_rds_sha256: 'df52b52a949611548e2d55f002ca38ec1d6c3c40b8ad000de7b38a508671646f',
      redistribution_note: 'The pinned upstream README says this public CPS MORG sample is available for redistribution with the authors’ permission. The aggregate derivative is hosted here with source attribution; this record does not assign a CC0 license.',
    },
    official_data: {
      citation: 'National Bureau of Economic Research, Current Population Survey data, Merged Outgoing Rotation Groups (MORG).',
      doi: '10.60592/qr2p-hf06',
      url: 'https://www.nber.org/research/data/current-population-survey-cps-data-nber',
      years: '1979–1999',
    },
    extraction_script: '/scripts/causal-practice/build-bdm-cps-panel.R',
    manifest_builder: '/scripts/causal-practice/build-bdm-manifest.mjs',
  },
  sample: {
    population: 'Women ages 25–50 in the fourth outgoing rotation month with positive usual weekly earnings; District of Columbia excluded.',
    individual_records: 490509,
    states: 50,
    years: { first: Math.min(...years), last: Math.max(...years), count: years.size },
    state_year_cells: rows.length,
    minimum_cell_size: Math.min(...cellSizes),
    maximum_cell_size: Math.max(...cellSizes),
    weights: 'Unweighted; the prepared upstream extract contains no CPS earnings weights.',
  },
  variables: [
    { name: 'state', definition: 'State code from the prepared upstream MORG extract; not a Census FIPS code.' },
    { name: 'state_name', definition: 'State name corresponding to the upstream state code.' },
    { name: 'year', definition: 'Calendar year, 1979–1999.' },
    { name: 'women_in_cell', definition: 'Number of individual records in the state-year cell; not an analytic weight in the baseline model.' },
    { name: 'mean_log_weekly_earnings', definition: 'Unweighted state-year mean of log usual weekly earnings.' },
    { name: 'age_adjusted_log_weekly_earnings', definition: 'Unweighted state-year mean of individual residuals from a pooled OLS quartic in age, estimated for this sample.' },
    { name: 'law_post', definition: 'Generated only in the interactive assignment export: 1 for a randomly selected treated state in the adoption year or later; 0 otherwise.' },
  ],
  exercise: {
    design: 'A hypothetical placebo law is randomly assigned to 25 of the 50 states, with a common adoption year drawn uniformly from 1985 through 1995. No policy effect is added to the observed outcome panel.',
    model: 'age_adjusted_log_weekly_earnings on law_post (the generated placebo treated × post indicator), state fixed effects, and year fixed effects.',
    inference_comparison: ['conventional homoskedastic OLS standard error', 'HC1 heteroskedasticity-robust standard error', 'CR1 standard error clustered by state'],
    randomization_inference: 'A Monte Carlo two-sided randomization p-value redraws treated states and the common adoption year under the stated hypothetical assignment mechanism and the sharp null.',
  },
  limits: [
    'This is a transparent adaptation using the prepared CPS sample, not a reproduction of Bertrand, Duflo, and Mullainathan’s Table II. The upstream prepared data omit education and CPS earnings weights used in the paper’s preferred specifications.',
    'The placebo law is a teaching assignment mechanism imposed on fixed observed state outcome histories; it is not the historical assignment process for actual minimum-wage laws.',
    'The dataset contains state-year aggregates, not person-level CPS records.',
  ],
};

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Wrote ${manifestPath} (${manifest.rows} rows, ${manifest.bytes} bytes, ${manifest.sha256}).`);
