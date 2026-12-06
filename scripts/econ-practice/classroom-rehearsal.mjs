// Exercise one classroom against a disposable local workerd and D1. Deliberately
// use loopback and capped enrolment. Test runs never need production credentials.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {buildBank} from '../../src/lib/econ-practice/index.mjs';
import {fixtureAnswer} from '../../tests/helpers/econ-answer-key.mjs';
const port=Number(process.env.ECON_LOCAL_VERIFY_PORT??8788);assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535);
const url='http://127.0.0.1:'+port,items=new Map(buildBank().map(q=>[q.id,q]));
const times=new Map(),classSize=24,answersPerLearner=3;
async function request(name,path,data,token){
 const start=performance.now(),response=await fetch(url+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{}),redirect:'error',signal:AbortSignal.timeout(30000)});
 const body=await response.json();assert.equal(response.status,200,name+' failed: '+(body.error??response.status));
 if(!times.has(name))times.set(name,[]);times.get(name).push(performance.now()-start);return body;
}
const health=await request('health','/health');
const start=performance.now();
const learners=await Promise.all(Array.from({length:classSize},async(_,i)=>{
 const profile=await request('enroll','/profiles',{accepted:true,consentVersion:health.consentVersion});
 const session=await request('start','/sessions',{course:i%2?'ap-macro':'ap-micro',unit:1,mode:i%3?'practice':'assessment'},profile.token);
 return {...profile,session:session.sessionId,assessment:i%3===0,receipts:new Set()};
}));
for(let round=0;round<answersPerLearner;round++)await Promise.all(learners.map(async learner=>{
 const path='/sessions/'+learner.session;
 const next=await request('next',path+'/next',{},learner.token);assert.ok(next.item);
 const event={presentationId:next.presentationId,eventId:crypto.randomUUID(),response:fixtureAnswer(items.get(next.item.id)),attemptNumber:1,elapsedMs:9000,activeMs:7000,submittedAt:new Date().toISOString()};
 const receipt=await request('answer',path+'/answers',event,learner.token);
 assert.equal(receipt.persisted,true);if(learner.assessment)assert.equal(receipt.correct,undefined);else assert.equal(receipt.correct,true);
 learner.receipts.add(receipt.receipt);
 const replay=await request('retry',path+'/answers',event,learner.token);assert.equal(replay.receipt,receipt.receipt);
}));
await Promise.all(learners.map(async learner=>{
 const path='/sessions/'+learner.session;await request('finish',path+'/complete',{},learner.token);
 const report=await request('report',path+'/report',null,learner.token);
 assert.equal(report.rows.length,answersPerLearner);assert.ok(report.rows.every(r=>r.correct));assert.equal(learner.receipts.size,answersPerLearner);
}));
const latency=Object.fromEntries([...times].map(([stage,ms])=>{
 ms.sort((a,b)=>a-b);const p=f=>Math.round(ms[Math.ceil(ms.length*f)-1]);
 return [stage,{requests:ms.length,p50ms:p(.50),p95ms:p(.95),maxMs:p(1)}];
}));
const output={runtime:'Isolated local Wrangler workerd plus D1 emulator',bankVersion:health.bankVersion,concurrentLearners:classSize,
 answersPerLearner,totalAnswers:classSize*answersPerLearner,identicalReceiptReplays:classSize*answersPerLearner,
 requests:[...times.values()].reduce((a,ms)=>a+ms.length,0),elapsedMs:Math.round(performance.now()-start),stages:latency,
 limits:'One synchronized classroom on this host. Production edge latency, network contention and sustained capacity require separate evidence.'};
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify(output));
