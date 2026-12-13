const query = new URLSearchParams(location.search);
const id = query.get('practice');
const returnPaths = {
  ovb: '/econometrics/practice/ovb/',
  rct: '/econometrics/practice/rct/',
  did: '/econometrics/practice/did/',
  rdd: '/econometrics/practice/rdd/',
  dpep: '/econometrics/practice/dpep-india/',
  reverse: '/econometrics/practice/reverse/',
  'bad-controls': '/econometrics/practice/bad-controls/',
  'measurement-error': '/econometrics/practice/measurement-error/',
  attrition: '/econometrics/practice/attrition/',
  'staggered-did': '/econometrics/practice/staggered-did/',
  'dlr-minwage': '/econometrics/practice/dlr-minwage/',
  'bdm-inference': '/econometrics/practice/bdm-inference/',
  'ak91-qob': '/econometrics/practice/ak91-qob/',
  'lee08-rdd': '/econometrics/practice/lee08-close-elections/',
  'prop99-synthetic': '/econometrics/practice/prop99-synthetic-control/',
  'card-proximity-iv': '/econometrics/practice/card-proximity-iv/',
  'small-cluster-rct': '/econometrics/practice/small-cluster-rct/',
  'did-sensitivity': '/econometrics/practice/did-sensitivity/',
  'did-rm-sensitivity': '/econometrics/practice/did-rm-sensitivity/',
  'acs-wage-selection': '/econometrics/practice/acs-wage-selection/',
  'acdc-corn-heat': '/econometrics/practice/corn-heat/',
  'network-interference': '/econometrics/practice/network-interference/',
  'nsw-matching': '/econometrics/practice/nsw-matching/',
  'medicaid-did': '/econometrics/practice/medicaid-did/',
  'hope-small-clusters': '/econometrics/practice/hope-small-clusters/',
  'medicaid-heterogeneity': '/econometrics/practice/medicaid-heterogeneity/',
};
let transfer;
try { transfer = JSON.parse(sessionStorage.getItem('causal-practice.console.transfer')); } catch {}
const nav = document.querySelector('.sv-site-nav');
const hasCsv = typeof transfer?.csv === 'string' ||
  (typeof transfer?.csvUrl === 'string' &&
    /^\/data\/causal-practice\/[a-z0-9-]+\.csv$/.test(transfer.csvUrl));
const usableName = (name, suffix) =>
  typeof name === 'string' && name.length > suffix.length && name.length <= 120 &&
  name.toLowerCase().endsWith(suffix) && !/[\/\\\x00-\x1f]/.test(name);
