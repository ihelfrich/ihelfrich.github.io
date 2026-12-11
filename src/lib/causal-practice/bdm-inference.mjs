const DEFAULTS = Object.freeze({ treatedStates: 25, reps: 500, firstYear: 1985, lastYear: 1995, seed: 1 });

export function mulberry32(seed) {
  let state = Number(seed) >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function drawPlaceboLaw(data, { treatedStates = DEFAULTS.treatedStates, firstYear = DEFAULTS.firstYear, lastYear = DEFAULTS.lastYear, seed = DEFAULTS.seed } = {}) {
  if (!Array.isArray(data) || data.length < 10) throw new TypeError('Supply a state-year panel with at least ten rows.');
  if (!Number.isInteger(Number(seed)) || Number(seed) < 0 || Number(seed) > 0xffffffff) throw new RangeError('The random seed must be an integer from 0 to 4,294,967,295.');
  const states = [...new Set(data.map(row => Number(row.state)))].sort((a, b) => a - b);
  const years = [...new Set(data.map(row => Number(row.year)))].sort((a, b) => a - b);
  if (!Number.isInteger(treatedStates) || treatedStates < 2 || treatedStates >= states.length) throw new RangeError('Choose at least two treated states and leave at least two comparison states.');
  if (!Number.isInteger(firstYear) || !Number.isInteger(lastYear) || firstYear > lastYear || firstYear < years[0] || lastYear > years.at(-1)) throw new RangeError('The placebo law year window must fall inside the observed panel.');
  const random = mulberry32(seed);
  const shuffled = [...states];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const treated = new Set(shuffled.slice(0, treatedStates));
  const adoptionYear = firstYear + Math.floor(random() * (lastYear - firstYear + 1));
  const assignment = data.map(row => treated.has(Number(row.state)) && Number(row.year) >= adoptionYear ? 1 : 0);
  return { assignment, treatedStates: [...treated].sort((a, b) => a - b), adoptionYear };
}

function twoWayDemean(values, stateIds, yearIds, nStates, nYears) {
  const stateSums = Array(nStates).fill(0), stateCounts = Array(nStates).fill(0);
  const yearSums = Array(nYears).fill(0), yearCounts = Array(nYears).fill(0);
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    total += value;
    stateSums[stateIds[i]] += value; stateCounts[stateIds[i]]++;
    yearSums[yearIds[i]] += value; yearCounts[yearIds[i]]++;
  }
  const overall = total / values.length;
  for (let s = 0; s < nStates; s++) stateSums[s] /= stateCounts[s];
  for (let t = 0; t < nYears; t++) yearSums[t] /= yearCounts[t];
  return values.map((value, i) => value - stateSums[stateIds[i]] - yearSums[yearIds[i]] + overall);
}

function logGamma(z) {
  const coefficients = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  z -= 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < coefficients.length; i++) x += coefficients[i] / (z + i + 1);
  const t = z + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betaFraction(a, b, x) {
  const maxIterations = 200, epsilon = 3e-14, tiny = 1e-300;
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxIterations; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c; h *= delta;
    if (Math.abs(delta - 1) < epsilon) return h;
  }
  throw new Error('Student-t tail calculation did not converge.');
}

function regularizedBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const logBt = logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x);
  const bt = Math.exp(logBt);
  return x < (a + 1) / (a + b + 2)
    ? bt * betaFraction(a, b, x) / a
    : 1 - bt * betaFraction(b, a, 1 - x) / b;
}

export function studentTwoSidedP(tStatistic, df) {
  if (!(df > 0) || !Number.isFinite(tStatistic)) return NaN;
  const x = df / (df + tStatistic * tStatistic);
  return regularizedBeta(x, df / 2, 0.5);
}

export function fitPlaceboDid(data, outcome, assignment) {
  if (data.length !== assignment.length || data.length < 10) throw new RangeError('Outcome rows and placebo assignment must match.');
  const states = [...new Set(data.map(row => Number(row.state)))].sort((a, b) => a - b);
  const years = [...new Set(data.map(row => Number(row.year)))].sort((a, b) => a - b);
  if (data.length !== states.length * years.length) throw new Error('The state-year panel must be balanced for the two-way demeaning calculation.');
  const cells = new Set(data.map(row => `${Number(row.state)}:${Number(row.year)}`));
  if (cells.size !== data.length) throw new Error('The state-year panel must contain exactly one row per state and year.');
  const sIndex = new Map(states.map((value, i) => [value, i]));
  const yIndex = new Map(years.map((value, i) => [value, i]));
  const stateIds = data.map(row => sIndex.get(Number(row.state)));
  const yearIds = data.map(row => yIndex.get(Number(row.year)));
  const y = data.map(row => Number(row[outcome]));
  const x = assignment.map(Number);
  if (y.some(value => !Number.isFinite(value)) || x.some(value => value !== 0 && value !== 1)) throw new TypeError('Outcomes must be finite and assignments must be binary.');
  const yd = twoWayDemean(y, stateIds, yearIds, states.length, years.length);
  const xd = twoWayDemean(x, stateIds, yearIds, states.length, years.length);
  let xx = 0, xy = 0;
  for (let i = 0; i < data.length; i++) { xx += xd[i] * xd[i]; xy += xd[i] * yd[i]; }
  if (!(xx > 1e-12)) throw new Error('The selected placebo law is collinear with the fixed effects.');
  const estimate = xy / xx;
  let rss = 0, hcmeat = 0;
  const scores = Array(states.length).fill(0);
  for (let i = 0; i < data.length; i++) {
    const residual = yd[i] - estimate * xd[i];
    rss += residual * residual;
    hcmeat += xd[i] * xd[i] * residual * residual;
    scores[stateIds[i]] += xd[i] * residual;
  }
  const rank = states.length + years.length;
  const df = data.length - rank;
  const dfCluster = states.length - 1;
  const seIid = Math.sqrt((rss / df) / xx);
  const hcCorrection = data.length / df;
  const seHC1 = Math.sqrt(hcCorrection * hcmeat / (xx * xx));
  let clusterMeat = 0;
  for (const score of scores) clusterMeat += score * score;
  const clusterCorrection = (states.length / dfCluster) * ((data.length - 1) / df);
  const seCluster = Math.sqrt(clusterCorrection * clusterMeat / (xx * xx));
  return {
    estimate, seIid, pIid: studentTwoSidedP(estimate / seIid, df),
    seHC1, pHC1: studentTwoSidedP(estimate / seHC1, df),
    seCluster, pCluster: studentTwoSidedP(estimate / seCluster, dfCluster),
    observations: data.length, states: states.length, years: years.length,
    df, dfCluster, residuals: yd.map((value, i) => value - estimate * xd[i]),
  };
}

