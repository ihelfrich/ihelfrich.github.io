import { makeRng } from '../distributions.mjs';
import { studentTCritical95 } from '../fieldbook-math.mjs';
import { studentTwoSidedP } from './bdm-inference.mjs';

export const DID_SENSITIVITY_DEFAULTS = Object.freeze({
  states: 40,
  countiesPerState: 6,
  treatedStates: 16,
  treatmentEffect: 0.35,
  trendViolation: 0.35,
  allowedDeviation: 0.35,
  stateTrendSd: 0.25,
  periodNoiseSd: 0.65,
  seed: 20261211,
});

function validParameters(p) {
  for (const key of ['states', 'countiesPerState', 'treatedStates', 'seed']) {
    if (!Number.isInteger(p[key])) throw new TypeError(`${key} must be an integer.`);
  }
  if (p.states < 12 || p.countiesPerState < 2 || p.treatedStates < 2 || p.treatedStates >= p.states - 1) {
    throw new RangeError('Use at least 12 states, two counties per state, and leave multiple states in both groups.');
  }
  if (p.seed < 0 || p.seed > 0xffffffff) throw new RangeError('seed must be an unsigned 32-bit integer.');
  for (const key of ['treatmentEffect', 'trendViolation', 'allowedDeviation', 'stateTrendSd', 'periodNoiseSd']) {
    if (!Number.isFinite(p[key])) throw new TypeError(`${key} must be finite.`);
  }
  if (p.allowedDeviation < 0 || p.stateTrendSd < 0 || !(p.periodNoiseSd > 0)) {
    throw new RangeError('The allowed deviation and state-trend scale must be nonnegative; period noise must be positive.');
  }
}

export function generateDidSensitivityData(options = {}) {
  const p = { ...DID_SENSITIVITY_DEFAULTS, ...options };
  validParameters(p);
  const random = makeRng(p.seed);
  const trendShock = Array.from({ length: p.states }, () => random.normal() * p.stateTrendSd);
  const treatedMean = trendShock.slice(0, p.treatedStates).reduce((sum, value) => sum + value, 0) / p.treatedStates;
  const controlMean = trendShock.slice(p.treatedStates).reduce((sum, value) => sum + value, 0) / (p.states - p.treatedStates);
  for (let s = 0; s < p.states; s++) trendShock[s] -= s < p.treatedStates ? treatedMean : controlMean;

  const rows = [];
  for (let state = 1; state <= p.states; state++) {
    const treated = state <= p.treatedStates ? 1 : 0;
    const stateLevel = random.normal() * 4;
    for (let county = 1; county <= p.countiesPerState; county++) {
      const countyId = (state - 1) * p.countiesPerState + county;
      const countyLevel = random.normal() * 2;
      for (let period = 0; period <= 1; period++) {
        const commonTrend = period;
        const untreatedTrendDifference = period * trendShock[state - 1] + period * treated * p.trendViolation;
        const effect = period * treated * p.treatmentEffect;
        const noise = random.normal() * p.periodNoiseSd;
        const untreatedOutcome = 50 + stateLevel + countyLevel + commonTrend + untreatedTrendDifference + noise;
        rows.push({
          state_id: state,
          county_id: countyId,
          treated,
          period,
          treated_post: treated * period,
          outcome: untreatedOutcome + effect,
          untreatedOutcome,
        });
      }
    }
  }
  return rows;
}

export function csvForDidSensitivity(rows) {
  const header = 'state_id,county_id,treated,period,treated_post,outcome';
  return `${header}\n${rows.map((row) => [
    row.state_id,
    row.county_id,
    row.treated,
    row.period,
    row.treated_post,
    Number(row.outcome).toFixed(9),
  ].join(',')).join('\n')}\n`;
}

