import { makeRng } from "../distributions.mjs";
import { studentTCritical95 } from "../fieldbook-math.mjs";
import { studentTwoSidedP } from "./bdm-inference.mjs";

export const DID_RM_DEFAULTS = Object.freeze({
  states: 48,
  countiesPerState: 5,
  treatedStates: 20,
  treatmentEffect: 0.75,
  preTrendGap: 0.35,
  postTrendGap: 0.48,
  stateShockSd: 0.22,
  countyShockSd: 0.55,
  seed: 20261220,
});

function validateParameters(p) {
  for (const key of ["states", "countiesPerState", "treatedStates", "seed"]) {
    if (!Number.isInteger(p[key])) throw new TypeError(`${key} must be an integer.`);
  }
  if (p.states < 12 || p.countiesPerState < 2 || p.treatedStates < 2 || p.treatedStates >= p.states - 1) {
    throw new RangeError("Use at least 12 states, two counties per state, and multiple states in both groups.");
  }
  if (p.seed < 0 || p.seed > 0xffffffff) throw new RangeError("seed must be an unsigned 32-bit integer.");
  for (const key of ["treatmentEffect", "preTrendGap", "postTrendGap", "stateShockSd", "countyShockSd"]) {
    if (!Number.isFinite(p[key])) throw new TypeError(`${key} must be finite.`);
  }
  if (p.stateShockSd < 0 || p.countyShockSd < 0) throw new RangeError("Shock scales must be nonnegative.");
}

export function generateDidRmData(options = {}) {
  const p = { ...DID_RM_DEFAULTS, ...options };
  validateParameters(p);
  const random = makeRng(p.seed);
  const stateShocks = Array.from({ length: p.states }, () => ({
    pre: random.normal() * p.stateShockSd,
    post: random.normal() * p.stateShockSd,
  }));
  const rows = [];
  for (let state = 1; state <= p.states; state++) {
    const treated = Number(state <= p.treatedStates);
    for (let county = 1; county <= p.countiesPerState; county++) {
      const countyId = (state - 1) * p.countiesPerState + county;
      for (const post of [0, 1]) {
        const commonChange = post ? 0.65 : -0.15;
        const groupTrendGap = post ? p.postTrendGap : p.preTrendGap;
        const stateShock = post ? stateShocks[state - 1].post : stateShocks[state - 1].pre;
        const countyShock = random.normal() * p.countyShockSd;
        const untreatedChange = commonChange + treated * groupTrendGap + stateShock + countyShock;
        const outcomeChange = untreatedChange + treated * post * p.treatmentEffect;
        rows.push({
          state_id: state,
          county_id: countyId,
          treated,
          post,
          treated_post: treated * post,
          change_y: outcomeChange,
          // Generator-only fields: never included in the hosted student CSV.
          untreated_change: untreatedChange,
          treatment_effect: treated * post * p.treatmentEffect,
        });
      }
    }
  }
  return rows;
}

export function summarizeDidRmData(rows) {
  const means = new Map();
  const truth = new Map();
  for (const row of rows) {
    const key = `${Number(row.treated)}:${Number(row.post)}`;
    const cell = means.get(key) || { n: 0, sum: 0 };
    cell.n += 1;
    cell.sum += Number(row.change_y);
    means.set(key, cell);
    if (Number.isFinite(Number(row.untreated_change))) {
      const t = truth.get(key) || { n: 0, sum: 0 };
      t.n += 1;
      t.sum += Number(row.untreated_change);
      truth.set(key, t);
    }
  }
  if (means.size !== 4 || [...means.values()].some((x) => !x.n)) throw new Error("Both groups need pre and post change observations.");
  const mean = (treated, post) => means.get(`${treated}:${post}`).sum / means.get(`${treated}:${post}`).n;
  const result = {
    controlPre: mean(0, 0),
    treatedPre: mean(1, 0),
    controlPost: mean(0, 1),
    treatedPost: mean(1, 1),
  };
  result.betaPre = result.treatedPre - result.controlPre;
  result.betaPost = result.treatedPost - result.controlPost;
  result.interaction = result.betaPost - result.betaPre;
  if (truth.size === 4) {
    const tmean = (treated, post) => truth.get(`${treated}:${post}`).sum / truth.get(`${treated}:${post}`).n;
    result.samplePreTrendGap = tmean(1, 0) - tmean(0, 0);
    result.samplePostTrendGap = tmean(1, 1) - tmean(0, 1);
    result.sampleTreatmentEffect = result.betaPost - result.samplePostTrendGap;
    result.sampleMbarTruth = Math.abs(result.samplePreTrendGap) > 1e-12
      ? Math.abs(result.samplePostTrendGap / result.samplePreTrendGap)
      : Infinity;
  }
  return result;
}

