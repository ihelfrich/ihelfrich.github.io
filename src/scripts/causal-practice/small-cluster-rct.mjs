import {
  analyzeSmallClusterExperiment,
  csvForSmallCluster,
  drawClusterAssignment,
  parseSmallClusterCsv,
  smallClusterDoFile,
} from '../../lib/causal-practice/small-cluster-rct.mjs';

const root = document.querySelector('[data-small-cluster]');
if (root) {
  const $ = (name) => root.querySelector(`[data-small-cluster-${name}]`);
  const loading = $('loading');
  const controls = $('controls');
  const results = $('results');
  const status = $('status');
  const countSelect = $('treated-count');
  const seedInput = $('seed');
  let rows = [];
  let clusters = [];
  let assignment = [];
  let state = null;

  const pct = (value) => `${(100 * value).toFixed(1)}%`;
  const pText = (value) => value < 0.001 ? '<0.001' : value.toFixed(3);
  const number = (value, places = 3) => Number(value).toFixed(places);
  const assignmentText = (ids) => ids.map((id) => `S${id}`).join(', ');
  function histogram(data, selected) {
    const width = 700, height = 310, left = 56, right = 22, top = 20, bottom = 48;
    const values = data.map((item) => item.estimate);
    const lo = Math.min(...values), hi = Math.max(...values);
    const span = Math.max(hi - lo, 0.01);
    const pad = span * 0.06;
    const xMin = lo - pad, xMax = hi + pad;
    const bins = 12;
    const counts = Array(bins).fill(0);
    values.forEach((value) => counts[Math.min(bins - 1, Math.floor(((value - xMin) / (xMax - xMin)) * bins))]++);
    const plotW = width - left - right, plotH = height - top - bottom;
    const maxCount = Math.max(...counts);
    const x = (value) => left + ((value - xMin) / (xMax - xMin)) * plotW;
    const y = (value) => top + plotH - (value / maxCount) * plotH;
    const bars = counts.map((count, i) => {
      const x0 = left + (i / bins) * plotW + 2;
      const w = plotW / bins - 4;
      return `<rect x="${x0.toFixed(1)}" y="${y(count).toFixed(1)}" width="${w.toFixed(1)}" height="${(top + plotH - y(count)).toFixed(1)}" rx="2" fill="#b8c7cc"><title>${count} assignments</title></rect>`;
    }).join('');
    const zeroX = x(0);
    const selectedX = x(selected);
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="sc-hist-title sc-hist-desc" xmlns="http://www.w3.org/2000/svg"><title id="sc-hist-title">Exact randomization distribution</title><desc id="sc-hist-desc">Difference-in-means estimates from all ${data.length} possible assignments, with a line at zero and the selected estimate marked.</desc><line x1="${left}" y1="${top + plotH}" x2="${width - right}" y2="${top + plotH}" stroke="#263238"/><line x1="${zeroX}" y1="${top}" x2="${zeroX}" y2="${top + plotH}" stroke="#52646b" stroke-dasharray="5 5"/>${bars}<line x1="${selectedX}" y1="${top}" x2="${selectedX}" y2="${top + plotH}" stroke="#b44328" stroke-width="3"/><text x="${left}" y="${height - 14}" font-size="13" fill="#263238">Lower estimate</text><text x="${width - right}" y="${height - 14}" text-anchor="end" font-size="13" fill="#263238">Higher estimate</text><text x="${selectedX}" y="${top + 14}" text-anchor="middle" font-size="12" fill="#8a2d1e">selected</text></svg>`;
  }

  function clusterPlot(summary, treated) {
    const width = 700, height = 310, left = 58, right = 26, top = 24, bottom = 52;
    const means = summary.clusterMeans;
    const lo0 = Math.min(...means.map((item) => item.outcomeMean));
    const hi0 = Math.max(...means.map((item) => item.outcomeMean));
    const pad = Math.max((hi0 - lo0) * 0.2, 0.75);
    const lo = lo0 - pad, hi = hi0 + pad;
    const plotW = width - left - right, plotH = height - top - bottom;
    const y = (value) => top + plotH - ((value - lo) / (hi - lo)) * plotH;
    const marks = means.map((item, i) => {
      const x = left + ((i + 0.5) / means.length) * plotW;
      const isTreated = treated.has(item.school_id);
      const color = isTreated ? '#b44328' : '#1c6670';
      return `<line x1="${x}" y1="${top}" x2="${x}" y2="${top + plotH}" stroke="#e4e8e9"/><circle cx="${x}" cy="${y(item.outcomeMean)}" r="8" fill="${color}"><title>School ${item.school_id}: mean outcome ${number(item.outcomeMean, 2)}; ${isTreated ? 'treated' : 'control'}</title></circle><text x="${x}" y="${height - 30}" text-anchor="middle" font-size="13" fill="#263238">S${item.school_id}</text>`;
    }).join('');
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="sc-cluster-title sc-cluster-desc" xmlns="http://www.w3.org/2000/svg"><title id="sc-cluster-title">School mean outcomes under the selected allocation</title><desc id="sc-cluster-desc">One dot per school. Rust dots are assigned treatment; teal dots are controls. Student outcomes are fixed under the sharp null.</desc><line x1="${left}" y1="${top + plotH}" x2="${width - right}" y2="${top + plotH}" stroke="#263238"/>${marks}<circle cx="${left + 7}" cy="${height - 12}" r="5" fill="#b44328"/><text x="${left + 18}" y="${height - 8}" font-size="12">Assigned treatment</text><circle cx="${left + 164}" cy="${height - 12}" r="5" fill="#1c6670"/><text x="${left + 175}" y="${height - 8}" font-size="12">Comparison schools</text></svg>`;
  }

  function update() {
    const result = analyzeSmallClusterExperiment(rows, assignment);
    const summary = state;
    const treatedSet = new Set(assignment);
    $('assignment').textContent = assignmentText(assignment);
    $('assignment-count').textContent = `${result.assignmentCount.toLocaleString()} possible assignments`;
    $('estimate').textContent = number(result.estimate);
    $('estimate-note').textContent = `Difference in mean outcome · ${result.observations} students`;
    $('iid').textContent = number(result.iidSe);
    $('iid-note').textContent = `SE · p = ${pText(result.iidP)} · uses ${result.observations} rows as independent`;
    $('hc1').textContent = number(result.hc1Se);
    $('hc1-note').textContent = `SE · p = ${pText(result.hc1P)} · heteroskedasticity only`;
    $('cluster').textContent = number(result.clusterSe);
    $('cluster-note').textContent = `CR1 SE · t(${result.dfCluster}) p = ${pText(result.clusterP)} · ${result.clusters} clusters`;
    $('ri').textContent = pText(result.riP);
    $('ri-note').textContent = `Exact two-sided sharp-null p · ${result.assignmentCount} allocations`;
    $('treated-g').textContent = `${result.treatedClusters} treated / ${result.controlClusters} comparison`;
    $('cr1-rate').textContent = `${Math.round(result.rejectionRates.clusterCR1 * result.assignmentCount)}/${result.assignmentCount} = ${pct(result.rejectionRates.clusterCR1)}`;
    $('ri-rate').textContent = `${Math.round(result.rejectionRates.exactRI * result.assignmentCount)}/${result.assignmentCount} = ${pct(result.rejectionRates.exactRI)}`;
    $('cluster-plot').innerHTML = clusterPlot(summary, treatedSet);
    $('histogram').innerHTML = histogram(result.assignments, result.estimate);
    $('result-note').textContent = `For these fixed null outcomes and this complete-randomization support, the CR1 t test rejects in ${Math.round(result.rejectionRates.clusterCR1 * result.assignmentCount)} of ${result.assignmentCount} allocations; the exact Fisher test rejects in ${Math.round(result.rejectionRates.exactRI * result.assignmentCount)}. This conditional comparison is specific to this generated outcome panel.`;
    $('current-assignment-csv').disabled = false;
    $('load-console').disabled = false;
    $('status').textContent = `Updated from the ${result.assignmentCount} allowable school-level assignments.`;
  }

  function selectedFromRows() {
    return clusters.filter((id) => rows.some((row) => row.school_id === id && row.treated === 1));
  }

  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  countSelect.addEventListener('change', () => {
    const nextSeed = Number(seedInput.value);
    assignment = drawClusterAssignment(clusters, Number(countSelect.value), nextSeed);
    update();
  });
  $('draw').addEventListener('click', () => {
    const nextSeed = Number(seedInput.value);
    if (!Number.isInteger(nextSeed) || nextSeed < 0 || nextSeed >= 0xffffffff) {
      status.textContent = 'Enter an integer seed from 0 to 4,294,967,294.';
      return;
    }
    assignment = drawClusterAssignment(clusters, Number(countSelect.value), nextSeed);
    seedInput.value = String(nextSeed + 1);
    update();
  });
  $('current-assignment-csv').addEventListener('click', () => {
    download('small-cluster-rct-assignment.csv', csvForSmallCluster(rows, assignment), 'text/csv');
  });
  $('load-console').addEventListener('click', () => {
    const csv = csvForSmallCluster(rows, assignment);
    const doFile = smallClusterDoFile('small-cluster-rct-assignment.csv');
    try {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
        id: 'small-cluster-rct', csv, csvName: 'small-cluster-rct-assignment.csv',
        doFile, doName: 'small-cluster-rct-assignment.do',
      }));
      location.href = '/learn/econometrics-kit/Console/?practice=small-cluster-rct';
    } catch (error) {
      status.textContent = `Could not prepare the Console handoff: ${String(error?.message || error)}`;
    }
  });

  fetch('/data/causal-practice/small-cluster-rct-known-truth-v1.csv')
    .then((response) => { if (!response.ok) throw new Error(`Hosted data returned ${response.status}.`); return response.text(); })
    .then((csv) => {
      rows = parseSmallClusterCsv(csv);
      clusters = [...new Set(rows.map((row) => row.school_id))].sort((a, b) => a - b);
      const summary = { clusterMeans: clusters.map((school_id) => {
        const group = rows.filter((row) => row.school_id === school_id);
        return { school_id, outcomeMean: group.reduce((sum, row) => sum + row.outcome, 0) / group.length };
      }) };
      state = summary;
      assignment = selectedFromRows();
      countSelect.value = String(assignment.length);
      loading.hidden = true;
      controls.hidden = false;
      results.hidden = false;
      update();
    })
    .catch((error) => {
      loading.textContent = 'The practice data could not be loaded. Use the hosted CSV link below or reload this page.';
      status.textContent = String(error?.message || error);
    });
}
