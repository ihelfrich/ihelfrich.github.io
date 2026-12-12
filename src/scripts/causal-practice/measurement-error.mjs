import { DEFAULT_MEASUREMENT_ERROR, generateMeasurementErrorData, csvForMeasurementError, summarizeMeasurementError, stataDoFile, measurementErrorDag, plotMeasurementError } from '../../lib/causal-practice/measurement-error.mjs';

const lab = document.querySelector('[data-measurement-error-lab]');
if (lab) {
  const get = selector => lab.querySelector(selector);
  const dag = document.querySelector('[data-me-dag]');
  const tau = get('[data-me-tau]');
  const variance = get('[data-me-sigma]');
  const rho = get('[data-me-rho]');
  let seed = DEFAULT_MEASUREMENT_ERROR.seed;
  let rows;
  const number = value => Number(value).toFixed(2);

  function download(text, name, type) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function update() {
    const parameters = { n: DEFAULT_MEASUREMENT_ERROR.n, tau: Number(tau.value), variance: Number(variance.value), rho: Number(rho.value), seed };
    rows = generateMeasurementErrorData(parameters);
    const summary = summarizeMeasurementError(rows, parameters);
    const csv = csvForMeasurementError(rows);
    const doFile = stataDoFile(parameters);
    get('[data-me-tau-value]').value = number(parameters.tau);
    get('[data-me-sigma-value]').value = number(parameters.variance);
    get('[data-me-rho-value]').value = number(parameters.rho);
    get('[data-me-ols]').textContent = `${number(summary.ols.estimate)} (robust SE ${number(summary.ols.se)})`;
    get('[data-me-iv]').textContent = `${number(summary.iv.estimate)} (robust SE ${number(summary.iv.se)})`;
    get('[data-me-true]').textContent = number(summary.truth);
    get('[data-me-first-stage]').textContent = `${number(summary.iv.firstStage)} (robust F ${number(summary.iv.firstStageF)})`;
    get('[data-me-ols-target]').textContent = `Population target τ/(1+σ²) = ${number(summary.olsTarget)}`;
    get('[data-me-iv-target]').textContent = `Population target ${number(summary.ivTarget)}${parameters.rho > 0 ? ' · invalid when errors share information' : ' · τ when errors are independent'}`;
    dag.innerHTML = measurementErrorDag(parameters.rho);
    get('[data-me-plot]').innerHTML = plotMeasurementError(summary);
    get('[data-me-feedback]').textContent = parameters.rho === 0
      ? `The independent second measurement identifies τ in the population. More measurement noise in both proxies weakens the first stage (population slope ${number(summary.firstStageTarget)}); finite-sample IV estimates become less precise.`
      : `The two measurement errors share correlation ${number(parameters.rho)}. The second measure is now related to the first regressor's error, so exclusion fails and the IV population target shifts to ${number(summary.ivTarget)}.`;
    get('[data-me-download]').onclick = () => download(csv, 'measurement-error-current.csv', 'text/csv');
    get('[data-me-download-do]').onclick = () => download(doFile, 'measurement-error-current.do', 'text/plain');
    get('[data-me-console]').onclick = () => {
      const transfer = { id: 'measurement-error', csvName: 'measurement-error-current.csv', csv, doName: 'measurement-error-current.do', doFile, parameters };
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify(transfer));
      location.href = '/learn/econometrics-kit/Console/?practice=measurement-error';
    };
  }

  for (const control of [tau, variance, rho]) control.addEventListener('input', update);
  get('[data-me-resample]').addEventListener('click', () => { seed = (seed + 104729) >>> 0; update(); });
  update();
}
