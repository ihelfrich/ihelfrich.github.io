import {
  analyzeNetworkInterference,
  DEFAULT_NETWORK_INTERFERENCE,
  generateNetworkInterferenceData,
  generatePotentialOutcomes,
  networkInterferenceCsv,
  networkInterferenceDoFile,
} from '../../lib/causal-practice/network-interference.mjs';

const root = document.querySelector('[data-network-interference]');
if (root) {
  const q = (selector) => root.querySelector(selector);
  let assignmentSeed = DEFAULT_NETWORK_INTERFERENCE.assignmentSeed;
  let selectedCluster = 1;
  let focusedUnit = 1;
  let rows = [];
  let analysis;
  let truth;
  const returnQuery = new URLSearchParams(location.search);
  const savedSeed = Number(returnQuery.get('seed'));
  if (returnQuery.has('seed') && Number.isInteger(savedSeed) && savedSeed >= 1 && savedSeed <= 0x7ffffffe)
    assignmentSeed = savedSeed;
  for (const [key, selector] of [
    ['direct', '[data-ni-direct]'],
    ['spillover', '[data-ni-spillover]'],
    ['interaction', '[data-ni-interaction]'],
  ]) {
    const input = q(selector);
    const raw = returnQuery.get(key);
    const value = Number(raw);
    if (raw !== null && Number.isFinite(value) && value >= Number(input.min) && value <= Number(input.max))
      input.value = raw;
  }
  const savedCluster = Number(returnQuery.get('cluster'));
  if (returnQuery.has('cluster') && Number.isInteger(savedCluster) && savedCluster >= 1 && savedCluster <= DEFAULT_NETWORK_INTERFERENCE.clusters)
    selectedCluster = savedCluster;

  const numericOptions = () => ({
    ...DEFAULT_NETWORK_INTERFERENCE,
    directEffect: Number(q('[data-ni-direct]').value),
    spilloverEffect: Number(q('[data-ni-spillover]').value),
    interaction: Number(q('[data-ni-interaction]').value),
    assignmentSeed,
  });
  const fmt = (number, digits = 3) => Number(number).toFixed(digits);
  const formatDifference = (a, b) => `${a >= b ? '+' : ''}${fmt(a - b)}`;
  const highMeans = (panel) => {
    const means = {};
    for (const key of ['0:0', '0:1', '1:0', '1:1']) {
      means[key] = panel.reduce((sum, unit) => sum + unit.outcomes[key], 0) / panel.length;
    }
    return means;
  };
  const contrasts = (means) => ({
    directLow: means['1:0'] - means['0:0'],
    directHigh: means['1:1'] - means['0:1'],
    spilloverAmongUntreated: means['0:1'] - means['0:0'],
    totalHighVsLow: means['1:1'] - means['0:0'],
  });

  function renderCells() {
    const labels = [
      ['0:0', 'Control · low peer exposure'],
      ['0:1', 'Control · high peer exposure'],
      ['1:0', 'Treated · low peer exposure'],
      ['1:1', 'Treated · high peer exposure'],
    ];
    q('[data-ni-cells]').innerHTML = `<table class="ni-cell-table"><thead><tr><th scope="col">Observed exposure</th><th scope="col">n</th><th scope="col">π</th><th scope="col">HT mean</th><th scope="col">Known mean</th></tr></thead><tbody>${labels.map(([key, label]) => {
      const cell = analysis.exposureCells[key];
      return `<tr><th scope="row">${label}</th><td>${cell.count}</td><td>${fmt(cell.probability, 4)}</td><td>${fmt(analysis.exposureMeans[key])}</td><td>${fmt(truth[key])}</td></tr>`;
    }).join('')}</tbody></table>`;
  }

  function renderContrasts() {
    const fitted = analysis.contrasts;
    const expected = contrasts(truth);
    const items = [
      ['Direct effect at low peer exposure', 'directLow'],
      ['Direct effect at high peer exposure', 'directHigh'],
      ['Spillover among untreated units', 'spilloverAmongUntreated'],
      ['Total: treated/high vs. control/low', 'totalHighVsLow'],
    ];
    q('[data-ni-contrasts]').innerHTML = `<table class="ni-contrast-table"><thead><tr><th scope="col">Target contrast</th><th scope="col">HT estimate</th><th scope="col">Known truth</th><th scope="col">Difference</th></tr></thead><tbody>${items.map(([label, key]) => `<tr><th scope="row">${label}</th><td>${fmt(fitted[key])}</td><td>${fmt(expected[key])}</td><td>${formatDifference(fitted[key], expected[key])}</td></tr>`).join('')}</tbody></table>`;
    q('[data-ni-naive]').textContent = `A simple treated-minus-control mean is ${formatDifference(analysis.naiveOwnTreatmentDifference, 0)} in this draw. It mixes own assignment with the peer exposures that happened to accompany it, so it does not isolate any one of the four targets above.`;
    q('[data-ni-feedback]').textContent = `The displayed HT estimates are unbiased over the stated assignment lottery for these fixed finite-population exposure means. One draw can be noisy. The known truth is shown because this is a simulation; a real study would not reveal it.`;
  }

  function renderNetwork() {
    const group = rows.filter((row) => row.cluster_id === selectedCluster);
    const units = new Map(group.map((row) => [row.unit_id, row]));
    const points = Array.from({ length: 8 }, (_, index) => {
      const b0 = index & 1;
      const b1 = (index >> 1) & 1;
      const b2 = (index >> 2) & 1;
      return { id: index + 1, x: 72 + b0 * 116 + b2 * 32, y: 54 + b1 * 108 - b2 * 28 };
    });
    const byId = new Map(points.map((point) => [point.id, point]));
    const peers = (row) => [row.peer1, row.peer2, row.peer3];
    const edges = [];
    for (const row of group) {
      for (const peer of peers(row)) {
        if (row.unit_id < peer) {
          const a = byId.get(row.unit_id);
          const b = byId.get(peer);
          const treatedEdge = row.treated || units.get(peer).treated;
          edges.push(`<line class="ni-edge${treatedEdge ? ' is-treated-peer' : ''}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" aria-hidden="true"/>`);
        }
      }
    }
    const focal = units.get(focusedUnit);
    const adjacent = new Set([focal.unit_id, ...peers(focal)]);
    const circles = points.map((point) => {
      const unit = units.get(point.id);
      const selected = point.id === focusedUnit;
      const related = adjacent.has(point.id);
      const aria = `Unit ${point.id}, ${unit.treated ? 'treated' : 'control'}, ${unit.treated_peers} of three peers treated, ${unit.high_peer ? 'high' : 'low'} peer exposure, outcome ${fmt(unit.outcome)}. Select to focus.`;
      return `<g class="ni-node ${unit.treated ? 'is-treated' : 'is-control'}${unit.high_peer ? ' is-high' : ''}${related ? ' is-related' : ''}${selected ? ' is-focused' : ''}" role="button" tabindex="0" aria-label="${aria}" aria-pressed="${selected}" data-ni-unit="${point.id}"><circle cx="${point.x}" cy="${point.y}" r="19"/><text x="${point.x}" y="${point.y}">${point.id}</text><text class="ni-unit-tag" x="${point.x}" y="${point.y + 31}">k=${unit.treated_peers}</text></g>`;
    }).join('');
    q('[data-ni-network]').innerHTML = `<svg viewBox="0 0 270 205" role="group" aria-label="Cube network for community ${selectedCluster}">${edges.join('')}${circles}</svg>`;
    const focusPeers = peers(focal).map((id) => `${id}${units.get(id).treated ? ' (treated)' : ' (control)'}`).join(', ');
    q('[data-ni-network-caption]').textContent = `Community ${selectedCluster}. Unit ${focusedUnit} is ${focal.treated ? 'treated' : 'a control'}, with ${focal.treated_peers} of its three peers treated (${focusPeers}). Its peer exposure is ${focal.high_peer ? 'high' : 'low'}; observed outcome = ${fmt(focal.outcome)}. Select or focus a vertex and press Enter to inspect it.`;
    root.querySelectorAll('[data-ni-unit]').forEach((node) => {
      const select = () => {
        focusedUnit = Number(node.dataset.niUnit);
        renderNetwork();
      };
      node.addEventListener('click', select);
      node.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select();
        }
      });
    });
  }

  function render() {
    const options = numericOptions();
    rows = generateNetworkInterferenceData(options);
    analysis = analyzeNetworkInterference(rows);
    truth = highMeans(generatePotentialOutcomes(options));
    q('[data-ni-direct-value]').textContent = fmt(options.directEffect, 2);
    q('[data-ni-spillover-value]').textContent = fmt(options.spilloverEffect, 2);
    q('[data-ni-interaction-value]').textContent = fmt(options.interaction, 2);
    q('[data-ni-seed]').textContent = `Assignment seed ${assignmentSeed}`;
    renderCells();
    renderContrasts();
    renderNetwork();
  }

  function currentDoFile() {
    return networkInterferenceDoFile(`network-interference-${assignmentSeed}.csv`);
  }
  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const clusterSelect = q('[data-ni-cluster]');
  clusterSelect.innerHTML = Array.from({ length: DEFAULT_NETWORK_INTERFERENCE.clusters }, (_, i) => `<option value="${i + 1}">Community ${i + 1}</option>`).join('');
  clusterSelect.value = String(selectedCluster);
  clusterSelect.addEventListener('change', () => {
    selectedCluster = Number(clusterSelect.value);
    focusedUnit = 1;
    renderNetwork();
  });
  for (const selector of ['[data-ni-direct]', '[data-ni-spillover]', '[data-ni-interaction]']) {
    q(selector).addEventListener('input', render);
  }
  q('[data-ni-redraw]').addEventListener('click', () => {
    assignmentSeed = assignmentSeed >= 0x7ffffffe ? 1 : assignmentSeed + 1;
    render();
  });
  q('[data-ni-download-csv]').addEventListener('click', () => download(`network-interference-${assignmentSeed}.csv`, networkInterferenceCsv(rows), 'text/csv;charset=utf-8'));
  q('[data-ni-download-do]').addEventListener('click', () => download(`network-interference-${assignmentSeed}.do`, currentDoFile(), 'text/plain;charset=utf-8'));
  q('[data-ni-console]').addEventListener('click', () => {
    const state = numericOptions();
    const returnPath = `/econometrics/practice/network-interference/?${new URLSearchParams({
      seed: String(assignmentSeed),
      direct: q('[data-ni-direct]').value,
      spillover: q('[data-ni-spillover]').value,
      interaction: q('[data-ni-interaction]').value,
      cluster: String(selectedCluster),
    })}`;
    try {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
        id: 'network-interference',
        csv: networkInterferenceCsv(rows),
        csvName: `network-interference-${assignmentSeed}.csv`,
        doFile: currentDoFile(),
        doName: `network-interference-${assignmentSeed}.do`,
        parameters: state,
        returnPath,
      }));
      location.href = `/learn/econometrics-kit/Console/?practice=network-interference`;
    } catch {
      q('[data-ni-feedback]').textContent = 'This browser could not hold the sample for Console. Download this assignment and its analysis script below, then open both files in Console.';
    }
  });
  render();
}
