const root = document.querySelector('[data-acs-selection]');
if (root) {
  const q = (selector) => root.querySelector(selector);
  const fmt = (value, digits = 3) => Number.isFinite(value) ? value.toFixed(digits) : 'not estimated';
  const normalPdf = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
  const normalCdf = (x) => {
    const sign = x < 0 ? -1 : 1;
    const z = Math.abs(x) / Math.sqrt(2);
    const t = 1 / (1 + 0.3275911 * z);
    const erf = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-z * z);
    return 0.5 * (1 + sign * erf);
  };
  const solve = (matrix, vector) => {
    const n = vector.length;
    const a = matrix.map((row, i) => [...row, vector[i]]);
    for (let col = 0; col < n; col += 1) {
      let pivot = col;
      for (let row = col + 1; row < n; row += 1) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
      if (Math.abs(a[pivot][col]) < 1e-11) throw new Error('The selected sample does not identify every coefficient in this specification.');
      [a[col], a[pivot]] = [a[pivot], a[col]];
      const scale = a[col][col];
      for (let j = col; j <= n; j += 1) a[col][j] /= scale;
      for (let row = 0; row < n; row += 1) {
        if (row === col) continue;
        const factor = a[row][col];
        for (let j = col; j <= n; j += 1) a[row][j] -= factor * a[col][j];
      }
    }
    return a.map(row => row[n]);
  };
  const ols = (rows, features) => {
    const k = features[0].length;
    const xtx = Array.from({ length: k }, () => Array(k).fill(0));
    const xty = Array(k).fill(0);
    for (let i = 0; i < rows.length; i += 1) {
      const x = features[i], y = rows[i].ln_wage;
      for (let a = 0; a < k; a += 1) {
        xty[a] += x[a] * y;
        for (let b = 0; b < k; b += 1) xtx[a][b] += x[a] * x[b];
      }
    }
    return solve(xtx, xty);
  };
  const outcomeX = (r) => [1, (r.age - 40) / 10, ((r.age - 40) / 10) ** 2, ...[2, 3, 4, 5, 6].map(level => +(r.education === level)), r.female];
  const selectionX = (r, includeMarried) => [...outcomeX(r).slice(0, 9), ...(includeMarried ? [r.married] : [])];
  const estimate = (rows, includeMarried) => {
    const z = rows.map(r => selectionX(r, includeMarried));
    const y = rows.map(r => r.selected);
    const k = z[0].length;
    let gamma = Array(k).fill(0);
    let converged = false;
    for (let iteration = 0; iteration < 80; iteration += 1) {
      const info = Array.from({ length: k }, () => Array(k).fill(0));
      const score = Array(k).fill(0);
      for (let i = 0; i < rows.length; i += 1) {
        const eta = Math.max(-8, Math.min(8, z[i].reduce((sum, value, j) => sum + value * gamma[j], 0)));
        const p = Math.max(1e-9, Math.min(1 - 1e-9, normalCdf(eta)));
        const d = normalPdf(eta);
        const w = (d * d) / (p * (1 - p));
        const residual = d * (y[i] - p) / (p * (1 - p));
        for (let a = 0; a < k; a += 1) {
          score[a] += z[i][a] * residual;
          for (let b = 0; b < k; b += 1) info[a][b] += w * z[i][a] * z[i][b];
        }
      }
      const delta = solve(info, score);
      gamma = gamma.map((value, i) => value + delta[i]);
      if (Math.max(...delta.map(Math.abs)) < 1e-7) { converged = true; break; }
    }
    if (!converged) throw new Error('The selection probit did not converge. Try a broader age range or a different selection equation.');
    const selected = rows.filter(r => r.selected === 1);
    const lambdas = selected.map(r => {
      const x = selectionX(r, includeMarried);
      const eta = Math.max(-8, Math.min(8, x.reduce((sum, value, j) => sum + value * gamma[j], 0)));
      return normalPdf(eta) / Math.max(normalCdf(eta), 1e-12);
    });
    const plain = ols(selected, selected.map(outcomeX));
    const corrected = ols(selected, selected.map((r, i) => [...outcomeX(r), lambdas[i]]));
    const weightTotal = rows.reduce((sum, r) => sum + r.sample_weight, 0);
    const weightedSelected = rows.reduce((sum, r) => sum + r.sample_weight * r.selected, 0);
    const educationGap = beta => beta[6] - beta[3];
    return {
      n: rows.length, selected: selected.length,
      selectedRate: weightedSelected / weightTotal,
      olsGap: educationGap(plain), heckmanGap: educationGap(corrected),
      lambda: corrected[corrected.length - 1],
      gamma, lambdaValues: lambdas, converged,
    };
  };
  let rows = [];
  const parse = (text) => {
    const [headerLine, ...lines] = text.trim().split(/\r?\n/);
    const headers = headerLine.split(',');
    return lines.map(line => {
      const values = line.split(',');
      const row = Object.fromEntries(headers.map((key, i) => [key, values[i] === '' ? NaN : Number(values[i])]));
      return row;
    });
  };
  const sampleFor = () => {
    const range = q('[data-acs-age]').value;
    if (range === '25-39') return rows.filter(r => r.age <= 39);
    if (range === '40-54') return rows.filter(r => r.age >= 40);
    return rows;
  };
  const chart = (subset) => {
    const bins = [[25, 34], [35, 44], [45, 54]].map(([lo, hi]) => {
      const group = subset.filter(r => r.age >= lo && r.age <= hi);
      const total = group.reduce((s, r) => s + r.sample_weight, 0);
      const selected = group.reduce((s, r) => s + r.sample_weight * r.selected, 0);
      return { label: `${lo}–${hi}`, rate: total ? selected / total : NaN, n: group.length };
    });
    const width = 620, height = 250, left = 54, right = 24, top = 18, bottom = 42;
    const y = value => top + (1 - value) * (height - top - bottom);
    const x = i => left + i * ((width - left - right) / (bins.length - 1));
    const grid = [0, .25, .5, .75, 1].map(v => `<line x1="${left}" x2="${width-right}" y1="${y(v)}" y2="${y(v)}" stroke="#d4d8d2"/><text x="${left-9}" y="${y(v)+4}" text-anchor="end" font-size="12" fill="#4a524c">${Math.round(v*100)}%</text>`).join('');
    const observed = bins.map((bin, i) => ({ ...bin, index: i })).filter(bin => Number.isFinite(bin.rate));
    const points = observed.map(bin => `${x(bin.index)},${y(bin.rate)}`).join(' ');
    const dots = bins.map((bin, i) => {
      const value = Number.isFinite(bin.rate) ? `<circle cx="${x(i)}" cy="${y(bin.rate)}" r="7" fill="#216c5b"><title>Ages ${bin.label}: ${(100*bin.rate).toFixed(1)}% weighted wage observation; ${bin.n.toLocaleString()} sample rows</title></circle><text x="${x(i)}" y="${y(bin.rate)-12}" text-anchor="middle" font-size="12" fill="#26302a">${(100*bin.rate).toFixed(1)}%</text>` : `<text x="${x(i)}" y="${height-52}" text-anchor="middle" font-size="12" fill="#626a63">no rows</text>`;
      return `${value}<text x="${x(i)}" y="${height-14}" text-anchor="middle" font-size="13" fill="#26302a">${bin.label}</text>`;
    }).join('');
    q('[data-acs-chart]').innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="acs-chart-title acs-chart-desc"><title id="acs-chart-title">Weighted share with observed positive wage income by age group</title><desc id="acs-chart-desc">Selection rates for ages 25 to 34, 35 to 44, and 45 to 54 in the selected age range.</desc>${grid}<polyline points="${points}" fill="none" stroke="#216c5b" stroke-width="3"/>${dots}</svg>`;
  };
  const render = () => {
    try {
      const subset = sampleFor();
      const includeMarried = q('[data-acs-exclusion]').checked;
      const result = estimate(subset, includeMarried);
      q('[data-acs-n]').textContent = `${result.selected.toLocaleString()} / ${result.n.toLocaleString()}`;
      q('[data-acs-rate]').textContent = `${(100 * result.selectedRate).toFixed(1)}%`;
      q('[data-acs-ols]').textContent = `${fmt(result.olsGap)} log points (${fmt((Math.exp(result.olsGap)-1)*100, 1)}%)`;
      q('[data-acs-heckman]').textContent = `${fmt(result.heckmanGap)} log points (${fmt((Math.exp(result.heckmanGap)-1)*100, 1)}%)`;
      q('[data-acs-lambda]').textContent = fmt(result.lambda);
      q('[data-acs-feedback]').textContent = includeMarried
        ? 'Marriage is excluded from the wage equation but included in the selection equation. The correction depends on that exclusion being valid; marriage can plausibly affect wages directly, so treat this as a sensitivity specification rather than an established instrument.'
        : 'With no excluded variable, the model is identified largely by the nonlinear functional form and the joint-normality restriction. The estimate is correspondingly fragile; it is not a design-based fix for selection.';
      chart(subset);
      q('[data-acs-error]').textContent = '';
      root.dataset.currentRows = String(subset.length);
    } catch (error) {
      q('[data-acs-error]').textContent = error.message;
      q('[data-acs-heckman]').textContent = 'not estimated';
    }
  };
  const csvFor = (subset) => `${Object.keys(subset[0]).join(',')}\n${subset.map(r => Object.values(r).map(v => Number.isFinite(v) ? v : '').join(',')).join('\n')}\n`;
  const doFileFor = () => {
    const range = q('[data-acs-age]').value;
    const where = range === 'all' ? '' : ` if age ${range === '25-39' ? '<= 39' : '>= 40'}`;
    const includeMarried = q('[data-acs-exclusion]').checked;
    const z = `age_c age_c_sq i.education female${includeMarried ? ' married' : ''}`;
    return [
      'import delimited using "acs-wage-selection-current.csv", clear asdouble',
      'isid obs_id',
      'assert selected == (ln_wage < .)',
      'generate age_c = (age - 40) / 10',
      'generate age_c_sq = age_c^2',
      `regress ln_wage age_c age_c_sq i.education female${where}`,
      `heckman ln_wage age_c age_c_sq i.education female${where}, select(selected = ${z}) twostep`,
    ].join('\n') + '\n';
  };
  const download = (name, content, type) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const transfer = () => {
    const subset = sampleFor();
    const csv = csvFor(subset);
    const doFile = doFileFor();
    sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
      id: 'acs-wage-selection', csvName: 'acs-wage-selection-current.csv', csv,
      doName: 'acs-wage-selection-current.do', doFile,
      parameters: { ageRange: q('[data-acs-age]').value, marriageExcludedFromWage: q('[data-acs-exclusion]').checked },
    }));
    location.href = '/learn/econometrics-kit/Console/?practice=acs-wage-selection';
  };
  q('[data-acs-age]').addEventListener('change', render);
  q('[data-acs-exclusion]').addEventListener('change', render);
  q('[data-acs-csv]').addEventListener('click', () => download('acs-wage-selection-current.csv', csvFor(sampleFor()), 'text/csv'));
  q('[data-acs-do]').addEventListener('click', () => download('acs-wage-selection-current.do', doFileFor(), 'text/plain'));
  q('[data-acs-console]').addEventListener('click', transfer);
  fetch('/data/causal-practice/acs-wage-selection-v1.csv')
    .then(response => { if (!response.ok) throw new Error(`Dataset request failed (${response.status}).`); return response.text(); })
    .then(text => {
      rows = parse(text);
      if (!rows.length) throw new Error('The selected-sample data file is empty.');
      render();
      const consoleButton = q('[data-acs-console]');
      consoleButton.textContent = 'Open current sample in Econometrics Kit command workspace ↗';
      consoleButton.disabled = false;
    })
    .catch(error => { q('[data-acs-error]').textContent = error.message; });
}
