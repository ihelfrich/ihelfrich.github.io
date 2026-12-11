export const PROP99_CSV = '/data/causal-practice/smoking-prop99-v1.csv';
export const PROP99_MANIFEST = '/data/causal-practice/smoking-prop99-v1.json';
export const PROP99_DATASET = 'prop99-synthetic';
export const PROP99_YEARS = Object.freeze({ first: 1970, last: 2000, intervention: 1989 });
export const PROP99_PUBLISHED_WEIGHTS = Object.freeze({
  Colorado: 0.164,
  Connecticut: 0.069,
  Montana: 0.199,
  Nevada: 0.234,
  Utah: 0.334,
});
export const PROP99_DEFAULTS = Object.freeze({ ...PROP99_PUBLISHED_WEIGHTS });

function splitCsvLine(line) {
  const fields = [];
  let field = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && quoted && line[i + 1] === '"') { field += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { fields.push(field); field = ''; }
    else field += ch;
  }
  fields.push(field);
  return fields;
}

export function parseProp99Csv(text) {
  const lines = String(text).trim().split(/\r?\n/);
  const expected = ['state', 'year', 'cigsale', 'lnincome', 'beer', 'age15to24', 'retprice'];
  if (lines.length < 2 || JSON.stringify(splitCsvLine(lines[0])) !== JSON.stringify(expected)) throw new Error('Unexpected Prop 99 CSV header.');
  const rows = lines.slice(1).map((line, index) => {
    const values = splitCsvLine(line);
    if (values.length !== expected.length) throw new Error(`Malformed Prop 99 CSV row ${index + 2}.`);
    const [state, year, cigsale, lnincome, beer, age15to24, retprice] = values;
    const numeric = value => value === '' ? null : Number(value);
    const row = { state, year: numeric(year), cigsale: numeric(cigsale), lnincome: numeric(lnincome), beer: numeric(beer), age15to24: numeric(age15to24), retprice: numeric(retprice) };
    if (!row.state || !Number.isInteger(row.year) || !Number.isFinite(row.cigsale)) throw new Error(`Invalid Prop 99 outcome row ${index + 2}.`);
    return row;
  });
  if (rows.length !== 1209) throw new Error(`Expected 1,209 state-year rows; found ${rows.length}.`);
  const keys = new Set(rows.map(row => `${row.state}:${row.year}`));
  if (keys.size !== rows.length || new Set(rows.map(row => row.state)).size !== 39) throw new Error('Prop 99 state-year panel is not balanced and unique.');
  return rows;
}

export function summarizeProp99(rows, weights = PROP99_PUBLISHED_WEIGHTS) {
  const states = Object.keys(PROP99_PUBLISHED_WEIGHTS);
  const raw = states.map(state => Number(weights[state] ?? 0));
  if (raw.some(value => !Number.isFinite(value) || value < 0)) throw new RangeError('Donor weights must be finite and nonnegative.');
  const totalWeight = raw.reduce((sum, value) => sum + value, 0);
  if (!(totalWeight > 0)) throw new RangeError('At least one published donor must have positive weight.');
  const normalized = Object.fromEntries(states.map((state, index) => [state, raw[index] / totalWeight]));
  const byYear = new Map();
  for (const row of rows) {
    if (!byYear.has(row.year)) byYear.set(row.year, new Map());
    byYear.get(row.year).set(row.state, row.cigsale);
  }
  const years = [...byYear.keys()].sort((a, b) => a - b);
  if (years[0] !== PROP99_YEARS.first || years.at(-1) !== PROP99_YEARS.last || years.length !== 31) throw new Error('Unexpected Prop 99 year range.');
  const series = years.map(year => {
    const values = byYear.get(year);
    const synthetic = states.reduce((sum, state) => {
      const value = values.get(state);
      if (!Number.isFinite(value)) throw new Error(`Missing ${state} outcome in ${year}.`);
      return sum + normalized[state] * value;
    }, 0);
    const california = values.get('California');
    if (!Number.isFinite(california)) throw new Error(`Missing California outcome in ${year}.`);
    return { year, california, synthetic, gap: california - synthetic };
  });
  const pre = series.filter(row => row.year < PROP99_YEARS.intervention);
  const post = series.filter(row => row.year >= PROP99_YEARS.intervention);
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  const preMspe = mean(pre.map(row => row.gap ** 2));
  const postMspe = mean(post.map(row => row.gap ** 2));
  const last = series.at(-1);
  return {
    weights: normalized,
    totalWeight,
    series,
    preRmse: Math.sqrt(preMspe),
    preMspe,
    postMspe,
    postPreMspeRatio: postMspe / preMspe,
    averagePostGap: mean(post.map(row => row.gap)),
    gap2000: last.gap,
    california2000: last.california,
    synthetic2000: last.synthetic,
  };
}

