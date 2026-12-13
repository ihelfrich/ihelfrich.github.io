import { NSW_DEFAULT_CALIPER, csvForNswMatching, nswMatchingDoFile, parseNswMatchingCsv, plotNswOverlap, summarizeNswMatching } from '../../lib/causal-practice/nsw-matching.mjs';

const root = document.querySelector('[data-nsw-lab]');
if (root) {
  const q = selector => root.querySelector(selector);
  const set = (selector, value) => { const node = q(selector); if (node) node.textContent = value; };
  const sampleControl = q('[data-nsw-sample]');
  const caliperControl = q('[data-nsw-caliper]');
  const saved = new URLSearchParams(location.search);
  if (saved.get('sample') === 'NSW_CPS3' || saved.get('sample') === 'NSW_RCT')
    sampleControl.value = saved.get('sample');
  const savedCaliper = Number(saved.get('caliper'));
  if (saved.has('caliper') && Number.isFinite(savedCaliper) && savedCaliper >= 0 && savedCaliper <= .5)
    caliperControl.value = savedCaliper.toFixed(2);
  const caliperValue = q('[data-nsw-caliper-value]');
  const status = q('[data-nsw-status]');
  const csvFilename = sample => sample === 'NSW_RCT' ? 'nsw-matching-rct.csv' : 'nsw-matching-cps3.csv';
  const money = value => `${value < 0 ? '−' : ''}$${Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  const labels = { age: 'Age', educ: 'Education', black: 'Black', hisp: 'Hispanic', married: 'Married', nodegree: 'No high-school degree', re74: '1974 earnings', re75: '1975 earnings' };
  let rows = [];
  let current = null;

  function renderBalance(items) {
    const host = q('[data-nsw-balance]');
    const body = items.map(item => {
      const before = Math.min(1, item.smd / 2.2) * 100;
      const after = Math.min(1, item.afterSmd / 2.2) * 100;
      return `<tr><th scope="row">${labels[item.key]}</th><td>${item.smd.toFixed(2)}</td><td><span class="nsw-smd-bar"><i style="width:${before.toFixed(1)}%"></i></span></td><td>${item.afterSmd.toFixed(2)}</td><td><span class="nsw-smd-bar after"><i style="width:${after.toFixed(1)}%"></i></span></td></tr>`;
    }).join('');
    host.innerHTML = `<div class="nsw-balance-scroll"><table><thead><tr><th scope="col">Pretreatment variable</th><th scope="col">Before</th><th scope="col">Before · |SMD|</th><th scope="col">After</th><th scope="col">After · |SMD|</th></tr></thead><tbody>${body}</tbody></table></div><p class="nsw-smd-note">Absolute standardized mean differences. The rule of thumb |SMD| &lt; 0.10 is a diagnostic convention, not a proof of exchangeability. Bars are scaled to 2.2 SD units.</p>`;
  }

  function update() {
    if (!rows.length) return;
    try {
      const sample = sampleControl.value;
      const caliper = Number(caliperControl.value);
      current = summarizeNswMatching(rows, sample, caliper);
      caliperValue.value = caliper.toFixed(2);
      set('[data-nsw-rct]', money(current.rctBenchmark));
      set('[data-nsw-raw]', money(current.rawDifference));
      set('[data-nsw-ols]', money(current.adjustedDifference));
      set('[data-nsw-match]', Number.isFinite(current.matchedAtt) ? money(current.matchedAtt) : 'No matched units');
      set('[data-nsw-did]', Number.isFinite(current.matchedDid) ? money(current.matchedDid) : 'No matched units');
      set('[data-nsw-count]', `${current.matchedTreatedN} / ${current.treatedN} treated · ${current.uniqueControlsN} distinct controls · ${current.reusedControlN} reuses`);
      q('[data-nsw-overlap]').innerHTML = plotNswOverlap(current);
      renderBalance(current.balance);
      const matchedLabel = sample === 'NSW_RCT' ? 'randomized controls' : 'external CPS-3 controls';
      const calibration = caliper === 0 ? 'with no caliper' : `with a ${caliper.toFixed(2)} SD logit-score caliper`;
      const sampleLabel = sample === 'NSW_RCT' ? 'the randomized NSW sample' : 'the observational CPS-3 comparison';
      const maxBefore = Math.max(...current.balance.map(item => item.smd));
      const maxAfter = Math.max(...current.balance.map(item => item.afterSmd));
      set('[data-nsw-feedback]', `${sampleLabel}: the unadjusted re78 gap is ${money(current.rawDifference)}. The matched estimate is ${money(current.matchedAtt)} using ${current.matchedTreatedN} treated participants and ${current.uniqueControlsN} unique ${matchedLabel}, ${calibration}. The largest measured |SMD| moves from ${maxBefore.toFixed(2)} to ${maxAfter.toFixed(2)}. Balance and the estimate move together here, but neither diagnoses unobserved confounding.`);
      status.textContent = `Loaded ${current.sampleN} observations: ${current.treatedN} treated and ${current.controlN} controls. ${current.commonSupportExcludedN} treated observations fall outside common support; ${current.caliperExcludedN} more do not meet the selected caliper.`;
      const consoleButton = q('[data-nsw-console]');
      consoleButton.textContent = 'Load this sample in Econometrics Kit command workspace ↗';
      consoleButton.disabled = false;
    } catch (error) {
      status.textContent = `Could not compute this design: ${error.message}`;
    }
  }

  async function loadData() {
    status.textContent = 'Loading and checking the two source samples…';
    try {
      const response = await fetch('/data/causal-practice/nsw-matching-v1.csv', { cache: 'force-cache' });
      if (!response.ok) throw new Error(`The data request returned ${response.status}.`);
      rows = parseNswMatchingCsv(await response.text());
      update();
    } catch (error) {
      status.textContent = `The live practice data could not be loaded: ${error.message}. Download the CSV and worksheet to continue.`;
    }
  }

  const download = (filename, contents, type) => {
    const url = URL.createObjectURL(new Blob([contents], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  sampleControl.addEventListener('change', update);
  caliperControl.addEventListener('input', update);
  q('[data-nsw-download-csv]').addEventListener('click', () => {
    if (current) download(csvFilename(current.sample), csvForNswMatching(rows, current.sample), 'text/csv;charset=utf-8');
  });
  q('[data-nsw-download-do]').addEventListener('click', () => {
    if (current) download(`nsw-matching-${current.sample.toLowerCase()}.do`, nswMatchingDoFile(current.sample), 'text/plain;charset=utf-8');
  });
  q('[data-nsw-console]').addEventListener('click', () => {
    if (!current) return;
    const transfer = {
      id: 'nsw-matching',
      csvName: csvFilename(current.sample),
      csv: csvForNswMatching(rows, current.sample),
      doName: `nsw-matching-${current.sample.toLowerCase()}.do`,
      doFile: nswMatchingDoFile(current.sample),
      parameters: { sample: current.sample, caliperSd: current.caliperSD },
      returnPath: `/econometrics/practice/nsw-matching/?${new URLSearchParams({ sample: current.sample, caliper: caliperControl.value })}`,
    };
    try {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify(transfer));
      location.href = `/learn/econometrics-kit/Console/?practice=nsw-matching&sample=${current.sample}`;
    } catch {
      status.textContent = 'The browser could not hold this sample for the Console handoff. Download the CSV and do-file instead.';
    }
  });

  caliperValue.value = NSW_DEFAULT_CALIPER.toFixed(2);
  loadData();
}
