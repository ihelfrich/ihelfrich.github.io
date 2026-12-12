import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { parseCardCsv, summarizeCardProximity, cardProximityDoFile } from '../../src/lib/causal-practice/card-proximity.mjs';

const csvPath = 'public/data/causal-practice/card-proximity-v1.csv';
const doPath = 'public/data/causal-practice/card-proximity-v1.do';
const manifestPath = 'public/data/causal-practice/card-proximity-v1.json';
const csv = await readFile(csvPath);
const rows = parseCardCsv(csv.toString('utf8'));
const doFile = Buffer.from(cardProximityDoFile);
await writeFile(doPath, doFile);
const extraction = await readFile('scripts/causal-practice/build-card-proximity-data.R');
const hash = data => createHash('sha256').update(data).digest('hex');
const rounded = value => Number(value.toFixed(8));
const noFamily = summarizeCardProximity(rows, false);
const family = summarizeCardProximity(rows, true);

const variableLabels = {
  id: 'Sequential respondent identifier in the NLS Young Men extract.',
  nearc2: 'Indicator: grew up near an accredited two-year college in 1966.',
  nearc4: 'Instrument: grew up near an accredited four-year college in 1966.',
  nearc4a: 'Indicator: near an accredited public four-year college in 1966.',
  nearc4b: 'Indicator: near an accredited private four-year college in 1966.',
  ed76: 'Completed years of education in 1976.', ed66: 'Completed years of education in 1966.', age76: 'Age in years in 1976.',
  daded: 'Father’s education; author extract replaces missing values with the mean.', nodaded: 'Indicator: father’s education was imputed.',
  momed: 'Mother’s education; author extract replaces missing values with the mean.', nomomed: 'Indicator: mother’s education was imputed.',
  weight: 'NLS sampling weight for the 1976 cross-section; not used in the reported unweighted replication.',
  momdad14: 'Lived with mother and father at age 14.', sinmom14: 'Lived with a single mother at age 14.', step14: 'Lived with a step-parent at age 14.',
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`reg66${i + 1}`, `Indicator: 1966 region category ${i + 1}.`])),
  south66: 'Lived in the South in 1966.', work76: 'Worked in 1976.', work78: 'Worked in 1978.',
  lwage76: 'Natural log of hourly wage in 1976; author codebook notes outlier trimming.',
  lwage78: 'Natural log of hourly wage in 1978; author codebook notes outlier trimming.',
  famed: 'Categorical classification of the joint parental-education group (1–9).', black: 'Indicator: respondent is Black.',
  smsa76r: 'Lived in a standard metropolitan statistical area in 1976.', smsa78r: 'Lived in an SMSA in 1978.',
  reg76r: 'Lived in the South in 1976.', reg78r: 'Lived in the South in 1978.', reg80r: 'Lived in the South in 1980.',
  smsa66r: 'Lived in an SMSA in 1966.', wage76: 'Hourly wage in cents in 1976.', wage78: 'Hourly wage in cents in 1978.', wage80: 'Hourly wage in cents in 1980.',
  noint78: 'Indicator: noninterview in 1978.', noint80: 'Indicator: noninterview in 1980.',
  enroll76: 'Enrolled in school in 1976.', enroll78: 'Enrolled in school in 1978.', enroll80: 'Enrolled in school in 1980.',
  kww: 'Knowledge of the World of Work score.', iq: 'Normed IQ score.', marsta76: 'Marital status category in 1976.', marsta78: 'Marital status category in 1978.',
  marsta80: 'Marital status category in 1980.', libcrd14: 'Library card in the respondent’s home at age 14.'
};

