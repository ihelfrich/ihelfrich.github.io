export const LEE08_CSV = '/data/causal-practice/lee08-close-election-v1.csv';
export const LEE08_MANIFEST = '/data/causal-practice/lee08-close-election-v1.json';
export const LEE08_ROWS = 6558;
export const LEE08_DEFAULTS = Object.freeze({ bandwidth: 2, degree: 1 });

export function parseLee08Csv(text) {
  const lines = String(text).trim().split(/\r?\n/);
  if (lines.length < 2 || lines[0] !== 'margin,voteshare') throw new TypeError('Unexpected Lee data CSV header.');
  const rows = lines.slice(1).map((line, index) => {
    const values = line.split(',');
    if (values.length !== 2) throw new TypeError('Malformed Lee data row ' + (index + 2) + '.');
    const margin = Number(values[0]), voteshare = Number(values[1]);
    if (!Number.isFinite(margin) || !Number.isFinite(voteshare)) throw new TypeError('Non-numeric Lee data row ' + (index + 2) + '.');
    return { margin, voteshare, dem_win: Number(margin >= 0) };
  });
  return rows;
}

function inverse(matrix) {
  const n = matrix.length;
  const work = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => Number(i === j))]);
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let row = column + 1; row < n; row++) if (Math.abs(work[row][column]) > Math.abs(work[pivot][column])) pivot = row;
    if (Math.abs(work[pivot][column]) < 1e-12) throw new RangeError('The selected polynomial is not identified in this sample window.');
    [work[column], work[pivot]] = [work[pivot], work[column]];
    const scale = work[column][column];
    for (let j = 0; j < 2 * n; j++) work[column][j] /= scale;
    for (let row = 0; row < n; row++) {
      if (row === column) continue;
      const factor = work[row][column];
      for (let j = 0; j < 2 * n; j++) work[row][j] -= factor * work[column][j];
    }
  }
  return work.map(row => row.slice(n));
}

function multiply(a, b) {
  return a.map(row => b[0].map((_, j) => row.reduce((sum, value, k) => sum + value * b[k][j], 0)));
}

function transpose(a) {
  return a[0].map((_, j) => a.map(row => row[j]));
}

function designRow(row, degree, scale) {
  const d = row.dem_win;
  const x = row.margin / scale;
  const values = [1, d];
  for (let power = 1; power <= degree; power++) values.push(x ** power);
  for (let power = 1; power <= degree; power++) values.push(d * (x ** power));
  return values;
}

export function fitLee08(rows, { bandwidth = Infinity, degree = 1, scale = bandwidth, treatment = 'dem_win' } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) throw new TypeError('Supply the Lee close-election observations.');
  if (!Number.isInteger(degree) || degree < 1 || degree > 4) throw new RangeError('Polynomial degree must be an integer from one to four.');
  if (!(bandwidth > 0)) throw new RangeError('Bandwidth must be positive.');
  if (!(scale > 0) || !Number.isFinite(scale)) throw new RangeError('Running-variable scale must be positive and finite.');
  const sample = rows.filter(row => Math.abs(row.margin) <= bandwidth);
  const k = 2 + degree * 2;
  if (sample.length <= k) throw new RangeError('The selected window contains too few observations for this model.');
  const x = sample.map(row => designRow({ ...row, dem_win: row[treatment] }, degree, scale));
  const y = sample.map(row => row.voteshare);
  const xt = transpose(x);
  const xtx = xt.map(a => xt.map(b => a.reduce((sum, value, i) => sum + value * b[i], 0)));
  const bread = inverse(xtx);
  const xty = xt.map(column => [column.reduce((sum, value, i) => sum + value * y[i], 0)]);
  const coefficients = multiply(bread, xty).map(row => row[0]);
  const residuals = sample.map((_, i) => y[i] - x[i].reduce((sum, value, j) => sum + value * coefficients[j], 0));
  const meat = Array.from({ length: k }, (_, j) => Array.from({ length: k }, (_, l) =>
    sample.reduce((sum, _, i) => sum + x[i][j] * x[i][l] * residuals[i] ** 2, 0)));
  const covariance = multiply(multiply(bread, meat), bread).map(row => row.map(value => value * sample.length / (sample.length - k)));
  return {
    n: sample.length,
    degree,
    bandwidth,
    estimate: coefficients[1],
    se: Math.sqrt(Math.max(0, covariance[1][1])),
    coefficients,
    scale
  };
}

