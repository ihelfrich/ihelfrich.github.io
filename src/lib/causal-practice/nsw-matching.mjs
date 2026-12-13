export const NSW_MATCH_CSV = '/data/causal-practice/nsw-matching-v1.csv';
export const NSW_MATCH_MANIFEST = '/data/causal-practice/nsw-matching-v1.json';
export const NSW_MATCH_DATASET = 'nsw-matching';
export const NSW_COVARIATES = Object.freeze(['age', 'educ', 'black', 'hisp', 'married', 'nodegree', 're74', 're75']);
export const NSW_DEFAULT_CALIPER = 0.2;

function splitCsvLine(line) {
  const fields = [];
  let field = '', quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"' && quoted && line[i + 1] === '"') { field += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { fields.push(field); field = ''; }
    else field += char;
  }
  fields.push(field);
  return fields;
}

const NSW_HEADER = ['sample', 'record_id', 'comparison_source', 'treat', 'age', 'educ', 'black', 'hisp', 'married', 'nodegree', 're74', 're75', 're78'];

export function parseNswMatchingCsv(text) {
  const lines = String(text).trim().split(/\r?\n/);
  if (lines.length < 2 || JSON.stringify(splitCsvLine(lines[0])) !== JSON.stringify(NSW_HEADER)) throw new Error('Unexpected NSW matching CSV header.');
  const rows = lines.slice(1).map((line, index) => {
    const values = splitCsvLine(line);
    if (values.length !== NSW_HEADER.length) throw new Error(`Malformed NSW matching row ${index + 2}.`);
    const row = Object.fromEntries(NSW_HEADER.map((key, column) => [key, values[column]]));
    for (const key of NSW_HEADER.slice(1).filter(key => !['comparison_source'].includes(key))) row[key] = Number(row[key]);
    if (!['NSW_RCT', 'NSW_CPS3'].includes(row.sample) || !Number.isInteger(row.treat) || ![0, 1].includes(row.treat) || NSW_COVARIATES.some(key => !Number.isFinite(row[key])) || !Number.isFinite(row.re78)) throw new Error(`Invalid NSW matching observation at row ${index + 2}.`);
    return row;
  });
  if (rows.length !== 1059) throw new Error(`Expected 1,059 rows across the two separate samples; found ${rows.length}.`);
  const keys = new Set(rows.map(row => `${row.sample}:${row.record_id}`));
  if (keys.size !== rows.length) throw new Error('NSW matching sample and record identifiers must be unique.');
  for (const [sample, expected] of [['NSW_RCT', { 0: 260, 1: 185 }], ['NSW_CPS3', { 0: 429, 1: 185 }]]) {
    const group = rows.filter(row => row.sample === sample);
    if (group.length !== expected[0] + expected[1] || group.filter(row => row.treat === 0).length !== expected[0] || group.filter(row => row.treat === 1).length !== expected[1]) throw new Error(`Unexpected ${sample} arm sizes.`);
  }
  return rows;
}

function mean(values) { return values.reduce((sum, value) => sum + value, 0) / values.length; }
function variance(values) {
  const center = mean(values);
  return values.reduce((sum, value) => sum + (value - center) ** 2, 0) / Math.max(1, values.length - 1);
}
function std(values) { return Math.sqrt(variance(values)); }

function solve(matrix, vector) {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-12) throw new Error('The propensity-score model is not identified in this sample.');
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = col; j <= n; j += 1) a[col][j] /= divisor;
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j <= n; j += 1) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map(row => row[n]);
}

function designMatrix(rows, covariates, center = null, scale = null) {
  const numeric = covariates.filter(key => !['black', 'hisp', 'married', 'nodegree'].includes(key));
  const means = center || Object.fromEntries(numeric.map(key => [key, mean(rows.map(row => row[key]))]));
  const scales = scale || Object.fromEntries(numeric.map(key => [key, Math.max(std(rows.map(row => row[key])), 1)]));
  return {
    means,
    scales,
    matrix: rows.map(row => [1, ...covariates.map(key => numeric.includes(key) ? (row[key] - means[key]) / scales[key] : row[key])]),
  };
}

