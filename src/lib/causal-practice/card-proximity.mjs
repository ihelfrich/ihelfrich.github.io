const BASE_CONTROLS = ['black', 'smsa76r', 'reg76r', 'smsa66r', ...Array.from({ length: 8 }, (_, i) => `reg66${i + 2}`)];
const FAMILY_CONTROLS = ['momed', 'daded', 'nomomed', 'nodaded', ...Array.from({ length: 8 }, (_, i) => `f${i + 1}`), 'momdad14', 'sinmom14'];

export function parseCardCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) throw new Error('Card data file is empty.');
  const names = lines[0].split(',').map(value => value.replace(/^"|"$/g, ''));
  return lines.slice(1).map(line => {
    const values = line.split(',');
    if (values.length !== names.length) throw new Error('Card data row has an unexpected number of columns.');
    return Object.fromEntries(names.map((name, i) => [name, values[i] === '' ? null : Number(values[i])]));
  });
}

function solve(matrix, vector) {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-11) throw new Error('The model matrix is singular.');
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = col; j <= n; j++) a[col][j] /= divisor;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map(row => row[n]);
}

function inverse(matrix) {
  const n = matrix.length;
  const result = Array.from({ length: n }, () => Array(n).fill(0));
  for (let j = 0; j < n; j++) {
    const column = solve(matrix, Array.from({ length: n }, (_, i) => i === j ? 1 : 0));
    column.forEach((value, i) => { result[i][j] = value; });
  }
  return result;
}

function cross(a, b) {
  const out = Array.from({ length: a[0].length }, () => Array(b[0].length).fill(0));
  for (let i = 0; i < a.length; i++) for (let j = 0; j < a[0].length; j++) for (let k = 0; k < b[0].length; k++) out[j][k] += a[i][j] * b[i][k];
  return out;
}

function transposeProduct(a, values) {
  return a[0].map((_, j) => a.reduce((sum, row, i) => sum + row[j] * values[i], 0));
}

function matrixVector(a, vector) {
  return a.map(row => row.reduce((sum, value, j) => sum + value * vector[j], 0));
}

function fit(y, X, names, Z = X, residualDf = true) {
  const ztz = cross(Z, Z);
  const ztx = cross(Z, X);
  // Form X'PzX as Xhat'X without allocating an n-by-n projection matrix.
  const projectedCoefficients = names.map((_, j) => solve(ztz, ztx.map(r => r[j])));
  const xhat = Z.map(row => names.map((_, j) => row.reduce((sum, value, k) => sum + value * projectedCoefficients[j][k], 0)));
  const normal = cross(xhat, X);
  const beta = solve(normal, transposeProduct(xhat, y));
  const fitted = matrixVector(X, beta);
  const residuals = y.map((value, i) => value - fitted[i]);
  // statistical package's default 2SLS covariance uses the large-sample N denominator;
  // ordinary least squares uses the residual degrees-of-freedom correction.
  const denominator = residualDf ? y.length - X[0].length : y.length;
  const sigma2 = residuals.reduce((sum, value) => sum + value * value, 0) / denominator;
  const variance = inverse(normal);
  return Object.fromEntries(names.map((name, j) => {
    const se = Math.sqrt(Math.max(0, variance[j][j] * sigma2));
    return [name, { estimate: beta[j], se, lower95: beta[j] - 1.96 * se, upper95: beta[j] + 1.96 * se }];
  }));
}

function preparedRows(rows) {
  return rows.filter(row => Number.isFinite(row.lwage76) && Number.isFinite(row.ed76) && Number.isFinite(row.age76) && Number.isFinite(row.nearc4))
    .map(row => ({
      ...row,
      exp76: row.age76 - row.ed76 - 6,
      exp762: (row.age76 - row.ed76 - 6) ** 2,
      age762: row.age76 ** 2,
      ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`f${i + 1}`, Number(row.famed === i + 1)])),
    }));
}

function design(rows, variables) {
  return rows.map(row => [1, ...variables.map(name => row[name])]);
}

function fitWithInstruments(rows, yName, endogenous, exogenous, excluded) {
  const XNames = ['_cons', ...endogenous, ...exogenous];
  const ZNames = excluded.length ? [...exogenous, ...excluded] : [...endogenous, ...exogenous];
  const X = design(rows, [...endogenous, ...exogenous]);
  const Z = design(rows, ZNames);
  return fit(rows.map(row => row[yName]), X, XNames, Z, excluded.length === 0);
}

