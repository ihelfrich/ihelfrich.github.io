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
  'network-interference': '/econometrics/practice/network-interference/',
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
if (returnPaths[id] && nav && transfer?.id === id && hasCsv && typeof transfer.doFile === 'string') {
  const bar = document.createElement('nav');
  bar.className = 'sv-transfer';
  bar.setAttribute('aria-label', 'Causal practice exercise');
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
  back.textContent = ({ ovb: 'Return to omitted-variable bias', rct: 'Return to the randomized trial', did: 'Return to difference-in-differences', rdd: 'Return to regression discontinuity', dpep: 'Return to the India education reform replication', reverse: 'Return to reverse causality practice', 'bad-controls': 'Return to controls and collider practice', 'measurement-error': 'Return to measurement-error practice', attrition: 'Return to attrition and Lee bounds', 'staggered-did': 'Return to staggered difference-in-differences', 'dlr-minwage': 'Return to the minimum-wage replication', 'bdm-inference': 'Return to DiD inference practice', 'ak91-qob': 'Return to quarter-of-birth IV practice', 'lee08-rdd': 'Return to Lee close-election RDD practice', 'prop99-synthetic': 'Return to the California synthetic-control practice set', 'card-proximity-iv': 'Return to Card college-proximity IV practice', 'small-cluster-rct': 'Return to few-cluster inference practice', 'did-sensitivity': 'Return to DiD trend sensitivity practice', 'did-rm-sensitivity': 'Return to relative-magnitude event-study practice', 'acs-wage-selection': 'Return to ACS wage-selection practice', 'network-interference': 'Return to network spillover practice', 'medicaid-did': 'Return to Medicaid expansion DiD practice', 'hope-small-clusters': 'Return to Georgia HOPE few-treated-state practice', 'medicaid-heterogeneity': 'Return to Medicaid subgroup practice' })[id];
  const load = document.createElement('button');
  load.type = 'button';
  load.textContent = 'Load this sample and do-file';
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
        load.textContent = 'Sample and do-file loaded in the Console';
        const warning = result.notes.find(note => note.includes('could not be kept in this browser'));
        feedback.textContent = warning || '';
        feedback.hidden = !warning;
        sessionStorage.removeItem('causal-practice.console.transfer');
      } else {
        document.dispatchEvent(new DragEvent('drop', { dataTransfer: files, bubbles: true, cancelable: true }));
        load.textContent = 'Files offered to Console; check the file list';
        feedback.textContent = 'This Console version cannot confirm the handoff. Check the file list before running the script.';
        feedback.hidden = false;
      }
    } catch (error) {
      load.disabled = false;
      load.textContent = 'Retry loading sample and do-file';
      feedback.textContent = `The handoff did not finish: ${String(error?.message || error)}`;
      feedback.hidden = false;
    }
  });
  bar.append(load, back, feedback);
  nav.after(bar);
}
