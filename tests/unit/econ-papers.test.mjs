import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createLocalDB} from '../../services/econ-response/local-db.mjs';
import {CONSENT_VERSION} from '../../services/econ-response/common.mjs';
import worker from '../../services/econ-response/worker.mjs';
import {freeResponse} from '../../content/practice/ap-macro/free-response/index.mjs';
import {examForms} from '../../content/practice/ap-macro/exam-forms.mjs';
const catalog=new URL('../../services/econ-response/migrations/',import.meta.url);
async function setup(t){
 const DB=createLocalDB();t.after(()=>DB.close());
 for(const f of readdirSync(catalog).filter(f=>f.endsWith('.sql')).sort())DB.exec(readFileSync(new URL(f,catalog),'utf8'));
 const env={DB},call=async(path,data,token)=>{
  const res=await worker.fetch(new Request('https://local.test'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})}),env);
  return {status:res.status,...await res.json()};
 };
 const consent=()=>call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});
 return {DB,call,consent};
}
test('five fixed papers contain 300 distinct MC presentations and independent 1-long/2-short writing sections',()=>{
 const forms=examForms();assert.equal(forms.length,5);assert.equal(freeResponse.length,40);
 assert.equal(new Set(forms.flatMap(f=>f.mc.map(q=>q.id))).size,300);
 assert.equal(new Set(forms.flatMap(f=>f.frq.map(q=>q.id))).size,15);
 for(const f of forms){assert.equal(f.mc.length,60);assert.deepEqual(f.frq.map(q=>q.kind),['long','short','short']);for(const q of f.mc){assert.equal(q.options.length,4);assert.ok(q.options[q.answerIndex]);assert.equal(Object.keys(q.rationales).length,3);}}
 for(const q of freeResponse){assert.equal(q.points,q.parts.reduce((n,p)=>n+p.criteria.length,0));assert.ok(q.kind==='long'?q.points===9:q.points===4);assert.ok(q.pitfall);}
});
test('exam answers have idempotent receipts, section deadlines and owner-scoped rubric release',async t=>{
 const {call,consent,DB}=await setup(t),{token}=await consent(),other=await consent(),id=crypto.randomUUID(),url='/papers/'+id;
 assert.equal((await call('/papers',{id,template:'form-1',timed:true})).status,401);
 const start=await call('/papers',{id,template:'form-1',timed:true},token);assert.equal(start.status,200);assert.equal(start.stage,'mc');assert.equal(start.frq.length,0);assert.equal(start.review,undefined);
 assert.equal(start.mc[0].answerIndex,undefined);assert.equal(start.mc[0].rationales,undefined);
 assert.equal((await call(url,null,other.token)).status,404);
 const payload={item:start.mc[0].id,eventId:crypto.randomUUID(),revision:1,value:1};
 const a=await call(url+'/answers',payload,token);assert.equal(a.status,200);
 assert.equal((await call(url+'/answers',payload,token)).receipt,a.receipt);
 assert.equal((await call(url+'/answers',{...payload,value:0},token)).status,409);
 assert.equal((await call(url+'/answers',{...payload,eventId:crypto.randomUUID()},token)).status,409);
 await DB.prepare("UPDATE paper_attempts SET deadline='2000-01-01' WHERE id=?").bind(id).run();
 assert.equal((await call(url,null,token)).stage,'break');
 assert.equal((await call(url+'/answers',{...payload,revision:2,eventId:crypto.randomUUID()},token)).status,409);
 const written=await call(url+'/advance',{from:'break'},token);assert.equal(written.frq.length,3);assert.equal(written.review,undefined);
 const q=written.frq[0];assert.equal(q.pitfall,undefined);assert.equal(q.parts[0].criteria,undefined);
 const ans=Object.fromEntries(q.parts.map(p=>[p.id,p.model?{text:'',shifts:{ad:0,sras:-2,lras:0},point:{x:5,y:7,label:'E1'}}:{text:'My explanation.'}]));
 const event={item:q.id,eventId:crypto.randomUUID(),revision:1,value:ans};assert.equal((await call(url+'/answers',event,token)).status,200);
 assert.equal((await call(url+'/marks',{item:q.id,marks:Array(q.points).fill(true)},token)).status,409);
 const finished=await call(url+'/advance',{from:'frq'},token);assert.equal(finished.review.frq[0].parts[0].graphCorrect,true);
 assert.equal(finished.review.mc.filter(r=>r.answered).length,1);
 const marks=await call(url+'/marks',{item:q.id,marks:Array(q.points).fill(false)},token);assert.equal(marks.earned,1);
 assert.equal((await call(url,null,token)).review.frq[0].marks[0],true);
});
