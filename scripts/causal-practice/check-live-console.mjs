import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import { DEFAULT_OVB, csvForOvb, generateOvbData, stataDoFile as ovbDoFile } from '../../src/lib/causal-practice/ovb.mjs';
import { DEFAULT_RCT, csvForRct, generateRctData, stataDoFile as rctDoFile } from '../../src/lib/causal-practice/rct.mjs';
import { DEFAULT_DID, csvForDid, generateDidData, stataDoFile as didDoFile } from '../../src/lib/causal-practice/did.mjs';
import { DEFAULT_RDD, csvForRdd, generateRddData, stataDoFile as rddDoFile } from '../../src/lib/causal-practice/rdd.mjs';
import { DEFAULT_REVERSE, csvForReverse, generateReverseData, stataDoFile as reverseDoFile } from '../../src/lib/causal-practice/reverse.mjs';
import { DEFAULT_BAD_CONTROLS, csvForBadControls, generateBadControlsData, summarizeBadControls, stataDoFile as badControlsDoFile } from '../../src/lib/causal-practice/bad-controls.mjs';
import { DEFAULT_MEASUREMENT_ERROR, csvForMeasurementError, generateMeasurementErrorData, summarizeMeasurementError, stataDoFile as measurementErrorDoFile } from '../../src/lib/causal-practice/measurement-error.mjs';
import { STAGGERED_DEFAULTS, csvForStaggeredDid, generateStaggeredDidData, summarizeStaggeredDid, staggeredDidDoFile } from '../../src/lib/causal-practice/staggered-did.mjs';
import { csvForBdmPlacebo, stataDoFile as bdmDoFile } from '../../src/lib/causal-practice/bdm-inference.mjs';
import { ak91QobArDoFile, ak91QobBrowserDoFile } from '../../src/lib/causal-practice/ak91-qob.mjs';
import { lee08DoFile, parseLee08Csv } from '../../src/lib/causal-practice/lee08.mjs';
import { parseProp99Csv, PROP99_PUBLISHED_WEIGHTS, prop99DoFile } from '../../src/lib/causal-practice/prop99.mjs';
import { DID_SENSITIVITY_DEFAULTS, csvForDidSensitivity, generateDidSensitivityData, didSensitivityDoFile } from '../../src/lib/causal-practice/did-sensitivity.mjs';
import { DID_RM_DEFAULTS, csvForDidRm, generateDidRmData, didRmDoFile } from '../../src/lib/causal-practice/did-relative-magnitude.mjs';

