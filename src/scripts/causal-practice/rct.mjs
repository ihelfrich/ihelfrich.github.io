import { DEFAULT_RCT, csvForRct, generateRctData, plotRct, stataDoFile, summarizeRct } from '../../lib/causal-practice/rct.mjs';

const lab = document.querySelector('[data-rct-lab]');
if (lab) {
  const get = selector => lab.querySelector(selector);
  const controls = Object.fromEntries(['tau', 'selection'].map(key => [key, get(`[data-rct-control="${key}"]`)]));
  const values = Object.fromEntries(['tau', 'selection'].map(key => [key, get(`[data-rct-value="${key}"]`)]));
  let seed = DEFAULT_RCT.seed;
  let current = { ...DEFAULT_RCT };
  let rows = generateRctData(current);
  let summary = summarizeRct(rows, current);
  const fmt = number => Number(number).toFixed(2);
  const estimate = result => `${fmt(result.estimate)} (SE ${fmt(result.se)})`;
  const update = () => {
    current = { tau: Number(controls.tau.value), selection: Number(controls.selection.value), seed };
    values.tau.value = Number(current.tau).toFixed(1);
    values.selection.value = Number(current.selection).toFixed(2);
    rows = generateRctData(current);
    summary = summarizeRct(rows, current);
    get('[data-rct-itt]').textContent = estimate(summary.itt);
    get('[data-rct-itt-ci]').textContent = `95% CI [${fmt(summary.itt.lower)}, ${fmt(summary.itt.upper)}]`;
    get('[data-rct-first-stage]').textContent = estimate(summary.firstStage);
    get('[data-rct-first-stage-ci]').textContent = `95% CI [${fmt(summary.firstStage.lower)}, ${fmt(summary.firstStage.upper)}]`;
    get('[data-rct-wald]').textContent = fmt(summary.wald);
    get('[data-rct-as-treated]').textContent = estimate(summary.asTreated);
    get('[data-rct-as-treated-ci]').textContent = `95% CI [${fmt(summary.asTreated.lower)}, ${fmt(summary.asTreated.upper)}]`;
    get('[data-rct-pop-itt]').textContent = fmt(summary.populationIttTruth);
    get('[data-rct-finite-itt]').textContent = fmt(summary.finiteIttTruth);
    get('[data-rct-complier-share]').textContent = `latent finite-sample take-up share = ${fmt(summary.complierShare)}`;
    get('[data-rct-plot]').innerHTML = plotRct(rows, summary);
    get('[data-rct-code]').textContent = stataDoFile(current);
    get('[data-rct-feedback]').textContent = Math.abs(current.selection) < 0.025
      ? 'With no ability-based selection into compliance, the as-treated slope and Wald ratio should both be near the treatment effect. The assignment contrast remains the ITT.'
      : `Ability now shifts compliance while also predicting outcome. The randomized-offer slope still targets ITT; the received-versus-not contrast includes a selected ability difference. The Wald ratio rescales ITT by the first stage under the exclusion, independence, and monotonicity assumptions.`;
  };
  for (const control of Object.values(controls)) control.addEventListener('input', update);
  get('[data-rct-resample]').addEventListener('click', () => { seed = (seed + 7919) >>> 0; update(); });
  const download = (content, name, type) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  get('[data-rct-download]').addEventListener('click', () => download(csvForRct(rows), `rct-practice-n${rows.length}-seed${seed}.csv`, 'text/csv;charset=utf-8'));
  get('[data-rct-download-do]').addEventListener('click', () => download(stataDoFile(current), `rct-practice-seed${seed}.do`, 'text/plain;charset=utf-8'));
  get('[data-rct-console]').addEventListener('click', () => {
    const transfer = { id: 'rct', csvName: 'rct-practice.csv', csv: csvForRct(rows), doName: 'rct-practice.do', doFile: stataDoFile(current), parameters: { tau: current.tau, selection: current.selection, seed } };
    try {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify(transfer));
      location.href = '/learn/econometrics-kit/Console/?practice=rct';
    } catch {
      get('[data-rct-console-status]').textContent = 'The browser could not keep this trial for the Console handoff. Download the CSV and do-file instead.';
    }
  });
  update();
}
