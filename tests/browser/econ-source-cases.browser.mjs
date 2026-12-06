import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {serve} from '../helpers/serve-dist.mjs';

test('students can reproduce the Fed spread, Treasury counterfactual and krone invoice from the displayed records',async t=>{
 const site=await serve();t.after(()=>site.server.close());
 const browser=await chromium.launch(process.env.HG_CHROME?{executablePath:process.env.HG_CHROME}:{channel:'chrome'});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}});
 for(const unit of [4,5,6]){
  await page.goto(site.base+'/economics-practice/ap-macro/unit-'+unit+'/');
  const story=page.locator('.source-case'),inputs=await story.locator('tbody tr').evaluateAll(rows=>rows.map(row=>[...row.querySelectorAll('td')].map(td=>Number(td.textContent.replaceAll(',','')))));
  const answer=unit===4?Math.round(100*(inputs[1][0]-inputs[3][0])):unit===5?(inputs[1][1]-inputs[0][0]).toFixed(1):(2400*(inputs[0][0]-inputs[1][0])).toFixed(2);
  assert.equal(Number(answer),{4:7,5:1238.4,6:2.83}[unit]);
  const input=story.getByRole('spinbutton');
  await input.fill('0');await input.press('Enter');await story.getByRole('status').filter({hasText:'Check the units'}).waitFor();
  await input.fill(String(answer));await input.press('Enter');await story.getByRole('status').filter({hasText:'Correct.'}).waitFor();
  await story.getByText('Worked calculation',{exact:true}).click();
  assert.ok(await story.locator('details[open] p').isVisible());
  assert.ok(await story.getByRole('img').evaluate(img=>img.complete&&img.naturalWidth>0));
  assert.ok(await story.getByRole('link').count()>=1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
});