if (returnPaths[id] && nav && transfer?.id === id && hasCsv && typeof transfer.doFile === 'string') {
  const bar = document.createElement('nav');
  bar.className = 'sv-transfer';
  bar.setAttribute('aria-label', 'Analysis from practice');
  bar.dataset.state = 'pending';
  const back = document.createElement('a');
  back.href = returnPaths[id];
  if (typeof transfer.returnPath === 'string' && transfer.returnPath.length < 300) {
    try {
      const target = new URL(transfer.returnPath, location.origin);
      if (target.origin === location.origin && target.pathname === returnPaths[id])
        back.href = target.pathname + target.search + target.hash;
    } catch {
      // The fixed route remains available when the saved return path is invalid.
    }
  }
  back.textContent = ({ ovb: 'Return to omitted-variable bias', rct: 'Return to the randomized trial', did: 'Return to difference-in-differences', rdd: 'Return to regression discontinuity', dpep: 'Return to the India education reform replication', reverse: 'Return to reverse causality practice', 'bad-controls': 'Return to controls and collider practice', 'measurement-error': 'Return to measurement-error practice', attrition: 'Return to attrition and Lee bounds', 'staggered-did': 'Return to staggered difference-in-differences', 'dlr-minwage': 'Return to the minimum-wage replication', 'bdm-inference': 'Return to DiD inference practice', 'ak91-qob': 'Return to quarter-of-birth IV practice', 'lee08-rdd': 'Return to Lee close-election RDD practice', 'prop99-synthetic': 'Return to the California synthetic-control practice set', 'card-proximity-iv': 'Return to Card college-proximity IV practice', 'small-cluster-rct': 'Return to few-cluster inference practice', 'did-sensitivity': 'Return to DiD trend sensitivity practice', 'did-rm-sensitivity': 'Return to relative-magnitude event-study practice', 'acs-wage-selection': 'Return to ACS wage-selection practice', 'acdc-corn-heat': 'Return to corn heat panel practice', 'network-interference': 'Return to network spillover practice', 'nsw-matching': 'Return to NSW matching practice', 'medicaid-did': 'Return to Medicaid expansion DiD practice', 'hope-small-clusters': 'Return to Georgia HOPE few-treated-state practice', 'medicaid-heterogeneity': 'Return to Medicaid subgroup practice' })[id];
  const copy = document.createElement('div');
  copy.className = 'sv-transfer-copy';
  const kicker = document.createElement('span');
  kicker.className = 'sv-transfer-kicker';
  kicker.textContent = 'Practice → Console';
  const title = document.createElement('strong');
  title.className = 'sv-transfer-title';
  const exercise = back.textContent.replace(/^Return to /, '');
  title.textContent = exercise[0].toUpperCase() + exercise.slice(1);
  const year = transfer.parameters?.year;
  if (Number.isInteger(year) && year >= 1900 && year <= 2100)
    title.textContent += ` · ${year}`;
  const explanation = document.createElement('p');
  explanation.textContent = 'The editor below may still show another script. Add these files, then review and run the matching do-file.';
  copy.append(kicker, title, explanation);
  const actions = document.createElement('div');
  actions.className = 'sv-transfer-actions';
  const load = document.createElement('button');
  load.type = 'button';
  load.textContent = 'Load this sample and do-file';
  const review = document.createElement('a');
  review.className = 'sv-transfer-review';
  review.href = '#console-editor';
  review.textContent = 'Review script ↓';
  review.hidden = true;
  const feedback = document.createElement('p');
  feedback.className = 'sv-transfer-feedback';
  feedback.setAttribute('role', 'status');
  feedback.hidden = typeof transfer.csv === 'string';
  if (!feedback.hidden)
    feedback.textContent = 'The sample will be fetched from this site when you load it; a connection may be needed.';
  load.addEventListener('click', async () => {
    load.disabled = true;
    load.textContent = 'Loading the sample…';
    feedback.hidden = true;
    try {
      if (!usableName(transfer.csvName, '.csv') || !usableName(transfer.doName, '.do'))
        throw new Error('This exercise did not provide usable data and do-file names. Return to the exercise and try the handoff again.');
      let csv = transfer.csv;
      if (typeof csv !== 'string') {
        let response;
        try {
          response = await fetch(transfer.csvUrl, { credentials: 'same-origin' });
        } catch {
          throw new Error('The hosted sample could not load. Check your connection and retry, or download the data from the exercise.');
        }
        if (!response.ok) throw new Error('The hosted sample returned ' + response.status + '. Retry, or download the data from the exercise.');
        csv = await response.text();
      }
      const files = new DataTransfer();
      files.items.add(new File([csv], transfer.csvName, { type: 'text/csv' }));
      files.items.add(new File([transfer.doFile], transfer.doName, { type: 'text/plain' }));
      if (typeof window.econometricsKitImportFiles === 'function') {
        const result = await window.econometricsKitImportFiles([...files.files]);
        const received = new Set(result.accepted.map(file => file.sourceName));
        if (!received.has(transfer.csvName) || !received.has(transfer.doName))
          throw new Error(result.notes.join(' ') || 'The Console did not accept both files.');
        load.textContent = 'Files added to Console';
        bar.dataset.state = 'ready';
        review.hidden = false;
        const cautions = result.notes.filter(note =>
          note.includes('could not be kept in this browser') ||
          note.includes('data in memory are unchanged') ||
          note.includes('stopped at an error'));
        feedback.textContent = [...cautions, 'The matching do-file is open. Review it before you run the analysis.'].join(' ');
        feedback.hidden = false;
        sessionStorage.removeItem('causal-practice.console.transfer');
        window.scrollTo(0, 0);
      } else {
        document.dispatchEvent(new DragEvent('drop', { dataTransfer: files, bubbles: true, cancelable: true }));
        load.textContent = 'Files offered to Console; check the file list';
        feedback.textContent = 'This Console version cannot confirm the handoff. Check the file list before running the script.';
        feedback.hidden = false;
        bar.dataset.state = 'unconfirmed';
      }
    } catch (error) {
      load.disabled = false;
      load.textContent = 'Retry loading sample and do-file';
      feedback.textContent = `The handoff did not finish: ${String(error?.message || error)}`;
      feedback.hidden = false;
      bar.dataset.state = 'error';
    }
  });
  actions.append(load, back, review);
  bar.append(copy, actions, feedback);
  nav.after(bar);
}