export function prop99DoFile(weights = PROP99_PUBLISHED_WEIGHTS) {
  const names = Object.keys(PROP99_PUBLISHED_WEIGHTS);
  const raw = names.map(state => Number(weights[state] ?? 0));
  if (raw.some(value => !Number.isFinite(value) || value < 0) || !(raw.reduce((a, b) => a + b, 0) > 0)) throw new RangeError('At least one nonnegative donor weight is required.');
  const total = raw.reduce((a, b) => a + b, 0);
  const summaryWeights = Object.fromEntries(names.map((state, index) => [state, raw[index] / total]));
  const lines = [
    '* California Proposition 99 synthetic-control teaching exercise.',
    '* Uses the five donor weights published in Abadie, Diamond, and Hainmueller (2010), Table 2, unless changed in the interactive.',
    '* This is not a re-estimation of the predictor-weight optimization or the paper placebo tests.',
    'import delimited using "smoking-prop99-v1.csv", clear stringcols(1) asdouble',
    'generate double donor_weight = 0',
  ];
  for (const [state, weight] of Object.entries(summaryWeights)) lines.push(`replace donor_weight = ${weight.toFixed(12)} if state == "${state}"`);
  lines.push(
    'generate double weighted_sales = donor_weight * cigsale',
    'bysort year: egen double synthetic_cigsale = total(weighted_sales)',
    'generate double ca_sales = cigsale if state == "California"',
    'bysort year: egen double california = max(ca_sales)',
    'generate double gap = california - synthetic_cigsale',
    'keep if state == "California"',
    'list year california synthetic_cigsale gap',
    'summarize gap if year < 1989',
    'summarize gap if year >= 1989',
  );
  return lines.join('\n') + '\n';
}

export function plotProp99(summary) {
  const W = 760, H = 380, L = 66, R = 18, T = 28, B = 54;
  const values = summary.series.flatMap(row => [row.california, row.synthetic]);
  const ymin = Math.floor(Math.min(...values) / 10) * 10;
  const ymax = Math.ceil(Math.max(...values) / 10) * 10;
  const x = year => L + (year - PROP99_YEARS.first) / (PROP99_YEARS.last - PROP99_YEARS.first) * (W - L - R);
  const y = value => H - B - (value - ymin) / (ymax - ymin) * (H - T - B);
  const path = key => summary.series.map((row, index) => `${index ? 'L' : 'M'}${x(row.year).toFixed(1)},${y(row[key]).toFixed(1)}`).join(' ');
  const yTicks = [];
  for (let value = ymin; value <= ymax; value += 20) yTicks.push(`<g><line x1="${L}" x2="${W - R}" y1="${y(value)}" y2="${y(value)}" stroke="#d7ded9"/><text x="${L - 8}" y="${y(value) + 4}" text-anchor="end">${value}</text></g>`);
  const xTicks = [1970, 1975, 1980, 1985, 1988, 1989, 1995, 2000].map(year => `<g><line x1="${x(year)}" x2="${x(year)}" y1="${H - B}" y2="${H - B + 5}" stroke="#37413c"/><text x="${x(year)}" y="${H - B + 21}" text-anchor="middle">${year}</text></g>`).join('');
  const interventionX = x(PROP99_YEARS.intervention);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="California and synthetic California cigarette sales from 1970 to 2000. The intervention begins in 1989."><title>Actual and synthetic California per-capita cigarette sales</title><g fill="#37413c" font-size="12">${yTicks.join('')}${xTicks}</g><line x1="${interventionX}" x2="${interventionX}" y1="${T}" y2="${H - B}" stroke="#7d4c2f" stroke-dasharray="5 4"/><path d="${path('synthetic')}" fill="none" stroke="#246b68" stroke-width="3"/><path d="${path('california')}" fill="none" stroke="#bd583c" stroke-width="3"/><circle cx="${interventionX}" cy="${y(summary.series.find(row => row.year === 1989).california)}" r="4" fill="#bd583c"/><text x="${interventionX + 6}" y="${T + 13}" fill="#66412f" font-size="12">Prop 99 effective</text><text x="${(L + W - R) / 2}" y="${H - 5}" text-anchor="middle" fill="#37413c" font-size="12">Year</text><text transform="translate(17 ${H / 2}) rotate(-90)" text-anchor="middle" fill="#37413c" font-size="12">Packs sold per capita</text><g transform="translate(${W - 260},${T + 2})"><line x1="0" x2="20" y1="0" y2="0" stroke="#bd583c" stroke-width="3"/><text x="26" y="4" fill="#37413c" font-size="12">California</text><line x1="105" x2="125" y1="0" y2="0" stroke="#246b68" stroke-width="3"/><text x="131" y="4" fill="#37413c" font-size="12">Synthetic</text></g></svg>`;
}
