import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { parseProp99Csv, PROP99_PUBLISHED_WEIGHTS, prop99DoFile, summarizeProp99 } from '../../src/lib/causal-practice/prop99.mjs';

const csvPath = 'public/data/causal-practice/smoking-prop99-v1.csv';
const manifestPath = 'public/data/causal-practice/smoking-prop99-v1.json';
const csv = await readFile(csvPath);
const rows = parseProp99Csv(csv.toString('utf8'));
const summary = summarizeProp99(rows);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const doFile = prop99DoFile();
const doFileBytes = Buffer.from(doFile);
const doFilePath = 'public/data/causal-practice/smoking-prop99-v1.do';
await writeFile(doFilePath, doFileBytes);
const extractionPath = 'scripts/causal-practice/build-prop99-data.R';
const extractionBytes = await readFile(extractionPath);
const manifest = {
  dataset: 'smoking-prop99',
  version: 1,
  title: 'California Proposition 99 smoking panel, 1970–2000',
  observations: rows.length,
  units: 39,
  years: [1970, 2000],
  intervention: { state: 'California', year: 1989, policy: 'Proposition 99, passed in November 1988 and effective in January 1989' },
  variables: {
    state: { type: 'string', description: 'State name; California is the treated unit.' },
    year: { type: 'integer', description: 'Calendar year, 1970–2000.' },
    cigsale: { type: 'number', description: 'Annual per-capita cigarette sales in packs; tax-revenue-based proxy for consumption.' },
    lnincome: { type: 'number', description: 'Log real per-capita income; missing source values are preserved.' },
    beer: { type: 'number', description: 'Per-capita beer consumption; missing source values are preserved.' },
    age15to24: { type: 'number', description: 'Share of the population ages 15–24; missing source values are preserved.' },
    retprice: { type: 'number', description: 'Retail cigarette price; source units and missingness are retained.' },
  },
  missingness: Object.fromEntries(['state', 'year', 'cigsale', 'lnincome', 'beer', 'age15to24', 'retprice'].map(name => [name, rows.filter(row => row[name] === null).length])),
  sha256: digest(csv),
  artifacts: {
    csv: { path: '/data/causal-practice/smoking-prop99-v1.csv', bytes: csv.byteLength, sha256: digest(csv) },
    stata_do_file: { path: '/data/causal-practice/smoking-prop99-v1.do', bytes: doFileBytes.byteLength, sha256: digest(doFileBytes) },
    extraction_script: { path: '/data/causal-practice/build-prop99-data.R', bytes: extractionBytes.byteLength, sha256: digest(extractionBytes) },
  },
  provenance: {
    source_package: 'tidysynth',
    source_package_version: '0.2.1',
    source_package_license: 'MIT + file LICENSE',
    source_archive: 'https://cran.r-project.org/src/contrib/tidysynth_0.2.1.tar.gz',
    source_archive_sha256: '046b416b437dd2f3d5610ac6a594db1c941c3cf9c208becfdfed0a76ce553281',
    documented_upstream_data_source: 'https://economics.mit.edu/files/11859',
    upstream_data_terms: 'The package identifies the MIT source data but does not state a separate upstream data license; the exact original reuse terms were not independently verified.',
    extraction_script: '/data/causal-practice/build-prop99-data.R',
    transformation: 'The 7 source columns and all 1,209 complete state-year outcomes are retained; source missing values in predictor variables are preserved. Rows are sorted by state and year.',
  },
  research: {
    paper: 'Alberto Abadie, Alexis Diamond, and Jens Hainmueller (2010), Synthetic Control Methods for Comparative Case Studies: Estimating the Effect of California’s Tobacco Control Program, Journal of the American Statistical Association 105(490): 493–505.',
    doi: '10.1198/jasa.2009.ap08746',
    treatment: 'California’s Proposition 99 tobacco-control program, effective 1989.',
    estimand: 'The difference between California’s observed cigarette sales and its synthetic-control counterfactual after 1988, interpreted as a California case-study effect under no-interference and counterfactual-fit assumptions.',
    design: 'Synthetic control comparative case study with nonnegative donor weights summing to one, selected to match pre-intervention predictors and outcomes.',
    published_donor_weights: PROP99_PUBLISHED_WEIGHTS,
    paper_inference: 'The paper reports that California’s post/pre MSPE ratio is about 130 and exceeds all 38 in-space placebo ratios: 1/39 = 0.026. This set does not recompute the paper’s 39 synthetic-control optimizations or permutation statistic.',
    limitations: [
      'The browser baseline applies the five donor weights reported in Table 2; it does not re-estimate the nested predictor-weight matrix or donor weights.',
      'The published in-space placebo p-value is reported from the paper, not newly computed from this extract.',
      'Tax-revenue-based cigarette sales can be affected by cross-border purchases and smuggling.',
      'Interference, contemporaneous changes, and other California-specific shocks can weaken a causal interpretation.',
      'A good pre-treatment fit is evidence about the constructed counterfactual, not proof of post-treatment validity.',
    ],
  },
  analysis: {
    weight_sum: Object.values(PROP99_PUBLISHED_WEIGHTS).reduce((sum, value) => sum + value, 0),
    pre_period: [1970, 1988],
    post_period: [1989, 2000],
    pre_rmse_packs: summary.preRmse,
    average_post_gap_packs: summary.averagePostGap,
    gap_2000_packs: summary.gap2000,
    post_pre_mspe_ratio: summary.postPreMspeRatio,
    gap_convention: 'California observed sales minus weighted synthetic sales; negative values indicate fewer packs sold per capita in California.',
  },
  do_file: '/data/causal-practice/smoking-prop99-v1.do',
  references: [
    { label: 'Abadie, Diamond, and Hainmueller (2010), original article', doi: '10.1198/jasa.2009.ap08746', url: 'https://doi.org/10.1198/jasa.2009.ap08746' },
    { label: 'CRAN tidysynth smoking data documentation', url: 'https://cran.r-project.org/web/packages/tidysynth/refman/tidysynth.html' },
    { label: 'R package source data archive', url: 'https://cran.r-project.org/src/contrib/tidysynth_0.2.1.tar.gz' },
  ],
};
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ manifestPath, rows: rows.length, sha256: digest(csv), analysis: manifest.analysis, missingness: manifest.missingness }, null, 2));
