export const DEFAULT_MEASUREMENT_ERROR = Object.freeze({ n: 600, tau: 2, variance: 1, rho: 0, seed: 88231 });

function normalGenerator(seed) {
  let state = seed >>> 0;
  let spare = null;
  const uniform = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
  return () => {
    if (spare !== null) { const value = spare; spare = null; return value; }
    const radius = Math.sqrt(-2 * Math.log(uniform()));
    const angle = 2 * Math.PI * uniform();
    spare = radius * Math.sin(angle);
    return radius * Math.cos(angle);
  };
}

export function generateMeasurementErrorData(parameters = {}) {
  const { n = DEFAULT_MEASUREMENT_ERROR.n, tau = DEFAULT_MEASUREMENT_ERROR.tau,
    variance = DEFAULT_MEASUREMENT_ERROR.variance, rho = DEFAULT_MEASUREMENT_ERROR.rho,
    seed = DEFAULT_MEASUREMENT_ERROR.seed } = parameters;
  if (!Number.isInteger(n) || n < 100) throw new RangeError('Use at least 100 observations.');
  if (!Number.isFinite(tau) || !Number.isFinite(variance) || variance <= 0) throw new RangeError('The effect and positive measurement-error variance must be finite.');
  if (!Number.isFinite(rho) || rho < 0 || rho > 0.8) throw new RangeError('Measurement-error correlation must lie between 0 and 0.8.');
  const draw = normalGenerator(seed);
  const sigma = Math.sqrt(variance);
  return Array.from({ length: n }, (_, index) => {
    const latentExposure = draw();
    const outcomeError = draw();
    const error1 = draw();
    const independentError2 = draw();
    const measurement1 = latentExposure + sigma * error1;
    const measurement2 = latentExposure + sigma * (rho * error1 + Math.sqrt(1 - rho ** 2) * independentError2);
    const outcome = tau * latentExposure + outcomeError;
    return { id: index + 1, latentExposure, measurement1, measurement2, outcome };
  });
}

export function csvForMeasurementError(rows) {
  const number = value => Number(value).toFixed(8);
  return ['id,measurement1,measurement2,outcome', ...rows.map(row =>
    `${row.id},${number(row.measurement1)},${number(row.measurement2)},${number(row.outcome)}`)].join('\n') + '\n';
}

function centered(rows, key) {
  const mean = rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
  return rows.map(row => row[key] - mean);
}

function olsTreatment(rows) {
  const x = centered(rows, 'measurement1');
  const y = centered(rows, 'outcome');
  const xx = x.reduce((sum, value) => sum + value ** 2, 0);
  const xy = x.reduce((sum, value, index) => sum + value * y[index], 0);
  const estimate = xy / xx;
  const residuals = y.map((value, index) => value - estimate * x[index]);
  const meat = residuals.reduce((sum, residual, index) => sum + x[index] ** 2 * residual ** 2, 0);
  const se = Math.sqrt(rows.length / (rows.length - 2) * meat / xx ** 2);
  return { estimate, se, lower: estimate - 1.96 * se, upper: estimate + 1.96 * se };
}

function ivTreatment(rows) {
  const z = centered(rows, 'measurement2');
  const x = centered(rows, 'measurement1');
  const y = centered(rows, 'outcome');
  const zx = z.reduce((sum, value, index) => sum + value * x[index], 0);
  const zy = z.reduce((sum, value, index) => sum + value * y[index], 0);
  const estimate = zy / zx;
  const residuals = y.map((value, index) => value - estimate * x[index]);
  const meat = residuals.reduce((sum, residual, index) => sum + z[index] ** 2 * residual ** 2, 0);
  // The Econometrics Kit command workspace ivregress robust covariance uses the HC0 moment here.
  // Keep this interval numerically aligned with the command students run.
  const se = Math.sqrt(meat / zx ** 2);
  const zz = z.reduce((sum, value) => sum + value ** 2, 0);
  const firstStage = zx / zz;
  const firstStageResiduals = x.map((value, index) => value - firstStage * z[index]);
  const firstStageMeat = firstStageResiduals.reduce((sum, residual, index) => sum + z[index] ** 2 * residual ** 2, 0);
  const firstStageSe = Math.sqrt(rows.length / (rows.length - 2) * firstStageMeat / zz ** 2);
  return { estimate, se, lower: estimate - 1.96 * se, upper: estimate + 1.96 * se,
    firstStage, firstStageF: (firstStage / firstStageSe) ** 2 };
}

export function summarizeMeasurementError(rows, parameters = {}) {
  const { tau = DEFAULT_MEASUREMENT_ERROR.tau, variance = DEFAULT_MEASUREMENT_ERROR.variance,
    rho = DEFAULT_MEASUREMENT_ERROR.rho } = parameters;
  return {
    n: rows.length,
    truth: tau,
    rho,
    olsTarget: tau / (1 + variance),
    ivTarget: tau / (1 + rho * variance),
    firstStageTarget: (1 + rho * variance) / (1 + variance),
    ols: olsTreatment(rows),
    iv: ivTreatment(rows),
  };
}

