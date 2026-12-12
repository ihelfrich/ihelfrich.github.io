import { DEFAULT_OVB, csvForOvb, generateOvbData, plotOvb, stataDoFile, summarizeOvb } from '../../lib/causal-practice/ovb.mjs';

const lab = document.querySelector('[data-ovb-lab]');
if (lab) {
  const get = selector => lab.querySelector(selector);
  const controls = Object.fromEntries(['tau', 'gamma', 'rho'].map(key => [key, get(`[data-ovb-control="${key}"]`)]));
  const values = Object.fromEntries(['tau', 'gamma', 'rho'].map(key => [key, get(`[data-ovb-value="${key}"]`)]));
  let seed = DEFAULT_OVB.seed;
  let current = { ...DEFAULT_OVB };
  let rows = generateOvbData(current);
  let summary = summarizeOvb(rows, current);
  const fmt = number => Number(number).toFixed(2);
  const fmtEstimate = value => `${fmt(value.estimate)} (SE ${fmt(value.se)})`;
  const update = () => {
    current = { tau: Number(controls.tau.value), gamma: Number(controls.gamma.value), rho: Number(controls.rho.value), seed };
    for (const key of Object.keys(controls)) values[key].value = key === 'rho' ? Number(current[key]).toFixed(2) : Number(current[key]).toFixed(1);
    rows = generateOvbData(current);
    summary = summarizeOvb(rows, current);
    get('[data-ovb-naive]').textContent = fmtEstimate(summary.naive);
    get('[data-ovb-naive-ci]').textContent = `95% CI [${fmt(summary.naive.lower)}, ${fmt(summary.naive.upper)}]`;
    get('[data-ovb-adjusted]').textContent = fmtEstimate(summary.adjusted);
    get('[data-ovb-adjusted-ci]').textContent = `95% CI [${fmt(summary.adjusted.lower)}, ${fmt(summary.adjusted.upper)}]`;
    get('[data-ovb-truth]').textContent = fmt(current.tau);
    get('[data-ovb-population]').textContent = fmt(summary.naivePopulation);
    get('[data-ovb-bias]').textContent = `Population bias = γρ = ${fmt(current.gamma * current.rho)}`;
    get('[data-ovb-plot]').innerHTML = plotOvb(rows, summary, current);
    get('[data-ovb-code]').textContent = stataDoFile(current);
    const bias = current.gamma * current.rho;
    get('[data-ovb-feedback]').textContent = Math.abs(bias) < 0.005
      ? 'The population omitted-variable bias is zero because at least one of its two ingredients is zero. The sample slope can still differ from the true effect by sampling error.'
      : `The population omitted-variable bias is ${fmt(bias)}. Its sign is the sign of γρ; the sample estimate also moves with sampling error. The control regression targets τ under this generator.`;
  };
  for (const control of Object.values(controls)) control.addEventListener('input', update);
  get('[data-ovb-resample]').addEventListener('click', () => { seed = (seed + 7919) >>> 0; update(); });
  get('[data-ovb-download]').addEventListener('click', () => {
    const blob = new Blob([csvForOvb(rows)], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `ovb-practice-n${rows.length}-seed${seed}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  });
  get('[data-ovb-download-do]').addEventListener('click', () => {
    const blob = new Blob([stataDoFile(current)], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `ovb-practice-seed${seed}.do`;
    link.click();
    URL.revokeObjectURL(link.href);
  });
  get('[data-ovb-console]').addEventListener('click', () => {
    const files = { id: 'ovb', csvName: 'ovb-practice.csv', csv: csvForOvb(rows), doName: 'ovb-practice.do', doFile: stataDoFile(current), parameters: { tau: current.tau, gamma: current.gamma, rho: current.rho, seed } };
    try {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify(files));
      location.href = `/learn/econometrics-kit/Console/?practice=ovb`;
    } catch {
      get('[data-ovb-console-status]').textContent = 'The browser could not keep this sample for the Console handoff. Download the CSV and use the commands shown below.';
    }
  });
  update();
}