export function summarizeLee08(rows, { bandwidth = LEE08_DEFAULTS.bandwidth, degree = LEE08_DEFAULTS.degree } = {}) {
  if (!Number.isFinite(Number(bandwidth)) || Number(bandwidth) <= 0) throw new RangeError('Bandwidth must be positive.');
  if (!Number.isInteger(Number(degree)) || Number(degree) < 1 || Number(degree) > 4) throw new RangeError('Polynomial degree must be one through four.');
  const local = fitLee08(rows, { bandwidth: Number(bandwidth), degree: 1, scale: Number(bandwidth) });
  const global = fitLee08(rows, { bandwidth: Infinity, degree: Number(degree), scale: 100 });
  return { n: rows.length, local, global };
}

export function predictLee08(model, margin, demWin) {
  const x = margin / model.scale, degree = model.degree, b = model.coefficients;
  let value = b[0] + b[1] * demWin;
  for (let power = 1; power <= degree; power++) value += b[1 + power] * x ** power;
  for (let power = 1; power <= degree; power++) value += b[1 + degree + power] * demWin * x ** power;
  return value;
}

export function lee08DoFile({ bandwidth = LEE08_DEFAULTS.bandwidth, degree = LEE08_DEFAULTS.degree } = {}) {
  if (!Number.isFinite(Number(bandwidth)) || Number(bandwidth) <= 0) throw new RangeError('Bandwidth must be positive.');
  if (!Number.isInteger(Number(degree)) || Number(degree) < 1 || Number(degree) > 4) throw new RangeError('Polynomial degree must be one through four.');
  const lines = [
    '* Lee (2008) reduced close-election data; this is a teaching reanalysis, not a full replication.',
    'import delimited using \"lee08-close-election-v1.csv\", clear asdouble',
    'generate byte dem_win = (margin >= 0)',
    'generate double win_margin = dem_win * margin',
    'regress voteshare dem_win margin win_margin if abs(margin) <= ' + Number(bandwidth) + ', vce(robust)'
  ];
  lines.push('generate double x = margin / 100');
  for (let power = 2; power <= degree; power++) lines.push('generate double x' + power + ' = x^' + power);
  lines.push('generate double dem_x = dem_win * x');
  for (let power = 2; power <= degree; power++) lines.push('generate double dem_x' + power + ' = dem_win * x' + power);
  const regressors = ['dem_win'];
  for (let power = 1; power <= degree; power++) regressors.push(power === 1 ? 'x' : 'x' + power);
  for (let power = 1; power <= degree; power++) regressors.push(power === 1 ? 'dem_x' : 'dem_x' + power);
  lines.push('regress voteshare ' + regressors.join(' ') + ', vce(robust)');
  lines.push('* Row-level HC1 only: this reduced file has no district or election identifiers for clustered inference.');
  return lines.join('\n') + '\n';
}