export function csvForDidRm(rows) {
  const header = "state_id,county_id,treated,post,treated_post,change_y";
  return `${header}\n${rows.map((row) => [
    row.state_id,
    row.county_id,
    row.treated,
    row.post,
    row.treated_post,
    Number(row.change_y).toFixed(9),
  ].join(",")).join("\n")}\n`;
}

export function parseDidRmCsv(csv) {
  const lines = String(csv).trim().split(/\r?\n/);
  if (lines.shift() !== "state_id,county_id,treated,post,treated_post,change_y") throw new Error("Unexpected relative-magnitude CSV header.");
  const rows = lines.map((line) => {
    const values = line.split(",").map(Number);
    if (values.length !== 6 || values.some((value) => !Number.isFinite(value))) throw new Error("Invalid relative-magnitude observation.");
    const [state_id, county_id, treated, post, treated_post, change_y] = values;
    if (![state_id, county_id, treated, post, treated_post].every(Number.isInteger) || ![0, 1].includes(treated) || ![0, 1].includes(post) || treated_post !== treated * post) {
      throw new Error("Invalid state, panel, or treatment variables in the relative-magnitude sample.");
    }
    return { state_id, county_id, treated, post, treated_post, change_y };
  });
  if (!rows.length) throw new Error("The relative-magnitude CSV is empty.");
  return rows;
}

function invert(matrix) {
  const n = matrix.length;
  const augmented = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => Number(i === j))]);
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let row = column + 1; row < n; row++) if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    if (Math.abs(augmented[pivot][column]) < 1e-12) throw new Error("The event-study design matrix is singular.");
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

function tCriticalBonferroni(df, alpha = 0.05) {
  const targetTwoSidedP = alpha / 2;
  let lo = 0, hi = 16;
  for (let i = 0; i < 90; i++) {
    const mid = (lo + hi) / 2;
    if (studentTwoSidedP(mid, df) > targetTwoSidedP) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function fitDidRmEventStudy(rows) {
  if (!Array.isArray(rows) || rows.length < 48) throw new RangeError("Supply a repeated-change sample with multiple states in both groups.");
  const states = [...new Set(rows.map((row) => Number(row.state_id)))].sort((a, b) => a - b);
  const counties = [...new Set(rows.map((row) => Number(row.county_id)))];
  if (rows.length !== counties.length * 2) throw new Error("Each county must have one pre and one post change.");
  const pairs = new Map();
  const stateTreatment = new Map();
  for (const row of rows) {
    const state = Number(row.state_id), county = Number(row.county_id), post = Number(row.post), treated = Number(row.treated);
    if (![state, county, post, treated, Number(row.change_y)].every(Number.isFinite) || ![0, 1].includes(post) || ![0, 1].includes(treated)) throw new Error("The sample contains invalid values.");
    const pair = pairs.get(county) || new Map();
    if (pair.has(post)) throw new Error("A county has a duplicate event-period change.");
    pair.set(post, row);
    pairs.set(county, pair);
    if (stateTreatment.has(state) && stateTreatment.get(state) !== treated) throw new Error("Treatment must be fixed within state.");
    stateTreatment.set(state, treated);
  }
  for (const pair of pairs.values()) {
    if (pair.size !== 2) throw new Error("Each county needs both event-period changes.");
    const pre = pair.get(0), post = pair.get(1);
    if (Number(pre.state_id) !== Number(post.state_id) || Number(pre.treated) !== Number(post.treated)) throw new Error("State and treatment status must be fixed within county.");
  }
  const treatedStates = [...stateTreatment.values()].filter(Boolean).length;
  if (treatedStates < 2 || treatedStates >= states.length - 1) throw new Error("The sample needs multiple treated and comparison states.");
  const k = 4;
  const xtx = Array.from({ length: k }, () => Array(k).fill(0));
  const xty = Array(k).fill(0);
  const scores = new Map(states.map((state) => [state, Array(k).fill(0)]));
  const design = rows.map((row) => {
    const treated = Number(row.treated), post = Number(row.post), y = Number(row.change_y);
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
  const n = rows.length, g = states.length;
  const correction = (g / (g - 1)) * ((n - 1) / (n - k));
  const meat = Array.from({ length: k }, () => Array(k).fill(0));
  for (const { state, y, x } of design) {
    const residual = y - x.reduce((sum, value, j) => sum + value * beta[j], 0);
    const score = scores.get(state);
    for (let j = 0; j < k; j++) score[j] += x[j] * residual;
  }
  for (const score of scores.values()) for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) meat[i][j] += score[i] * score[j];
  const vcv = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => {
    let value = 0;
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) value += bread[i][a] * meat[a][b] * bread[b][j];
    return correction * value;
  }));
  const betaPre = beta[1];
  const betaPost = beta[1] + beta[3];
  const varPre = vcv[1][1];
  const varPost = vcv[1][1] + vcv[3][3] + 2 * vcv[1][3];
  if (!(varPre > 0) || !(varPost > 0)) throw new Error("The clustered event-study variance is not positive.");
  return {
    observations: n,
    counties: counties.length,
    states: g,
    treatedStates,
    df: g - 1,
    betaPre,
    betaInteraction: beta[3],
    betaPost,
    sePre: Math.sqrt(varPre),
    seInteraction: Math.sqrt(vcv[3][3]),
    sePost: Math.sqrt(varPost),
    covPrePost: vcv[1][1] + vcv[1][3],
    vcv,
  };
}

