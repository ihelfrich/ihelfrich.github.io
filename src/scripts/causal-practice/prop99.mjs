import {
  PROP99_CSV,
  PROP99_DEFAULTS,
  PROP99_MANIFEST,
  PROP99_PUBLISHED_WEIGHTS,
  PROP99_DATASET,
  parseProp99Csv,
  plotProp99,
  prop99DoFile,
  summarizeProp99,
} from '../../lib/causal-practice/prop99.mjs';

const root = document.querySelector('[data-prop99-lab]');
if (root) {
  const q = selector => root.querySelector(selector);
  const set = (selector, value) => { const node = q(selector); if (node) node.textContent = value; };
  const dataStatus = q('[data-prop99-status]');
  const weights = { ...PROP99_DEFAULTS };
  let rows = [];

  function download(filename, contents, type = 'text/plain;charset=utf-8') {
    const url = URL.createObjectURL(new Blob([contents], { type }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function render() {
    if (!rows.length) return;
    const summary = summarizeProp99(rows, weights);
    q('[data-prop99-plot]').innerHTML = plotProp99(summary);
    set('[data-prop99-pre-rmse]', summary.preRmse.toFixed(2) + ' packs');
    set('[data-prop99-post-gap]', summary.averagePostGap.toFixed(2) + ' packs');
    set('[data-prop99-gap-2000]', summary.gap2000.toFixed(2) + ' packs');
    set('[data-prop99-mspe-ratio]', summary.postPreMspeRatio.toFixed(1) + '×');
    set('[data-prop99-weight-sum]', Object.values(summary.weights).reduce((a, b) => a + b, 0).toFixed(3));
    root.querySelectorAll('[data-prop99-weight]').forEach(input => {
      const state = input.dataset.prop99Weight;
      set(`[data-prop99-normalized="${state}"]`, summary.weights[state].toFixed(3));
    });
    set('[data-prop99-feedback]', `The displayed weights are normalized to sum to ${Object.values(summary.weights).reduce((a, b) => a + b, 0).toFixed(3)}. The pre-1989 RMSE is ${summary.preRmse.toFixed(2)} packs per capita; the mean 1989–2000 California-minus-synthetic gap is ${summary.averagePostGap.toFixed(2)} packs.`);
    q('[data-prop99-console]').onclick = () => {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
        id: PROP99_DATASET,
        csvUrl: PROP99_CSV,
        csvName: 'smoking-prop99-v1.csv',
        doName: 'smoking-prop99-practice.do',
        doFile: prop99DoFile(weights),
        parameters: { weights: summary.weights },
      }));
      location.href = `/learn/econometrics-kit/Console/?practice=${PROP99_DATASET}`;
    };
    q('[data-prop99-download-do]').onclick = () => download('smoking-prop99-practice.do', prop99DoFile(weights));
  }

  root.querySelectorAll('[data-prop99-weight]').forEach(input => input.addEventListener('input', event => {
    weights[event.currentTarget.dataset.prop99Weight] = Number(event.currentTarget.value);
    if (Object.values(weights).every(value => value === 0)) {
      weights[event.currentTarget.dataset.prop99Weight] = 0.001;
      event.currentTarget.value = '0.001';
    }
    set(`[data-prop99-raw="${event.currentTarget.dataset.prop99Weight}"]`, Number(event.currentTarget.value).toFixed(3));
    render();
  }));
  q('[data-prop99-reset]').addEventListener('click', () => {
    Object.assign(weights, PROP99_PUBLISHED_WEIGHTS);
    root.querySelectorAll('[data-prop99-weight]').forEach(input => {
      input.value = String(PROP99_PUBLISHED_WEIGHTS[input.dataset.prop99Weight]);
      set(`[data-prop99-raw="${input.dataset.prop99Weight}"]`, Number(input.value).toFixed(3));
    });
    render();
  });
  q('[data-prop99-manifest]').href = PROP99_MANIFEST;

  dataStatus.textContent = 'Loading the checksummed 39-state panel…';
  fetch(PROP99_CSV)
    .then(response => { if (!response.ok) throw new Error(`The hosted CSV returned ${response.status}.`); return response.text(); })
    .then(text => {
      rows = parseProp99Csv(text);
      const summary = summarizeProp99(rows);
      if (Math.abs(summary.preRmse - 1.757612) > 1e-5 || Math.abs(summary.averagePostGap + 18.970350) > 1e-5 || Math.abs(summary.gap2000 + 25.725701) > 1e-5) throw new Error('The source data or published-weight baseline did not match the recorded reference values.');
      dataStatus.textContent = `Loaded ${rows.length.toLocaleString()} state-year observations for 39 states, 1970–2000. Outcome rows are complete; source missing covariates are preserved.`;
      render();
    })
    .catch(error => { dataStatus.textContent = `Could not load the practice data: ${error.message} Use the CSV download and manifest links below.`; });
}
