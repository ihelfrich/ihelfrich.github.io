export const DEFAULT_ATTRITION = Object.freeze({ n: 800, effect: 1, responseShift: 0.9, selection: 0.8, seed: 99117 });

function rng(seed) {
  let state = seed >>> 0;
  return () => { state = (1664525 * state + 1013904223) >>> 0; return (state + .5) / 4294967296; };
}
function normal(draw) { const r = Math.sqrt(-2 * Math.log(draw())); return r * Math.cos(2 * Math.PI * draw()); }
const logistic = x => 1 / (1 + Math.exp(-x));

export function generateAttritionData(parameters = {}) {
  const { n = DEFAULT_ATTRITION.n, effect = DEFAULT_ATTRITION.effect, responseShift = DEFAULT_ATTRITION.responseShift,
    selection = DEFAULT_ATTRITION.selection, turnover = false, seed = DEFAULT_ATTRITION.seed } = parameters;
  if (!Number.isInteger(n) || n < 100) throw new RangeError('Use at least 100 randomized units.');
  if (![effect, responseShift, selection].every(Number.isFinite) || responseShift < -2 || responseShift > 2 || selection < 0 || selection > 2) throw new RangeError('Effect, response shift, or outcome-selection strength is outside its supported range.');
  if (typeof turnover !== 'boolean') throw new TypeError('Responder-turnover mode must be true or false.');
  const draw = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const x = normal(draw), eps = normal(draw), u = draw();
    const y0 = .5 * x + eps, y1 = y0 + effect + .35 * x;
    const p0 = logistic(.3 + selection * y0), p1 = logistic(.3 + (turnover ? 0 : responseShift) + selection * y0);
    const s0 = u < p0 ? 1 : 0;
    const s1 = turnover ? (draw() < p0 ? 1 : 0) : (u < p1 ? 1 : 0);
    const assigned = draw() < .5 ? 1 : 0;
    const responded = assigned ? s1 : s0;
    const outcome = responded ? (assigned ? y1 : y0) : null;
    return { id: i + 1, assigned, responded, baseline_x: x, outcome, _y0:y0, _y1:y1, _s0:s0, _s1:s1 };
  });
}

function weightedMean(rows, weightKey) {
  let sw = 0, sy = 0;
  for (const row of rows) { sw += row[weightKey]; sy += row.outcome * row[weightKey]; }
  return sy / sw;
}
function trimMean(values, retainedShare, keepLow) {
  const sorted = [...values].sort((a, b) => keepLow ? a - b : b - a);
  const keep = retainedShare * sorted.length;
  let total = 0;
  sorted.forEach((value, i) => { total += value * Math.max(0, Math.min(1, keep - i)); });
  return total / keep;
}