export function summarizeCardProximity(sourceRows, includeFamily = true) {
  const rows = preparedRows(sourceRows);
  if (rows.length !== 3010) throw new Error(`Expected 3,010 nonmissing log-wage rows; received ${rows.length}.`);
  const family = includeFamily ? FAMILY_CONTROLS : [];
  const base = [...BASE_CONTROLS, ...family];
  const panelA = [...base, 'exp76', 'exp762'];
  const ols = fitWithInstruments(rows, 'lwage76', ['ed76'], panelA, []);
  // The first-stage equation for Card's Panel A treats experience as observed and held fixed.
  const firstStageA = fitWithInstruments(rows, 'ed76', ['nearc4'], [...base, 'exp76', 'exp762'], []);
  const reducedFormA = fitWithInstruments(rows, 'lwage76', ['nearc4'], [...base, 'exp76', 'exp762'], []);
  const singleIv = fitWithInstruments(rows, 'lwage76', ['ed76'], [...base, 'exp76', 'exp762'], ['nearc4']);
  const cardIv = fitWithInstruments(rows, 'lwage76', ['ed76', 'exp76', 'exp762'], base, ['nearc4', 'age76', 'age762']);
  const mean = variable => rows.reduce((sum, row) => sum + row[variable], 0) / rows.length;
  const grouped = Object.fromEntries([0, 1].map(value => {
    const group = rows.filter(row => row.nearc4 === value);
    return [value, { n: group.length, meanEducation: group.reduce((sum, row) => sum + row.ed76, 0) / group.length, meanLogWage: group.reduce((sum, row) => sum + row.lwage76, 0) / group.length }];
  }));
  const first = firstStageA.nearc4;
  const reduced = reducedFormA.nearc4;
  return {
    observations: rows.length,
    sourceRows: sourceRows.length,
    instrumentGroups: grouped,
    schoolingMean: mean('ed76'),
    logWageMean: mean('lwage76'),
    firstStage: first,
    reducedForm: reduced,
    waldRatio: { estimate: reduced.estimate / first.estimate },
    ols: ols.ed76,
    singleIv: singleIv.ed76,
    cardPublishedIv: cardIv.ed76,
    controls: includeFamily ? 'geography, demographics, and family background' : 'geography and demographics',
  };
}

export function renderCardCoefficientPlot(summary) {
  const estimates = [
    ['OLS', summary.ols],
    ['Panel A · Wald / 2SLS', summary.singleIv],
    ['Card baseline · 2SLS', summary.cardPublishedIv],
  ];
  const left = 210, right = 615, top = 27, bottom = 188, max = 0.25;
  const x = value => left + (value / max) * (right - left);
  const y = i => top + i * 54;
  const ticks = Array.from({ length: 6 }, (_, i) => i * 0.05);
  return `<svg viewBox="0 0 640 238" role="img" aria-label="OLS and two IV schooling coefficients with conventional 95 percent confidence intervals">
    <title>OLS and IV return-to-schooling estimates</title>
    <desc>Points are schooling coefficients in log wage points per year. Whiskers show conventional homoskedastic 95 percent intervals. Estimates recompute from the 3,010 wage-observed source rows.</desc>
    ${ticks.map(t => `<line x1="${x(t)}" y1="${top - 6}" x2="${x(t)}" y2="${bottom}" stroke="var(--line)"/><text x="${x(t)}" y="208" text-anchor="middle">${t.toFixed(2)}</text>`).join('')}
    ${estimates.map(([label, item], i) => `<text x="4" y="${y(i) + 4}">${label}</text><line x1="${x(item.lower95)}" y1="${y(i)}" x2="${x(item.upper95)}" y2="${y(i)}" stroke="var(--ink)" stroke-width="3"/><line x1="${x(item.lower95)}" y1="${y(i) - 6}" x2="${x(item.lower95)}" y2="${y(i) + 6}" stroke="var(--ink)"/><line x1="${x(item.upper95)}" y1="${y(i) - 6}" x2="${x(item.upper95)}" y2="${y(i) + 6}" stroke="var(--ink)"/><circle cx="${x(item.estimate)}" cy="${y(i)}" r="5" fill="var(--blue)"/>`).join('')}
    <text x="${(left + right) / 2}" y="233" text-anchor="middle">log hourly wage points per additional schooling year</text>
  </svg>`;
}

