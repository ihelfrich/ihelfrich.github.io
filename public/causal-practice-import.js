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
};
let transfer;
try { transfer = JSON.parse(sessionStorage.getItem('causal-practice.console.transfer')); } catch {}
const nav = document.querySelector('.sv-site-nav');
if (returnPaths[id] && nav && transfer?.id === id && typeof transfer.csv === 'string' && typeof transfer.doFile === 'string') {
  const bar = document.createElement('nav');
  bar.className = 'sv-transfer';
  bar.setAttribute('aria-label', 'Causal practice exercise');
  const back = document.createElement('a');
  back.href = returnPaths[id];
  back.textContent = ({ ovb: 'Return to omitted-variable bias', rct: 'Return to the randomized trial', did: 'Return to difference-in-differences', rdd: 'Return to regression discontinuity', dpep: 'Return to the India education reform replication', reverse: 'Return to reverse causality practice', 'bad-controls': 'Return to controls and collider practice', 'measurement-error': 'Return to measurement-error practice', attrition: 'Return to attrition and Lee bounds', 'staggered-did': 'Return to staggered difference-in-differences' })[id];
  const load = document.createElement('button');
  load.type = 'button';
  load.textContent = 'Load this sample and do-file';
  load.addEventListener('click', () => {
    const files = new DataTransfer();
    files.items.add(new File([transfer.csv], transfer.csvName, { type: 'text/csv' }));
    files.items.add(new File([transfer.doFile], transfer.doName, { type: 'text/plain' }));
    document.dispatchEvent(new DragEvent('drop', { dataTransfer: files, bubbles: true, cancelable: true }));
    load.disabled = true;
    load.textContent = 'Sample and do-file sent to the Console';
    sessionStorage.removeItem('causal-practice.console.transfer');
  });
  bar.append(load, back);
  nav.after(bar);
}
