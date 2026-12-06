import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { chromium, type Browser } from 'playwright-core';
import { serve } from '../helpers/serve-dist.mjs';
import { createLocalDB } from '../../services/econ-response/local-db.mjs';
import worker from '../../services/econ-response/worker.mjs';

let site: Awaited<ReturnType<typeof serve>>;
let browser: Browser;
before(async () => {
  site = await serve();
  browser = await chromium.launch(process.env.HG_CHROME ? { executablePath: process.env.HG_CHROME } : { channel: 'chrome' });
});
after(async () => { await browser?.close(); site?.server.close(); });

for (const mode of ['practice', 'assessment']) {
  test(mode + ' preserves consent, anonymous identity, storage and feedback timing', async t => {
    const db = createLocalDB();
    t.after(() => db.close());
    const migrations = new URL('../../services/econ-response/migrations/', import.meta.url);
    for (const file of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
      db.exec(readFileSync(new URL(file, migrations), 'utf8'));
    }
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    t.after(() => page.close());
    await page.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== site.base) return route.abort();
      if (url.pathname.startsWith('/local-api/')) {
        const body = req.postData();
        const response = await worker.fetch(new Request('http://localhost' + url.pathname.slice(10) + url.search, {
          method: req.method(), headers: await req.allHeaders(), ...(body ? { body } : {}),
        }), { DB: db, ALLOWED_ORIGINS: site.base });
        return route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() });
      }
      if (url.pathname === '/economics-practice/') {
        const response = await route.fetch();
        // Bind the real compiled UI to an isolated Worker with the real migrations.
        const html = (await response.text()).replace(/data-api(?:="[^"]*")?/, 'data-api="/local-api"');
        return route.fulfill({ response, body: html });
      }
      return route.continue();
    });
    await page.goto(site.base + '/economics-practice/?course=ap-macro&unit=3');
    await page.waitForFunction(() => document.querySelector('#connection-status')?.textContent?.startsWith('Response service connected'));
    assert.equal(await page.locator('#course').inputValue(), 'ap-macro');
    assert.equal(await page.locator('#unit').inputValue(), '3');
    assert.equal(await page.locator('#start').isDisabled(), true);
    assert.equal((await db.prepare('SELECT count(*) AS n FROM participants').first())?.n, 0);
    await page.locator('#consent').check();
    await page.locator('#mode').selectOption(mode);
    await page.locator('#start').click();
    await page.locator('#question-heading').waitFor({ state: 'visible' });
    const profile = await page.evaluate(() => localStorage.getItem('econ-profile-v1'));
    assert.ok(profile);
    const options = page.locator('#answer-options input');
    if (await options.first().getAttribute('type') === 'radio') await options.first().check();
    else await options.first().fill('0');
    await page.getByLabel('Sure', { exact:true }).check();
    assert.equal(await page.locator('#hint').isVisible(), mode === 'practice');
    await page.locator('#submit-answer').click();
    await page.getByText('Answer saved to your response history.', { exact: true }).waitFor();
    assert.equal((await db.prepare('SELECT count(*) AS n FROM responses').first())?.n, 1);
    assert.equal((await db.prepare('SELECT confidence FROM responses').first())?.confidence, 'sure');
    assert.equal(await page.locator('#feedback h3').count(), mode === 'practice' ? 1 : 0);
    if (mode === 'assessment') assert.match(await page.locator('#feedback').innerText(), /when you finish/);
    await page.locator('#finish').click();
    await page.locator('#report-heading').waitFor({ state: 'visible' });
    await page.locator('.session-answer summary').first().click();
    assert.match(await page.locator('.session-answer').innerText(), /Answer:/);
    await page.reload();
    assert.equal(await page.evaluate(() => localStorage.getItem('econ-profile-v1')), profile);
  });
}