export function plotLee08(rows, summary, bandwidth = LEE08_DEFAULTS.bandwidth) {
  const W = 760, H = 360, L = 66, R = 18, T = 22, B = 48, xmin = -20, xmax = 20;
  const visible = rows.filter(row => Math.abs(row.margin) <= 20);
  const ymin = 0, ymax = 100;
  const x = value => L + (value - xmin) / (xmax - xmin) * (W - L - R);
  const y = value => H - B - (value - ymin) / (ymax - ymin) * (H - T - B);
  const bandX = x(-bandwidth), bandWidth = x(bandwidth) - bandX;
  const dots = visible.map(row => '<circle cx=\"' + x(row.margin).toFixed(2) + '\" cy=\"' + y(row.voteshare).toFixed(2) + '\" r=\"1.7\" fill=\"#526779\" opacity=\".34\"><title>Margin ' + row.margin.toFixed(2) + ' pp; next-election Democratic vote share ' + row.voteshare.toFixed(2) + '%</title></circle>').join('');
  const local = summary.local;
  const localLines = [[0, -bandwidth, 0, '#1f6388'], [1, 0, bandwidth, '#b64c31']].map(([d, start, end, color]) =>
    '<line class=\"lee-fit\" x1=\"' + x(start) + '\" y1=\"' + y(predictLee08(local, start, d)) + '\" x2=\"' + x(end) + '\" y2=\"' + y(predictLee08(local, end, d)) + '\" stroke=\"' + color + '\" stroke-width=\"3\"/>'
  ).join('');
  const globalPaths = [0, 1].map(d => {
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const m = xmin + (xmax - xmin) * i / 40;
      points.push((i ? 'L' : 'M') + x(m).toFixed(1) + ',' + y(predictLee08(summary.global, m, d)).toFixed(1));
    }
    return '<path d=\"' + points.join(' ') + '\" fill=\"none\" stroke=\"' + (d ? '#b64c31' : '#1f6388') + '\" stroke-width=\"1.5\" stroke-dasharray=\"5 4\" opacity=\".72\"/>';
  }).join('');
  const xTicks = [-20, -10, 0, 10, 20].map(value =>
    '<g><line x1=\"' + x(value) + '\" y1=\"' + (H - B) + '\" x2=\"' + x(value) + '\" y2=\"' + (H - B + 4) + '\" stroke=\"#202a32\"/><text x=\"' + x(value) + '\" y=\"' + (H - B + 19) + '\" text-anchor=\"middle\">' + value + '</text></g>'
  ).join('');
  const yTicks = [ymin, Math.round((ymin + ymax) / 2 / 5) * 5, ymax].map(value =>
    '<g><line x1=\"' + (L - 4) + '\" y1=\"' + y(value) + '\" x2=\"' + (W - R) + '\" y2=\"' + y(value) + '\" stroke=\"#d5dce2\"/><text x=\"' + (L - 9) + '\" y=\"' + (y(value) + 4) + '\" text-anchor=\"end\">' + value + '</text></g>'
  ).join('');
  return '<svg viewBox=\"0 0 ' + W + ' ' + H + '\" role=\"img\" aria-label=\"Lee close-election data; local bandwidth ' + bandwidth + ' percentage points; local jump ' + summary.local.estimate.toFixed(2) + ' percentage points; global polynomial degree ' + summary.global.degree + '\"><title>Next-election Democratic vote share by current-election Democratic margin</title><rect x=\"' + bandX + '\" y=\"' + T + '\" width=\"' + bandWidth + '\" height=\"' + (H - T - B) + '\" fill=\"#c9d9df\" opacity=\".42\"/><g class=\"lee-grid\">' + yTicks + '</g><line x1=\"' + x(0) + '\" y1=\"' + T + '\" x2=\"' + x(0) + '\" y2=\"' + (H - B) + '\" stroke=\"#111\" stroke-dasharray=\"5 4\" stroke-width=\"1.5\"/>' + globalPaths + dots + localLines + xTicks + '<text x=\"' + ((L + W - R) / 2) + '\" y=\"' + (H - 5) + '\" text-anchor=\"middle\">Democratic margin in current election (percentage points)</text><text transform=\"translate(17 ' + (H / 2) + ') rotate(-90)\" text-anchor=\"middle\">Democratic vote share, next election (%)</text><text x=\"' + (x(0) + 5) + '\" y=\"' + (T + 14) + '\">Tie cutoff</text></svg>';
}
