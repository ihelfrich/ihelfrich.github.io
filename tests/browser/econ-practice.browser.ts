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
    let interruptFirstSave=mode==='practice';
    await page.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== site.base) return route.abort();
      if (url.pathname.startsWith('/local-api/')) {
        if(interruptFirstSave && url.pathname.endsWith('/answers')){interruptFirstSave=false;return route.abort('internetdisconnected');}
        const body = req.postData();
        const response = await worker.fetch(new Request('http://localhost' + url.pathname.slice(10) + url.search, {
          method: req.method(), headers: await req.allHeaders(), ...(body ? { body } : {}),
        }), { DB: db, ALLOWED_ORIGINS: site.base });
        return route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() });
      }
      if (['/economics-practice/','/economics-practice/mistakes/','/economics-practice/progress/'].includes(url.pathname)) {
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
    const field=page.locator('#answer-options');
    for(const input of await field.locator('input[type=number][required]').all())await input.fill('0');
    for(const group of await field.locator('fieldset').all()){
      const selects=group.locator(':scope > label > select');
      for(const [i,select] of (await selects.all()).entries())await select.selectOption({index:i+1});
      const multi=group.locator(':scope > label > input[type=checkbox]');
      if(await multi.count())await multi.first().check();
    }
    const radios=field.locator('input[type=radio]');
    if(await radios.count())await radios.first().check();
    await page.getByLabel('Unsure', { exact:true }).check();
    assert.equal(await page.locator('#hint').isVisible(), mode === 'practice');
    await page.locator('#submit-answer').click();
    if(mode==='practice'){
      await page.locator('#retry-save').waitFor({state:'visible'});
      assert.equal((await db.prepare('SELECT count(*) AS n FROM responses').first())?.n,0);
      await page.locator('#retry-save').click();
    }
    await page.getByText('Answer saved to your response history.', { exact: true }).waitFor();
    assert.equal((await db.prepare('SELECT count(*) AS n FROM responses').first())?.n, 1);
    assert.equal((await db.prepare('SELECT confidence FROM responses').first())?.confidence, 'unsure');
    assert.equal(await page.locator('#feedback h3').count(), mode === 'practice' ? 1 : 0);
    if (mode === 'assessment') assert.match(await page.locator('#feedback').innerText(), /when you finish/);
    await page.locator('#finish').click();
    await page.locator('#report-heading').waitFor({ state: 'visible' });
    await page.locator('.session-answer summary').first().click();
    assert.match(await page.locator('.session-answer').innerText(), /Answer:/);
    await page.goto(site.base+'/economics-practice/mistakes/');
    await page.getByRole('heading',{name:/What your choice suggests|Common pitfalls for this question/}).waitFor();
    await page.getByLabel('Note to self').fill('Recheck the direction of the change.');
    await page.getByRole('button',{name:'Save note',exact:true}).click();
    await page.getByText('Note saved.',{exact:true}).waitFor();
    await page.reload();
    await page.getByLabel('Note to self').waitFor();
    assert.equal(await page.getByLabel('Note to self').inputValue(),'Recheck the direction of the change.');
    await page.goto(site.base+'/economics-practice/progress/');
    await page.getByRole('table').waitFor();
    assert.equal(await page.getByRole('row').count(),51);
    await page.reload();
    assert.equal(await page.evaluate(() => localStorage.getItem('econ-profile-v1')), profile);
  });
}

test('graph lab supports keyboard shifts, numeric labels, data tables and resets',async t=>{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 t.after(()=>page.close());
 await page.goto(site.base+'/economics-practice/graphs/?model=money');
 const supply=page.getByRole('slider',{name:/Money supply/});
 await supply.focus();await supply.press('ArrowRight');
 await page.getByRole('status').filter({hasText:'Money supply shifts right by 1 axis unit'}).waitFor();
 await page.locator('summary').filter({hasText:'Graph data and equations'}).click();
 assert.match(await page.getByRole('table').innerText(),/Equilibrium\s+Intersection\s+7\s+5.1/);
 await page.getByLabel('Money balances (billions)',{exact:true}).fill('7');
 await page.getByLabel('Nominal interest rate (%)',{exact:true}).fill('5.1');
 await page.getByRole('button',{name:'Place point'}).click();
 assert.match(await page.getByRole('table').innerText(),/E\s+Your point\s+7\s+5.1/);
 await page.getByRole('button',{name:'Reset curves'}).click();
 assert.doesNotMatch(await page.getByRole('table').innerText(),/Your point/);
 assert.equal(await supply.inputValue(),'0');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
});