function fitLogit(rows, covariates = NSW_COVARIATES) {
  if (rows.length < covariates.length + 2) throw new Error('Too few observations to estimate the propensity model.');
  const { matrix: x } = designMatrix(rows, covariates);
  const y = rows.map(row => row.treat);
  const k = x[0].length;
  let beta = Array(k).fill(0);
  const sigmoid = value => value > 35 ? 1 - 1e-15 : value < -35 ? 1e-15 : 1 / (1 + Math.exp(-value));
  for (let iteration = 0; iteration < 120; iteration += 1) {
    const information = Array.from({ length: k }, () => Array(k).fill(0));
    const score = Array(k).fill(0);
    for (let i = 0; i < rows.length; i += 1) {
      const probability = sigmoid(x[i].reduce((sum, value, j) => sum + value * beta[j], 0));
      const weight = Math.max(probability * (1 - probability), 1e-12);
      for (let j = 0; j < k; j += 1) {
        score[j] += x[i][j] * (y[i] - probability);
        for (let h = 0; h < k; h += 1) information[j][h] += x[i][j] * x[i][h] * weight;
      }
    }
    for (let j = 1; j < k; j += 1) information[j][j] += 1e-10;
    const step = solve(information, score);
    beta = beta.map((value, j) => value + step[j]);
    if (Math.max(...step.map(Math.abs)) < 1e-8) break;
    if (iteration === 119) throw new Error('The propensity-score model did not converge.');
  }
  return rows.map((row, i) => ({ ...row, score: sigmoid(x[i].reduce((sum, value, j) => sum + value * beta[j], 0)) }));
}

function logistic(value) { return 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, value)))); }
function logit(value) { const clipped = Math.min(1 - 1e-12, Math.max(1e-12, value)); return Math.log(clipped / (1 - clipped)); }

function linearRegression(rows, outcome, regressors) {
  const { matrix: x } = designMatrix(rows, regressors);
  const k = x[0].length;
  const xx = Array.from({ length: k }, () => Array(k).fill(0));
  const xy = Array(k).fill(0);
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = 0; j < k; j += 1) {
      xy[j] += x[i][j] * rows[i][outcome];
      for (let h = 0; h < k; h += 1) xx[j][h] += x[i][j] * x[i][h];
    }
  }
  return solve(xx, xy);
}

function absSmd(treated, controls, key, weights = null) {
  const tx = treated.map(row => row[key]);
  const cw = weights || controls.map(() => 1);
  const weightTotal = cw.reduce((sum, value) => sum + value, 0);
  if (!tx.length || !weightTotal) return NaN;
  const cm = controls.reduce((sum, row, i) => sum + row[key] * cw[i], 0) / weightTotal;
  const tm = mean(tx);
  const cvar = controls.reduce((sum, row, i) => sum + cw[i] * (row[key] - cm) ** 2, 0) / weightTotal;
  const tvar = variance(tx);
  const denom = Math.sqrt((tvar + cvar) / 2);
  return denom > 0 ? Math.abs(tm - cm) / denom : (tm === cm ? 0 : Infinity);
}

function weightedMean(rows, key, weights) {
  const total = weights.reduce((sum, value) => sum + value, 0);
  return rows.reduce((sum, row, i) => sum + row[key] * weights[i], 0) / total;
}

