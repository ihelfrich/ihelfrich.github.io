import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { parseNswMatchingCsv, summarizeNswMatching, nswMatchingDoFile } from '../../src/lib/causal-practice/nsw-matching.mjs';

const csvPath = 'public/data/causal-practice/nsw-matching-v1.csv';
const manifestPath = 'public/data/causal-practice/nsw-matching-v1.json';
const csv = await readFile(csvPath);
const csvText = csv.toString('utf8');
const rows = parseNswMatchingCsv(csvText);
const hash = data => createHash('sha256').update(data).digest('hex');
const digest = hash(csv);
const doFile = Buffer.from(nswMatchingDoFile('NSW_CPS3', 'nsw-matching-v1.csv'));
const doPath = 'public/data/causal-practice/nsw-matching-v1.do';
await writeFile(doPath, doFile);
const extractionPath = 'scripts/causal-practice/build-nsw-matching-data.R';
const extraction = await readFile(extractionPath);

const summaries = Object.fromEntries(['NSW_RCT', 'NSW_CPS3'].map(sample => {
  const result = summarizeNswMatching(rows, sample, 0.2);
  return [sample, {
    observations: result.sampleN,
    treated: result.treatedN,
    controls: result.controlN,
    randomizedBenchmarkRe78Dollars: result.rctBenchmark,
    rawRe78DifferenceDollars: result.rawDifference,
    adjustedOlsTreatCoefficientDollars: result.adjustedDifference,
    matchedAttRe78Dollars: result.matchedAtt,
    matchedDidAttRe78MinusRe75Dollars: result.matchedDid,
    matchedTreated: result.matchedTreatedN,
    uniqueMatchedControls: result.uniqueControlsN,
    commonSupportExcludedTreated: result.commonSupportExcludedN,
    caliperExcludedTreated: result.caliperExcludedN,
    maximumAbsoluteSmdBefore: Math.max(...result.balance.map(item => item.smd)),
    maximumAbsoluteSmdAfter: Math.max(...result.balance.map(item => item.afterSmd)),
  }];
}));

