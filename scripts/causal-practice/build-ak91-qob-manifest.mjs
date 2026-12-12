import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const directory = path.join(root, 'public/data/causal-practice');
const stem = 'ak91-qob-1930-39';
const file = async name => readFile(path.join(directory, name));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const [csv, cellsCsv, resultsBytes, stataDo, arDo] = await Promise.all([
  file(`${stem}-v1.csv`),
  file(`${stem}-cells-v1.csv`),
  file(`${stem}-results-v1.json`),
  file(`${stem}-v1.do`),
  file('ak91-qob-ar-beta-008-v1.do'),
]);
const results = JSON.parse(resultsBytes.toString('utf8'));
const lineCount = bytes => bytes.toString('utf8').trimEnd().split('\n').length - 1;

if (lineCount(csv) !== 329509 || lineCount(cellsCsv) !== 40 || results.n !== 329509) {
  throw new Error('The AK QOB artifacts do not match the documented sample size and cell count.');
}

const manifest = {
  schema_version: 1,
  dataset_id: 'ak91-qob-1930-39-v1',
  title: 'Angrist–Krueger quarter-of-birth sample, 1930–1939 cohort',
  description: 'A focused individual-level teaching file from the 1980 Census quarter-of-birth data used in Angrist and Krueger (1991).',
  unit_of_observation: 'Man in the 1980 Census sample',
  observations: results.n,
  sample: 'Men born 1930–1939 in the 1980 Census extract; all 329,509 source records retained.',
  provenance: {
    archive: 'Angrist Data Archive, MIT',
    archive_url: 'https://economics.mit.edu/people/faculty/josh-angrist/angrist-data-archive',
    source_file: 'asciiqob.txt in asciiqob.zip',
    source_download: results.source.archive_url,
    source_archive_sha256: results.source.archive_sha256,
    extracted_source_sha256: results.source.extracted_text_sha256,
    permission: 'The archive permits teaching and research use with attribution. This derivative retains the source attribution and paper citation.',
    transformation: 'Read the five source fields, retain log weekly wages, education, birth year and birth quarter, omit place-of-birth code, and derive 1980 Census AGEQ. The derived AGEQ matches AGEQ minus 1900 in the full QOB archive for all 40 birth-year × quarter cells.',
    transformation_script: 'scripts/causal-practice/build-ak91-qob-data.R',
    cross_check: 'The 1930–1939 records and source variables were compared with the larger official QOB archive; AGEQ was checked in every birth-year × quarter cell.',
  },
  paper: {
    citation: 'Angrist, Joshua D., and Alan B. Krueger. 1991. “Does Compulsory School Attendance Affect Schooling and Earnings?” Quarterly Journal of Economics 106(4): 979–1014.',
    doi: 'https://doi.org/10.2307/2937954',
  },
  variables: [
    { name: 'lwklywge', type: 'numeric', meaning: 'Natural logarithm of usual weekly wages, source variable LWKLYWGE.' },
    { name: 'educ', type: 'numeric', meaning: 'Years of completed education, source variable EDUC.' },
    { name: 'yob', type: 'integer', meaning: 'Year of birth, coded 30–39 for 1930–1939.' },
    { name: 'qob', type: 'integer', meaning: 'Quarter of birth, 1–4.' },
    { name: 'ageq', type: 'numeric', meaning: '1980 Census age in quarter-year units, derived as 80 − yob − 0.25 × (qob − 1); the original Table V code then forms ageq squared.' },
  ],
  model_results: results.models,
  replication_scope: {
    label: 'Focused replication of the age-adjusted, no-additional-controls 1930–1939 2SLS specification in the authors’ Table V program.',
    reference_program: 'QOB Table V.do in the MIT Angrist Data Archive.',
    reference_output: 'QOB_V.log in the MIT Angrist Data Archive.',
    estimate: results.models.table_v_age_adjusted.iv.estimate,
    standard_error: results.models.table_v_age_adjusted.iv.se,
    interpretation: 'This reproduces one 1980 Census cohort specification. It is not a replication of the full paper or all Table V columns.',
  },
  artifacts: {
    csv: { path: `/data/causal-practice/${stem}-v1.csv`, rows: lineCount(csv), bytes: csv.byteLength, sha256: sha256(csv) },
    birth_year_quarter_cells: { path: `/data/causal-practice/${stem}-cells-v1.csv`, rows: lineCount(cellsCsv), bytes: cellsCsv.byteLength, sha256: sha256(cellsCsv) },
    model_results: { path: `/data/causal-practice/${stem}-results-v1.json`, bytes: resultsBytes.byteLength, sha256: sha256(resultsBytes) },
    stata_do_file: { path: `/data/causal-practice/${stem}-v1.do`, bytes: stataDo.byteLength, sha256: sha256(stataDo) },
    ar_candidate_do_file: { path: '/data/causal-practice/ak91-qob-ar-beta-008-v1.do', bytes: arDo.byteLength, sha256: sha256(arDo) },
  },
  statistical package: {
    sample_command: `import delimited using "${stem}-v1.csv", clear`,
    table_v_commands: [
      'generate ageqsq = ageq^2',
      'regress lwklywge educ i.yob c.ageq c.ageqsq',
      'ivregress 2sls lwklywge i.yob c.ageq c.ageqsq (educ = ibn.yob#ib4.qob)',
      'estat firststage',
    ],
    note: 'The browser Console handoff loads this hosted CSV and the commands from the interactive practice page. The data stay in the browser.',
    ar_candidate: {
      candidate_beta: 0.08,
      file: '/data/causal-practice/ak91-qob-ar-beta-008-v1.do',
      method: 'Regress log weekly wages minus candidate_beta × education on birth-year effects, age controls, and quarter-by-birth-year instruments; jointly test the excluded instruments with a heteroskedasticity-robust covariance estimator.',
      interpretation: 'This Anderson–Rubin test is robust to weak identification under instrument validity. It does not protect against instrument invalidity. Repeat at candidate values to trace a confidence set.',
    },
  },
};

await writeFile(path.join(directory, `${stem}-v1.json`), `${JSON.stringify(manifest, null, 2)}\n`);
process.stdout.write(`${JSON.stringify({ dataset: manifest.dataset_id, rows: manifest.observations, sha256: manifest.artifacts.csv.sha256, bytes: manifest.artifacts.csv.bytes })}\n`);
