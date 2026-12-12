import { AK91_QOB_CSV, AK91_QOB_DATASET, ak91QobArDoFile, ak91QobBrowserDoFile, csvRows } from '../../lib/causal-practice/ak91-qob.mjs';

const root = document.querySelector('[data-ak91-lab]');
if (root) initAk91Qob();

export async function initAk91Qob() {
  const root = document.querySelector('[data-ak91-lab]');
  if (!root || root.dataset.ready === 'true') return;
  root.dataset.ready = 'true';
  const q = selector => root.querySelector(selector);
  const set = (selector, value) => { const node = q(selector); if (node) node.textContent = value; };
  const models = {
    common_quarter: {
      title: 'Three common quarter indicators with birth-year effects; no age controls.',
      feedback: 'This specification uses three common quarter-of-birth indicators. It differs from the 30-interaction Table V specification, so the 2SLS coefficients need not have the same weighting when effects vary.',
    },
    quarter_by_year: {
      title: 'Thirty quarter-by-birth-year indicators with birth-year effects; no age controls.',
      feedback: 'The quarter-of-birth relationship may differ across cohorts. The joint first-stage test now asks whether these many directions predict schooling after birth-year effects are removed.',
    },
    table_v_age_adjusted: {
      title: 'Focused reproduction of the authors’ age-adjusted 1930–39 Table V specification.',
      feedback: 'The authors’ program reports this age-adjusted 2SLS coefficient as 0.0759996 (SE 0.028965). The excluded instruments are weak conditional on the age controls; ordinary 2SLS Wald inference deserves a weak-IV-robust check.',
    },
  };
  let activeModel = 'table_v_age_adjusted';
  let selectedYear = 30;
  let candidateBeta = 0.08;
  let cells;
  let results;

  const number = value => Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const fixed = (value, digits = 4) => Number(value).toFixed(digits);

  function drawPlot() {
    if (!cells) return;
    const width = 740, height = 360;
    const margin = { top: 18, right: 28, bottom: 54, left: 62 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;
    const values = cells.map(row => row.mean_educ);
    const yMin = Math.floor(Math.min(...values) * 10) / 10 - 0.1;
    const yMax = Math.ceil(Math.max(...values) * 10) / 10 + 0.1;
    const x = year => margin.left + ((year - 30) / 9) * innerW;
    const y = value => margin.top + ((yMax - value) / (yMax - yMin)) * innerH;
    const colors = ['#176e68', '#a24b38', '#375d88', '#876825'];
    const ticks = [30, 32, 34, 36, 38];
    const qobs = [1, 2, 3, 4];
    const grid = Array.from({ length: 5 }, (_, index) => {
      const value = yMin + index * (yMax - yMin) / 4;
      return `<g><line x1="${margin.left}" x2="${width - margin.right}" y1="${y(value)}" y2="${y(value)}" stroke="#d8ddd9"/><text x="${margin.left - 10}" y="${y(value) + 4}" text-anchor="end" fill="#48514d" font-size="12">${value.toFixed(1)}</text></g>`;
    }).join('');
    const lines = qobs.map((qob, index) => {
      const points = cells.filter(row => row.qob === qob).sort((a, b) => a.yob - b.yob);
      const path = points.map((point, i) => `${i ? 'L' : 'M'}${x(point.yob)},${y(point.mean_educ)}`).join(' ');
      const dots = points.map(point => `<circle cx="${x(point.yob)}" cy="${y(point.mean_educ)}" r="${point.yob === selectedYear ? 5 : 2.8}" fill="${colors[index]}" opacity="${point.yob === selectedYear ? 1 : 0.78}"><title>Birth year ${1930 + point.yob - 30}, quarter ${qob}: ${point.mean_educ.toFixed(3)} years of education</title></circle>`).join('');
      return `<g><path d="${path}" fill="none" stroke="${colors[index]}" stroke-width="2.2"/>${dots}</g>`;
    }).join('');
    const xTicks = ticks.map(year => `<g><line x1="${x(year)}" x2="${x(year)}" y1="${height - margin.bottom}" y2="${height - margin.bottom + 5}" stroke="#37413c"/><text x="${x(year)}" y="${height - margin.bottom + 22}" text-anchor="middle" fill="#37413c" font-size="12">${1930 + year - 30}</text></g>`).join('');
    const legend = qobs.map((qob, index) => `<g transform="translate(${margin.left + index * 126},${height - 10})"><line x1="0" x2="22" y1="0" y2="0" stroke="${colors[index]}" stroke-width="3"/><text x="29" y="4" fill="#26312c" font-size="12">Quarter ${qob}</text></g>`).join('');
    const selected = cells.filter(row => row.yob === selectedYear).map(row => `<circle cx="${x(row.yob)}" cy="${y(row.mean_educ)}" r="7" fill="none" stroke="${colors[row.qob - 1]}" stroke-width="1.5"/>`).join('');
    q('[data-ak-plot]').innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Average years of education by quarter of birth and birth year, 1930 through 1939"><line x1="${x(selectedYear)}" x2="${x(selectedYear)}" y1="${margin.top}" y2="${height - margin.bottom}" stroke="#67736d" stroke-dasharray="4 5"/>${grid}${lines}${selected}<line x1="${margin.left}" x2="${width - margin.right}" y1="${height - margin.bottom}" y2="${height - margin.bottom}" stroke="#37413c"/>${xTicks}<text x="${width / 2}" y="${height - 2}" text-anchor="middle" fill="#37413c" font-size="12">Year of birth</text><text transform="translate(17 ${height / 2}) rotate(-90)" text-anchor="middle" fill="#37413c" font-size="12">Mean years of education</text>${legend}</svg>`;
  }

  function renderModel() {
    if (!results) return;
    const model = results.models[activeModel];
    const spec = models[activeModel];
    set('[data-ak-f]', fixed(model.first_stage.F, 2));
    set('[data-ak-r2]', `${(model.first_stage.partial_r2 * 100).toFixed(4)}%`);
    set('[data-ak-instruments]', number(model.first_stage.excluded_df));
    set('[data-ak-f-df]', `F(${number(model.first_stage.excluded_df)}, ${number(model.first_stage.denominator_df)})`);
    set('[data-ak-iv]', fixed(model.iv.estimate, 6));
    set('[data-ak-iv-se]', `Conventional SE ${fixed(model.iv.se, 6)}`);
    set('[data-ak-ols]', fixed(model.ols.estimate, 6));
    set('[data-ak-ols-se]', `Conventional SE ${fixed(model.ols.se, 6)}`);
    set('[data-ak-model-description]', spec.title);
    set('[data-ak-feedback]', spec.feedback);
    root.querySelectorAll('[data-ak-model]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.akModel === activeModel)));
  }

  function sendToConsole(doFile, doName, parameters = {}) {
    sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify({
      id: AK91_QOB_DATASET,
      csvUrl: AK91_QOB_CSV,
      csvName: 'ak91-qob-1930-39-v1.csv',
      doName,
      doFile,
      parameters: { model: activeModel, selectedBirthYear: selectedYear, ...parameters },
    }));
    location.href = `/learn/econometrics-kit/Console/?practice=${AK91_QOB_DATASET}`;
  }

  q('[data-ak-year-slider]').addEventListener('input', event => {
    selectedYear = Number(event.currentTarget.value);
    set('[data-ak-year]', String(1930 + selectedYear - 30));
    drawPlot();
  });
  q('[data-ak-beta-slider]').addEventListener('input', event => {
    candidateBeta = Number(event.currentTarget.value);
    set('[data-ak-beta]', candidateBeta.toFixed(3));
  });
  root.querySelectorAll('[data-ak-model]').forEach(button => button.addEventListener('click', () => {
    activeModel = button.dataset.akModel;
    renderModel();
  }));
  q('[data-ak-console]').addEventListener('click', () => sendToConsole(ak91QobBrowserDoFile(activeModel), `ak91-qob-${activeModel}.do`));
  q('[data-ak-ar-console]').addEventListener('click', () => {
    const betaLabel = candidateBeta.toFixed(3).replace('.', '_').replace('-', 'm');
    sendToConsole(ak91QobArDoFile(candidateBeta), `ak91-qob-ar-beta-${betaLabel}.do`, { candidateBeta });
  });

  try {
    const [cellResponse, resultResponse] = await Promise.all([
      fetch('/data/causal-practice/ak91-qob-1930-39-cells-v1.csv'),
      fetch('/data/causal-practice/ak91-qob-1930-39-results-v1.json'),
    ]);
    if (!cellResponse.ok || !resultResponse.ok) throw new Error('The hosted QOB summaries could not be loaded.');
    [cells, results] = await Promise.all([cellResponse.text().then(csvRows), resultResponse.json()]);
    if (cells.length !== 40 || results.n !== 329509) throw new Error('The hosted sample summaries do not match the documented counts.');
    drawPlot();
    renderModel();
    set('[data-ak-status]', 'The plot and model readouts use checksummed summaries computed from the hosted individual records. The Console handoff loads all 329,509 rows.');
  } catch (error) {
    set('[data-ak-status]', `The practice summaries could not be loaded: ${error.message}`);
    set('[data-ak-feedback]', 'The worksheet and source data remain available below even if the interactive summaries fail to load.');
  }
}
