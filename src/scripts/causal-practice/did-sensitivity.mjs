import {
  analyzeDidSensitivity,
  csvForDidSensitivity,
  didSensitivityDoFile,
  generateDidSensitivityData,
  summarizeDidSensitivity,
} from '../../lib/causal-practice/did-sensitivity.mjs';

const root = document.querySelector('[data-did-sensitivity]');
if (root) {
  const q = (selector) => root.querySelector(selector);
  const format = (value, digits = 3) => Number(value).toFixed(digits);
  const labels = {
    treatmentEffect: 'structural treatment effect',
    trendViolation: 'systematic untreated trend departure',
    allowedDeviation: 'allowed absolute trend departure',
  };
  const parameters = { treatmentEffect: 0.35, trendViolation: 0.35, allowedDeviation: 0.35 };
  let seed = 20261211;
  let rows = [];
  let sample = null;
  let analysis = null;

  function plotMeans(summary, result) {
    const width = 720, height = 350, left = 65, right = 28, top = 24, bottom = 54;
    const observed = [summary.controlPre, summary.controlPost, summary.treatedPre, summary.treatedPost];
    const untreatedPost = summary.treatedPre + summary.controlChange + result.truth.sampleTrendViolation;
    const parallelPost = summary.treatedPre + summary.controlChange;
    const values = [...observed, untreatedPost, parallelPost];
    const min = Math.floor(Math.min(...values) - 1), max = Math.ceil(Math.max(...values) + 1);
    const y = (value) => height - bottom - ((value - min) / (max - min)) * (height - top - bottom);
    const x = [left + 80, width - right - 80];
    const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
    const grid = ticks.map((value) => `<g><line x1="${left}" y1="${y(value)}" x2="${width - right}" y2="${y(value)}" stroke="var(--line)"/><text x="${left - 10}" y="${y(value) + 4}" text-anchor="end">${value.toFixed(1)}</text></g>`).join('');
    const line = (a, b, color, dash = '') => `<line x1="${x[0]}" y1="${y(a)}" x2="${x[1]}" y2="${y(b)}" stroke="${color}" stroke-width="3" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
    const dot = (cx, cy, color) => `<circle cx="${cx}" cy="${y(cy)}" r="5" fill="${color}"/>`;
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Observed group means and known untreated counterfactual trends for the synthetic difference-in-differences panel"><title>Observed outcomes and untreated counterfactual paths</title>${grid}${line(summary.controlPre, summary.controlPost, 'var(--blue)')}${line(summary.treatedPre, summary.treatedPost, 'var(--orange)')}${line(summary.treatedPre, parallelPost, 'var(--ink-muted)', '3 5')}${line(summary.treatedPre, untreatedPost, 'var(--orange)', '8 5')}${dot(x[0], summary.controlPre, 'var(--blue)')}${dot(x[1], summary.controlPost, 'var(--blue)')}${dot(x[0], summary.treatedPre, 'var(--orange)')}${dot(x[1], summary.treatedPost, 'var(--orange)')}<text x="${x[0]}" y="${height - 24}" text-anchor="middle">Pre</text><text x="${x[1]}" y="${height - 24}" text-anchor="middle">Post</text><text transform="translate(17 ${height / 2}) rotate(-90)" text-anchor="middle">Outcome index points</text><text x="${left + 4}" y="${top + 3}" fill="var(--blue)">Comparison</text><text x="${left + 4}" y="${top + 21}" fill="var(--orange)">Treated observed</text><text x="${left + 210}" y="${top + 3}" fill="var(--ink-muted)">Treated if exact parallel trends</text><text x="${left + 210}" y="${top + 21}" fill="var(--orange)">Treated untreated counterfactual</text><text x="${x[1] - 8}" y="${y(untreatedPost) - 8}" text-anchor="end" fill="var(--orange)">Y₀</text></svg>`;
  }

  function plotIntervals(result) {
    const width = 720, height = 220, left = 74, right = 30;
    const values = [result.sensitivity.lower, result.sensitivity.upper, result.truth.treatmentEffect, 0];
    const span = Math.max(...values) - Math.min(...values) || 1;
    const min = Math.min(...values) - span * 0.1, max = Math.max(...values) + span * 0.1;
    const x = (value) => left + ((value - min) / (max - min)) * (width - left - right);
    const axisY = 175, conventionalY = 72, sensitivityY = 125;
    const tickValues = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
    const ticks = tickValues.map((value) => `<g><line x1="${x(value)}" y1="${axisY - 5}" x2="${x(value)}" y2="${axisY + 5}" stroke="var(--ink-muted)"/><text x="${x(value)}" y="${axisY + 23}" text-anchor="middle">${value.toFixed(2)}</text></g>`).join('');
    const bar = (interval, y, color, label) => `<line x1="${x(interval.lower)}" y1="${y}" x2="${x(interval.upper)}" y2="${y}" stroke="${color}" stroke-width="8" stroke-linecap="round"/><line x1="${x(interval.lower)}" y1="${y - 9}" x2="${x(interval.lower)}" y2="${y + 9}" stroke="${color}" stroke-width="2"/><line x1="${x(interval.upper)}" y1="${y - 9}" x2="${x(interval.upper)}" y2="${y + 9}" stroke="${color}" stroke-width="2"/><text x="${left - 8}" y="${y + 4}" text-anchor="end">${label}</text>`;
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Conventional clustered confidence interval compared with the interval expanded by the allowed trend departure"><title>How the sensitivity bound changes the confidence interval</title><line x1="${left}" y1="${axisY}" x2="${width - right}" y2="${axisY}" stroke="var(--ink-muted)"/>${ticks}<line x1="${x(0)}" y1="42" x2="${x(0)}" y2="${axisY}" stroke="var(--ink)" stroke-dasharray="4 4"/><text x="${x(0) + 5}" y="36">zero effect</text><line x1="${x(result.truth.treatmentEffect)}" y1="42" x2="${x(result.truth.treatmentEffect)}" y2="${axisY}" stroke="var(--teal)" stroke-width="2"/><text x="${x(result.truth.treatmentEffect) + 5}" y="53" fill="var(--teal)">known effect</text>${bar(result.conventional, conventionalY, 'var(--blue)', 'Usual 95% CI')}${bar(result.sensitivity, sensitivityY, 'var(--orange)', 'Sensitivity CI')}</svg>`;
  }

  function download(name, content, type) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function render() {
    rows = generateDidSensitivityData({ ...parameters, seed });
    sample = summarizeDidSensitivity(rows);
    analysis = analyzeDidSensitivity(rows, parameters.allowedDeviation, {
      treatmentEffect: parameters.treatmentEffect,
      trendViolation: parameters.trendViolation,
      sampleTrendViolation: sample.sampleTrendViolation,
    });
    q('[data-ds-means]').innerHTML = plotMeans(sample, analysis);
    q('[data-ds-intervals]').innerHTML = plotIntervals(analysis);
    q('[data-ds-estimate]').textContent = format(analysis.estimate);
    q('[data-ds-se]').textContent = format(analysis.se);
    q('[data-ds-p]').textContent = analysis.pValue < 0.001 ? '<0.001' : format(analysis.pValue, 3);
    q('[data-ds-conventional]').textContent = `[${format(analysis.conventional.lower)}, ${format(analysis.conventional.upper)}]`;
    q('[data-ds-sensitive]').textContent = `[${format(analysis.sensitivity.lower)}, ${format(analysis.sensitivity.upper)}]`;
    q('[data-ds-true-effect]').textContent = format(analysis.truth.treatmentEffect);
    q('[data-ds-realized-bias]').textContent = format(analysis.truth.sampleTrendViolation);
    q('[data-ds-tipping]').textContent = format(analysis.tippingPoint);
    q('[data-ds-calibration]').textContent = analysis.violationWithinBound
      ? `The selected bound includes the realized untreated trend gap (${format(analysis.truth.sampleTrendViolation)}).`
      : `The selected bound is smaller than the realized untreated trend gap (${format(analysis.truth.sampleTrendViolation)}), so it misses the known bias in this draw.`;
    const zeroIncluded = analysis.sensitivity.lower <= 0 && analysis.sensitivity.upper >= 0;
    q('[data-ds-feedback]').textContent = `The observed DID is ${format(analysis.estimate)}. In this synthetic draw it equals the known effect ${format(analysis.truth.treatmentEffect)} plus a realized untreated trend gap of ${format(analysis.truth.sampleTrendViolation)}. ${zeroIncluded ? 'Zero is inside the sensitivity interval, so this conclusion is not robust to the selected bound.' : `Zero remains outside the sensitivity interval; it first enters at a bound of about ${format(analysis.tippingPoint)} outcome points.`} A bound is an assumption to defend with subject-matter knowledge, not a value identified by the regression.`;
    q('[data-ds-plot-caption]').textContent = `The gray-blue dashed path imposes exact parallel trends. The gold dashed path is the known untreated counterfactual for treated units in this simulation. The observed treated outcome also includes the treatment effect (${format(parameters.treatmentEffect)}).`;
  }

  root.querySelectorAll('[data-ds-control]').forEach((input) => input.addEventListener('input', () => {
    parameters[input.dataset.dsControl] = Number(input.value);
    const value = root.querySelector(`[data-ds-value="${input.dataset.dsControl}"]`);
    if (value) value.textContent = format(input.value, 2);
    render();
  }));
  q('[data-ds-resample]').addEventListener('click', () => { seed++; render(); });
  q('[data-ds-csv]').addEventListener('click', () => download('did-sensitivity-current.csv', csvForDidSensitivity(rows), 'text/csv'));
  q('[data-ds-do]').addEventListener('click', () => download('did-sensitivity-current.do', didSensitivityDoFile('did-sensitivity-current.csv'), 'text/plain'));
  q('[data-ds-console]').addEventListener('click', () => {
    sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
      id: 'did-sensitivity',
      csvName: 'did-sensitivity-current.csv',
      csv: csvForDidSensitivity(rows),
      doName: 'did-sensitivity-current.do',
      doFile: didSensitivityDoFile('did-sensitivity-current.csv'),
    }));
    location.href = '/learn/econometrics-kit/Console/?practice=did-sensitivity';
  });
  render();
}