export function summarizeNswMatching(allRows, sample = 'NSW_CPS3', caliper = NSW_DEFAULT_CALIPER) {
  if (!['NSW_RCT', 'NSW_CPS3'].includes(sample)) throw new RangeError('Choose the randomized sample or the CPS-3 comparison sample.');
  if (!Number.isFinite(caliper) || caliper < 0 || caliper > 0.5) throw new RangeError('Caliper must be between zero and 0.50 SD.');
  const rows = allRows.filter(row => row.sample === sample);
  const treatedAll = rows.filter(row => row.treat === 1);
  const controls = rows.filter(row => row.treat === 0);
  const scored = fitLogit(rows);
  const treatedScored = scored.filter(row => row.treat === 1);
  const controlScored = scored.filter(row => row.treat === 0);
  const controlMin = Math.min(...controlScored.map(row => row.score));
  const controlMax = Math.max(...controlScored.map(row => row.score));
  const treatedMin = Math.min(...treatedScored.map(row => row.score));
  const treatedMax = Math.max(...treatedScored.map(row => row.score));
  const supportMin = Math.max(controlMin, treatedMin);
  const supportMax = Math.min(controlMax, treatedMax);
  const retainedTreated = treatedScored.filter(row => row.score >= supportMin && row.score <= supportMax);
  const retainedControls = controlScored.filter(row => row.score >= supportMin && row.score <= supportMax);
  const retainedIds = new Set(retainedTreated.map(row => row.record_id));
  const retainedControlIds = new Set(retainedControls.map(row => row.record_id));
  const commonLogits = scored.filter(row => row.treat === 0 ? retainedControlIds.has(row.record_id) : retainedIds.has(row.record_id)).map(row => logit(row.score));
  const caliperWidth = caliper === 0 ? Infinity : caliper * std(commonLogits);
  const pairs = [];
  for (const treated of retainedTreated) {
    const tLogit = logit(treated.score);
    let nearest = null;
    let nearestDistance = Infinity;
    for (const control of retainedControls) {
      const distance = Math.abs(tLogit - logit(control.score));
      if (distance < nearestDistance - 1e-12 || (Math.abs(distance - nearestDistance) <= 1e-12 && control.record_id < nearest.record_id)) {
        nearest = control;
        nearestDistance = distance;
      }
    }
    if (nearest && nearestDistance <= caliperWidth) pairs.push({ treated, control: nearest, distance: nearestDistance });
  }
  const matchedTreated = pairs.map(pair => pair.treated);
  const matchedControls = pairs.map(pair => pair.control);
  const usedControlIds = new Set(matchedControls.map(row => row.record_id));
  const rawDifference = mean(treatedAll.map(row => row.re78)) - mean(controls.map(row => row.re78));
  const randomizedRows = allRows.filter(row => row.sample === 'NSW_RCT');
  const randomizedTreated = randomizedRows.filter(row => row.treat === 1);
  const randomizedControls = randomizedRows.filter(row => row.treat === 0);
  const rctBenchmark = mean(randomizedTreated.map(row => row.re78)) - mean(randomizedControls.map(row => row.re78));
  const rctGain = mean(randomizedTreated.map(row => row.re78 - row.re75)) - mean(randomizedControls.map(row => row.re78 - row.re75));
  const matchedAtt = pairs.length ? mean(pairs.map(pair => pair.treated.re78 - pair.control.re78)) : NaN;
  const matchedDid = pairs.length ? mean(pairs.map(pair => (pair.treated.re78 - pair.treated.re75) - (pair.control.re78 - pair.control.re75))) : NaN;
  const adjustedBeta = linearRegression(rows, 're78', NSW_COVARIATES.concat('treat'));
  const propensity = {
    rows: scored,
    controlMin,
    controlMax,
    treatedMin,
    treatedMax,
    supportMin,
    supportMax,
    caliperWidth,
    bins: 20,
  };
  const before = NSW_COVARIATES.map(key => ({ key, smd: absSmd(treatedAll, controls, key) }));
  const after = NSW_COVARIATES.map(key => ({ key, smd: pairs.length ? absSmd(matchedTreated, matchedControls, key) : NaN }));
  return {
    sample,
    sampleN: rows.length,
    treatedN: treatedAll.length,
    controlN: controls.length,
    rctBenchmark,
    rctGain,
    rawDifference,
    adjustedDifference: adjustedBeta.at(-1),
    matchedAtt,
    matchedDid,
    matchedTreatedN: pairs.length,
    retainedTreatedN: retainedTreated.length,
    commonSupportExcludedN: treatedAll.length - retainedTreated.length,
    caliperExcludedN: retainedTreated.length - pairs.length,
    uniqueControlsN: usedControlIds.size,
    reusedControlN: pairs.length - usedControlIds.size,
    caliperSD: caliper,
    propensity,
    balance: before.map((item, index) => ({ ...item, afterSmd: after[index].smd })),
    pairs,
  };
}

