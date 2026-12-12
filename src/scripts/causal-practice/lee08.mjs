import { LEE08_CSV, LEE08_DEFAULTS, lee08DoFile, parseLee08Csv, plotLee08, summarizeLee08 } from '../../lib/causal-practice/lee08.mjs';

const root = document.querySelector('[data-lee08-lab]');
if (root) {
  const query = selector => root.querySelector(selector);
  const set = (selector, value) => {
    const element = query(selector);
    if (element) element.textContent = value;
  };
  const bandwidthControl = query('[data-lee08-bandwidth]');
  const degreeControl = query('[data-lee08-degree]');
  const bandwidthOutput = query('[data-lee08-bandwidth-value]');
  const degreeOutput = query('[data-lee08-degree-value]');
  const dataStatus = query('[data-lee08-status]');
  let rows = [];

  function downloadDoFile(bandwidth, degree) {
    const blob = new Blob([lee08DoFile({ bandwidth, degree })], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'lee08-close-election-practice.do';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function render() {
    if (!rows.length) return;
    const bandwidth = Number(bandwidthControl.value);
    const degree = Number(degreeControl.value);
    const result = summarizeLee08(rows, { bandwidth, degree });
    bandwidthOutput.value = bandwidth + ' pp';
    bandwidthOutput.textContent = bandwidth + ' pp';
    degreeOutput.value = 'degree ' + degree;
    degreeOutput.textContent = 'degree ' + degree;
    query('[data-lee08-plot]').innerHTML = plotLee08(rows, result, bandwidth);
    set('[data-lee08-local]', result.local.estimate.toFixed(2) + ' pp');
    set('[data-lee08-local-se]', result.local.se.toFixed(2) + ' pp');
    set('[data-lee08-local-n]', result.local.n.toLocaleString() + ' elections');
    set('[data-lee08-global]', result.global.estimate.toFixed(2) + ' pp');
    set('[data-lee08-global-se]', result.global.se.toFixed(2) + ' pp');
    set('[data-lee08-global-n]', result.global.n.toLocaleString() + ' elections');
    set('[data-lee08-feedback]', 'The local estimate uses ' + result.local.n.toLocaleString() + ' elections within ±' + bandwidth + ' percentage points. The full-sample degree-' + degree + ' polynomial is a sensitivity comparison, not the preferred RDD estimator. Both HC1 standard errors treat rows as independent; the file has no identifiers for clustering.');
    query('[data-lee08-console]').onclick = () => {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
        id: 'lee08-rdd',
        csvName: 'lee08-close-election-v1.csv',
        csvUrl: LEE08_CSV,
        doName: 'lee08-close-election-practice.do',
        doFile: lee08DoFile({ bandwidth, degree }),
        parameters: { bandwidth, degree }
      }));
      location.href = '/learn/econometrics-kit/Console/?practice=lee08-rdd';
    };
    query('[data-lee08-download-do]').onclick = () => downloadDoFile(bandwidth, degree);
  }

  dataStatus.textContent = 'Loading the published 6,558-election sample…';
  fetch(LEE08_CSV)
    .then(response => {
      if (!response.ok) throw new Error('The data file could not be loaded (' + response.status + ').');
      return response.text();
    })
    .then(text => {
      rows = parseLee08Csv(text);
      if (rows.length !== 6558) throw new Error('The hosted data row count did not match its manifest.');
      dataStatus.textContent = 'Loaded ' + rows.length.toLocaleString() + ' elections from the hosted data file.';
      bandwidthControl.addEventListener('input', render);
      degreeControl.addEventListener('change', render);
      render();
    })
    .catch(error => {
      dataStatus.textContent = 'Could not load the data: ' + error.message + ' Use the CSV download below and try again.';
    });
}
