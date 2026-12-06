import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createLocalDB} from '../../services/econ-response/local-db.mjs';
import {CONSENT_VERSION} from '../../services/econ-response/common.mjs';
import {offlineEdition} from '../../services/econ-response/offline.mjs';
import worker from '../../services/econ-response/worker.mjs';
import {buildBank,families} from '../../src/lib/econ-practice/index.mjs';
import {recomputeLegacyMacro} from '../../src/lib/practice/legacy-numeric.ts';
import {teachingSchema} from '../../src/lib/practice/content.ts';
import {checkUnit1} from '../../scripts/econ-practice/verify-unit1.mjs';
import {checkUnit2} from '../../scripts/econ-practice/verify-unit2.mjs';
import {checkUnit3} from '../../scripts/econ-practice/verify-unit3.mjs';
import {checkUnit4} from '../../scripts/econ-practice/verify-unit4.mjs';
import {checkUnit5} from '../../scripts/econ-practice/verify-unit5.mjs';
import {checkUnit6} from '../../scripts/econ-practice/verify-unit6.mjs';

test('offline edition has original prompts, independent numerical checks, and distinct assessment IDs',()=>{
 const published=buildBank(),used=new Set(published.map(q=>q.prompt.trim())),ids=new Set(published.map(q=>q.id));
 const checks=[checkUnit1,checkUnit2,checkUnit3,checkUnit4,checkUnit5,checkUnit6];
 const units=new Map();
 for(const q of offlineEdition()){
  assert.ok(!ids.has(q.id)&&!used.has(q.prompt.trim()));ids.add(q.id);used.add(q.prompt.trim());
  teachingSchema.parse(q.teaching);units.set(q.unit,(units.get(q.unit)??0)+1);
  if(/^u[1-6]-/.test(q.family)){
   const f=families.find(f=>f.course===q.course&&f.id===q.family);checks[q.unit-1](q.family,f.make(q.variant-1));
  }else assert.ok(Math.abs(recomputeLegacyMacro(q.family,q.prompt)-q.answer)<=q.tolerance,q.id);
 }
 assert.equal(units.size,6);assert.ok([...units.values()].every(n=>n>=12));
});
test('offline download is owner-bound and retryable; native history retains hints and exactly one receipt',async t=>{
 const DB=createLocalDB();t.after(()=>DB.close());
 const migrations=new URL('../../services/econ-response/migrations/',import.meta.url);
 for(const f of readdirSync(migrations).filter(f=>f.endsWith('.sql')).sort())DB.exec(readFileSync(new URL(f,migrations),'utf8'));
 async function call(path,data,token){
  const res=await worker.fetch(new Request('https://local.test'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})}),{DB});
  return {status:res.status,...await res.json()};
 }
 const join=()=>call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});
 const p=await join(),other=await join(),request={id:crypto.randomUUID(),course:'ap-macro',unit:1};
 assert.equal((await call('/offline/packs',request)).status,401);
 const [one,two]=await Promise.all([call('/offline/packs',request,p.token),call('/offline/packs',request,p.token)]);
 assert.equal(one.status,200);assert.deepEqual(one,two);assert.equal(one.cards.length,12);
 assert.equal((await call('/offline/packs/'+one.id,null,other.token)).status,404);
 assert.equal((await call('/sessions/'+one.id+'/next',{},p.token)).status,409);
 const card=one.cards.find(c=>c.item.format==='numeric');assert.ok(card);
 const data={eventId:crypto.randomUUID(),presentationId:card.presentationId,response:card.item.answer,attemptNumber:1,elapsedMs:4500,activeMs:3000,submittedAt:new Date().toISOString(),offlineHints:2};
 const post=()=>call('/sessions/'+one.id+'/answers',data,p.token);
 const receipt=await post();assert.equal(receipt.correct,true);assert.deepEqual(await post(),receipt);
 const history=await call('/profile/responses',null,p.token);assert.equal(history.rows.length,1);assert.equal(history.rows[0].hintsUsed,2);assert.equal(history.rows[0].item.id,card.item.id);
 assert.equal((await DB.prepare('SELECT calibration_eligible FROM responses').first()).calibration_eligible,0);
});
