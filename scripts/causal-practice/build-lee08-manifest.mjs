import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { lee08DoFile, parseLee08Csv, summarizeLee08 } from '../../src/lib/causal-practice/lee08.mjs';

const csvPath = 'public/data/causal-practice/lee08-close-election-v1.csv';
const manifestPath = 'public/data/causal-practice/lee08-close-election-v1.json';
const csv = await readFile(csvPath);
const rows = parseLee08Csv(csv.toString('utf8'));
const sha256 = createHash('sha256').update(csv).digest('hex');
const doFile = lee08DoFile({ bandwidth: 2, degree: 1 });
const doFilePath = 'public/data/causal-practice/lee08-close-election-v1.do';
const doFileBytes = Buffer.from(doFile);
await writeFile(doFilePath, doFileBytes);
const extractionPath = 'public/data/causal-practice/build-lee08-data.R';
const extractionBytes = await readFile(extractionPath);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const margins = rows.map(row => row.margin);
const voteShares = rows.map(row => row.voteshare);
const bandwidthResults = [0.5, 1, 2, 5, 10, 20].map(bandwidth => {
  const result = summarizeLee08(rows, { bandwidth, degree: 1 });
  return { bandwidth, observations: result.local.n, estimate: result.local.estimate, hc1_se: result.local.se };
});
const globalPolynomialResults = [1, 2, 3, 4].map(degree => {
  const result = summarizeLee08(rows, { bandwidth: 2, degree });
  return { degree, estimate: result.global.estimate, hc1_se: result.global.se };
});
const manifest = {
  dataset: 'lee08-close-election',
  version: 1,
  title: 'Lee (2008) close U.S. House election sample, as distributed by RDHonest 1.0.3',
  observations: rows.length,
  variables: {
    margin: { label: 'Democratic margin of victory', unit: 'percentage points', treatment_rule: 'A Democratic win is margin >= 0.' },
    voteshare: { label: 'Democratic vote share in the next election', unit: 'percent' }
  },
  sha256,
  artifacts: {
    csv: { path: '/data/causal-practice/lee08-close-election-v1.csv', bytes: csv.byteLength, sha256 },
    stata_do_file: { path: '/data/causal-practice/lee08-close-election-v1.do', bytes: doFileBytes.byteLength, sha256: digest(doFileBytes) },
    extraction_script: { path: '/data/causal-practice/build-lee08-data.R', bytes: extractionBytes.byteLength, sha256: digest(extractionBytes) }
  },
  provenance: {
    source_object: 'lee08',
    source_package: 'RDHonest',
    source_package_version: '1.0.3',
    source_package_license: 'GPL-3',
    source_package_page: 'https://cran.r-project.org/package=RDHonest',
    source_archive: 'https://cran.r-project.org/src/contrib/Archive/RDHonest/RDHonest_1.0.3.tar.gz',
    source_archive_sha256: '0a1e370e1300b9d5a2771b71ffd8eed8c17d3bf5e777839a872e96fd36e3d73e',
    upstream_documented_source: 'Mostly Harmless Econometrics data archive',
    upstream_source_url: 'https://economics.mit.edu/people/faculty/josh-angrist/mhe-data-archive',
    extraction_script: '/data/causal-practice/build-lee08-data.R',
    dataset_record: '/datasets/lee08-close-election-v1/',
    transformation: 'The two documented source columns are retained without row filtering; treatment indicators and polynomial terms are generated in the analysis script and browser analysis.'
  },
  research: {
    paper: 'David S. Lee (2008), Randomized experiments from non-random selection in U.S. House elections, Journal of Econometrics 142(2), 675–697.',
    doi: '10.1016/j.jeconom.2007.05.004',
    estimand: 'The discontinuity at zero Democratic vote margin in Democratic vote share at the next election; interpreted as the local incumbency advantage for elections near a tie under the RDD assumptions.',
    design: 'Sharp regression discontinuity at a Democratic margin of zero.',
    limitations: [
      'This is a reduced two-variable data object, not a full reproduction of the paper.',
      'The object omits election, district, and other covariate identifiers needed for the paper’s full specification and dependence-robust inference.',
      'The HC1 standard errors shown by this exercise are row-level diagnostics and do not account for clustering or repeated district observations.',
      'There is no exact zero-margin observation; the discontinuity is estimated by extrapolating local regression functions from either side.'
    ]
  },
  analysis: {
    bandwidth_sensitivity: bandwidthResults,
    global_polynomial_sensitivity: globalPolynomialResults,
    standard_error_note: 'HC1 heteroskedasticity-robust, treating rows as independent. These are descriptive checks, not the paper’s preferred inference.'
  },
  do_file: '/data/causal-practice/lee08-close-election-v1.do',
  ranges: {
    margin: [Math.min(...margins), Math.max(...margins)],
    voteshare: [Math.min(...voteShares), Math.max(...voteShares)]
  },
  references: [
    { label: 'Lee (2008), original article', doi: '10.1016/j.jeconom.2007.05.004', url: 'https://doi.org/10.1016/j.jeconom.2007.05.004' },
    { label: 'Caughey and Sekhon (2011), diagnostic critique of close U.S. House races', doi: '10.1093/pan/mpr032', url: 'https://doi.org/10.1093/pan/mpr032' }
  ]
};
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ manifestPath, rows: rows.length, sha256, bandwidthResults, globalPolynomialResults }, null, 2));