export function parseDidSensitivityCsv(csv) {
  const lines = String(csv).trim().split(/\r?\n/);
  if (lines.shift() !== 'state_id,county_id,treated,period,treated_post,outcome') throw new Error('Unexpected DiD sensitivity CSV header.');
  const rows = lines.map((line) => {
    const values = line.split(',').map(Number);
    if (values.length !== 6 || values.some((value) => !Number.isFinite(value))) throw new Error('Invalid DiD sensitivity row.');
    const [state_id, county_id, treated, period, treated_post, outcome] = values;
    if (![state_id, county_id, treated, period, treated_post].every(Number.isInteger) || ![0, 1].includes(treated) || ![0, 1].includes(period) || treated_post !== treated * period) {
      throw new Error('Invalid state, panel, or treatment variables in the DiD sensitivity sample.');
    }
    return { state_id, county_id, treated, period, treated_post, outcome };
  });
  if (!rows.length) throw new Error('The DiD sensitivity CSV is empty.');
  return rows;
}

function invert(matrix) {
  const n = matrix.length;
  const augmented = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => Number(i === j))]);
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let row = column + 1; row < n; row++) if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    if (Math.abs(augmented[pivot][column]) < 1e-12) throw new Error('The DiD design matrix is singular.');
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];
    const scale = augmented[column][column];
    for (let j = 0; j < 2 * n; j++) augmented[column][j] /= scale;
    for (let row = 0; row < n; row++) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let j = 0; j < 2 * n; j++) augmented[row][j] -= factor * augmented[column][j];
    }
  }
  return augmented.map((row) => row.slice(n));
}

function fitClusteredDid(rows) {
  if (!Array.isArray(rows) || rows.length < 48) throw new RangeError('Supply a balanced panel with multiple states in both groups.');
  const states = [...new Set(rows.map((row) => Number(row.state_id)))].sort((a, b) => a - b);
  const counties = [...new Set(rows.map((row) => Number(row.county_id)))];
  if (rows.length !== counties.length * 2) throw new Error('Each county must be observed in both periods.');
  const byCounty = new Map();
  for (const row of rows) {
    const state = Number(row.state_id), county = Number(row.county_id), period = Number(row.period), treated = Number(row.treated);
    if (![state, county, period, treated, Number(row.outcome)].every(Number.isFinite) || ![0, 1].includes(period) || ![0, 1].includes(treated)) throw new Error('The panel contains invalid values.');
    const pair = byCounty.get(county) || new Map();
    if (pair.has(period)) throw new Error('The panel contains a duplicate county-period row.');
    pair.set(period, row);
    byCounty.set(county, pair);
  }
  for (const pair of byCounty.values()) {
    if (pair.size !== 2) throw new Error('Each county must have exactly two observations.');
    const pre = pair.get(0), post = pair.get(1);
    if (Number(pre.state_id) !== Number(post.state_id) || Number(pre.treated) !== Number(post.treated)) throw new Error('State and treatment status must be fixed within county.');
  }
  const groups = new Map(states.map((state) => [state, new Set(rows.filter((row) => Number(row.state_id) === state).map((row) => Number(row.treated)))]));
  if ([...groups.values()].some((values) => values.size !== 1)) throw new Error('Treatment status must be fixed within state.');
  const treatedStates = [...groups].filter(([, value]) => value.has(1)).length;
  if (treatedStates < 2 || treatedStates >= states.length - 1) throw new Error('The panel needs multiple treated and comparison states.');

  const k = 4, xtx = Array.from({ length: k }, () => Array(k).fill(0)), xty = Array(k).fill(0);
  const stateScores = new Map(states.map((state) => [state, Array(k).fill(0)]));
  const design = rows.map((row) => {
    const treated = Number(row.treated), post = Number(row.period), y = Number(row.outcome);
    return { state: Number(row.state_id), y, x: [1, treated, post, treated * post] };
  });
  for (const { x, y } of design) {
    for (let i = 0; i < k; i++) {
      xty[i] += x[i] * y;
      for (let j = 0; j < k; j++) xtx[i][j] += x[i] * x[j];
    }
  }
  const bread = invert(xtx);
  const beta = bread.map((row) => row.reduce((sum, value, j) => sum + value * xty[j], 0));
  let rss = 0;
  for (const { state, y, x } of design) {
    const residual = y - x.reduce((sum, value, j) => sum + value * beta[j], 0);
    rss += residual * residual;
    const score = stateScores.get(state);
    for (let j = 0; j < k; j++) score[j] += x[j] * residual;
  }
  const n = rows.length, G = states.length, correction = (G / (G - 1)) * ((n - 1) / (n - k));
  const variance = [...stateScores.values()].reduce((sum, score) => {
    const influence = bread[3].reduce((value, element, j) => value + element * score[j], 0);
    return sum + influence * influence;
  }, 0) * correction;
  return { estimate: beta[3], se: Math.sqrt(variance), df: G - 1, observations: n, states: G, treatedStates, rss };
}