export function analyzeDidRm(rows, mbar = 1, alpha = 0.05) {
  if (!Number.isFinite(mbar) || mbar < 0) throw new RangeError("M-bar must be finite and nonnegative.");
  if (!(alpha > 0 && alpha < 1)) throw new RangeError("alpha must lie strictly between zero and one.");
  const fit = fitDidRmEventStudy(rows);
  const conventionalCritical = studentTCritical95(fit.df);
  const simultaneousCritical = tCriticalBonferroni(fit.df, alpha);
  const conventional = {
    lower: fit.betaPost - conventionalCritical * fit.sePost,
    upper: fit.betaPost + conventionalCritical * fit.sePost,
  };
  const plugInBias = mbar * Math.abs(fit.betaPre);
  const plugIn = { lower: fit.betaPost - plugInBias, upper: fit.betaPost + plugInBias };
  const preRectangle = {
    lower: fit.betaPre - simultaneousCritical * fit.sePre,
    upper: fit.betaPre + simultaneousCritical * fit.sePre,
  };
  const postRectangle = {
    lower: fit.betaPost - simultaneousCritical * fit.sePost,
    upper: fit.betaPost + simultaneousCritical * fit.sePost,
  };
  const maxAbsPre = Math.max(Math.abs(preRectangle.lower), Math.abs(preRectangle.upper));
  const projected = {
    lower: postRectangle.lower - mbar * maxAbsPre,
    upper: postRectangle.upper + mbar * maxAbsPre,
  };
  const tippingPoint = postRectangle.lower > 0
    ? postRectangle.lower / maxAbsPre
    : postRectangle.upper < 0
      ? -postRectangle.upper / maxAbsPre
      : 0;
  return {
    ...fit,
    mbar,
    alpha,
    conventionalCritical,
    simultaneousCritical,
    conventional,
    plugIn,
    preRectangle,
    postRectangle,
    maxAbsPre,
    projected,
    tippingPoint,
    inferenceLabel: "Bonferroni projection of two cluster-t marginal intervals; conservative outer confidence set, not the HonestDiD package's C-LF procedure.",
  };
}

export function didRmDoFile(fileName = "did-rm-sensitivity-v1.csv") {
  return [
    "* Synthetic three-period event study represented as changes from the omitted reference period.",
    "* The treated coefficient is the pre-period event-study coefficient; the post coefficient is their sum.",
    `import delimited using \"${fileName}\", clear asdouble`,
    "isid county_id post",
    "assert treated_post == treated * post",
    "regress change_y treated post treated_post, vce(cluster state_id)",
    "lincom treated + treated_post",
    "",
  ].join("\n");
}
