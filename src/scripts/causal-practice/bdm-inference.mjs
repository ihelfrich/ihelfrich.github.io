import {
  DEFAULT_PLACEBO_OPTIONS,
  csvForBdmPlacebo,
  drawPlaceboLaw,
  simulatePlaceboLaws,
  stataDoFile,
} from '../../lib/causal-practice/bdm-inference.mjs';

const root = document.querySelector('[data-bdm-lab]');
if (root) {
  const q = selector => root.querySelector(selector);
  const panelUrl = '/data/causal-practice/bdm-cps-state-year-v1.csv';
  const fmt = (value, digits = 3) => Number(value).toFixed(digits);
  const fmtP = value => value < 0.001 ? value.toExponential(2) : value.toFixed(3);
  const csvLine = line => {
    const fields = [];
    let value = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"' && line[i + 1] === '"' && quoted) { value += '"'; i++; }
      else if (char === '"') quoted = !quoted;
      else if (char === ',' && !quoted) { fields.push(value); value = ''; }
      else value += char;
    }
    fields.push(value);
    return fields;
  };
  const readCsv = text => {
    const [headerLine, ...lines] = text.trim().split(/\r?\n/);
    const headers = csvLine(headerLine);
    return lines.map(line => Object.fromEntries(csvLine(line).map((value, i) => [headers[i], i === 1 ? value : Number(value)])));
  };
  const stateName = new Map();
  let rows = [];
  let seed = DEFAULT_PLACEBO_OPTIONS.seed;
  let current = null;
  let busy = false;

  function settings() {
    return {
      treatedStates: Number(q('[data-bdm-treated]').value),
      reps: Number(q('[data-bdm-reps]').value),
      firstYear: DEFAULT_PLACEBO_OPTIONS.firstYear,
      lastYear: DEFAULT_PLACEBO_OPTIONS.lastYear,
      seed,
    };
  }

  function renderWagePanel(law) {
    const W = 760, H = 320, left = 58, right = 20, top = 20, bottom = 46;
    const years = [...new Set(rows.map(row => row.year))].sort((a, b) => a - b);
    const yValues = rows.map(row => row.age_adjusted_log_weekly_earnings);
    const low = Math.floor(Math.min(...yValues) * 10) / 10;
    const high = Math.ceil(Math.max(...yValues) * 10) / 10;
    const x = year => left + ((year - years[0]) / (years.at(-1) - years[0])) * (W - left - right);
    const y = value => top + ((high - value) / (high - low)) * (H - top - bottom);
    const group = new Map();
    const observed = rows.map((row, i) => ({ ...row, assigned: law.assignment[i] }));
    for (const row of observed) {
      const key = `${row.state}:${row.assigned}`;
      if (!group.has(key)) group.set(key, []);
      group.get(key).push(row);
    }
    const paths = [...group.values()].map(series => {
      series.sort((a, b) => a.year - b.year);
      const color = series[0].assigned ? '#bf5b34' : '#3d718d';
      const points = series.map((row, i) => `${i ? 'L' : 'M'}${x(row.year).toFixed(1)},${y(row.age_adjusted_log_weekly_earnings).toFixed(1)}`).join(' ');
      return `<path d="${points}" fill="none" stroke="${color}" stroke-opacity=".24" stroke-width="1.15"><title>${stateName.get(series[0].state)}${series[0].assigned ? ' (placebo law)' : ' (comparison)'}</title></path>`;
    }).join('');
    const means = [0, 1].map(assigned => {
      const series = years.map(year => {
        const values = observed.filter(row => row.year === year && row.assigned === assigned).map(row => row.age_adjusted_log_weekly_earnings);
        return { year, value: values.reduce((a, b) => a + b, 0) / values.length };
      });
      const points = series.map((row, i) => `${i ? 'L' : 'M'}${x(row.year).toFixed(1)},${y(row.value).toFixed(1)}`).join(' ');
      return `<path class="bdm-group-mean" d="${points}" fill="none" stroke="${assigned ? '#9f3f20' : '#174f70'}" stroke-width="3.3"><title>${assigned ? 'Placebo-treated state mean' : 'Comparison state mean'}</title></path>`;
    }).join('');
    const yTicks = Array.from({ length: 5 }, (_, i) => low + (high - low) * i / 4);
    const grid = yTicks.map(value => `<line x1="${left}" y1="${y(value)}" x2="${W - right}" y2="${y(value)}" class="bdm-grid"/><text x="${left - 8}" y="${y(value) + 4}" text-anchor="end">${value.toFixed(1)}</text>`).join('');
    const xTicks = years.filter((_, i) => i % 4 === 0 || i === years.length - 1).map(year => `<text x="${x(year)}" y="${H - 13}" text-anchor="middle">${year}</text>`).join('');
    const policyYear = x(law.adoptionYear);
    const mark = `<line x1="${policyYear}" y1="${top}" x2="${policyYear}" y2="${H - bottom}" class="bdm-adoption"/><text x="${policyYear + 5}" y="${top + 13}" class="bdm-adoption-label">placebo adoption · ${law.adoptionYear}</text>`;
    q('[data-bdm-wage-plot]').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Age-adjusted state-year earnings paths by placebo assignment"><title>State-year earnings paths by placebo assignment</title>${grid}${mark}${paths}${means}<path d="M${left},${H - bottom}H${W - right}" class="bdm-axis"/>${xTicks}<text x="${(left + W - right) / 2}" y="${H - 1}" text-anchor="middle">Year</text></svg>`;
  }

  function renderHistogram(result) {
    const W = 560, H = 220, left = 48, right = 18, top = 20, bottom = 38;
    const values = result.estimates;
    const lo = Math.min(...values), hi = Math.max(...values);
    const pad = Math.max((hi - lo) * 0.06, 0.004);
    const min = lo - pad, max = hi + pad, bins = 26;
    const counts = Array(bins).fill(0);
    for (const value of values) counts[Math.min(bins - 1, Math.floor((value - min) / (max - min) * bins))]++;
    const peak = Math.max(...counts, 1);
    const plotW = W - left - right, plotH = H - top - bottom;
    const bars = counts.map((count, i) => {
      const bw = plotW / bins;
      const bh = count / peak * plotH;
      return `<rect x="${left + i * bw + 1}" y="${top + plotH - bh}" width="${Math.max(1, bw - 2)}" height="${bh}" class="bdm-hist-bar"><title>${count} placebo estimates</title></rect>`;
    }).join('');
    const zeroX = left + ((0 - min) / (max - min)) * plotW;
    const estimateX = left + ((result.observed.estimate - min) / (max - min)) * plotW;
    const marker = (zeroX >= left && zeroX <= W - right) ? `<line x1="${zeroX}" y1="${top}" x2="${zeroX}" y2="${H - bottom}" class="bdm-zero-line"/>` : '';
    const estimate = `<line x1="${estimateX}" y1="${top}" x2="${estimateX}" y2="${H - bottom}" class="bdm-estimate-line"><title>Selected law estimate ${result.observed.estimate.toFixed(4)}</title></line>`;
    const ticks = [min, (min + max) / 2, max].map(value => `<text x="${left + ((value - min) / (max - min)) * plotW}" y="${H - 13}" text-anchor="middle">${value.toFixed(3)}</text>`).join('');
    q('[data-bdm-histogram]').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Histogram of DiD estimates across randomized placebo laws"><title>Placebo-law DiD estimates</title>${bars}${marker}${estimate}<path d="M${left},${H - bottom}H${W - right}" class="bdm-axis"/>${ticks}<text x="${(left + W - right) / 2}" y="${H - 1}" text-anchor="middle">Placebo DiD coefficient</text></svg>`;
    q('[data-bdm-histogram-note]').textContent = `The vertical orange line marks the selected assignment (β̂ = ${fmt(result.observed.estimate, 4)}). The blue line is zero; ${result.observed.permutationExceedances} of ${result.reps} simulated estimates were at least as extreme.`;
  }

  function renderReadouts(result, law) {
    const fit = result.observed;
    q('[data-bdm-law]').textContent = `${law.treatedStates.length} states · adoption in ${law.adoptionYear} · seed ${seed}`;
    q('[data-bdm-beta]').textContent = fmt(fit.estimate, 4);
    q('[data-bdm-iid]').textContent = `${fmt(fit.seIid, 4)} · p = ${fmtP(fit.pIid)}`;
    q('[data-bdm-hc1]').textContent = `${fmt(fit.seHC1, 4)} · p = ${fmtP(fit.pHC1)}`;
    q('[data-bdm-cluster]').textContent = `${fmt(fit.seCluster, 4)} · p = ${fmtP(fit.pCluster)}`;
    q('[data-bdm-ri]').textContent = fmtP(fit.riP);
    const labels = [
      ['iid', 'Conventional'],
      ['hc1', 'HC1 robust'],
      ['stateCluster', 'State clustered'],
    ];
    q('[data-bdm-rejection-rates]').innerHTML = labels.map(([key, label]) => {
      const [low, high] = result.intervals[key];
      const pct = result.rates[key] * 100;
      const left = Math.max(0, low * 100), width = Math.max(0.8, (high - low) * 100);
      return `<div class="bdm-rate-row"><span>${label}</span><div class="bdm-rate-track" aria-label="${label}: ${pct.toFixed(1)} percent, Wilson interval ${(low * 100).toFixed(1)} to ${(high * 100).toFixed(1)} percent"><i style="left:${left}%;width:${width}%"></i><b style="left:${pct}%"></b></div><strong>${pct.toFixed(1)}%</strong></div>`;
    }).join('');
    const clusterConclusion = fit.pCluster < 0.05 ? 'The state-clustered test rejects at 5% for this selected assignment.' : 'The state-clustered test does not reject at 5% for this selected assignment.';
    q('[data-bdm-feedback]').textContent = `The placebo treatment effect is zero by construction. The conventional test ${fit.pIid < 0.05 ? 'rejects' : 'does not reject'} at 5%; the HC1 test ${fit.pHC1 < 0.05 ? 'rejects' : 'does not reject'}; ${clusterConclusion} Across the simulated assignments, the bars estimate how often each test rejects on these fixed outcome histories. The Monte Carlo intervals show simulation uncertainty; they are not a proof that the same rejection rate holds in other samples or assignment processes.`;
  }

  function download(name, content, type) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function render() {
    if (busy) return;
    busy = true;
    q('[data-bdm-status]').textContent = `Drawing ${Number(q('[data-bdm-reps]').value).toLocaleString('en-US')} placebo laws…`;
    try {
      const p = settings();
      current = simulatePlaceboLaws(rows, p);
      const law = drawPlaceboLaw(rows, p);
      renderWagePanel(law);
      renderHistogram(current);
      renderReadouts(current, law);
      q('[data-bdm-status]').textContent = `${current.reps.toLocaleString('en-US')} assignments simulated on ${current.observed.observations.toLocaleString('en-US')} state-year observations.`;
    } catch (error) {
      q('[data-bdm-status]').textContent = error.message;
    } finally {
      busy = false;
    }
  }

  async function start() {
    try {
      const response = await fetch(panelUrl);
      if (!response.ok) throw new Error(`Could not load the hosted CPS panel (${response.status}).`);
      rows = readCsv(await response.text());
      for (const row of rows) stateName.set(row.state, row.state_name);
      q('[data-bdm-loading]').hidden = true;
      q('[data-bdm-controls]').hidden = false;
      q('[data-bdm-results]').hidden = false;
      await render();
    } catch (error) {
      q('[data-bdm-loading]').textContent = error.message;
    }
  }

  q('[data-bdm-treated]').addEventListener('change', render);
  q('[data-bdm-reps]').addEventListener('change', render);
  q('[data-bdm-new-law]').addEventListener('click', () => { seed = (seed + 1) >>> 0; render(); });
  q('[data-bdm-download-csv]').addEventListener('click', () => current && download('bdm-cps-placebo-law.csv', csvForBdmPlacebo(rows, settings()), 'text/csv'));
  q('[data-bdm-download-do]').addEventListener('click', () => current && download('bdm-placebo-inference.do', stataDoFile('bdm-cps-placebo-law.csv'), 'text/plain'));
  q('[data-bdm-console]').addEventListener('click', () => {
    if (!current) return;
    const stamp = Date.now();
    const file = `bdm-cps-placebo-${stamp}.csv`;
    sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
      id: 'bdm-inference',
      csvName: file,
      csv: csvForBdmPlacebo(rows, settings()),
      doName: 'bdm-placebo-inference.do',
      doFile: stataDoFile(file),
      parameters: settings(),
    }));
    location.href = '/learn/econometrics-kit/Console/?practice=bdm-inference';
  });
  start();
}