export function summarizeAttrition(rows, parameters = {}) {
  const { effect = DEFAULT_ATTRITION.effect, turnover = false } = parameters;
  const c = rows.filter(r => r.assigned === 0 && r.responded === 1);
  const t = rows.filter(r => r.assigned === 1 && r.responded === 1);
  const n0 = rows.filter(r => r.assigned === 0).length, n1 = rows.filter(r => r.assigned === 1).length;
  const p0 = c.length / n0, p1 = t.length / n1;
  const naive = t.reduce((s, r) => s + r.outcome, 0) / t.length - c.reduce((s, r) => s + r.outcome, 0) / c.length;
  const monotone = !turnover && Math.abs(p1 - p0) > 1e-12;
  const treatedResponders = t.map(r => r.outcome);
  const controlMean = c.reduce((s, r) => s + r.outcome, 0) / c.length;
  let lower = null, upper = null, lowerWeights = new Map(), upperWeights = new Map();
  if (monotone && p1 > p0) {
    const q = p0 / p1;
    const ordered = [...t].sort((a, b) => a.outcome - b.outcome);
    const lowKeep = q * ordered.length;
    ordered.forEach((r, i) => { const w = Math.max(0, Math.min(1, lowKeep - i)); lowerWeights.set(r.id, w); upperWeights.set(r.id, 0); });
    const highOrder = [...t].sort((a, b) => b.outcome - a.outcome), highKeep = q * highOrder.length;
    highOrder.forEach((r, i) => upperWeights.set(r.id, Math.max(0, Math.min(1, highKeep - i))));
    lower = trimMean(treatedResponders, q, true) - controlMean;
    upper = trimMean(treatedResponders, q, false) - controlMean;
  } else if (monotone && p1 < p0) {
    const q = p1 / p0;
    const low = trimMean(c.map(r => r.outcome), q, true), high = trimMean(c.map(r => r.outcome), q, false);
    lower = t.reduce((s, r) => s + r.outcome, 0) / t.length - high;
    upper = t.reduce((s, r) => s + r.outcome, 0) / t.length - low;
    const lowOrder=[...c].sort((a,b)=>a.outcome-b.outcome), highOrder=[...c].sort((a,b)=>b.outcome-a.outcome);
    highOrder.forEach((r,i)=>lowerWeights.set(r.id,Math.max(0,Math.min(1,q*highOrder.length-i))));
    lowOrder.forEach((r,i)=>upperWeights.set(r.id,Math.max(0,Math.min(1,q*lowOrder.length-i))));
  }
  const alwaysObservedShare = Math.min(p0, p1);
  const always=rows.filter(r=>r._s0===1&&r._s1===1);
  const truth=always.reduce((s,r)=>s+r._y1-r._y0,0)/always.length;
  return { n: rows.length, responseControl: p0, responseTreatment: p1, responseDifference: p1-p0,
    completerDifference: naive, truth, monotoneDirection: turnover ? 'individual response turnover is present' : p1 > p0 ? 'treatment weakly increases response' : p1 < p0 ? 'treatment weakly decreases response' : 'no response-rate difference in this sample',
    monotonicityMaintained: !turnover, monotonicityCompatible: monotone, alwaysObservedShare, leeLower: lower, leeUpper: upper,
    treatedResponders: t.length, controlResponders: c.length, lowerWeights, upperWeights };
}

export function csvForAttrition(rows, summary) {
  const fields = ['id','assigned','responded','baseline_x','outcome','lee_lower_weight','lee_upper_weight'];
  const out = [fields.join(',')];
  for (const r of rows) {
    const low = summary.leeLower === null ? '' : (summary.lowerWeights.has(r.id) ? summary.lowerWeights.get(r.id) : (r.responded ? 1 : 0));
    const high = summary.leeUpper === null ? '' : (summary.upperWeights.has(r.id) ? summary.upperWeights.get(r.id) : (r.responded ? 1 : 0));
    out.push([r.id,r.assigned,r.responded,r.baseline_x.toFixed(8),r.outcome === null ? '' : r.outcome.toFixed(8),low === '' ? '' : low.toFixed(8),high === '' ? '' : high.toFixed(8)].join(','));
  }
  return `${out.join('\n')}\n`;
}
export function stataDoFile(parameters = {}, summary = null) {
  const start = `* Attrition and Lee (2009) bounds; weights in this file implement exact fractional trimming\n* They are design-specific to this dataset and recompute when you download a new interactive draw.\ncount if assigned==0\ncount if assigned==1\ncount if assigned==0 & responded==1\ncount if assigned==1 & responded==1\nsummarize outcome if assigned==0 & responded==1\nsummarize outcome if assigned==1 & responded==1\nregress outcome assigned if responded==1, vce(robust)\n`;
  if (parameters.turnover || summary?.leeLower === null) return `${start}\n* Lee bounds are omitted: this sample or response model does not support the maintained monotonicity calculation.\n`;
  return `${start}\nregress outcome assigned [aw=lee_lower_weight] if responded==1 & lee_lower_weight>0, vce(robust)\nregress outcome assigned [aw=lee_upper_weight] if responded==1 & lee_upper_weight>0, vce(robust)\n* These regression standard errors condition on the calculated weights.\n* Valid Lee-bound inference must account for estimated response rates and data-dependent trimming.\n`;
}