const manifest = {
  dataset: 'card-proximity-iv', version: 1, title: 'Card college proximity, schooling, and wages', created: '2026-12-11',
  sourceRows: rows.length, analyticRows: 3010, analyticRestriction: 'Nonmissing lwage76, the author-defined 1976 log-wage outcome. The CSV preserves all 3,613 source rows and missing values.',
  variables: Object.fromEntries(Object.entries(variableLabels).map(([name, description]) => [name, { type: name === 'id' ? 'identifier' : 'numeric', description }])),
  missingness: Object.fromEntries(Object.keys(variableLabels).map(name => [name, rows.filter(row => row[name] === null).length])),
  transformation: {
    extractionScript: '/data/causal-practice/build-card-proximity-data.R', csv: '/data/causal-practice/card-proximity-v1.csv', doFile: '/data/causal-practice/card-proximity-v1.do',
    analysisSample: 'The 3,010 rows with nonmissing lwage76 are exactly the same respondent IDs in the same order as the 3,010-row card teaching extract documented by the wooldridge package. The other 603 author-source rows are retained in the hosted CSV but are outside the 1976 wage regression sample.',
    derivedTerms: 'exp76 = age76 - ed76 - 6; exp762 = exp76 squared; age762 = age76 squared; f1-f8 indicate famed categories 1-8 (category 9 omitted). No source observations are otherwise changed. The author-file parental education values are mean-imputed, with nodaded and nomomed indicators retained.',
    noWeights: 'The published replication specifications reproduced here are unweighted. The source weight variable is provided but not applied.'
  },
  provenance: {
    authorDataPage: 'https://davidcard.berkeley.edu/data_sets.html', authorArchive: 'https://davidcard.berkeley.edu/data_sets/proximity.zip',
    authorReadme: 'https://davidcard.berkeley.edu/readme/proximity-readme.txt', authorPaper: 'https://davidcard.berkeley.edu/papers/geo_var_schooling.pdf',
    archiveMember: 'nls.dat', sourceArchiveSha256: '0e9b2ad4182ea631ca3dd8a5fff6c1b0ab86b56c6a3fa868870f716e8d82691f',
    citation: 'Card, David. 1995. “Using Geographic Variation in College Proximity to Estimate the Return to Schooling.” In Aspects of Labor Market Behaviour: Essays in Honour of John Vanderkamp, pp. 201–222. Toronto: University of Toronto Press. Earlier version: NBER Working Paper 4483 (1993), https://doi.org/10.3386/w4483.',
    readmeReferenceDiscrepancy: 'The source readme names NBER Working Paper 4832 (August 1994), but the NBER record for 4832 is Card’s distinct paper “Earnings, Schooling, and Ability Revisited.” NBER identifies “Using Geographic Variation in College Proximity to Estimate the Return to Schooling” as Working Paper 4483 (October 1993), later published in 1995. This release follows the title-specific NBER and Princeton records.',
    relatedTeachingExtract: 'The wooldridge package documents Professor Card as the data provider and includes 3,010 observations and 34 variables. Its card object is the wage-observed subset of this author file by ID/order and shared variables; it is not a different sample. This release uses the original author file because it preserves the full respondent list and the parental-education imputation flags.',
    dataTerms: 'The author’s data page publicly links this archive but states no separate data-reuse license. The Wooldridge package license is not treated as a license for the underlying historical records. This release attributes the author source and makes no CC0 or open-license claim.',
    checksums: {
      sourceArchiveSha256: '0e9b2ad4182ea631ca3dd8a5fff6c1b0ab86b56c6a3fa868870f716e8d82691f',
      csvSha256: hash(csv), csvBytes: csv.byteLength, doFileSha256: hash(doFile), doFileBytes: doFile.byteLength,
      extractionScriptSha256: hash(extraction), manifestBuilderSha256: hash(await readFile('scripts/causal-practice/build-card-proximity-manifest.mjs'))
    }
  },
  research: {
    question: 'How much do hourly wages change with another year of schooling, and what schooling variation does college proximity use to estimate that return?',
    population: 'Men in the original National Longitudinal Survey Young Men cohort, observed in the 1976 cross-section; the wage analysis sample is the 3,010 respondents with nonmissing lwage76.',
    treatment: 'Years of education completed by 1976 (continuous endogenous regressor).', outcome: 'lwage76, author-defined natural log hourly wage in 1976; coefficients are log points per schooling year.',
    instrument: 'nearc4, an indicator that the respondent grew up near an accredited four-year college in 1966. This is not a randomized assignment.',
    estimand: 'The Card baseline 2SLS coefficient on ed76, under the stated linear model and IV assumptions. With heterogeneous returns and continuous schooling, do not call it the canonical binary-treatment complier LATE; it is a local weighted response to the schooling margins shifted by proximity under additional assumptions.',
    assumptions: {
      relevance: 'Conditional on the included controls, nearc4 predicts schooling; the full-sample first-stage coefficient is about 0.32 years.',
      independence: 'Conditional on the specified controls, proximity in 1966 is independent of unobserved potential wage and schooling determinants. This is a substantive quasi-experimental assumption, not a consequence of regression.',
      exclusion: 'Conditional on controls, growing up near a four-year college affects 1976 wages through schooling, not through local labor demand, school quality, family location choices, migration, networks, or another direct path.',
      treatmentResponse: 'The constant-slope 2SLS model identifies a common return. A heterogeneous-return interpretation requires an appropriate local-weight interpretation; binary-complier LATE also requires a binary treatment, binary instrument, monotonicity, and the standard IV conditions.'
    },
    estimates: {
      noFamilyControls: {
        N: noFamily.observations, OLS: rounded(noFamily.ols.estimate), OLS_SE: rounded(noFamily.ols.se), firstStage: rounded(noFamily.firstStage.estimate), firstStage_SE: rounded(noFamily.firstStage.se),
        reducedForm: rounded(noFamily.reducedForm.estimate), reducedForm_SE: rounded(noFamily.reducedForm.se), WaldRatio: rounded(noFamily.waldRatio.estimate), CardPublishedSpecification: rounded(noFamily.cardPublishedIv.estimate), CardPublished_SE: rounded(noFamily.cardPublishedIv.se)
      },
      familyControls: {
        N: family.observations, OLS: rounded(family.ols.estimate), OLS_SE: rounded(family.ols.se), firstStage: rounded(family.firstStage.estimate), firstStage_SE: rounded(family.firstStage.se),
        reducedForm: rounded(family.reducedForm.estimate), reducedForm_SE: rounded(family.reducedForm.se), WaldRatio: rounded(family.waldRatio.estimate), CardPublishedSpecification: rounded(family.cardPublishedIv.estimate), CardPublished_SE: rounded(family.cardPublishedIv.se),
        CardPublishedOLSReference: { estimate: 0.073, se: 0.004 }, CardPublishedIVReference: { estimate: 0.132, se: 0.049 }
      }
    },
    interpretation: 'With family-background controls, OLS is 0.0726 log points per schooling year; the published IV specification is 0.1324 (conventional SE 0.0493), matching Card’s rounded 0.073 (0.004) and 0.132 (0.049). The IV point estimate is about a 14.1% wage difference for one additional year under the log-linear model, but its conventional uncertainty is much larger than OLS uncertainty. The point-estimate gap alone does not establish statistically significant OLS bias.',
    modelDetails: {
      OLS: 'lwage76 on ed76, exp76, exp762, black, smsa76r, reg76r, smsa66r, reg662-reg669, daded, momed, nodaded, nomomed, f1-f8, momdad14, and sinmom14.',
      Wald: 'Panel A treats experience and experience squared as exogenous. With one endogenous regressor and one excluded instrument, the covariate-adjusted reduced-form nearc4 coefficient divided by the first-stage nearc4 coefficient equals the 2SLS education coefficient. With family controls: 0.04527 / 0.32235 = 0.14042.',
      CardPublished: 'The basic published IV specification treats ed76, exp76, and exp762 as endogenous; instruments them with nearc4, age76, and age762; and includes the listed geographic, demographic, and family controls. It reproduces Card’s 1995 Table 4 basic estimate to rounding.'
    },
    limitations: [
      'This is a focused numerical reconstruction of Card’s 1976 basic OLS and IV estimates, not a reproduction of every table, subgroup, standard-error choice, or specification in the article.',
      'College proximity is not randomized. Strong first-stage evidence cannot establish independence or exclusion.',
      'The instrument’s exclusion restriction may fail through local labor-market conditions, local school quality, family residential choice, migration, networks, or other geographic channels.',
      'Proximity is measured in 1966 when respondents were age 14–24. Card discusses possible residential sorting and reports a 14–19-in-1966 sensitivity analysis; the age-restricted estimate is not a proof of exogeneity.',
      'The outcome sample is selected by nonmissing 1976 log wages. Generalizing beyond respondents with observed wages requires assumptions about sample selection.',
      'The release is unweighted although an NLS sampling-weight variable is supplied; estimates target this analytic sample, not automatically the national population.',
      'A binary-instrument, continuous-schooling IV estimate is not the textbook binary-treatment LATE without additional assumptions and a carefully defined treatment margin.',
      'The source dataset is author-hosted without a stated data license; package licenses are not used as evidence of data rights.'
    ]
  },
  console: { route: '/learn/econometrics-kit/Console/', csv: '/data/causal-practice/card-proximity-v1.csv', doFile: '/data/causal-practice/card-proximity-v1.do', transferId: 'card-proximity-iv' },
  references: [
    { label: 'Card (1995), published chapter and author data page', url: 'https://davidcard.berkeley.edu/data_sets.html' },
    { label: 'Card, NBER Working Paper 4483 (1993)', doi: '10.3386/w4483', url: 'https://www.nber.org/papers/w4483' },
    { label: 'Card author-hosted paper PDF', url: 'https://davidcard.berkeley.edu/papers/geo_var_schooling.pdf' },
    { label: 'Wooldridge card dataset documentation', url: 'https://cran.r-project.org/web/packages/wooldridge/refman/wooldridge.html' },
    { label: 'NBER record for Working Paper 4832 (the distinct Card paper)', url: 'https://www.nber.org/papers/w4832' },
    { label: 'Angrist and Imbens (1995), Identification and Estimation of Local Average Treatment Effects', doi: '10.2307/2171809', url: 'https://doi.org/10.2307/2171809' }
  ]
};
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify({ dataset: manifest.dataset, sourceRows: manifest.sourceRows, analyticRows: manifest.analyticRows, ols: family.ols, wald: family.waldRatio, cardPublishedIv: family.cardPublishedIv, csvSha256: manifest.provenance.checksums.csvSha256, manifestPath }, null, 2));