const executablePath = process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const consoleUrl = process.env.CAUSAL_PRACTICE_CONSOLE || 'https://ihelfrich.github.io/learn/econometrics-kit/Console/';
const browser = await chromium.launch({ executablePath, headless: true });
const results = [];
try {
  const dpepText = await (await import('node:fs/promises')).readFile('public/data/causal-practice/dpep-india-district-v1.csv', 'utf8');
  const [dpepHeader, ...dpepLines] = dpepText.trim().split('\n');
  const dpepKeys = dpepHeader.split(',');
  const dpepRaw = dpepLines.map(line => Object.fromEntries(line.split(',').map((v,i) => [dpepKeys[i], v === '' ? NaN : Number(v)])));
  const cutoff = 129752482 / 330286606, bandwidth = 0.089;
  const dpepSample = dpepRaw.filter(r => Number.isFinite(r.school_young_unweighted_mean) && Math.abs(r.running-cutoff) <= bandwidth);
  const dpepCsv = ['id,running_centered,eligible,eligible_running,dpep,outcome,analysis_weight', ...dpepSample.map(r => { const x=r.running-cutoff, z=+(r.running<cutoff), w=r.school_young_weight*Math.max(0,1-Math.abs(x)/bandwidth); return [r.district_id,x.toFixed(8),z,(z*x).toFixed(8),r.dpep,r.school_young_mean.toFixed(8),w.toFixed(8)].join(','); })].join('\n')+'\n';
  const dpepDo = `regress outcome eligible running_centered eligible_running [aw=analysis_weight], vce(cluster id)\nregress dpep eligible running_centered eligible_running [aw=analysis_weight], vce(cluster id)\n`;
  const dlrManifest = JSON.parse(await fs.readFile('public/data/causal-practice/dlr-minwage-qcew-v1.json', 'utf8'));
  const dlrRows = dlrManifest.rows;
  const bdmText = await fs.readFile('public/data/causal-practice/bdm-cps-state-year-v1.csv', 'utf8');
  const [bdmHeader, ...bdmLines] = bdmText.trim().split('\n');
  const bdmKeys = bdmHeader.split(',').map(value => value.replace(/^"|"$/g, ''));
  const bdmRows = bdmLines.map(line => Object.fromEntries(line.split(',').map((value, i) => [bdmKeys[i], i === 1 ? value.replace(/^"|"$/g, '') : Number(value)])));
  const bdmCsv = csvForBdmPlacebo(bdmRows, { treatedStates: 25, firstYear: 1985, lastYear: 1995, seed: 1 });
  const hopeCsv = await fs.readFile('public/data/causal-practice/hope-georgia-frequency-cells-v1.csv', 'utf8');
  const [, ...hopeLines] = hopeCsv.trim().split('\n');
  const medicaidHeterogeneityCsv = await fs.readFile('public/data/causal-practice/medicaid-baseline-heterogeneity-v1.csv', 'utf8');
  const medicaidHeterogeneityDo = await fs.readFile('public/data/causal-practice/medicaid-baseline-heterogeneity-v1.do', 'utf8');
  const ak91Results = JSON.parse(await fs.readFile('public/data/causal-practice/ak91-qob-1930-39-results-v1.json', 'utf8'));
  const lee08Text = await fs.readFile('public/data/causal-practice/lee08-close-election-v1.csv', 'utf8');
  const lee08Rows = parseLee08Csv(lee08Text);
  const prop99Text = await fs.readFile('public/data/causal-practice/smoking-prop99-v1.csv', 'utf8');
  const prop99Rows = parseProp99Csv(prop99Text);
  const ak91ArDo = ak91QobArDoFile(0.08);
  const cases = [
    { id: 'ovb', parameters: DEFAULT_OVB, rows: generateOvbData(), csv: csvForOvb(generateOvbData()), doFile: ovbDoFile(DEFAULT_OVB), commands: 2, expected: [/treatment\s+\|\s+3\.025407\s+\.1281573/, /treatment\s+\|\s+1\.966271\s+\.0863365/] },
    { id: 'rct', parameters: DEFAULT_RCT, rows: generateRctData(), csv: csvForRct(generateRctData()), doFile: rctDoFile(DEFAULT_RCT), commands: 3, expected: [/assigned\s+\|\s+2\.169306\s+\.3505228/, /assigned\s+\|\s+\.5185185\s+\.0390286/, /received\s+\|\s+5\.57686\s+\.2957561/] },
    { id: 'did', parameters: DEFAULT_DID, rows: generateDidData(), csv: csvForDid(generateDidData()), doFile: didDoFile(DEFAULT_DID), commands: 1, expected: [/treated_post\s+\|\s+2\.08941\s+\.3491763/] },
    { id: 'rdd', parameters: DEFAULT_RDD, rows: generateRddData(), csv: csvForRdd(generateRddData()), doFile: rddDoFile(DEFAULT_RDD), commands: 2, expected: [/treated_ru~g\s+\|\s+2\.252508/] },
    { id: 'dpep', parameters: { cutoff, bandwidth }, rows: dpepSample, csv: dpepCsv, doFile: dpepDo, commands: 2, expected: [/eligible\s+\|\s+\.0793945/, /eligible\s+\|\s+\.0803625/] },
    { id: 'reverse', parameters: DEFAULT_REVERSE, rows: generateReverseData(), csv: csvForReverse(generateReverseData()), doFile: reverseDoFile(DEFAULT_REVERSE), commands: 3, expected: [/treatment\s+\|\s+1\.647323/, /instrument\s+\|\s+2\.078448/, /instrument\s+\|\s+1\.330549/] },
    ...['confounder','mediator','collider'].map(mode => { const rows=generateBadControlsData(mode,DEFAULT_BAD_CONTROLS),s=summarizeBadControls(rows,mode,DEFAULT_BAD_CONTROLS); return {id:'bad-controls',caseId:`bad-controls-${mode}`,mode,parameters:{...DEFAULT_BAD_CONTROLS,mode},rows,csv:csvForBadControls(rows,mode),doFile:badControlsDoFile(mode,DEFAULT_BAD_CONTROLS),commands:2,expected:s.fits.map(f=>new RegExp('treatment\\s+\\|\\s+'+f.estimate.toFixed(6).replace(/0+$/, '').replace(/\.$/, '').replace('.', '\\.')+'\\s+'))}; }),
    (() => { const rows=generateMeasurementErrorData(DEFAULT_MEASUREMENT_ERROR),s=summarizeMeasurementError(rows,DEFAULT_MEASUREMENT_ERROR),p=value=>{const sign=value<0?'-':'',digits=Math.abs(value).toFixed(5).replace(/0+$/,'').replace(/\.$/,'');return sign+(digits.startsWith('0.')?'(?:0)?\\.'+digits.slice(2):digits.replace('.','\\.'))+'\\d*'}; return {id:'measurement-error',parameters:DEFAULT_MEASUREMENT_ERROR,rows,csv:csvForMeasurementError(rows),doFile:measurementErrorDoFile(DEFAULT_MEASUREMENT_ERROR),commands:3,expected:[new RegExp('measurement1\\s+\\|\\s+'+p(s.ols.estimate)+'\\s+'),new RegExp('measurement1\\s+\\|\\s+'+p(s.iv.estimate)+'\\s+(?:0)?\\.145281')]}; })(),
    (() => { const parameters={...STAGGERED_DEFAULTS,heterogeneity:2},rows=generateStaggeredDidData(parameters),s=summarizeStaggeredDid(rows,parameters.heterogeneity),p=value=>value.toFixed(5).replace(/0+$/,'').replace(/\.$/,'').replace('.','\\.'); return {id:'staggered-did',parameters,rows,csv:csvForStaggeredDid(rows),doFile:staggeredDidDoFile(),commands:11,expected:[/treated\s+\|\s+-\.2465753\s+\.9145466/]}; })(),
    { id: 'dlr-minwage', parameters: {}, rows: { length: dlrRows }, csvUrl: '/data/causal-practice/dlr-minwage-qcew-v1.csv', csvName: 'dlr-minwage-practice.csv', doFile: 'import delimited using "dlr-minwage-practice.csv", clear case(preserve) asdouble\nareg lnemp_rest_both lnMW lnpop i.period, absorb(county_id) vce(cluster state_fips)\n', commands: 2, expected: [/13\s+vars,\s+91,080\s+obs/, /lnMW\s+\|\s+-\.2109127\s+\.0962937/] },
    { id: 'bdm-inference', parameters: { treatedStates: 25, reps: 500, firstYear: 1985, lastYear: 1995, seed: 1 }, rows: { length: bdmRows.length }, csv: bdmCsv, doFile: bdmDoFile('bdm-inference-practice.csv'), commands: 4, expected: [/7\s+vars,\s+1,050\s+obs/, /law_post\s+\|\s+-\.0366965\s+\.008135/, /law_post\s+\|\s+-\.0366965\s+\.00815/, /law_post\s+\|\s+-\.0366965\s+\.0184521/] },
    { id: 'hope-small-clusters', parameters: {}, rows: { length: hopeLines.length }, csv: hopeCsv, csvName: 'hope-georgia-frequency-cells-v1.csv', doFile: 'regress college_rate hope male black asian i.year i.state [fweight=cell_n], vce(cluster state)\nregress college_rate hope male black asian i.year i.state [fweight=cell_n]\n', commands: 2, expected: [/8\s+vars,\s+2,108\s+obs/, /hope\s+\|\s+\.07218\s+\.01072/] },
    { id: 'medicaid-heterogeneity', parameters: {}, rows: { length: 24200 }, csv: medicaidHeterogeneityCsv, csvName: 'medicaid-baseline-heterogeneity-v1.csv', doFile: medicaidHeterogeneityDo, commands: 19, expected: [/10\s+vars,\s+24,200\s+obs/, /triple_pre\s+\|\s+-14\.390/, /triple\s+\|\s+16\.876/] },
    { id: 'ak91-qob', caseId: 'ak91-qob-table-v', parameters: { model: 'table_v_age_adjusted' }, rows: { length: ak91Results.n }, csvUrl: '/data/causal-practice/ak91-qob-1930-39-v1.csv', csvName: 'ak91-qob-1930-39-v1.csv', doFile: ak91QobBrowserDoFile('table_v_age_adjusted'), commands: 4, expected: [/educ\s+\|\s+\.0759995\s+\.0289652/, /Minimum eigenvalue statistic = 1\.61353/] },
    { id: 'ak91-qob', caseId: 'ak91-qob-ar', parameters: { candidateBeta: 0.085 }, rows: { length: ak91Results.n }, csvUrl: '/data/causal-practice/ak91-qob-1930-39-v1.csv', csvName: 'ak91-qob-1930-39-v1.csv', doFile: ak91QobArDoFile(0.085), commands: 6, expected: [/testparm ibn\.yob#ib4\.qob/, /F\(\s*28,\s*329469\)\s*=\s*0\.80/, /Prob > F\s*=\s*0\.7613/] },
    { id: 'lee08-rdd', parameters: { bandwidth: 2, degree: 1 }, rows: { length: lee08Rows.length }, csvUrl: '/data/causal-practice/lee08-close-election-v1.csv', csvName: 'lee08-close-election-v1.csv', doFile: lee08DoFile({ bandwidth: 2, degree: 1 }), commands: 7, expected: [/2\s+vars,\s+6,558\s+obs/, /dem_win\s+\|\s+9\.776309\s+2\.308772/] },
    { id: 'prop99-synthetic', parameters: { weights: PROP99_PUBLISHED_WEIGHTS }, rows: { length: prop99Rows.length }, csvUrl: '/data/causal-practice/smoking-prop99-v1.csv', csvName: 'smoking-prop99-v1.csv', doFile: prop99DoFile(), commands: 16, expected: [/7\s+vars,\s+1,209\s+obs/, /2000\s+.*-25\.725/, /gap\s+\|\s+12\s+-18\.97035/] },
    { id: 'did-sensitivity', parameters: DID_SENSITIVITY_DEFAULTS, rows: generateDidSensitivityData(), csv: csvForDidSensitivity(generateDidSensitivityData()), csvName: 'did-sensitivity-v1.csv', doFile: didSensitivityDoFile(), commands: 4, expected: [/\(6 vars,\s+480 obs\)/, /treated_post\s+\|\s+\.6745214\s+\.1461333/] },
    { id: 'did-rm-sensitivity', parameters: DID_RM_DEFAULTS, rows: generateDidRmData(), csv: csvForDidRm(generateDidRmData()), csvName: 'did-rm-sensitivity-v1.csv', doFile: didRmDoFile('did-rm-sensitivity-v1.csv'), commands: 5, expected: [/\(6 vars,\s+480 obs\)/, /treated\s+\|\s+\.3362839\s+/, /treated_post\s+\|\s+\.8883608\s+/] },
  ];
  const selectedCases = process.env.CAUSAL_PRACTICE_CASES?.split(',').map(value => value.trim()).filter(Boolean);
  const casesToRun = selectedCases ? cases.filter(item => selectedCases.includes(item.caseId || item.id)) : cases;
  if (selectedCases && casesToRun.length !== selectedCases.length) throw new Error(`Unknown requested case: ${selectedCases.find(id => !cases.some(item => (item.caseId || item.id) === id))}`);
  for (const item of casesToRun) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const caseId = item.caseId || item.id;
    let transfer = { id: item.id, csvName: item.csvName || (item.id === 'staggered-did' ? `staggered-did-live-h${item.parameters.heterogeneity}.csv` : `${caseId}-practice.csv`), ...(item.csvUrl ? { csvUrl: item.csvUrl } : { csv: item.csv }), doName: `${caseId}-practice.do`, doFile: item.doFile, parameters: item.parameters };
    const exerciseFlow = item.id === 'staggered-did';
    const hopeFlow = item.id === 'hope-small-clusters';
    const medicaidHeterogeneityFlow = item.id === 'medicaid-heterogeneity';
    const dlrFlow = item.id === 'dlr-minwage';
    const candidateFlow = item.caseId === 'ak91-qob-ar';
    if (exerciseFlow) {
      await page.goto(new URL('/econometrics/practice/staggered-did/', consoleUrl).href, { waitUntil: 'networkidle', timeout: 60000 });
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'staggered DiD exercise fits a narrow screen');
      await page.locator('[data-sd-control]').evaluate(el => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); });
      assert.ok(Number(await page.locator('[data-sd-twfe]').innerText()) < 0, 'high heterogeneity makes TWFE negative');
      assert.ok(Number(await page.locator('[data-sd-att]').innerText()) > 0, 'known ATT remains positive');
      await page.getByRole('button', { name: /Open this panel in Econometrics Kit command workspace/ }).click();
    } else if (hopeFlow) {
      await page.goto(new URL('/econometrics/practice/hope-small-clusters/', consoleUrl).href, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForFunction(() => document.querySelector('[data-hc-estimate]')?.textContent === '7.22 pp', null, { timeout: 30000 });
      const personInterval = await page.locator('[data-hc-ct]').innerText();
      await page.locator('[data-hc-target]').selectOption('equal_state');
      assert.equal(await page.locator('[data-hc-estimate]').innerText(), '7.78 pp', 'equal-state target updates to the published reconstruction');
      const equalState95 = await page.locator('[data-hc-ct]').innerText();
      await page.locator('[data-hc-level]').selectOption('90');
      const equalState90 = await page.locator('[data-hc-ct]').innerText();
      assert.notEqual(equalState90, equalState95, 'confidence-level control updates the few-policy-change interval');
      assert.match(personInterval, /-1\.49, 21\.23/);
      await page.getByRole('button', { name: /Load the frequency cells and commands in the Econometrics Kit/ }).click();
      await page.waitForURL(new URL(`?practice=${item.id}`, consoleUrl).href, { timeout: 30000 });
      transfer = JSON.parse(await page.evaluate(() => sessionStorage.getItem('causal-practice.console.transfer')));
      assert.equal(transfer.csvName, 'hope-georgia-frequency-cells-v1.csv');
      assert.equal(transfer.csv.trim().split(/\r?\n/).length - 1, 2108);
    } else if (medicaidHeterogeneityFlow) {
      await page.goto(new URL('/econometrics/practice/medicaid-heterogeneity/', consoleUrl).href, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForFunction(() => document.querySelector('[data-mh-low]')?.textContent === '−6.73', null, { timeout: 30000 });
      assert.equal(await page.locator('[data-mh-high]').innerText(), '10.15');
      assert.equal(await page.locator('[data-mh-difference]').innerText(), '16.88');
      assert.equal(await page.locator('[data-mh-pre-low]').innerText(), '−1.78');
      assert.equal(await page.locator('[data-mh-pre-high]').innerText(), '−16.17');
      assert.equal(await page.locator('[data-mh-pre-difference]').innerText(), '−14.39');
      assert.equal(await page.locator('[data-mh-preview-year]').count(), 6);
      assert.equal(await page.locator('[data-mh-preview-max]').innerText(), '30');
      // Rounded from an independent R aggregation of the public county panel.
      for (const [year, expected] of [[2014, '16.88'], [2015, '13.51'], [2016, '26.74'], [2017, '22.09'], [2018, '20.36'], [2019, '14.65']])
        assert.equal(await page.locator(`[data-mh-preview-year="${year}"] [data-mh-preview-value]`).innerText(), expected);
      assert.equal(await page.locator('[data-mh-preview-year="2014"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-mh-preview-year="2017"]').click();
      assert.equal(await page.locator('[data-mh-difference]').innerText(), '22.09', 'hero year selector updates the full analysis');
      assert.equal(new URL(page.url()).searchParams.get('year'), '2017');
      assert.equal(await page.locator('[data-mh-preview-year="2017"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-mh-preview-year="2014"]').click();
      assert.equal(new URL(page.url()).searchParams.get('year'), null);
      await page.locator('[data-mh-year]').selectOption('2015');
      assert.notEqual(await page.locator('[data-mh-difference]').innerText(), '16.88', 'selected post year updates the subgroup contrast');
      assert.equal(await page.locator('[data-mh-pre-difference]').innerText(), '−14.39', 'earlier years do not change with the selected post year');
      assert.equal(new URL(page.url()).searchParams.get('year'), '2015', 'selected year is reflected in the practice URL');
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.querySelector('[data-mh-difference]')?.textContent !== '—', null, { timeout: 30000 });
      assert.equal(await page.locator('[data-mh-year]').inputValue(), '2015', 'reload restores the selected year');
      await page.getByRole('button', { name: /Analyze selected year in Econometrics Kit/ }).click();
      await page.waitForURL(new URL(`?practice=${item.id}`, consoleUrl).href, { timeout: 30000 });
      const selectedTransfer = JSON.parse(await page.evaluate(() => sessionStorage.getItem('causal-practice.console.transfer')));
      assert.equal(selectedTransfer.parameters.year, 2015);
      assert.equal(selectedTransfer.returnPath, '/econometrics/practice/medicaid-heterogeneity/?year=2015');
      const returnLink = page.getByRole('link', { name: 'Return to Medicaid subgroup practice' });
      await returnLink.waitFor();
      assert.equal(new URL(await returnLink.getAttribute('href'), page.url()).searchParams.get('year'), '2015');
      await returnLink.click();
      await page.waitForURL(/\/econometrics\/practice\/medicaid-heterogeneity\/\?year=2015$/, { timeout: 30000 });
      assert.equal(await page.locator('[data-mh-year]').inputValue(), '2015', 'Console return restores the selected year');
      await page.locator('[data-mh-year]').selectOption('2014');
      await page.getByRole('button', { name: /Open selected analysis in Econometrics Kit/ }).click();
      await page.waitForURL(new URL(`?practice=${item.id}`, consoleUrl).href, { timeout: 30000 });
      transfer = JSON.parse(await page.evaluate(() => sessionStorage.getItem('causal-practice.console.transfer')));
      assert.equal(transfer.csv.trim().split(/\r?\n/).length - 1, 24200);
      assert.match(transfer.doFile, /clear asdouble/);
      for (const name of ['pretrend', 'pooled', 'subgroup', 'high']) assert.match(transfer.doFile, new RegExp(`estimates store ${name}`));
    } else if (dlrFlow) {
      await page.goto(new URL('/econometrics/practice/dlr-minwage/', consoleUrl).href, { waitUntil: 'networkidle', timeout: 60000 });
      assert.equal(await page.locator('[data-dlr-estimate]').innerText(), '-0.211');
      assert.equal(await page.locator('[data-dlr-plot] svg').count(), 1, 'the selected model draws its confidence interval');
      assert.match(await page.locator('[data-dlr-question]').innerText(), /Total private-sector employment/);
      await page.locator('[data-dlr-outcome]').selectOption('earnings');
      assert.equal(await page.locator('[data-dlr-estimate]').innerText(), '0.224');
      await page.locator('[data-dlr-specification]').selectOption('1');
      assert.equal(await page.locator('[data-dlr-estimate]').innerText(), '0.217');
      await page.locator('[data-dlr-outcome]').selectOption('employment');
      await page.getByRole('button', { name: /Load selected model in Econometrics Kit/ }).click();
      await page.waitForURL(new URL(`?practice=${item.id}`, consoleUrl).href, { timeout: 30000 });
      transfer = JSON.parse(await page.evaluate(() => sessionStorage.getItem('causal-practice.console.transfer')));
      assert.equal(transfer.csvUrl, '/data/causal-practice/dlr-minwage-qcew-v1.csv');
      assert.match(transfer.doFile, /areg lnemp_rest_both lnMW lnpop i\.period/);
    } else if (candidateFlow) {
      await page.goto(new URL('/econometrics/practice/ak91-qob/', consoleUrl).href, { waitUntil: 'networkidle', timeout: 60000 });
      await page.locator('[data-ak-beta-slider]').press('ArrowRight');
      assert.equal(await page.locator('[data-ak-beta]').innerText(), '0.085');
      await page.getByRole('button', { name: /Load this candidate/ }).click();
      await page.waitForURL(new URL(`?practice=${item.id}`, consoleUrl).href, { timeout: 30000 });
      transfer = JSON.parse(await page.evaluate(() => sessionStorage.getItem('causal-practice.console.transfer')));
      assert.equal(transfer.parameters.candidateBeta, 0.085);
      assert.match(transfer.doFile, /y_beta_0_085/);
    } else {
      await page.goto(consoleUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.evaluate(value => sessionStorage.setItem('causal-practice.console.transfer', JSON.stringify(value)), transfer);
    }
    const practiceUrl = new URL(`?practice=${item.id}`, consoleUrl).href;
    if (!exerciseFlow && !hopeFlow && !medicaidHeterogeneityFlow && !dlrFlow) await page.goto(practiceUrl, { waitUntil: 'networkidle', timeout: 120000 });
    if (exerciseFlow || hopeFlow || medicaidHeterogeneityFlow || dlrFlow) await page.waitForTimeout(1200);
    assert.equal(await page.locator('nav.sv-transfer').count(), 1, `${caseId} has one Console handoff`);
    // Load the exact sample and analysis script handed off from the exercise.
    try {
      await page.getByRole('button', { name: 'Load this sample and do-file', exact: true }).click();
    } catch (error) {
      console.error(JSON.stringify({ failedHandoff: caseId, url: page.url(), status: await page.locator('#console-status').innerText().catch(() => 'missing'), transfer: { id: transfer.id, csvName: transfer.csvName, csvUrl: transfer.csvUrl, csvBytes: transfer.csv?.length ?? 0, doName: transfer.doName }, errors }));
      throw error;
    }
    try { await page.waitForFunction(count => document.querySelector('#console-memory')?.textContent?.includes(`${count.toLocaleString('en-US')} observations,`), item.rows.length, { timeout: 30000 }); } catch (error) { console.error(JSON.stringify({ failed: caseId, status: await page.locator('#console-status').innerText().catch(() => 'missing'), memory: await page.locator('#console-memory').innerText().catch(() => 'missing'), errors })); throw error; }
    await page.waitForFunction(doName => document.querySelector('#console-status')?.textContent?.includes(`Opened ${doName} in the do-file editor.`), transfer.doName, { timeout: 30000 });
    const memory = await page.locator('#console-memory').innerText();
    if (!memory.includes(`${item.rows.length.toLocaleString('en-US')} observations,`)) console.error(JSON.stringify({ memoryMismatch: caseId, status: await page.locator('#console-status').innerText(), memory, errors }));
    assert.match(memory, new RegExp(`${item.rows.length.toLocaleString('en-US')} observations,`));
    const editorText = await page.locator('#console-source').inputValue();
    assert.equal(editorText.trim(), transfer.doFile.trim(), `${caseId} opens its handed-off analysis script`);
    await page.locator('#console-run').click();
    const runTimeout = item.id === 'ak91-qob' ? 330000 : 30000;
    try {
      await page.waitForFunction(count => {
        const status = document.querySelector('#console-status')?.textContent || '';
        return status.includes(count === 1 ? 'Ran 1 command' : `Ran ${count} commands`) || status.includes('Stopped at an error');
      }, item.commands, { timeout: runTimeout });
    } catch (error) { console.error(JSON.stringify({ failedRun: item.id, timeoutMs: runTimeout, status: await page.locator('#console-status').innerText().catch(() => 'missing'), output: (await page.locator('#console-output').innerText().catch(() => 'missing')).slice(-1200), errors })); throw error; }
    const runStatus = await page.locator('#console-status').innerText();
    if (runStatus.includes('Stopped at an error')) throw new Error(`${item.id} analysis commands stopped: ${runStatus}\n${(await page.locator('#console-output').innerText()).slice(-1200)}`);
    const output = await page.locator('#console-output').innerText();
    for (const pattern of item.expected) {
      if (!pattern.test(output)) console.error(JSON.stringify({ mismatch: caseId, pattern: String(pattern), relevantOutput: output.split('\n').filter(line => /law_post\s+\|/.test(line)) }));
      assert.match(output, pattern);
    }
    if (medicaidHeterogeneityFlow) {
      if (await page.locator('#drawer-models').getAttribute('open') === null)
        await page.locator('#drawer-models > summary').click();
      assert.match(await page.locator('#console-model-count').innerText(), /4 recent fitted models/);
      const audit = await page.locator('#console-model-audit').textContent();
      assert.match(audit, /pretrend and pooled: 2200 shared observations; 2200 only in pretrend; 2200 only in pooled/);
      assert.match(audit, /pooled and subgroup: 4400 shared observations; 0 only in pooled; 0 only in subgroup/);
      assert.match(audit, /pooled and high: 2200 shared observations; 2200 only in pooled; 0 only in high/);
      assert.match(await page.locator('#console-coefficient-table').textContent(), /triple/);
      await page.locator('#console-more > summary').click();
      const pendingArchive = page.waitForEvent('download');
      await page.locator('#console-download').click();
      const archive = await pendingArchive;
      const reopenedContext = await browser.newContext();
      try {
        const reopened = await reopenedContext.newPage();
        await reopened.goto(consoleUrl, { waitUntil: 'networkidle', timeout: 120000 });
        await reopened.locator('#console-project-file').setInputFiles(await archive.path());
        await reopened.waitForFunction(() => document.querySelector('#console-status')?.textContent?.includes('from a project made with Econometrics Kit'), null, { timeout: 30000 });
        assert.match(await reopened.locator('#console-source').inputValue(), /clear asdouble/);
        assert.doesNotMatch(await reopened.locator('#console-source').inputValue(), /sysuse study/);
        await reopened.locator('#console-project-next').click();
        await reopened.waitForFunction(() => document.querySelector('#console-status')?.textContent?.includes('Clean rerun verified:'), null, { timeout: 30000 });
        await reopened.locator('#console-more > summary').click();
        await reopened.locator('#console-verify-project').click();
        await reopened.waitForFunction(() => document.querySelector('#console-status')?.textContent?.includes('Using the verified project:'), null, { timeout: 30000 });
        assert.match(await reopened.locator('#console-memory').innerText(), /4,400 observations/);
        assert.match(await reopened.locator('#console-output').innerText(), /16\.87637/);
        assert.match(await reopened.locator('#console-model-count').innerText(), /4 recent fitted models/);
      } finally { await reopenedContext.close(); }
    }
    assert.deepEqual(errors, [], `${caseId} page errors`);
    results.push({ id: item.id, mode: item.mode, status: await page.locator('#console-status').innerText(), memory, output: output.slice(-2600), errors });
    await context.close();
  }
  console.log(JSON.stringify({ result: 'passed', console: consoleUrl, cases: results }, null, 2));
} finally {
  await browser.close();
}
