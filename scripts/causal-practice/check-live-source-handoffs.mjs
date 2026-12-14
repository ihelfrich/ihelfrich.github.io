// Follow each practice page that was outside check-live-console's source-flow
// cases into the public Kit. This checks navigation and execution, not an
// independent numerical reference comparison.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.CAUSAL_PRACTICE_ORIGIN || 'https://ihelfrich.github.io';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const cases = [
  ['attrition', '/econometrics/practice/attrition/', '[data-at-console]'],
  ['card-proximity-iv', '/econometrics/practice/card-proximity-iv/', '[data-card-console]'],
  ['small-cluster-rct', '/econometrics/practice/small-cluster-rct/', '[data-small-cluster-load-console]'],
  ['acs-wage-selection', '/econometrics/practice/acs-wage-selection/', '[data-acs-console]'],
  ['acdc-corn-heat', '/econometrics/practice/corn-heat/', '[data-acdc-console]'],
  ['network-interference', '/econometrics/practice/network-interference/', '[data-ni-console]'],
  ['nsw-matching', '/econometrics/practice/nsw-matching/', '[data-nsw-console]'],
  ['medicaid-did', '/econometrics/practice/medicaid-did/', '[data-md-console]'],
];
const selected = process.env.CAUSAL_PRACTICE_CASES?.split(',').map((item) => item.trim()).filter(Boolean);
const chosen = selected ? cases.filter(([id]) => selected.includes(id)) : cases;
if (selected && chosen.length !== selected.length)
  throw new Error(`Unknown case: ${selected.find((id) => !cases.some(([known]) => known === id))}`);
const results = [];
try {
  for (const [id, route, button] of chosen) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      await page.goto(new URL(route, origin).href, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction((selector) => {
        const control = document.querySelector(selector);
        return control && !control.disabled;
      }, button, { timeout: 60000 });
      if (id === 'network-interference') {
        await page.locator('[data-ni-direct]').evaluate((input) => {
          input.value = '2.5';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await page.locator('[data-ni-redraw]').click();
        await page.locator('[data-ni-cluster]').selectOption('3');
      }
      await page.locator(button).click();
      await page.waitForURL((url) => url.pathname.endsWith('/Console/') && url.searchParams.get('practice') === id, { timeout: 30000 });
      const transfer = await page.evaluate(() => JSON.parse(sessionStorage.getItem('causal-practice.console.transfer')));
      assert.equal(transfer.id, id);
      assert.match(transfer.csvName, /\.csv$/);
      assert.match(transfer.doName, /\.do$/);
      assert.ok(typeof transfer.csv === 'string' || typeof transfer.csvUrl === 'string');
      assert.ok(transfer.doFile.length > 0);
      const bar = page.locator('.sv-transfer');
      await bar.waitFor({ timeout: 60000 });
      const back = bar.locator('a').first();
      assert.equal(new URL(await back.getAttribute('href'), page.url()).pathname, route);
      await bar.getByRole('button', { name: 'Load this sample and do-file' }).click();
      await page.locator('.sv-transfer[data-state="ready"]').waitFor({ timeout: 60000 });
      assert.equal(await page.locator('#console-source').inputValue(), transfer.doFile);
      const memory = await page.locator('#console-memory').innerText();
      assert.match(memory, /[1-9][\d,]* observations,/);
      await page.locator('#console-run').click();
      await page.waitForFunction(() => /Ran \d+ commands?\b|Stopped at an error/.test(document.querySelector('#console-status')?.textContent || ''), null, { timeout: 90000 });
      const status = await page.locator('#console-status').innerText();
      assert.doesNotMatch(status, /Stopped at an error/);
      assert.ok((await page.locator('#console-output').innerText()).length > 100);
      await back.click();
      await page.waitForURL((url) => url.pathname === route, { timeout: 30000 });
      if (id === 'network-interference') {
        assert.equal(await page.locator('[data-ni-direct]').inputValue(), '2.5');
        assert.match(await page.locator('[data-ni-seed]').innerText(), /2303/);
        assert.equal(await page.locator('[data-ni-cluster]').inputValue(), '3');
      }
      assert.deepEqual(errors, []);
      const result = { id, result: 'passed', memory };
      results.push(result);
      console.log(JSON.stringify(result));
    } catch (error) {
      const result = {
        id,
        result: 'failed',
        error: String(error?.message || error),
        url: page.url(),
        status: await page.locator('#console-status').innerText().catch(() => ''),
        feedback: await page.locator('.sv-transfer-feedback').innerText().catch(() => ''),
        pageErrors: errors,
      };
      results.push(result);
      console.error(JSON.stringify(result));
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
if (results.some(({ result }) => result !== 'passed')) process.exitCode = 1;