export function stataDoFile(parameters = DEFAULT_MEASUREMENT_ERROR) {
  const { n = DEFAULT_MEASUREMENT_ERROR.n, tau = DEFAULT_MEASUREMENT_ERROR.tau,
    variance = DEFAULT_MEASUREMENT_ERROR.variance, rho = DEFAULT_MEASUREMENT_ERROR.rho } = parameters;
  return `* Measurement error in an explanatory variable\n* Latent-exposure effect tau = ${tau.toFixed(2)}; measurement-error variance = ${variance.toFixed(2)}\n* Correlation between the two measurement errors = ${rho.toFixed(2)}; observations = ${n}\n* The observed data contain two noisy proxies, not latent exposure.\n\nregress outcome measurement1, vce(robust)\nregress measurement1 measurement2, vce(robust)\nivregress 2sls outcome (measurement1 = measurement2), vce(robust)\n`;
}

export function measurementErrorDag(rho) {
  const shared = rho > 0.001;
  return `<svg viewBox="0 0 560 245" role="img" aria-label="Latent exposure causes the outcome and two noisy measurements; measurement errors have ${shared ? 'a shared component' : 'independent errors'}"><title>Measurement error and the repeated-measurement instrument</title><defs><marker id="me-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z"/></marker></defs><g class="edges"><line x1="128" y1="83" x2="277" y2="56" marker-end="url(#me-arrow)"/><line x1="128" y1="87" x2="277" y2="157" marker-end="url(#me-arrow)"/><line x1="128" y1="80" x2="443" y2="112" marker-end="url(#me-arrow)"/><line class="me-shared" style="opacity:${shared ? 1 : 0.15}" x1="294" y1="82" x2="294" y2="132"/></g><g class="nodes"><rect x="45" y="60" width="84" height="42" rx="8"/><text x="87" y="78" text-anchor="middle">X*</text><text class="label" x="87" y="119" text-anchor="middle">true exposure</text><rect x="275" y="34" width="76" height="42" rx="8"/><text x="313" y="52" text-anchor="middle">X₁</text><text class="label" x="313" y="96" text-anchor="middle">measure 1</text><rect x="275" y="136" width="76" height="42" rx="8"/><text x="313" y="154" text-anchor="middle">X₂</text><text class="label" x="313" y="198" text-anchor="middle">measure 2</text><rect x="443" y="91" width="76" height="42" rx="8"/><text x="481" y="109" text-anchor="middle">Y</text><text class="label" x="481" y="152" text-anchor="middle">outcome</text></g><text class="me-note" x="310" y="226" text-anchor="middle">Dashed link: correlated measurement errors (invalid IV)</text></svg>`;
}

export function plotMeasurementError(summary) {
  const width = 680, height = 240, left = 175, right = 30;
  const values = [summary.ols.lower, summary.ols.upper, summary.iv.lower, summary.iv.upper, summary.truth];
  const lo = Math.min(0, ...values) - 0.3, hi = Math.max(4, ...values) + 0.3;
  const x = value => left + (value - lo) / (hi - lo) * (width - left - right);
  const specs = [
    { label: 'OLS on noisy measure', fit: summary.ols, target: summary.olsTarget, y: 75 },
    { label: 'IV using second measure', fit: summary.iv, target: summary.ivTarget, y: 155 },
  ];
  const axis = Array.from({ length: 6 }, (_, i) => lo + (hi - lo) * i / 5).map(value =>
    `<g><line class="me-grid" x1="${x(value)}" y1="35" x2="${x(value)}" y2="190"/><text x="${x(value)}" y="220" text-anchor="middle">${value.toFixed(1)}</text></g>`).join('');
  const marks = specs.map(spec => `<text x="${left - 12}" y="${spec.y + 4}" text-anchor="end">${spec.label}</text><line class="me-interval" x1="${x(spec.fit.lower)}" y1="${spec.y}" x2="${x(spec.fit.upper)}" y2="${spec.y}"/><line class="me-target" x1="${x(spec.target)}" y1="${spec.y - 18}" x2="${x(spec.target)}" y2="${spec.y + 18}"/><circle class="me-estimate" cx="${x(spec.fit.estimate)}" cy="${spec.y}" r="6"><title>Estimate ${spec.fit.estimate.toFixed(3)}; robust standard error ${spec.fit.se.toFixed(3)}; population target ${spec.target.toFixed(2)}</title></circle><text x="${width - right}" y="${spec.y + 4}" text-anchor="end">${spec.fit.estimate.toFixed(2)}</text>`).join('');
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="OLS and IV treatment estimates compared with their population targets"><title>How measurement error changes the treatment slope</title><desc>Dots are sample estimates with robust 95 percent intervals; vertical marks show population targets. The dashed outcome of IV depends on independent measurement errors.</desc>${axis}${marks}<line class="me-truth" x1="${x(summary.truth)}" y1="25" x2="${x(summary.truth)}" y2="195"/><text x="${(width + left - right) / 2}" y="238" text-anchor="middle">Treatment effect</text></svg>`;
}