export async function mountCardProximityLab(root) {
  if (!root) return;
  const status = root.querySelector('[data-card-status]');
  try {
    const response = await fetch('/data/causal-practice/card-proximity-v1.csv');
    if (!response.ok) throw new Error(`Data request failed (${response.status}).`);
    const rows = parseCardCsv(await response.text());
    const family = root.querySelector('[data-card-family]');
    const outputs = key => root.querySelectorAll(`[data-card-value="${key}"]`);
    const fixed = (value, digits = 3) => Number(value).toFixed(digits);
    const percent = value => `${(100 * (Math.exp(value) - 1)).toFixed(1)}%`;
    const render = () => {
      const summary = summarizeCardProximity(rows, family.value === 'yes');
      const fields = {
        n: summary.observations,
        controls: summary.controls,
        ols: `${fixed(summary.ols.estimate)} (${fixed(summary.ols.se, 4)})`,
        olsci: `[${fixed(summary.ols.lower95)}, ${fixed(summary.ols.upper95)}]`,
        wald: `${fixed(summary.singleIv.estimate)} (${fixed(summary.singleIv.se, 3)})`,
        waldci: `[${fixed(summary.singleIv.lower95)}, ${fixed(summary.singleIv.upper95)}]`,
        card: `${fixed(summary.cardPublishedIv.estimate)} (${fixed(summary.cardPublishedIv.se, 3)})`,
        cardci: `[${fixed(summary.cardPublishedIv.lower95)}, ${fixed(summary.cardPublishedIv.upper95)}]`,
        first: `${fixed(summary.firstStage.estimate)} years (${fixed(summary.firstStage.se, 3)})`,
        reduced: `${fixed(summary.reducedForm.estimate)} log points (${fixed(summary.reducedForm.se, 3)})`,
        ratio: fixed(summary.waldRatio.estimate, 4),
        percent: percent(summary.cardPublishedIv.estimate),
      };
      for (const [key, value] of Object.entries(fields)) {
        for (const element of outputs(key)) element.textContent = value;
      }
      const chart = root.querySelector('[data-card-coefficient-plot]');
      if (chart) chart.innerHTML = renderCardCoefficientPlot(summary);
      const groupChart = root.querySelector('[data-card-groups]');
      if (groupChart) {
        const low = summary.instrumentGroups[0], high = summary.instrumentGroups[1];
        const max = Math.max(low.meanEducation, high.meanEducation);
        groupChart.innerHTML = `<table><caption>Unadjusted analytic-sample means by the 1966 proximity indicator</caption><thead><tr><th>Grew up near a four-year college</th><th>Rows</th><th>Mean schooling</th><th>Mean log wage</th></tr></thead><tbody><tr><th>No</th><td>${low.n}</td><td>${fixed(low.meanEducation, 2)}</td><td>${fixed(low.meanLogWage, 3)}</td></tr><tr><th>Yes</th><td>${high.n}</td><td>${fixed(high.meanEducation, 2)}</td><td>${fixed(high.meanLogWage, 3)}</td></tr></tbody></table><p>The raw differences are descriptive. The regression-adjusted first stage and reduced form above use the selected controls.</p>`;
      }
      if (status) status.textContent = `Loaded ${rows.length.toLocaleString()} author-source rows; ${summary.observations.toLocaleString()} have nonmissing 1976 log wages. Estimates recomputed from these records.`;
    };
    family.addEventListener('change', render);
    render();
    const consoleButton = root.querySelector('[data-card-console]');
    consoleButton?.addEventListener('click', () => {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
        id: 'card-proximity-iv', csvUrl: '/data/causal-practice/card-proximity-v1.csv', csvName: 'card-proximity-v1.csv',
        doFile: cardProximityDoFile, doName: 'card-proximity-v1.do',
      }));
      location.href = '/learn/econometrics-kit/Console/?practice=card-proximity-iv';
    });
    if (consoleButton) {
      consoleButton.textContent = 'Load the data and do-file in Econometrics Kit command workspace ↗';
      consoleButton.disabled = false;
    }
  } catch (error) {
    if (status) status.textContent = `The data could not be loaded: ${error?.message || error}`;
  }
}

export const cardProximityDoFile = `* Set 17: David Card's college-proximity IV design.
* Author data: 3,613 men; wage-observed 1976 analysis sample: 3,010.
* Do not read the continuous-schooling estimate as the binary-treatment LATE.
import delimited using "card-proximity-v1.csv", clear asdouble
count
count if !missing(lwage76)
generate double exp76 = age76 - ed76 - 6
generate double exp762 = exp76^2
generate double age762 = age76^2
forvalues j = 1/8 {
    generate byte f\`j' = famed == \`j'
}
local geography black smsa76r reg76r smsa66r reg662-reg669
local family daded momed nodaded nomomed f1-f8 momdad14 sinmom14
* OLS benchmark, with all included variables observed for all 3,010 wage records.
regress lwage76 ed76 exp76 exp762 \`geography' \`family'
* Card's Panel A: schooling alone is endogenous; the Wald ratio equals this 2SLS coefficient.
regress ed76 nearc4 exp76 exp762 \`geography' \`family' if !missing(lwage76)
test nearc4
regress lwage76 nearc4 exp76 exp762 \`geography' \`family' if !missing(lwage76)
ivregress 2sls lwage76 (ed76 = nearc4) exp76 exp762 \`geography' \`family'
* Card's published basic IV specification: experience and its square are also endogenous.
ivregress 2sls lwage76 (ed76 exp76 exp762 = nearc4 age76 age762) \`geography' \`family'
* Source-defined age-14-to-19 sensitivity sample; age in 1966 = age76 - 10.
generate byte age1419_1966 = inrange(age76 - 10, 14, 19)
ivregress 2sls lwage76 (ed76 exp76 exp762 = nearc4 age76 age762) \`geography' \`family' if age1419_1966
`;
