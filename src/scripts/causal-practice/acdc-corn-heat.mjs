const root = document.querySelector('[data-acdc-corn-heat]');

if (root) {
  const q = (selector) => root.querySelector(selector);
  const saved = new URLSearchParams(location.search);
  const thresholdControl = q('[data-acdc-threshold]');
  const countyEffectsControl = q('[data-acdc-county-fe]');
  if (['28.5', '29.5', '30.5'].includes(saved.get('heat')))
    thresholdControl.value = saved.get('heat');
  if (saved.get('county_fe') === '0' || saved.get('county_fe') === '1')
    countyEffectsControl.checked = saved.get('county_fe') === '1';
  const fmt = (value, digits = 3) => Number.isFinite(value) ? value.toFixed(digits) : 'not estimated';
  const parse = (text) => {
    const [header, ...lines] = text.trim().split(/\r?\n/);
    const names = header.split(',');
    return lines.map(line => {
      const values = line.split(',');
      return Object.fromEntries(names.map((name, index) => {
        const value = values[index]?.trim() ?? '';
        return [name, value === '' ? NaN : Number(value)];
      }));
    });
  };
  const solve = (matrix, vector) => {
    const n = vector.length;
    const a = matrix.map((row, index) => [...row, vector[index]]);
    for (let column = 0; column < n; column += 1) {
      let pivot = column;
      for (let row = column + 1; row < n; row += 1) {
        if (Math.abs(a[row][column]) > Math.abs(a[pivot][column])) pivot = row;
      }
      if (Math.abs(a[pivot][column]) < 1e-10) throw new Error('The selected specification is not identified in this sample.');
      [a[column], a[pivot]] = [a[pivot], a[column]];
      const scale = a[column][column];
      for (let j = column; j <= n; j += 1) a[column][j] /= scale;
      for (let row = 0; row < n; row += 1) {
        if (row === column) continue;
        const factor = a[row][column];
        for (let j = column; j <= n; j += 1) a[row][j] -= factor * a[column][j];
      }
    }
    return a.map(row => row[n]);
  };
  const inverse = (matrix) => {
    const n = matrix.length;
    const inverseColumns = [];
    for (let column = 0; column < n; column += 1) {
      const unit = Array(n).fill(0); unit[column] = 1;
      inverseColumns.push(solve(matrix, unit));
    }
    return matrix.map((_, row) => inverseColumns.map(column => column[row]));
  };
  const heatTerms = (row, threshold) => {
    const low = row.heat_20p5_28p5_days;
    const bin29 = row.heat_28p5_29p5_days;
    const bin30 = row.heat_29p5_30p5_days;
    const above = row.heat_ge30p5_days;
    if (threshold === '28.5') return [bin29 + bin30 + above, low];
    if (threshold === '30.5') return [above, low + bin29 + bin30];
    return [bin30 + above, low + bin29];
  };
  const groupsFor = (rows, key) => {
    const groups = new Map();
    rows.forEach((row, index) => {
      const group = String(row[key]);
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(index);
    });
    return [...groups.values()];
  };
  const demean = (columns, groups) => {
    for (const indices of groups) {
      const means = columns.map(column => indices.reduce((sum, index) => sum + column[index], 0) / indices.length);
      for (const index of indices) columns.forEach((column, j) => { column[index] -= means[j]; });
    }
  };
  const analyze = (rows, threshold, countyEffects) => {
    const terms = rows.map(row => {
      const [hot, warm] = heatTerms(row, threshold);
      const rain = row.precip_mm / 100;
      return [hot, warm, rain, rain * rain, hot * row.late_period, warm * row.late_period];
    });
    const columns = [rows.map(row => row.corn_yield_bu_acre), ...terms[0].map((_, j) => terms.map(row => row[j]))];
    const effects = [groupsFor(rows, 'year')];
    if (countyEffects) effects.push(groupsFor(rows, 'county_fips'));
    for (let iteration = 0; iteration < 160; iteration += 1) effects.forEach(groups => demean(columns, groups));
    const k = columns.length - 1;
    const xtx = Array.from({ length: k }, () => Array(k).fill(0));
    const xty = Array(k).fill(0);
    for (let i = 0; i < rows.length; i += 1) {
      for (let a = 0; a < k; a += 1) {
        const x = columns[a + 1][i];
        xty[a] += x * columns[0][i];
        for (let b = 0; b < k; b += 1) xtx[a][b] += x * columns[b + 1][i];
      }
    }
    const beta = solve(xtx, xty);
    const bread = inverse(xtx);
    const clusters = new Map();
    for (let i = 0; i < rows.length; i += 1) {
      const residual = columns[0][i] - beta.reduce((sum, value, j) => sum + value * columns[j + 1][i], 0);
      const score = beta.map((_, j) => columns[j + 1][i] * residual);
      const cluster = String(rows[i].state_fips);
      if (!clusters.has(cluster)) clusters.set(cluster, Array(k).fill(0));
      score.forEach((value, j) => { clusters.get(cluster)[j] += value; });
    }
    const meat = Array.from({ length: k }, () => Array(k).fill(0));
    for (const score of clusters.values()) {
      for (let a = 0; a < k; a += 1) for (let b = 0; b < k; b += 1) meat[a][b] += score[a] * score[b];
    }
    const breadMeat = bread.map(row => meat.map((_, j) => row.reduce((sum, value, i) => sum + value * meat[i][j], 0)));
    const covariance = breadMeat.map(row => row.map((_, j) => row.reduce((sum, value, i) => sum + value * bread[i][j], 0)));
    const se = covariance.map((row, j) => Math.sqrt(Math.max(0, row[j])));
    const lateVariance = covariance[0][0] + covariance[4][4] + 2 * covariance[0][4];
    return {
      n: rows.length,
      counties: new Set(rows.map(row => row.county_fips)).size,
      clusters: clusters.size,
      earlyHot: beta[0], earlyHotSe: se[0],
      hotChange: beta[4], hotChangeSe: se[4],
      lateHot: beta[0] + beta[4], lateHotSe: Math.sqrt(Math.max(0, lateVariance)),
      earlyWarm: beta[1], lateWarm: beta[1] + beta[5],
    };
  };
  const chart = (rows, threshold) => {
    const ordered = rows.map(row => ({ row, hot: heatTerms(row, threshold)[0] })).sort((a, b) => a.hot - b.hot);
    const bins = Array.from({ length: 10 }, (_, decile) => {
      const start = Math.floor(decile * ordered.length / 10);
      const stop = Math.floor((decile + 1) * ordered.length / 10);
      const part = ordered.slice(start, Math.max(start + 1, stop));
      return {
        hot: part.reduce((sum, item) => sum + item.hot, 0) / part.length,
        yield: part.reduce((sum, item) => sum + item.row.corn_yield_bu_acre, 0) / part.length,
      };
    });
    const width = 680, height = 310, left = 62, right = 24, top = 18, bottom = 50;
    const maxX = Math.max(1, ...bins.map(bin => bin.hot)) * 1.05;
    const maxY = Math.ceil(Math.max(...bins.map(bin => bin.yield)) / 50) * 50;
    const minY = 0;
    const x = value => left + value / maxX * (width - left - right);
    const y = value => top + (1 - (value - minY) / (maxY - minY)) * (height - top - bottom);
    const grid = [0, .25, .5, .75, 1].map(fraction => {
      const value = minY + fraction * (maxY - minY);
      return `<line x1="${left}" x2="${width-right}" y1="${y(value)}" y2="${y(value)}" stroke="#d4d8d2"/><text x="${left-8}" y="${y(value)+4}" text-anchor="end" font-size="12" fill="#4a524c">${Math.round(value)}</text>`;
    }).join('');
    const points = bins.map(bin => `${x(bin.hot)},${y(bin.yield)}`).join(' ');
    const dots = bins.map((bin, i) => `<circle cx="${x(bin.hot)}" cy="${y(bin.yield)}" r="6" fill="#216c5b"><title>Heat decile ${i + 1}: ${bin.hot.toFixed(1)} high-heat exposure days; mean yield ${bin.yield.toFixed(1)} bushels per acre</title></circle>`).join('');
    q('[data-acdc-heat-chart]').innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="acdc-chart-title acdc-chart-desc"><title id="acdc-chart-title">Raw county-year corn yields by high-heat exposure decile</title><desc id="acdc-chart-desc">Mean corn yields and high-heat exposure days in ten equal-count bins of the browser panel sample. These unadjusted averages do not remove county or year effects.</desc>${grid}<polyline points="${points}" fill="none" stroke="#216c5b" stroke-width="3"/>${dots}<text x="${(left+width-right)/2}" y="${height-8}" text-anchor="middle" font-size="13" fill="#26302a">High-heat exposure days (Apr–Oct)</text><text transform="translate(17 ${(height-top-bottom)/2+top}) rotate(-90)" text-anchor="middle" font-size="13" fill="#26302a">Mean corn yield (bu/ac)</text></svg>`;
  };
  const csvFor = rows => `${Object.keys(rows[0]).join(',')}\n${rows.map(row => Object.values(row).map(value => Number.isFinite(value) ? value : '').join(',')).join('\n')}\n`;
  const doFileFor = (threshold, countyEffects) => {
    const hot = threshold === '28.5'
      ? 'heat_28p5_29p5_days + heat_29p5_30p5_days + heat_ge30p5_days'
      : threshold === '30.5' ? 'heat_ge30p5_days' : 'heat_29p5_30p5_days + heat_ge30p5_days';
    const warm = threshold === '28.5'
      ? 'heat_20p5_28p5_days'
      : threshold === '30.5' ? 'heat_20p5_28p5_days + heat_28p5_29p5_days + heat_29p5_30p5_days'
        : 'heat_20p5_28p5_days + heat_28p5_29p5_days';
    const command = countyEffects
      ? 'areg corn_yield_bu_acre c.hot_days c.warm_days precip_100 precip_100_sq c.hot_days#i.late_period c.warm_days#i.late_period i.year, absorb(county_fips) vce(cluster state_fips)'
      : 'regress corn_yield_bu_acre c.hot_days c.warm_days precip_100 precip_100_sq c.hot_days#i.late_period c.warm_days#i.late_period i.year, vce(cluster state_fips)';
    return [
      'import delimited using "acdc-corn-heat-current.csv", clear asdouble',
      'isid county_fips year',
      `generate hot_days = ${hot}`,
      `generate warm_days = ${warm}`,
      'generate precip_100 = precip_mm / 100',
      'generate precip_100_sq = precip_100^2',
      `* Late period is fixed at 1998–2015; selected heat boundary: ${threshold} C`,
      `* County fixed effects ${countyEffects ? 'are included' : 'are omitted'}; year effects are included.`,
      command,
    ].join('\n') + '\n';
  };
  const download = (name, content, type) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  let rows = [];
  const render = () => {
    try {
      const threshold = q('[data-acdc-threshold]').value;
      const countyEffects = q('[data-acdc-county-fe]').checked;
      const fit = analyze(rows, threshold, countyEffects);
      q('[data-acdc-n]').textContent = fit.n.toLocaleString();
      q('[data-acdc-clusters]').textContent = `${fit.clusters} states`;
      q('[data-acdc-early]').textContent = `${fmt(fit.earlyHot)} bu/ac per hot day (CR0 SE ${fmt(fit.earlyHotSe)})`;
      q('[data-acdc-change]').textContent = `${fmt(fit.hotChange)} bu/ac (CR0 SE ${fmt(fit.hotChangeSe)})`;
      q('[data-acdc-late]').textContent = `${fmt(fit.lateHot)} bu/ac per hot day (CR0 SE ${fmt(fit.lateHotSe)})`;
      q('[data-acdc-warm]').textContent = `${fmt(fit.earlyWarm)} early · ${fmt(fit.lateWarm)} late`;
      const ciLow = fit.hotChange - 1.96 * fit.hotChangeSe;
      const ciHigh = fit.hotChange + 1.96 * fit.hotChangeSe;
      q('[data-acdc-interpretation]').textContent = `The estimated change in the high-heat slope is ${fmt(fit.hotChange)} bushels per acre per exposure day; its approximate 95% CR0 interval is [${fmt(ciLow)}, ${fmt(ciHigh)}]. The interval ${ciLow <= 0 && ciHigh >= 0 ? 'includes zero' : 'does not include zero'} in this sample. That describes a difference between periods; it does not isolate farmer adaptation.`;
      q('[data-acdc-model-note]').textContent = countyEffects
        ? 'County and year fixed effects use within-county changes net of shocks common to each year. Standard errors use state clusters and an uncorrected CR0 sandwich in this browser display; the statistical package Console supplies its finite-sample adjustment.'
        : 'This version keeps year effects but omits county effects, so permanent differences between corn counties also contribute. Compare it with the within-county estimate; the change shows why a pooled association answers a different question.';
      q('[data-acdc-error]').textContent = '';
      chart(rows, threshold);
      root.dataset.currentRows = String(fit.n);
    } catch (error) {
      q('[data-acdc-error]').textContent = error.message;
    }
  };
  const transfer = () => {
    const threshold = thresholdControl.value;
    const countyEffects = countyEffectsControl.checked;
    const returnQuery = new URLSearchParams({ heat: threshold, county_fe: countyEffects ? '1' : '0' });
    sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
      id: 'acdc-corn-heat', csvName: 'acdc-corn-heat-current.csv', csv: csvFor(rows),
      doName: 'acdc-corn-heat-current.do', doFile: doFileFor(threshold, countyEffects),
      parameters: { heatThresholdC: threshold, countyFixedEffects: countyEffects, latePeriodStart: 1998 },
      returnPath: `/econometrics/practice/corn-heat/?${returnQuery}`,
    }));
    location.href = '/learn/econometrics-kit/Console/?practice=acdc-corn-heat';
  };
  q('[data-acdc-threshold]').addEventListener('change', render);
  q('[data-acdc-county-fe]').addEventListener('change', render);
  q('[data-acdc-csv]').addEventListener('click', () => download('acdc-corn-heat-current.csv', csvFor(rows), 'text/csv'));
  q('[data-acdc-do]').addEventListener('click', () => download('acdc-corn-heat-current.do', doFileFor(q('[data-acdc-threshold]').value, q('[data-acdc-county-fe]').checked), 'text/plain'));
  q('[data-acdc-console]').addEventListener('click', transfer);
  fetch('/data/causal-practice/acdc-corn-heat-v1.csv')
    .then(response => { if (!response.ok) throw new Error(`Dataset request failed (${response.status}).`); return response.text(); })
    .then(text => {
      rows = parse(text);
      if (!rows.length) throw new Error('The panel data file is empty.');
      render();
      const consoleButton = q('[data-acdc-console]');
      consoleButton.textContent = 'Open this panel in Econometrics Kit command workspace ↗';
      consoleButton.disabled = false;
    })
    .catch(error => { q('[data-acdc-error]').textContent = error.message; });
}