export function simulatePlaceboLaws(data, { outcome = 'age_adjusted_log_weekly_earnings', treatedStates = DEFAULTS.treatedStates, reps = DEFAULTS.reps, firstYear = DEFAULTS.firstYear, lastYear = DEFAULTS.lastYear, seed = DEFAULTS.seed } = {}) {
  if (!Number.isInteger(reps) || reps < 50 || reps > 10000) throw new RangeError('Use 50–10,000 placebo laws.');
  if (!Number.isInteger(treatedStates) || treatedStates < 2 || treatedStates > new Set(data.map(row => Number(row.state))).size - 2) throw new RangeError('Leave at least two states in each assignment group.');
  const selected = drawPlaceboLaw(data, { treatedStates, firstYear, lastYear, seed });
  const observed = fitPlaceboDid(data, outcome, selected.assignment);
  const random = mulberry32((Number(seed) + 1) >>> 0);
  const estimates = [];
  let rejectIid = 0, rejectHC1 = 0, rejectCluster = 0;
  for (let r = 0; r < reps; r++) {
    const replicateSeed = Math.floor(random() * 4294967296);
    const draw = drawPlaceboLaw(data, { treatedStates, firstYear, lastYear, seed: replicateSeed });
    const fit = fitPlaceboDid(data, outcome, draw.assignment);
    estimates.push(fit.estimate);
    rejectIid += fit.pIid < 0.05 ? 1 : 0;
    rejectHC1 += fit.pHC1 < 0.05 ? 1 : 0;
    rejectCluster += fit.pCluster < 0.05 ? 1 : 0;
  }
  const permutationExceedances = estimates.reduce((n, value) => n + (Math.abs(value) >= Math.abs(observed.estimate) ? 1 : 0), 0);
  const riP = (permutationExceedances + 1) / (reps + 1);
  const rates = {
    iid: rejectIid / reps,
    hc1: rejectHC1 / reps,
    stateCluster: rejectCluster / reps,
  };
  const intervals = Object.fromEntries(Object.entries({ iid: rejectIid, hc1: rejectHC1, stateCluster: rejectCluster }).map(([key, count]) => {
    const p = count / reps, z = 1.96, den = 1 + z * z / reps;
    const centre = (p + z * z / (2 * reps)) / den;
    const half = z * Math.sqrt(p * (1 - p) / reps + z * z / (4 * reps * reps)) / den;
    return [key, [Math.max(0, centre - half), Math.min(1, centre + half)]];
  }));
  return {
    assignment: selected, observed: { ...observed, residuals: undefined, riP, permutationExceedances },
    rates, intervals, estimates, reps, seed, treatedStates,
  };
}

export function csvForBdmPlacebo(data, options = {}) {
  const law = drawPlaceboLaw(data, options);
  const columns = ['state', 'state_name', 'year', 'women_in_cell', 'mean_log_weekly_earnings', 'age_adjusted_log_weekly_earnings'];
  return `${columns.join(',')},law_post\n${data.map((row, i) => {
    const name = String(row.state_name).replaceAll('"', '""');
    return [Number(row.state), `"${name}"`, Number(row.year), Number(row.women_in_cell), Number(row.mean_log_weekly_earnings), Number(row.age_adjusted_log_weekly_earnings), law.assignment[i]].join(',');
  }).join('\n')}\n`;
}

export function stataDoFile(fileName = 'bdm-cps-placebo-law.csv') {
  return [
    '* BDM (2004) teaching adaptation; not a Table II replication.',
    '* Hypothetical law; zero effect by construction.',
    `import delimited using "${fileName}", clear case(preserve) asdouble`,
    'areg age_adjusted_log_weekly_earnings law_post i.year, absorb(state)',
    'areg age_adjusted_log_weekly_earnings law_post i.year, absorb(state) vce(robust)',
    'areg age_adjusted_log_weekly_earnings law_post i.year, absorb(state) vce(cluster state)',
    '',
  ].join('\n');
}

export const DEFAULT_PLACEBO_OPTIONS = DEFAULTS;
