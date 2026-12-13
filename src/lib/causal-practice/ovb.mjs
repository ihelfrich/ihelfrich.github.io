export const DEFAULT_OVB = Object.freeze({ n: 180, tau: 2, gamma: 2, rho: 0.6, seed: 38171 });

function randomNormal(seed) {
  let state = seed >>> 0;
  let spare = null;
  const uniform = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
  return () => {
    if (spare !== null) {
      const value = spare;
      spare = null;
      return value;
    }
    const radius = Math.sqrt(-2 * Math.log(uniform()));
    const angle = 2 * Math.PI * uniform();
    spare = radius * Math.sin(angle);
    return radius * Math.cos(angle);
  };
}

export function generateOvbData({ n = DEFAULT_OVB.n, tau = DEFAULT_OVB.tau, gamma = DEFAULT_OVB.gamma, rho = DEFAULT_OVB.rho, seed = DEFAULT_OVB.seed } = {}) {
  if (!Number.isInteger(n) || n < 20) throw new RangeError('Use at least 20 observations.');
  if (!Number.isFinite(rho) || Math.abs(rho) >= 1) throw new RangeError('The correlation must lie strictly between -1 and 1.');
  const draw = randomNormal(seed);
  const rows = [];
  for (let i = 0; i < n; i += 1) {
    const ability = draw();
    const independent = draw();
    const treatment = rho * ability + Math.sqrt(1 - rho ** 2) * independent;
    const error = draw();
    const outcome = tau * treatment + gamma * ability + error;
    rows.push({ id: i + 1, treatment, ability, outcome });
  }
  return rows;
}

export function csvForOvb(rows) {
  const fixed = value => Number(value).toFixed(8);
  return ['id,treatment,ability,outcome', ...rows.map(row => `${row.id},${fixed(row.treatment)},${fixed(row.ability)},${fixed(row.outcome)}`)].join('\n') + '\n';
}

function ols(rows, controls) {
  const n = rows.length;
  const mean = key => rows.reduce((total, row) => total + row[key], 0) / n;
  const xbar = mean('treatment');
  const ybar = mean('outcome');
  const zbar = controls ? mean('ability') : 0;
  let xx = 0, xy = 0, zz = 0, xz = 0, zy = 0;
  for (const row of rows) {
    const x = row.treatment - xbar;
    const y = row.outcome - ybar;
    xx += x * x;
    xy += x * y;
    if (controls) {
      const z = row.ability - zbar;
      zz += z * z;
      xz += x * z;
      zy += z * y;
    }
  }
  let b, fitted;
  if (!controls) {
    b = xy / xx;
    fitted = row => ybar + b * (row.treatment - xbar);
  } else {
    const determinant = xx * zz - xz * xz;
    const bx = (xy * zz - zy * xz) / determinant;
    const bz = (zy * xx - xy * xz) / determinant;
    b = bx;
    fitted = row => ybar + bx * (row.treatment - xbar) + bz * (row.ability - zbar);
  }
  const rss = rows.reduce((total, row) => total + (row.outcome - fitted(row)) ** 2, 0);
  const df = n - (controls ? 3 : 2);
  const variance = rss / df;
  const se = controls ? Math.sqrt(variance * zz / (xx * zz - xz * xz)) : Math.sqrt(variance / xx);
  return { estimate: b, se, lower: b - 1.96 * se, upper: b + 1.96 * se };
}

export function summarizeOvb(rows, parameters) {
  return {
    n: rows.length,
    truth: parameters.tau,
    naivePopulation: parameters.tau + parameters.gamma * parameters.rho,
    naive: ols(rows, false),
    adjusted: ols(rows, true),
  };
}

