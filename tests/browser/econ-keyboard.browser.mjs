import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {serveEconomics} from '../helpers/serve-econ-practice.mjs';

test('a keyboard user completes and scores a written paper and reads a graph through the accessibility tree',async t=>{
 const server=await serveEconomics();t.after(()=>server.close());
 const browser=await chromium.launch(process.env.HG_CHROME?{executablePath:process.env.HG_CHROME}:{channel:'chrome'});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'});
 async function tabTo(selector){
  for(let i=0;i<120;i++){
   if(await page.evaluate(s=>document.activeElement?.matches(s),selector))return;
   await page.keyboard.press('Tab');
  }throw Error('No keyboard path to '+selector);
 }
 await page.goto(server.base+'/economics-practice/free-response/');
 await page.locator('#paper-template option').first().waitFor({state:'attached'});
 await tabTo('#paper-template');
 await page.keyboard.press('Home');
 // Choose an original Unit 1 item using the native select's actual option order.
 const pos=await page.locator('#paper-template').evaluate(s=>[...s.options].findIndex(o=>o.value==='scarce-room'));
 assert.ok(pos>=0);for(let i=0;i<pos;i++)await page.keyboard.press('ArrowDown');
 await tabTo('#paper-consent');await page.keyboard.press('Space');await tabTo('#paper-start');await page.keyboard.press('Enter');
 await page.locator('#paper-work textarea').first().waitFor();
 await tabTo('#paper-work textarea');const count=await page.locator('#paper-work textarea').count();
 for(let i=0;i<count;i++){
  if(i)await tabTo('#paper-work fieldset:nth-of-type('+(i+1)+') textarea');
  await page.keyboard.type(['The town forgoes the rehearsal.','The opportunity cost is 140 dollars.','The earlier payment is unrecoverable.','The gain is 40 dollars.'][i]??'Because the alternatives are mutually exclusive.');
 }
 await tabTo('#paper-work details summary');await page.keyboard.press('Enter');await tabTo('#paper-work details button');await page.keyboard.press('Enter');
 await page.getByRole('button',{name:'Save rubric score'}).waitFor();
 await tabTo('#paper-work input[type=checkbox]:enabled');await page.keyboard.press('Space');
 await tabTo('#paper-work section button');await page.keyboard.press('Enter');
 await page.getByRole('status').filter({hasText:/Self-score: 1 \/ /}).waitFor();
 await page.goto(server.base+'/economics-practice/graphs/?model=money');
 await tabTo('input[type=range]');await page.keyboard.press('ArrowRight');
 const tree=await page.locator('#graph-workbench').ariaSnapshot();
 assert.match(tree,/slider/);assert.match(tree,/interest rate/i);assert.match(tree,/shifts right|shifts up/);
 await tabTo('#graph-workbench details summary');await page.keyboard.press('Enter');
 assert.match(await page.getByRole('table').ariaSnapshot(),/Equilibrium/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});
