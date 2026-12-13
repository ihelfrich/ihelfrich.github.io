const root = document.querySelector('[data-medicaid-heterogeneity]');
if (root) {
  const $ = selector => root.querySelector(selector);
  const preview = document.querySelector('[data-mh-preview]');
  const source = '/data/causal-practice/medicaid-baseline-heterogeneity-v1.csv';
  const sum = new Map();
  let csvText = '';
  let fallbackScriptUrl = '';
  const selectedYear = new URL(location.href).searchParams.get('year');
  if (['2014', '2015', '2016', '2017', '2018', '2019'].includes(selectedYear))
    $('[data-mh-year]').value = selectedYear;
  const key = (year, treated, high) => `${year}:${treated}:${high}`;
  const value = (year, treated, high) => {
    const cell = sum.get(key(year, treated, high));
    return cell.total / cell.count;
  };
  const fixed = number => number.toFixed(2).replace('-', '−');

  function draw() {
    const selected = Number($('[data-mh-year]').value);
    const did = (year, high) => value(year, 1, high) - value(2013, 1, high)
      - value(year, 0, high) + value(2013, 0, high);
    const low = did(selected, 0), high = did(selected, 1);
    $('[data-mh-low]').textContent = fixed(low);
    $('[data-mh-high]').textContent = fixed(high);
    $('[data-mh-difference]').textContent = fixed(high - low);
    $('[data-mh-feedback]').textContent = `The ${selected} contrast differs by ${fixed(high - low)} deaths per 100,000 adults across the baseline groups. A causal difference needs a defensible untreated trend within each group.`;

    if (preview) {
      const contrasts = [2014, 2015, 2016, 2017, 2018, 2019]
        .map(year => ({ year, difference: did(year, 1) - did(year, 0) }));
      const scale = Math.ceil(Math.max(...contrasts.map(row => Math.abs(row.difference))) / 5) * 5;
      preview.querySelector('[data-mh-preview-max]').textContent = String(scale);
      for (const row of contrasts) {
        const button = preview.querySelector(`[data-mh-preview-year="${row.year}"]`);
        button.style.setProperty('--mh-bar-length', `${Math.abs(row.difference) / scale * 100}%`);
        button.querySelector('[data-mh-preview-value]').textContent = fixed(row.difference);
        button.setAttribute('aria-pressed', String(row.year === selected));
      }
    }

    const W = 680, H = 290, L = 58, R = 20, T = 18, B = 38;
    const curves = [
      { treated: 0, high: 0, color: 'var(--kit-ink)', dash: '5 4', label: 'Lower baseline · comparison' },
      { treated: 1, high: 0, color: 'var(--kit-ink)', dash: '', label: 'Lower baseline · expansion' },
      { treated: 0, high: 1, color: 'var(--kit-action)', dash: '5 4', label: 'Higher baseline · comparison' },
      { treated: 1, high: 1, color: 'var(--kit-action)', dash: '', label: 'Higher baseline · expansion' },
    ];
    const years = Array.from({ length: 11 }, (_, i) => 2009 + i);
    const all = curves.flatMap(curve => years.map(year => value(year, curve.treated, curve.high)));
    const min = Math.floor(Math.min(...all) / 20) * 20 - 10;
    const max = Math.ceil(Math.max(...all) / 20) * 20 + 10;
    const x = year => L + (year - 2009) * (W - L - R) / 10;
    const y = outcome => H - B - (outcome - min) * (H - T - B) / (max - min);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="County mortality trends from 2009 to 2019 for expansion and comparison counties in lower and higher baseline groups">`;
    for (let tick = Math.ceil(min / 50) * 50; tick <= max; tick += 50) {
      svg += `<line x1="${L}" x2="${W-R}" y1="${y(tick)}" y2="${y(tick)}" stroke="var(--kit-rule)"/><text x="${L-8}" y="${y(tick)+4}" text-anchor="end" font-size="11" fill="var(--kit-ink)">${tick}</text>`;
    }
    svg += `<line x1="${x(2014)}" x2="${x(2014)}" y1="${T}" y2="${H-B}" stroke="#555" stroke-dasharray="2 4"/>`;
    for (const curve of curves) {
      const points = years.map(year => `${x(year)},${y(value(year, curve.treated, curve.high))}`).join(' ');
      svg += `<polyline points="${points}" fill="none" stroke="${curve.color}" stroke-width="3" ${curve.dash ? `stroke-dasharray="${curve.dash}"` : ''}/>`;
    }
    for (const year of [2009, 2011, 2013, 2015, 2017, 2019]) svg += `<text x="${x(year)}" y="${H-10}" text-anchor="middle" font-size="11" fill="var(--kit-ink)">${year}</text>`;
    svg += '</svg>';
    const legend = curves.map(curve => `<span style="display:inline-flex;align-items:center;gap:.35rem;margin-right:.9rem"><span aria-hidden="true" style="width:1.5rem;border-top:3px ${curve.dash ? 'dashed' : 'solid'} ${curve.color}"></span>${curve.label}</span>`).join('');
    $('[data-mh-plot]').innerHTML = svg + `<div class="ea-small" style="display:flex;flex-wrap:wrap;gap:.3rem;margin-top:.6rem">${legend}</div>`;
  }

  fetch(source).then(response => {
    if (!response.ok) throw Error('The county panel could not be loaded.');
    return response.text();
  }).then(csv => {
    csvText = csv;
    const [header, ...lines] = csv.trim().split(/\r?\n/);
    const fields = header.split(',').map(field => field.replaceAll('"', ''));
    const indices = Object.fromEntries(fields.map((field, index) => [field, index]));
    for (const line of lines) {
      const columns = line.split(',');
      const cellKey = key(columns[indices.year], columns[indices.treatment_2014], columns[indices.high_baseline]);
      const cell = sum.get(cellKey) || { total: 0, count: 0 };
      cell.total += Number(columns[indices.mortality_rate]);
      cell.count++;
      sum.set(cellKey, cell);
    }
    $('[data-mh-loading]').hidden = true;
    $('[data-mh-controls]').hidden = false;
    document.querySelectorAll('[data-mh-console]').forEach(button => { button.disabled = false; });
    draw();
    if (preview) {
      preview.querySelector('[data-mh-preview-loading]').hidden = true;
      preview.querySelector('[data-mh-preview-years]').hidden = false;
    }
  }).catch(error => {
    $('[data-mh-loading]').textContent = error.message;
    if (preview) preview.querySelector('[data-mh-preview-loading]').textContent = error.message;
  });

  preview?.addEventListener('click', event => {
    const button = event.target.closest('[data-mh-preview-year]');
    if (!button) return;
    $('[data-mh-year]').value = button.dataset.mhPreviewYear;
    $('[data-mh-year]').dispatchEvent(new Event('change', { bubbles: true }));
  });

  $('[data-mh-year]').addEventListener('change', () => {
    const url = new URL(location.href);
    if ($('[data-mh-year]').value === '2014') url.searchParams.delete('year');
    else url.searchParams.set('year', $('[data-mh-year]').value);
    history.replaceState(history.state, '', url);
    draw();
  });
  const sendSelectedAnalysis = () => {
    if (!csvText) return;
    const year = Number($('[data-mh-year]').value);
    const commands = [
      '* Exploratory county subgroup contrast. The high group uses 2009-2011 outcomes.',
      'import delimited using "medicaid-baseline-heterogeneity-v1.csv", clear asdouble',
      `keep if year == 2013 | year == ${year}`,
      `generate post_selected = year == ${year}`,
      'generate treat_post = treatment_2014 * post_selected',
      'regress mortality_rate treatment_2014 post_selected treat_post, vce(cluster state_fips)',
      'estimates store pooled',
      'generate treat_high = treatment_2014 * high_baseline',
      'generate post_high = post_selected * high_baseline',
      'generate triple = treat_post * high_baseline',
      'regress mortality_rate treatment_2014 post_selected high_baseline treat_post treat_high post_high triple, vce(cluster state_fips)',
      'estimates store subgroup',
      'regress mortality_rate treatment_2014 post_selected treat_post if high_baseline == 1, vce(cluster state_fips)',
      'estimates store high',
      '* triple is the high-baseline DiD minus the low-baseline DiD.',
      '* A state-clustered standard error does not establish conditional parallel trends.',
      '',
    ].join('\n');
    const transfer = { id: 'medicaid-heterogeneity', csvName: 'medicaid-baseline-heterogeneity-v1.csv', csv: csvText, csvUrl: source, doName: 'medicaid-baseline-heterogeneity.do', doFile: commands, parameters: { year }, returnPath: location.pathname + location.search };
    const status = document.querySelector('[data-mh-transfer-status]');
    status.hidden = true;
    try {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify(transfer));
    } catch {
      delete transfer.csv;
      try {
        sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify(transfer));
      } catch {
        if (fallbackScriptUrl) URL.revokeObjectURL(fallbackScriptUrl);
        fallbackScriptUrl = URL.createObjectURL(new Blob([commands], { type: 'text/plain' }));
        const script = document.createElement('a');
        script.href = fallbackScriptUrl;
        script.download = `medicaid-baseline-${year}.do`;
        script.textContent = `Download the ${year} analysis script`;
        status.textContent = 'This browser could not store the handoff. Download the county panel above and ';
        status.append(script, ', then open both files in the Console.');
        status.hidden = false;
        return;
      }
    }
    location.href = '/learn/econometrics-kit/Console/?practice=medicaid-heterogeneity';
  };
  document.querySelectorAll('[data-mh-console]').forEach(button => button.addEventListener('click', sendSelectedAnalysis));
}
