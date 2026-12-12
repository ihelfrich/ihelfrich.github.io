const root = document.querySelector('[data-hope-clusters]');
if (root) {
  const q = (selector) => root.querySelector(selector);
  const set = (selector, value) => { const node = q(selector); if (node) node.textContent = value; };
  const fmt = (value, digits = 3) => Number(value).toFixed(digits);
  const csvRows = (text) => {
    const [head, ...lines] = text.trim().split(/\r?\n/);
    const names = head.split(',');
    return lines.map((line) => Object.fromEntries(line.split(',').map((value, index) => [names[index], value])));
  };
  const download = (name, text, type) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  Promise.all([
    fetch('/data/causal-practice/hope-georgia-frequency-cells-v1.csv').then((response) => { if (!response.ok) throw new Error('Could not load the hosted frequency-cell data.'); return response.text(); }),
    fetch('/data/causal-practice/hope-georgia-equal-state-v1.csv').then((response) => { if (!response.ok) throw new Error('Could not load the equal-state data.'); return response.text(); }),
    fetch('/data/causal-practice/hope-georgia-inference-v1.json').then((response) => { if (!response.ok) throw new Error('Could not load the inference results.'); return response.json(); }),
  ]).then(([frequencyText, equalText, results]) => {
    const frequencyRows = csvRows(frequencyText);
    const equalRows = csvRows(equalText);
    const target = q('[data-hc-target]');
    const level = q('[data-hc-level]');

    function meansByYear(rows, isGeorgia) {
      const totals = new Map();
      for (const row of rows) {
        if ((Number(row.state) === 58) !== isGeorgia) continue;
        const year = Number(row.year);
        const n = Number(row.cell_n);
        const current = totals.get(year) || { sum: 0, n: 0 };
        current.sum += Number(row.college_rate) * n;
        current.n += n;
        totals.set(year, current);
      }
      return [...totals].sort(([a], [b]) => a - b).map(([year, item]) => [year, item.sum / item.n]);
    }

    function lineChart() {
      const ga = meansByYear(frequencyRows, true);
      const control = meansByYear(frequencyRows, false);
      const width = 760; const height = 280; const left = 60; const right = 20; const top = 22; const bottom = 48;
      const all = [...ga, ...control].map((point) => point[1]);
      const min = Math.floor(Math.min(...all) * 100 / 5) * 5 / 100 - .02;
      const max = Math.ceil(Math.max(...all) * 100 / 5) * 5 / 100 + .02;
      const x = (year) => left + (year - 1989) / 11 * (width - left - right);
      const y = (value) => top + (max - value) / (max - min) * (height - top - bottom);
      const path = (series) => series.map(([year, value], index) => `${index ? 'L' : 'M'}${x(year).toFixed(1)},${y(value).toFixed(1)}`).join(' ');
      const ticks = Array.from({ length: 5 }, (_, i) => min + (max - min) * i / 4);
      return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Observed college enrollment rates by year for Georgia and the pooled control states"><title>Observed college enrollment rates, 1989 to 2000</title>${ticks.map((tick) => `<g><line x1="${left}" x2="${width - right}" y1="${y(tick)}" y2="${y(tick)}" stroke="#d9dee4"/><text x="${left - 9}" y="${y(tick) + 4}" text-anchor="end" font-size="12">${(tick * 100).toFixed(0)}%</text></g>`).join('')}<line x1="${x(1993)}" x2="${x(1993)}" y1="${top}" y2="${height - bottom}" stroke="#ae6123" stroke-dasharray="5 5"/><text x="${x(1993) + 6}" y="${top + 14}" font-size="12">HOPE begins</text><path d="${path(control)}" fill="none" stroke="#536273" stroke-width="3"/><path d="${path(ga)}" fill="none" stroke="#146c68" stroke-width="3.5"/>${ga.map(([yr, value]) => `<circle cx="${x(yr)}" cy="${y(value)}" r="3.3" fill="#146c68"/>`).join('')}${control.map(([yr, value]) => `<circle cx="${x(yr)}" cy="${y(value)}" r="2.6" fill="#536273"/>`).join('')}${[1989,1991,1993,1995,1997,1999,2000].map((yr) => `<text x="${x(yr)}" y="${height - bottom + 24}" text-anchor="middle" font-size="12">${yr}</text>`).join('')}<g transform="translate(${width - 250},${height - 8})"><line x1="0" x2="24" y1="0" y2="0" stroke="#146c68" stroke-width="3.5"/><text x="30" y="4" font-size="12">Georgia</text><line x1="104" x2="128" y1="0" y2="0" stroke="#536273" stroke-width="3"/><text x="134" y="4" font-size="12">41 controls pooled</text></g></svg>`;
    }

    function intervalChart(beta, conventional, conleyTaber, placeboSlopes) {
      const width = 760; const height = 230; const left = 70; const right = 20; const top = 22; const bottom = 48;
      const bounds = [-.18, .28];
      const x = (value) => left + (value - bounds[0]) / (bounds[1] - bounds[0]) * (width - left - right);
      const y = { placebo: 55, ct: 105, cr1: 155, estimate: 190 };
      const points = Object.entries(placeboSlopes).filter(([state]) => state !== '58').map(([, slope]) => beta - Number(slope));
      const axis = [-.15, -.10, -.05, 0, .05, .10, .15, .20, .25];
      const formatPct = (value) => `${(value * 100).toFixed(0)}%`;
      return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Conventional state-clustered interval, control-state placebo distribution, and few-treated-state interval on the same estimate scale"><title>How much uncertainty changes when only one state adopts</title><line x1="${left}" x2="${width-right}" y1="${height-bottom}" y2="${height-bottom}" stroke="#46515b"/>${axis.map((tick) => `<g><line x1="${x(tick)}" x2="${x(tick)}" y1="${top}" y2="${height-bottom}" stroke="#e2e6ea"/><text x="${x(tick)}" y="${height-20}" text-anchor="middle" font-size="12">${formatPct(tick)}</text></g>`).join('')}<text x="8" y="${y.placebo+4}" font-size="12">Placebo contrasts</text><text x="8" y="${y.ct+4}" font-size="12">C–T ${Math.round(Number(level.value))}%</text><text x="8" y="${y.cr1+4}" font-size="12">CR1 95%</text><text x="8" y="${y.estimate+4}" font-size="12">Estimate</text>${points.map((point, index) => `<circle cx="${x(point)}" cy="${y.placebo + ((index % 7) - 3) * 2.4}" r="3.4" fill="#8a98a7" opacity=".72"/>`).join('')}<line x1="${x(conleyTaber[0])}" x2="${x(conleyTaber[1])}" y1="${y.ct}" y2="${y.ct}" stroke="#d47929" stroke-width="8" stroke-linecap="round"/><line x1="${x(conventional[0])}" x2="${x(conventional[1])}" y1="${y.cr1}" y2="${y.cr1}" stroke="#536273" stroke-width="8" stroke-linecap="round"/><line x1="${x(beta)}" x2="${x(beta)}" y1="${top}" y2="${y.estimate+10}" stroke="#146c68" stroke-width="2" stroke-dasharray="5 4"/><circle cx="${x(beta)}" cy="${y.estimate}" r="6" fill="#146c68"/><text x="${x(beta)}" y="${y.estimate-12}" text-anchor="middle" font-size="12">${(beta*100).toFixed(1)} pp</text><text x="${left}" y="${height-3}" font-size="12">DiD estimate (percentage points)</text></svg>`;
    }

    function render() {
      const method = target.value === 'equal_state' ? results.equal_state : results.weighted;
      const ctInterval = level.value === '90' ? method.conley_taber_90 : method.conley_taber_95;
      set('[data-hc-estimate]', `${(method.estimate * 100).toFixed(2)} pp`);
      set('[data-hc-conventional]', `[${(method.conventional_95[0] * 100).toFixed(2)}, ${(method.conventional_95[1] * 100).toFixed(2)}] pp`);
      set('[data-hc-ct]', `[${(ctInterval[0] * 100).toFixed(2)}, ${(ctInterval[1] * 100).toFixed(2)}] pp`);
      set('[data-hc-note]', target.value === 'equal_state'
        ? 'Each state-year coefficient gets equal weight. The second-stage estimate is 7.78 percentage points; its target differs from the person-weighted model.'
        : 'Frequency weights preserve the 34,907 source-person records in this linear probability model. The estimate is 7.22 percentage points.' );
      q('[data-hc-interval-plot]').innerHTML = intervalChart(method.estimate, method.conventional_95, ctInterval, method.placebo_slopes);
    }

    target.addEventListener('change', render);
    level.addEventListener('change', render);
    q('[data-hc-data]').addEventListener('click', () => download('hope-georgia-frequency-cells-v1.csv', frequencyText, 'text/csv'));
    q('[data-hc-equal-data]').addEventListener('click', () => download('hope-georgia-equal-state-v1.csv', equalText, 'text/csv'));
    q('[data-hc-do]').addEventListener('click', () => fetch('/data/causal-practice/hope-georgia-small-clusters-v1.do').then((response) => response.text()).then((text) => download('hope-georgia-small-clusters-v1.do', text, 'text/plain')));
    q('[data-hc-console]').addEventListener('click', () => {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
        id: 'hope-small-clusters',
        csvName: 'hope-georgia-frequency-cells-v1.csv',
        csv: frequencyText,
        doName: 'hope-georgia-small-clusters-v1.do',
        doFile: '* Set 25: Georgia HOPE, one treated state\nregress college_rate hope male black asian i.year i.state [fweight=cell_n], vce(cluster state)\nregress college_rate hope male black asian i.year i.state [fweight=cell_n]',
      }));
      location.href = '/learn/econometrics-kit/Console/?practice=hope-small-clusters';
    });
    q('[data-hc-loading]').hidden = true;
    q('[data-hc-controls]').hidden = false;
    q('[data-hc-outcomes]').innerHTML = lineChart();
    render();
  }).catch((error) => {
    set('[data-hc-loading]', `The practice data did not load: ${error.message}`);
  });
}
