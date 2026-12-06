import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {serveEconomics} from '../helpers/serve-econ-practice.mjs';

test('records download and confirmed deletion recover an interrupted receipt without erasing another profile',async t=>{
 const server=await serveEconomics();t.after(()=>server.close());
 const browser=await chromium.launch(process.env.HG_CHROME?{executablePath:process.env.HG_CHROME}:{channel:'chrome'});t.after(()=>browser.close());
 const page=await browser.newPage();
 const api=async(path,data,p)=>{
  const r=await fetch(server.base+'/local-api'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(p?{Authorization:'Bearer '+p.token}:{})},...(data?{body:JSON.stringify(data)}:{})});
  assert.ok(r.ok,await r.clone().text());return r.json();
 };
 const health=await api('/health'),join=()=>api('/profiles',{accepted:true,consentVersion:health.consentVersion});
 const a=await join(),b=await join();
 const s=await api('/sessions',{course:'ap-micro',mode:'practice',skill:'ap-micro:opportunity-cost'},a);
 const q=await api('/sessions/'+s.sessionId+'/next',{},a);
 const event={eventId:crypto.randomUUID(),attemptNumber:1,presentationId:q.presentationId,response:'0',submittedAt:new Date().toISOString(),elapsedMs:6000,activeMs:5600};
 await api('/sessions/'+s.sessionId+'/answers',event,a);
 await page.goto(server.base+'/economics-practice/privacy/');
 await page.evaluate(({a,b})=>{localStorage.setItem('econ-profile-v1',JSON.stringify(a));localStorage.setItem('econ-unlinked-anonymous-profile-v1',JSON.stringify(b));},{a,b});
 await page.reload();await page.getByText('Managing this browser’s anonymous profile.',{exact:true}).waitFor();
 const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download my data'}).click()]);
 const exported=JSON.parse(await readFile(await file.path(),'utf8'));
 assert.equal(exported.rows.length,1);assert.equal(exported.participantId,a.participantId);assert.equal(exported.presentations[0].id,q.presentationId);
 assert.ok(!JSON.stringify(exported).includes(a.token));
 await page.locator('details summary').click();
 assert.equal(await page.locator('#privacy-delete').isDisabled(),true);
 await page.locator('#privacy-phrase').fill('DELETE');
 // The isolated Worker commits, then the connection fails before the browser sees the response.
 await page.route('**/local-api/profile/delete',async route=>{await route.fetch();await route.abort('connectionreset');},{times:1});
 await page.locator('#privacy-delete').click();
 await page.waitForFunction(()=>document.querySelector('#privacy-status').textContent.includes('fetch'));
 await page.reload();await page.getByText(/Deletion confirmed/).waitFor();
 assert.equal(await page.evaluate(()=>localStorage.getItem('econ-profile-v1')),null);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('econ-unlinked-anonymous-profile-v1')).participantId),b.participantId);
 assert.equal((await api('/profile',null,b)).participantId,b.participantId);
});
