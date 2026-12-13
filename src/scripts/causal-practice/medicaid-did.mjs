import { medicaidDidDoFile, readMedicaidDidPanel } from '../../lib/causal-practice/medicaid-did-model.mjs';

const root = document.querySelector('[data-medicaid-did]');
if (root) {
  const $ = selector => root.querySelector(selector);
  const source = '/data/causal-practice/medicaid-expansion-did-v1.csv';
  const yearControl = $('[data-md-year]');
  const weightControl = $('[data-md-weight]');
  const status = $('[data-md-transfer-status]');
  let panel;
  let csvText = '';
  let fallbackScriptUrl;
  const selected = new URL(location.href).searchParams;
  if (/^201[4-9]$/.test(selected.get('year') || '')) yearControl.value = selected.get('year');
  if (selected.get('target') === 'adults') weightControl.value = 'weighted';

  const fixed = value => value.toFixed(2).replace('-', '−');
  const signed = value => `${value > 0 ? '+' : ''}${fixed(value)}`;
  const set = (selector, value) => { $(selector).textContent = value; };

  function chart(year, weighted) {
    const W = 680, H = 305, L = 58, R = 18, T = 44, B = 39;
    const years = Array.from({ length: 11 }, (_, index) => 2009 + index);
    const series = [
      { treated: 1, color: 'var(--kit-action)', dash: '' },
      { treated: 0, color: 'var(--kit-analysis)', dash: '6 4' },
    ];
    const values = series.flatMap(group => years.map(value => panel.mean(value, group.treated, weighted)));
    const low = Math.floor(Math.min(...values) / 20) * 20 - 10;
    const high = Math.ceil(Math.max(...values) / 20) * 20 + 10;
    const x = value => L + (value - 2009) * (W - L - R) / 10;
    const y = value => H - B - (value - low) * (H - T - B) / (high - low);
    const target = weighted ? 'adult-population-weighted' : 'county-weighted';
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Observed ${target} mean mortality rates, 2009 through 2019, for expansion and comparison states. The selected contrast uses 2013 and ${year}.">`;
    svg += `<rect x="${x(2013) - 8}" y="${T}" width="16" height="${H - T - B}" fill="var(--kit-flash)" opacity=".25"/>`;
    svg += `<rect x="${x(year) - 8}" y="${T}" width="16" height="${H - T - B}" fill="var(--kit-flash)" opacity=".35"/>`;
    for (let tick = Math.ceil(low / 20) * 20; tick <= high; tick += 20)
      svg += `<line x1="${L}" x2="${W - R}" y1="${y(tick)}" y2="${y(tick)}" stroke="var(--kit-rule)"/><text x="${L - 8}" y="${y(tick) + 4}" text-anchor="end">${tick}</text>`;
    for (const marked of [2013, year])
      svg += `<line x1="${x(marked)}" x2="${x(marked)}" y1="${T}" y2="${H - B}" stroke="var(--kit-ink)" stroke-dasharray="2 5"/><text x="${x(marked)}" y="${T - 12}" text-anchor="middle" class="ea-md-selected-year">${marked}</text>`;
    for (const group of series) {
      const points = years.map(value => `${x(value)},${y(panel.mean(value, group.treated, weighted))}`).join(' ');
      svg += `<polyline points="${points}" fill="none" stroke="${group.color}" stroke-width="3" ${group.dash ? `stroke-dasharray="${group.dash}"` : ''}/>`;
      for (const marked of [2013, year])
        svg += `<circle cx="${x(marked)}" cy="${y(panel.mean(marked, group.treated, weighted))}" r="5" fill="var(--p-figure)" stroke="${group.color}" stroke-width="3"/>`;
    }
    for (const value of [2009, 2011, 2013, 2015, 2017, 2019])
      svg += `<text x="${x(value)}" y="${H - 10}" text-anchor="middle">${value}</text>`;
    svg += `<text x="${L}" y="17">Deaths per 100,000 adults</text></svg>`;
    $('[data-md-plot]').innerHTML = svg;
  }

  function render() {
    if (!panel) return;
    const year = Number(yearControl.value);
    const weighted = weightControl.value === 'weighted';
    const current = panel.contrast(year, weighted);
    const county = panel.contrast(year, false);
    const adult = panel.contrast(year, true);
    set('[data-md-year-value]', String(year));
    set('[data-md-post-heading]', String(year));
    set('[data-md-target-label]', weighted
      ? 'Each mean weights a county by its 2013 adult population.'
      : 'Each county receives equal weight in its group mean.');
    set('[data-md-expansion-before]', fixed(current.expansionBefore));
    set('[data-md-expansion-after]', fixed(current.expansionAfter));
    set('[data-md-expansion-delta]', signed(current.expansionChange));
    set('[data-md-comparison-before]', fixed(current.comparisonBefore));
    set('[data-md-comparison-after]', fixed(current.comparisonAfter));
    set('[data-md-comparison-delta]', signed(current.comparisonChange));
    set('[data-md-word-equation]', `In words: the expansion-state change (${signed(current.expansionChange)}) minus the comparison-state change (${signed(current.comparisonChange)}) equals ${signed(current.did)} deaths per 100,000 adults.`);
    set('[data-md-did]', fixed(current.did));
    set('[data-md-treated-change]', fixed(current.expansionChange));
    set('[data-md-control-change]', fixed(current.comparisonChange));
    set('[data-md-count]', new Intl.NumberFormat().format(panel.countyCount));
    set('[data-md-county-did]', signed(county.did));
    set('[data-md-adult-did]', signed(adult.did));
    $('[data-md-county-card]').dataset.selected = String(!weighted);
    $('[data-md-adult-card]').dataset.selected = String(weighted);
    set('[data-md-target-difference]', `Adult-population weighting changes this contrast by ${signed(adult.did - county.did)} deaths per 100,000 adults for ${year}. The same ${panel.countyCount.toLocaleString()} counties enter both calculations.`);
    set('[data-md-feedback]', weighted
      ? 'Larger counties now contribute more to each group mean. The target changes; weighting does not make the policy comparison causal.'
      : 'A small county counts as much as a large one. Select average adult population to see how the target and contrast change.');
    chart(year, weighted);
  }

  function updateSelection() {
    const url = new URL(location.href);
    if (yearControl.value === '2014') url.searchParams.delete('year');
    else url.searchParams.set('year', yearControl.value);
    if (weightControl.value === 'weighted') url.searchParams.set('target', 'adults');
    else url.searchParams.delete('target');
    history.replaceState(history.state, '', url);
    render();
  }

  fetch(source).then(response => {
    if (!response.ok) throw new Error(`The county panel returned ${response.status}.`);
    return response.text();
  }).then(csv => {
    panel = readMedicaidDidPanel(csv);
    csvText = csv;
    $('[data-md-console]').disabled = false;
    render();
  }).catch(error => {
    set('[data-md-feedback]', `The county panel could not load: ${error.message}`);
  });

  yearControl.addEventListener('input', updateSelection);
  weightControl.addEventListener('change', updateSelection);
  $('[data-md-reset]').addEventListener('click', () => {
    yearControl.value = '2014';
    weightControl.value = 'unweighted';
    updateSelection();
  });
  $('[data-md-console]').addEventListener('click', () => {
    if (!panel || !csvText) return;
    const year = Number(yearControl.value);
    const weighted = weightControl.value === 'weighted';
    const doFile = medicaidDidDoFile(year, weighted);
    const transfer = {
      id: 'medicaid-did', csvName: 'medicaid-expansion-did-v1.csv', csv: csvText,
      csvUrl: source, doName: 'medicaid-expansion-did.do', doFile,
      parameters: { year, target: weighted ? 'adults' : 'counties' },
      returnPath: location.pathname + location.search,
    };
    try {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify(transfer));
    } catch {
      delete transfer.csv;
      try {
        sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify(transfer));
      } catch {
        if (fallbackScriptUrl) URL.revokeObjectURL(fallbackScriptUrl);
        fallbackScriptUrl = URL.createObjectURL(new Blob([doFile], { type: 'text/plain' }));
        const link = document.createElement('a');
        link.href = fallbackScriptUrl;
        link.download = `medicaid-did-${year}-${weighted ? 'adults' : 'counties'}.do`;
        link.textContent = 'download the selected analysis script';
        status.textContent = 'This browser could not store the handoff. Download the panel above and ';
        status.append(link, ', then open both files in the Console.');
        status.hidden = false;
        return;
      }
    }
    location.href = '/learn/econometrics-kit/Console/?practice=medicaid-did';
  });
}
