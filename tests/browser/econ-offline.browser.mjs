import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {serveEconomics} from '../helpers/serve-econ-practice.mjs';

for(const course of ['ap-macro','ap-micro'])test(course+' mobile browser reopens a saved set offline and later syncs one receipt',async t=>{
 const server=await serveEconomics();t.after(()=>server.close());
 const browser=await chromium.launch(process.env.HG_CHROME?{executablePath:process.env.HG_CHROME}:{channel:'chrome'});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
 page.setDefaultTimeout(8000);
 await page.goto(server.base+'/economics-practice/offline/?course='+course);
 const title=await page.locator('#download-course option:checked').textContent();
 assert.equal(await page.locator('#download-course').inputValue(),course);
 assert.equal(await page.locator('#download').isDisabled(),true);
 await page.locator('#download-consent').check();await page.locator('#download').click();
 await page.getByText('12 questions are ready offline.',{exact:true}).waitFor();
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);await page.reload();
 await page.getByRole('button',{name:/Unit 1 · 0 of 12 answered/}).click();
 await page.getByText(title+' · Unit 1 · Question 1 of 12',{exact:true}).waitFor();
 for(let i=1;i<12&&!await page.locator('#download-fields input[type="number"][name="answer"]').count();i++){
  await page.locator('#download-next').click();
  await page.getByText(title+' · Unit 1 · Question '+(i+1)+' of 12',{exact:true}).waitFor();
 }
 await page.locator('#download-fields input[type="number"][name="answer"]').waitFor();
 await page.locator('#download-hint').click();await page.locator('#download-hints li').waitFor();
 await page.locator('#download-fields input[name=answer]').fill('1');
 await page.locator('#download-confidence').selectOption('unsure');await page.locator('#download-submit').click();
 await page.getByText('Saved on this device. Waiting for a server receipt.',{exact:true}).waitFor();
 assert.equal((await server.db.prepare('SELECT count(*) AS n FROM responses').first()).n,0);
 await page.reload();await page.getByRole('button',{name:/Unit 1 · 1 of 12 answered/}).waitFor();
 await context.setOffline(false);
 await page.getByText('1 saved answer has a server receipt.',{exact:true}).waitFor();
 await page.locator('#download-sync').click();await page.getByText('Every saved answer for this profile has a receipt.',{exact:true}).waitFor();
 assert.equal((await server.db.prepare('SELECT course FROM sessions').first()).course,course);
 const row=await server.db.prepare('SELECT count(*) AS n,hints_used,confidence,calibration_eligible FROM responses').first();
 assert.deepEqual({...row},{n:1,hints_used:1,confidence:'unsure',calibration_eligible:0});
 const urls=await page.evaluate(async()=>{const cache=await caches.open((await caches.keys()).find(k=>k.startsWith('econ-download-')));return (await cache.keys()).map(r=>r.url);});
 assert.ok(urls.length>=5);assert.ok(!urls.some(u=>u.includes('local-api')||u.includes('google')));
});