export function stataDoFile(parameters) {
  const { tau, gamma, rho } = parameters;
  const populationNaive = tau + gamma * rho;
  return `* Omitted-variable bias practice data\n* Synthetic DGP: outcome = ${tau.toFixed(2)}*treatment + ${gamma.toFixed(2)}*ability + error\n* corr(treatment, ability) = ${rho.toFixed(2)}; population omitted-regression slope = ${populationNaive.toFixed(2)}\n* The CSV is loaded in the browser Console when this do-file is added.\n\nregress outcome treatment\nregress outcome treatment ability\n\n* Compare the treatment slopes with the true causal effect, ${tau.toFixed(2)}.\n`;
}

export function plotOvb(rows, summary, parameters) {
  const width = 680, height = 340, pad = { left: 56, right: 20, top: 24, bottom: 48 };
  const xs = rows.map(row => row.treatment);
  const ys = rows.map(row => row.outcome);
  const xMin = Math.min(-3, ...xs), xMax = Math.max(3, ...xs);
  const yMin = Math.min(-12, ...ys, parameters.tau * xMin, parameters.tau * xMax);
  const yMax = Math.max(12, ...ys, parameters.tau * xMin, parameters.tau * xMax);
  const x = value => pad.left + (value - xMin) / (xMax - xMin) * (width - pad.left - pad.right);
  const y = value => height - pad.bottom - (value - yMin) / (yMax - yMin) * (height - pad.top - pad.bottom);
  const ticks = [-2, -1, 0, 1, 2].filter(value => value >= xMin && value <= xMax);
  const points = rows.map((row, i) => `<circle cx="${x(row.treatment).toFixed(1)}" cy="${y(row.outcome).toFixed(1)}" r="2.5" fill="var(--kit-ink, #202124)" fill-opacity=".48" style="animation-delay:${Math.min(i, 90) * 2}ms"><title>treatment ${row.treatment.toFixed(2)}, outcome ${row.outcome.toFixed(2)}</title></circle>`).join('');
  const xbar = rows.reduce((total, row) => total + row.treatment, 0) / rows.length;
  const ybar = rows.reduce((total, row) => total + row.outcome, 0) / rows.length;
  const naiveIntercept = ybar - summary.naive.estimate * xbar;
  const lines = [
    { slope: summary.naive.estimate, intercept: naiveIntercept, color: 'var(--kit-action, #b43e1c)', dash: '' },
    { slope: parameters.tau, intercept: 0, color: 'var(--kit-ink, #202124)', dash: '6 5' },
  ].map(line => `<line x1="${x(-2.8)}" y1="${y(line.intercept + line.slope * -2.8)}" x2="${x(2.8)}" y2="${y(line.intercept + line.slope * 2.8)}" stroke="${line.color}" stroke-width="3" stroke-dasharray="${line.dash}"/>`).join('');
  const xTicks = ticks.map(value => `<g><line x1="${x(value)}" y1="${height-pad.bottom}" x2="${x(value)}" y2="${height-pad.bottom+5}" stroke="var(--kit-ink, #202124)"/><text x="${x(value)}" y="${height-pad.bottom+22}" text-anchor="middle">${value}</text></g>`).join('');
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="ovb-plot-title ovb-plot-description"><title id="ovb-plot-title">Treatment and outcome in one simulated sample</title><desc id="ovb-plot-description">${rows.length} points. Vermilion solid is the sample regression that omits ability, slope ${summary.naive.estimate.toFixed(2)}. Charcoal dashed is the true causal effect, slope ${parameters.tau.toFixed(2)}. The plot is illustrative; estimates below report uncertainty.</desc><line x1="${pad.left}" y1="${height-pad.bottom}" x2="${width-pad.right}" y2="${height-pad.bottom}" stroke="var(--kit-ink, #202124)"/><line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${height-pad.bottom}" stroke="var(--kit-ink, #202124)"/>${xTicks}${points}${lines}<text x="${(width+pad.left-pad.right)/2}" y="${height-8}" text-anchor="middle">Treatment</text><text transform="translate(16 ${(height-pad.bottom+pad.top)/2}) rotate(-90)" text-anchor="middle">Outcome</text></svg>`;
}
