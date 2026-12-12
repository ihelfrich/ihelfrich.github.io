const root = document.querySelector('[data-dlr-lab]');

if (root) {
  const q = (selector) => root.querySelector(selector);
  const outcome = q('[data-dlr-outcome]');
  const specification = q('[data-dlr-specification]');
  const definitions = {
    employment: {
      label: 'Restaurant employment',
      variable: 'lnemp_rest_both',
      models: [
        {
          label: 'County + quarter effects; population control',
          estimate: -0.2109127,
          se: 0.0962937,
          lower: -0.4043242,
          upper: -0.0175011,
          n: 91080,
          published: '−0.211 (0.095)',
          controls: 'lnpop',
          interpretation: 'A 10% increase in the minimum wage is associated with about a 2.0% decrease in restaurant employment in this model.',
        },
        {
          label: 'Add total private-sector employment',
          estimate: -0.1766156,
          se: 0.0973730,
          lower: -0.3721950,
          upper: 0.0189638,
          n: 91061,
          published: '−0.176 (0.096)',
          controls: 'lnemp_TOT lnpop',
          interpretation: 'A 10% increase in the minimum wage is associated with about a 1.7% decrease in restaurant employment in this model.',
        },
      ],
      question: 'Total private-sector employment may respond to the minimum wage. Does controlling for it remove confounding, block part of the policy effect, or depend on the causal question?',
    },
    earnings: {
      label: 'Restaurant average weekly wages',
      variable: 'lnAWW_rest_both',
      models: [
        {
          label: 'County + quarter effects',
          estimate: 0.2242500,
          se: 0.0332928,
          lower: 0.1573794,
          upper: 0.2911205,
          n: 91080,
          published: '0.224 (0.033)',
          controls: '',
          interpretation: 'A 10% increase in the minimum wage is associated with about a 2.2% increase in restaurant average weekly wages in this model.',
        },
        {
          label: 'Add total private-sector average weekly wages',
          estimate: 0.2165586,
          se: 0.0280838,
          lower: 0.1601508,
          upper: 0.2729665,
          n: 91061,
          published: '0.217 (0.028)',
          controls: 'lnAWW_TOT',
          interpretation: 'A 10% increase in the minimum wage is associated with about a 2.1% increase in restaurant average weekly wages in this model.',
        },
      ],
      question: 'How does the positive wage estimate fit with the employment estimate? Which coefficient describes the employer’s total wage bill, and which outcomes are observed here?',
    },
  };

  const fmt = (x, digits) => Number(x).toFixed(digits === undefined ? 3 : digits);
  const fmtN = (x) => Number(x).toLocaleString('en-US');
  const selected = () => definitions[outcome.value].models[Number(specification.value)];

  function drawPlot() {
    const rows = definitions[outcome.value].models;
    const W = 720, H = 270, left = 250, right = 24, top = 25, bottom = 48;
    const low = Math.min.apply(null, rows.map((m) => m.lower)) - 0.04;
    const high = Math.max.apply(null, rows.map((m) => m.upper)) + 0.04;
    const x = (value) => left + ((value - low) / (high - low)) * (W - left - right);
    const y = (index) => top + 62 + index * 80;
    const zero = x(0);
    const ticks = Array.from({ length: 5 }, (_, i) => low + (high - low) * i / 4);
    const grid = ticks.map((tick) => {
      const px = x(tick);
      return '<line x1="' + px + '" y1="' + top + '" x2="' + px + '" y2="' + (H - bottom) + '" class="dlr-grid"/><text x="' + px + '" y="' + (H - 17) + '" text-anchor="middle">' + fmt(tick, 2) + '</text>';
    }).join('');
    const zeroLine = zero >= left && zero <= W - right
      ? '<line x1="' + zero + '" y1="' + top + '" x2="' + zero + '" y2="' + (H - bottom) + '" class="dlr-zero"/>'
      : '';
    const marks = rows.map((model, i) => {
      const cy = y(i);
      const chartLabel = i === 0 ? 'Baseline' : 'Add private-sector control';
      return '<text x="' + (left - 14) + '" y="' + (cy + 4) + '" text-anchor="end">' + chartLabel + '</text>' +
        '<line x1="' + x(model.lower) + '" y1="' + cy + '" x2="' + x(model.upper) + '" y2="' + cy + '" class="dlr-ci"/>' +
        '<line x1="' + x(model.lower) + '" y1="' + (cy - 7) + '" x2="' + x(model.lower) + '" y2="' + (cy + 7) + '" class="dlr-cap"/>' +
        '<line x1="' + x(model.upper) + '" y1="' + (cy - 7) + '" x2="' + x(model.upper) + '" y2="' + (cy + 7) + '" class="dlr-cap"/>' +
        '<circle cx="' + x(model.estimate) + '" cy="' + cy + '" r="6" class="dlr-estimate"><title>' + model.label + ': ' + fmt(model.estimate, 3) + '; 95% CI [' + fmt(model.lower, 3) + ', ' + fmt(model.upper, 3) + ']</title></circle>';
    }).join('');
    const aria = definitions[outcome.value].label + ' estimates with 95 percent state-clustered confidence intervals';
    q('[data-dlr-plot]').innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + aria + '"><title>' + aria + '</title>' + grid + zeroLine + marks + '<text x="' + ((left + W - right) / 2) + '" y="' + (H - 1) + '" text-anchor="middle">Log minimum-wage coefficient</text></svg>';
  }

  function stataDoFile(fileName) {
    const data = definitions[outcome.value];
    const model = selected();
    const rhs = ['lnMW', model.controls, 'i.period'].filter(Boolean).join(' ');
    return [
      '* Dube, Lester, and Reich (2010), all-county QCEW sample, specification 1.',
      '* County effects are absorbed; quarter effects are indicators; cluster policy inference by state.',
      '* The browser Console uses areg because its xtreg supports clustering only by panel id.',
      'import delimited using "' + fileName + '", clear case(preserve) asdouble',
      'areg ' + data.variable + ' ' + rhs + ', absorb(county_id) vce(cluster state_fips)',
      '',
    ].join('\n');
  }

  function update() {
    const data = definitions[outcome.value];
    const model = selected();
    const tenPercent = 100 * (Math.exp(model.estimate * Math.log(1.1)) - 1);
    q('[data-dlr-estimate]').textContent = fmt(model.estimate, 3);
    q('[data-dlr-se]').textContent = fmt(model.se, 3);
    q('[data-dlr-ci]').textContent = '[' + fmt(model.lower, 3) + ', ' + fmt(model.upper, 3) + ']';
    q('[data-dlr-n]').textContent = fmtN(model.n);
    q('[data-dlr-paper]').textContent = model.published;
    q('[data-dlr-ten]').textContent = (tenPercent > 0 ? '+' : '') + fmt(tenPercent, 1) + '%';
    q('[data-dlr-interpretation]').textContent = model.interpretation;
    q('[data-dlr-model-label]').textContent = model.label;
    q('[data-dlr-question]').textContent = data.question;
    q('[data-dlr-code]').textContent = stataDoFile('dlr-minwage-qcew-v1.csv');
    drawPlot();
  }

  function download(name, content, type) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  q('[data-dlr-download-do]').addEventListener('click', () => {
    download('dlr-minwage-replication.do', stataDoFile('dlr-minwage-qcew-v1.csv'), 'text/plain');
  });
  q('[data-dlr-console]').addEventListener('click', () => {
    const stamp = Date.now();
    const csvName = 'dlr-minwage-' + stamp + '.csv';
    try {
      sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
        id: 'dlr-minwage',
        csvUrl: '/data/causal-practice/dlr-minwage-qcew-v1.csv',
        csvName,
        doName: 'dlr-minwage-' + stamp + '.do',
        doFile: stataDoFile(csvName),
      }));
      location.href = '/learn/econometrics-kit/Console/?practice=dlr-minwage';
    } catch {
      q('[data-dlr-status]').textContent = 'The browser could not prepare the Console handoff. Download the CSV and do-file instead.';
    }
  });

  outcome.addEventListener('change', () => {
    specification.replaceChildren(...definitions[outcome.value].models.map((model, i) => {
      const option = document.createElement('option');
      option.value = String(i);
      option.textContent = model.label;
      return option;
    }));
    update();
  });
  specification.addEventListener('change', update);
  update();
}