export function analyzeDidSensitivity(rows, allowedDeviation = DID_SENSITIVITY_DEFAULTS.allowedDeviation, truth = {}) {
  if (!Number.isFinite(allowedDeviation) || allowedDeviation < 0) throw new RangeError('The allowed parallel-trends deviation must be finite and nonnegative.');
  const fit = fitClusteredDid(rows);
  const critical = studentTCritical95(fit.df);
  const conventional = { lower: fit.estimate - critical * fit.se, upper: fit.estimate + critical * fit.se };
  const sensitivity = { lower: conventional.lower - allowedDeviation, upper: conventional.upper + allowedDeviation };
  const tippingPoint = Math.max(0, Math.abs(fit.estimate) - critical * fit.se);
  const summary = summarizeDidSensitivity(rows);
  const systematicViolation = Number(truth.trendViolation ?? DID_SENSITIVITY_DEFAULTS.trendViolation);
  const sampleTrendViolation = Number(truth.sampleTrendViolation ?? summary.sampleTrendViolation ?? systematicViolation);
  return {
    ...fit,
    critical,
    pValue: studentTwoSidedP(fit.estimate / fit.se, fit.df),
    allowedDeviation,
    conventional,
    sensitivity,
    tippingPoint,
    truth: {
      treatmentEffect: Number(truth.treatmentEffect ?? DID_SENSITIVITY_DEFAULTS.treatmentEffect),
      systematicTrendViolation: systematicViolation,
      sampleTrendViolation,
    },
    violationWithinBound: Math.abs(sampleTrendViolation) <= allowedDeviation,
  };
}

export function didSensitivityDoFile(fileName = 'did-sensitivity-v1.csv') {
  return [
    '* Synthetic two-period panel with known treatment effect and trend violation.',
    '* This regression estimates the four-cell DID contrast and clusters by state.',
    `import delimited using "${fileName}", clear asdouble`,
    'count',
    'xtset county_id period',
    'regress outcome treated period treated_post, vce(cluster state_id)',
    '',
  ].join('\n');
}

export function summarizeDidSensitivity(rows) {
  const cells = new Map();
  for (const row of rows) {
    const key = `${Number(row.treated)}:${Number(row.period)}`;
    const cell = cells.get(key) || { n: 0, sum: 0 };
    cell.n++;
    cell.sum += Number(row.outcome);
    cells.set(key, cell);
  }
  if (cells.size !== 4 || [...cells.values()].some((cell) => cell.n === 0)) throw new Error('The sample must contain all four group-period cells.');
  const mean = (treated, period) => cells.get(`${treated}:${period}`).sum / cells.get(`${treated}:${period}`).n;
  const means = { controlPre: mean(0, 0), controlPost: mean(0, 1), treatedPre: mean(1, 0), treatedPost: mean(1, 1) };
  const hasCounterfactual = rows.every((row) => Number.isFinite(Number(row.untreatedOutcome)));
  let sampleTrendViolation;
  if (hasCounterfactual) {
    const counterfactualMean = (treated, period) => {
      const cell = rows.filter((row) => Number(row.treated) === treated && Number(row.period) === period);
      return cell.reduce((sum, row) => sum + Number(row.untreatedOutcome), 0) / cell.length;
    };
    sampleTrendViolation = (counterfactualMean(1, 1) - counterfactualMean(1, 0)) - (counterfactualMean(0, 1) - counterfactualMean(0, 0));
  }
  return {
    ...means,
    controlChange: means.controlPost - means.controlPre,
    treatedChange: means.treatedPost - means.treatedPre,
    estimate: (means.treatedPost - means.treatedPre) - (means.controlPost - means.controlPre),
    ...(hasCounterfactual ? { sampleTrendViolation } : {}),
  };
}
