export const AK91_QOB_CSV = '/data/causal-practice/ak91-qob-1930-39-v1.csv';
export const AK91_QOB_DATASET = 'ak91-qob';

export function ak91QobBrowserDoFile(model = 'table_v_age_adjusted') {
  const specifications = {
    common_quarter: [
      '* Three common quarter indicators with birth-year effects',
      'import delimited using "ak91-qob-1930-39-v1.csv", clear asdouble',
      'ivregress 2sls lwklywge i.yob (educ = ib4.qob)',
      'estat firststage',
    ],
    quarter_by_year: [
      '* Quarter-of-birth interactions with birth-year effects',
      'import delimited using "ak91-qob-1930-39-v1.csv", clear asdouble',
      'ivregress 2sls lwklywge i.yob (educ = ibn.yob#ib4.qob)',
      'estat firststage',
    ],
    table_v_age_adjusted: [
      '* Focused age-adjusted 1930–39 specification from Table V',
      'import delimited using "ak91-qob-1930-39-v1.csv", clear asdouble',
      'generate double ageqsq = ageq^2',
      'ivregress 2sls lwklywge i.yob c.ageq c.ageqsq (educ = ibn.yob#ib4.qob)',
      'estat firststage',
    ],
  };
  if (!specifications[model]) throw new RangeError(`Unknown AK QOB specification: ${model}`);
  return ['* AK 1991 quarter-of-birth sample: 1980 Census, 1930–39 cohort', ...specifications[model]].join('\n') + '\n';
}

export function ak91QobArDoFile(beta = 0.08) {
  if (!Number.isFinite(beta)) throw new TypeError('The candidate return must be finite.');
  const label = String(beta).replace(/\./g, '_').replace(/-/g, 'm');
  return [
    `* Anderson–Rubin test of the candidate return beta = ${beta}`,
    'import delimited using "ak91-qob-1930-39-v1.csv", clear asdouble',
    'generate double ageq_centered = ageq - 45',
    'generate double ageq_centered_sq = ageq_centered^2',
    `generate double y_beta_${label} = lwklywge - (${beta})*educ`,
    `regress y_beta_${label} i.yob c.ageq_centered c.ageq_centered_sq ibn.yob#ib4.qob, vce(robust)`,
    'testparm ibn.yob#ib4.qob',
  ].join('\n') + '\n';
}

export function csvRows(text) {
  const [headerLine, ...lines] = text.trim().split(/\r?\n/);
  const headers = headerLine.split(',');
  return lines.map(line => Object.fromEntries(line.split(',').map((value, index) => [headers[index], Number(value)])));
}