export function plotNswOverlap(summary) {
  const width = 720, height = 260, left = 60, right = 20, top = 30, bottom = 44, bins = summary.propensity.bins;
  const x = value => left + value * (width - left - right);
  const plotHeight = height - top - bottom;
  const scored = summary.propensity.rows;
  const hist = treatment => Array.from({ length: bins }, () => 0).map((_, bin) => scored.filter(row => row.treat === treatment && Math.min(bins - 1, Math.floor(row.score * bins)) === bin).length / scored.filter(row => row.treat === treatment).length);
  const treated = hist(1), controls = hist(0);
  const maxHeight = Math.max(...treated, ...controls) * 1.18;
  const y = value => top + plotHeight - (value / maxHeight) * plotHeight;
  const barWidth = (width - left - right) / bins;
  const bars = Array.from({ length: bins }, (_, bin) => {
    const x0 = x(bin / bins) + 1;
    const controlH = y(0) - y(controls[bin]);
    const treatedH = y(0) - y(treated[bin]);
    return `<rect x="${x0.toFixed(1)}" y="${y(controls[bin]).toFixed(1)}" width="${(barWidth - 2).toFixed(1)}" height="${controlH.toFixed(1)}" fill="#1f6388" fill-opacity=".58"><title>Control propensity score ${((bin + .5) / bins).toFixed(2)}: ${Math.round(controls[bin] * summary.controlN)} observations</title></rect><rect x="${x0.toFixed(1)}" y="${y(treated[bin]).toFixed(1)}" width="${(barWidth - 2).toFixed(1)}" height="${treatedH.toFixed(1)}" fill="#b64c31" fill-opacity=".58"><title>Treated propensity score ${((bin + .5) / bins).toFixed(2)}: ${Math.round(treated[bin] * summary.treatedN)} observations</title></rect>`;
  }).join('');
  const ticks = [0, .2, .4, .6, .8, 1].map(value => `<g><line x1="${x(value)}" y1="${top}" x2="${x(value)}" y2="${height - bottom}" stroke="#d9dfdc"/><text x="${x(value)}" y="${height - bottom + 20}" text-anchor="middle">${value.toFixed(1)}</text></g>`).join('');
  const yTicks = [0, .5, 1].map(fraction => {
    const value = maxHeight * fraction;
    return `<g><line x1="${left}" y1="${y(value)}" x2="${width - right}" y2="${y(value)}" stroke="#e8ece9"/><text x="${left - 8}" y="${y(value) + 4}" text-anchor="end">${fraction.toFixed(1)}</text></g>`;
  }).join('');
  const supportLeft = x(summary.propensity.supportMin), supportRight = x(summary.propensity.supportMax);
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="nsw-overlap-title nsw-overlap-desc"><title id="nsw-overlap-title">Estimated propensity-score overlap for ${summary.sample === 'NSW_RCT' ? 'the randomized NSW sample' : 'the CPS-3 comparison sample'}</title><desc id="nsw-overlap-desc">Overlaid histograms show estimated treatment probabilities for treated and control observations. The shaded horizontal segment marks the control-score range used to define common support for the ATT.</desc>${yTicks}${ticks}<rect x="${supportLeft}" y="${height - bottom - 8}" width="${Math.max(0, supportRight - supportLeft)}" height="8" fill="#ffd039" stroke="#17191b" stroke-width="1"/><text x="${left}" y="18" font-size="12">Share within treatment group · shaded band = control score range</text>${bars}<g font-size="12"><rect x="${left}" y="${height - 12}" width="12" height="12" fill="#b64c31" fill-opacity=".7"/><text x="${left + 17}" y="${height - 2}">Treated (D=1)</text><rect x="${left + 132}" y="${height - 12}" width="12" height="12" fill="#1f6388" fill-opacity=".7"/><text x="${left + 149}" y="${height - 2}">Controls (D=0)</text><text x="${(left + width - right) / 2}" y="${height - 2}" text-anchor="middle">Estimated propensity score e(X)</text></g></svg>`;
}

export function csvForNswMatching(rows, sample) {
  const selected = rows.filter(row => row.sample === sample);
  return [NSW_HEADER.join(','), ...selected.map(row => NSW_HEADER.map(key => key === 'comparison_source' ? `"${row[key].replaceAll('"', '""')}"` : String(row[key])).join(','))].join('\n') + '\n';
}

export function nswMatchingDoFile(sample = 'NSW_CPS3', csvFile = sample === 'NSW_RCT' ? 'nsw-matching-rct.csv' : 'nsw-matching-cps3.csv') {
  const keep = sample === 'NSW_RCT' ? 'NSW_RCT' : 'NSW_CPS3';
  return [
    '* Set 16: NSW randomized benchmark and a nonexperimental CPS-3 comparison.',
    '* These are separate analysis samples. Never stack them as one treatment-control regression.',
    '* RCT rows: 185 assigned to NSW and 260 randomized controls.',
    '* CPS-3 rows: the same NSW treated sample and 429 external survey controls.',
    '* Treatment is program assignment for the RCT; the CPS comparison is observational.',
    `import delimited using "${csvFile}", clear stringcols(1 3) asdouble`,
    `keep if sample == "${keep}"`,
    'tabulate treat',
    'summarize re78 re74 re75 if treat == 1',
    'summarize re78 re74 re75 if treat == 0',
    'regress re78 treat',
    'logit treat age educ black hisp married nodegree re74 re75',
    'predict double propensity, pr',
    'summarize propensity if treat == 1',
    'summarize propensity if treat == 0',
    'regress re78 treat age educ black hisp married nodegree re74 re75',
    '* The page computes nearest-neighbor matches with replacement and a caliper on logit propensity.',
    '* Use common support and balance diagnostics; the propensity model alone does not identify a causal effect.',
  ].join('\n') + '\n';
}