const manifest = {
  dataset: 'nsw-matching',
  version: 1,
  title: 'National Supported Work experiment and CPS-3 comparison sample',
  created: '2026-12-11',
  observations: rows.length,
  samplesAreAlternatives: true,
  sampleBoundary: 'NSW_RCT and NSW_CPS3 are separate analysis samples. The 185 experimentally treated records appear in both arms as the same target group. Do not pool the two samples into one regression.',
  samples: {
    NSW_RCT: {
      label: 'NSW randomized experiment',
      observations: summaries.NSW_RCT.observations,
      treated: summaries.NSW_RCT.treated,
      controls: summaries.NSW_RCT.controls,
      assignment: 'National Supported Work demonstration randomized participants to program assignment or control in this 1974-1978 follow-up subsample.',
      target: 'Average treatment effect for the treated participants in this experimental subsample (ATT); with randomized assignment, the difference in observed mean re78 estimates the assignment effect for this sample.',
    },
    NSW_CPS3: {
      label: 'NSW treated participants with external CPS-3 controls',
      observations: summaries.NSW_CPS3.observations,
      treated: summaries.NSW_CPS3.treated,
      controls: summaries.NSW_CPS3.controls,
      assignment: 'The 185 treated records are from the NSW experimental sample. The 429 CPS-3 comparison records come from an external survey sample and were not randomized into the NSW program.',
      target: 'ATT for the NSW treated sample, if the observed baseline variables suffice for conditional exchangeability and the treated units have suitable common support among CPS-3 controls.',
    },
  },
  variables: {
    sample: { type: 'string', values: ['NSW_RCT', 'NSW_CPS3'], description: 'Identifies separate analysis samples; never pool them.' },
    record_id: { type: 'integer', description: 'Row sequence within the source sample; not an original participant identifier.' },
    comparison_source: { type: 'string', description: 'Readable label for the source of the sample comparison.' },
    treat: { type: 'binary', description: 'NSW program assignment in the randomized sample; NSW treatment membership versus external CPS-3 controls in the observational comparison.' },
    age: { type: 'number', description: 'Age in years at baseline.' },
    educ: { type: 'number', description: 'Years of education at baseline.' },
    black: { type: 'binary', description: 'Indicator for Black.' },
    hisp: { type: 'binary', description: 'Indicator for Hispanic origin.' },
    married: { type: 'binary', description: 'Indicator for married at baseline.' },
    nodegree: { type: 'binary', description: 'Indicator for no high-school degree.' },
    re74: { type: 'number', units: 'US dollars', description: 'Earnings in 1974, before treatment.' },
    re75: { type: 'number', units: 'US dollars', description: 'Earnings in 1975, before treatment.' },
    re78: { type: 'number', units: 'US dollars', description: 'Earnings in 1978, after the NSW program period.' },
  },
  missingness: Object.fromEntries(['treat', 'age', 'educ', 'black', 'hisp', 'married', 'nodegree', 're74', 're75', 're78'].map(key => [key, rows.filter(row => !Number.isFinite(row[key])).length])),
  transformation: {
    sources: {
      randomized: 'causaldata 0.1.4 data object nsw_mixtape (445 observations).',
      externalComparison: 'MatchIt 4.8.2 data object lalonde (614 observations): 185 NSW treated participants plus 429 CPS-3 controls. The MatchIt source contains a three-category race variable; it is recoded to black and hispanic indicators. MatchIt help text labels the comparison as PSID, while the MatchIt paper source note identifies CPS3_CONTROLS.TXT and the NBER documentation reports the 429-observation CPS-3 file; this release follows the paper source note and NBER file counts and records the documentation discrepancy explicitly.',
    },
    repeatedTreatedRecords: 'The same 185 NSW treated records are intentionally repeated across NSW_RCT and NSW_CPS3 because each sample answers a different comparison question. Their order aligns across source objects; earnings differ only because the source files round to different precision (maximum absolute discrepancy below $0.002). record_id is scoped to sample.',
    extractionScript: '/data/causal-practice/build-nsw-matching-data.R',
    csv: '/data/causal-practice/nsw-matching-v1.csv',
    doFile: '/data/causal-practice/nsw-matching-v1.do',
  },
  provenance: {
    nswDataPage: 'https://users.nber.org/~rdehejia/nswdata2.html',
    originalExperiment: 'https://www.mdrc.org/work/publications/national-supported-work-demonstration',
    packageArchives: [
      { package: 'causaldata', version: '0.1.4', license: 'GPL-3', url: 'https://cran.r-project.org/src/contrib/causaldata_0.1.4.tar.gz', sha256: 'a3cf626e92fc1d173ffac0287dfa1b2069958395cbab91e8b555540a89b06549', member: 'causaldata/data/nsw_mixtape.rda' },
      { package: 'MatchIt', version: '4.8.2', license: 'GPL-2 | GPL-3', url: 'https://cran.r-project.org/src/contrib/MatchIt_4.8.2.tar.gz', sha256: '7e23548ed4c1250a2965b0b44e18d2e2c9885c3884778b0b7b936e8107da6c8a', member: 'MatchIt/data/lalonde.tab' },
    ],
    dataTerms: 'The packages are distributed under the stated package licenses. Those package licenses do not establish separate reuse terms for the underlying historical NSW and survey records. The NBER data page documents the sample files but does not state a distinct data license. This teaching release attributes the sources and does not label the source data CC0 or open-licensed.',
    checksums: {
      csvSha256: digest,
      csvBytes: csv.byteLength,
      doFileSha256: hash(doFile),
      extractionScriptSha256: hash(extraction),
    },
  },
  research: {
    estimand: 'Average effect of NSW program assignment on 1978 earnings for the treated NSW participants in the RE74 subsample; the randomized estimate is the design benchmark. Observational matching targets this ATT only under conditional exchangeability, overlap, consistency, and no interference.',
    outcome: 're78, annual earnings in 1978, in the source data’s dollar units.',
    design: 'LaLonde-style experimental benchmarking: compare an estimate using the randomized NSW controls with estimates that replace them with an external CPS-3 comparison group.',
    propensityModel: 'Logit probability of treatment using the eight observed pre-treatment covariates age, education, Black, Hispanic, married, no high-school degree, re74, and re75.',
    matchingAlgorithm: 'Greedy 1:1 nearest-neighbor matching with replacement on the estimated logit propensity score. First retain treated observations whose score falls between the minimum and maximum control scores. A caliper is a user-selected multiple of the standard deviation of the logit score among the retained treated plus all controls; default 0.20 SD. Ties go to the lowest source row identifier. The treated units receive equal weight in the matched ATT.',
    didMatching: 'The matched change estimate replaces re78 with re78 - re75 and compares treated and matched-control changes. Its causal interpretation additionally requires conditional parallel trends; it is not automatically valid because it uses two earnings years.',
    inference: 'The page reports point estimates and balance/overlap diagnostics. It does not report a matched standard error or p-value. The randomized benchmark is a sample difference in means, not the paper’s full published table or an exact randomization-inference calculation.',
    knownResults: summaries,
    limitations: [
      'This is a focused teaching adaptation using the 185-treated RE74 subsample and CPS-3 controls; it does not reproduce every sample or table in LaLonde (1986), Dehejia and Wahba (1999, 2002), or Smith and Todd (2005).',
      'The baseline match is one transparent greedy algorithm. Changing covariates, caliper, replacement, support trimming, or match order can change the estimate and retained population.',
      'The 185 treated people occur in both samples; the two sample labels are alternative comparison designs, not independent groups for a pooled regression.',
      'Matching balances only observed pretreatment covariates. It cannot diagnose or remove selection on unobservables.',
      'A strong estimate under one sample or specification does not validate matching in other settings; Smith and Todd document sensitivity to score variables and analysis sample.',
      'Pre-treatment earnings differences motivate a matched difference-in-differences comparison, but conditional parallel trends remains an assumption.',
      'Underlying data reuse terms are not separately specified by the package licenses or the NBER data page.',
    ],
  },
  analysis: {
    defaultSample: 'NSW_CPS3',
    defaultCaliperSd: 0.2,
    defaultAlgorithm: 'greedy nearest neighbor, one control per treated observation, replacement allowed, treated common-support trimming, stable row-id tie break',
    rctBenchmarkDollars: summaries.NSW_RCT.randomizedBenchmarkRe78Dollars,
    cps3RawDifferenceDollars: summaries.NSW_CPS3.rawRe78DifferenceDollars,
    cps3AdjustedOlsCoefficientDollars: summaries.NSW_CPS3.adjustedOlsTreatCoefficientDollars,
    cps3MatchedAttDollars: summaries.NSW_CPS3.matchedAttRe78Dollars,
    cps3MatchedDidAttDollars: summaries.NSW_CPS3.matchedDidAttRe78MinusRe75Dollars,
    outcomeDifferenceConvention: 'Mean re78 for treat=1 minus mean re78 for treat=0. Positive estimates indicate higher observed or estimated 1978 earnings among NSW-treated participants.',
    matchedOutcomeChangeConvention: 'Mean (re78 - re75) among matched treated participants minus the corresponding mean change among their matched controls.',
  },
  references: [
    { label: 'LaLonde (1986), American Economic Review', url: 'https://ideas.repec.org/a/aea/aecrev/v76y1986i4p604-20.html' },
    { label: 'Dehejia and Wahba (1999), Journal of the American Statistical Association', doi: '10.1080/01621459.1999.10473858', url: 'https://doi.org/10.1080/01621459.1999.10473858' },
    { label: 'Smith and Todd (2005), Journal of Econometrics', doi: '10.1016/j.jeconom.2004.04.011', url: 'https://doi.org/10.1016/j.jeconom.2004.04.011' },
    { label: 'Austin (2011), caliper-width simulation study', doi: '10.1002/pst.433', url: 'https://doi.org/10.1002/pst.433' },
    { label: 'MatchIt dataset documentation and source', url: 'https://cran.r-project.org/web/packages/MatchIt/refman/MatchIt.html' },
    { label: 'NBER NSW comparison-sample documentation', url: 'https://users.nber.org/~rdehejia/nswdata2.html' },
  ],
  artifacts: {
    csv: { path: '/data/causal-practice/nsw-matching-v1.csv', bytes: csv.byteLength, sha256: digest },
    doFile: { path: '/data/causal-practice/nsw-matching-v1.do', bytes: doFile.byteLength, sha256: hash(doFile) },
    extractionScript: { path: '/data/causal-practice/build-nsw-matching-data.R', bytes: extraction.byteLength, sha256: hash(extraction) },
  },
  manifestPath: '/data/causal-practice/nsw-matching-v1.json',
};

await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ manifestPath, observations: rows.length, sha256: digest, results: summaries }, null, 2));