for (const kind of ['exams', 'free-response']) {
  test(kind + ' resumes a saved answer and unlocks the rubric only after submission', async t => {
    const db = createLocalDB();
    t.after(() => db.close());
    const migrations = new URL('../../services/econ-response/migrations/', import.meta.url);
    for (const file of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) {
      db.exec(readFileSync(new URL(file, migrations), 'utf8'));
    }
    const page = await browser.newPage({viewport:{width:390,height:844}});
    t.after(() => page.close());
    const path = '/economics-practice/' + kind + '/';
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== site.base) return route.abort();
      if (url.pathname.startsWith('/local-api/')) {
        const body = req.postData();
        const response = await worker.fetch(new Request('http://localhost' + url.pathname.slice(10) + url.search, {
          method:req.method(), headers:await req.allHeaders(), ...(body ? {body} : {}),
        }), {DB:db,ALLOWED_ORIGINS:site.base});
        return route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});
      }
      if (url.pathname === path) {
        const response = await route.fetch();
        return route.fulfill({response,body:(await response.text()).replace(/data-api(?:="[^"]*")?/, 'data-api="/local-api"')});
      }
      return route.continue();
    });
    await page.goto(site.base + path);
    if (kind === 'free-response') await page.locator('#paper-template').selectOption('scarce-room');
    assert.equal(await page.locator('#paper-start').isDisabled(), true);
    await page.locator('#paper-consent').check();
    await page.locator('#paper-start').click();
    if (kind === 'exams') {
      await page.getByRole('timer').waitFor();
      await page.getByRole('radio').first().check();
      await page.getByText('Finish multiple choice',{exact:true}).click();
      await page.getByRole('button',{name:'Submit this section'}).click();
      await page.getByRole('button',{name:'Begin written section'}).click();
    }
    const writtenPart=page.getByLabel('Your response',{exact:true}).first();
    const answer = kind === 'free-response' ? 'The rehearsal is the forgone use.' : 'My explanation for part A.';
    if(kind==='exams'){
      const panel=page.locator('#paper-work .graph-widget').first();
      const shift=panel.getByRole('slider',{name:/SRAS/});await shift.focus();await page.keyboard.press('ArrowLeft');
      await panel.getByRole('spinbutton').nth(0).fill('5.5');await panel.getByRole('spinbutton').nth(1).fill('6.6');
      await panel.getByLabel('Point label').fill('E1');await panel.getByRole('button',{name:'Place point'}).click();
    }
    await writtenPart.fill(answer);
    await page.getByRole('button',{name:'Save answer',exact:true}).click();
    await page.getByText('Answer saved to your profile.',{exact:true}).waitFor();
    await page.reload();
    await page.locator('#paper-resume button').first().click();
    assert.equal(await writtenPart.inputValue(), answer);
    if(kind==='exams')assert.equal(await page.getByLabel('Point label').first().inputValue(),'E1');
    assert.equal(await page.getByRole('button',{name:'Save rubric score'}).count(),0);
    await page.getByText('Submit written section',{exact:true}).click();
    await page.getByRole('button',{name:'Submit this section'}).click();
    await page.getByText('Your response: '+answer,{exact:true}).waitFor();
    if(kind==='exams')await page.getByText('Equilibrium coordinates and label match.',{exact:true}).waitFor();
    await page.locator('#paper-work input[type=checkbox]:enabled').first().check();
    await page.getByRole('button',{name:'Save rubric score'}).first().click();
    await page.getByRole('status').filter({hasText:kind==='exams'?'Self-score: 2 / 9':'Self-score: 1 / 4'}).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  });
}
