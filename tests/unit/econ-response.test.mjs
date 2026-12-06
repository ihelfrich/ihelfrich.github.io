import {fixtureAnswer} from '../helpers/econ-answer-key.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {classifyItem} from '../../src/lib/practice/mastery.ts';
import worker from '../../services/econ-response/worker.mjs';
import {CONSENT_VERSION} from '../../services/econ-response/common.mjs';
import {createLocalDB} from '../../services/econ-response/local-db.mjs';
import {buildBank} from '../../src/lib/econ-practice/index.mjs';
const bank=new Map(buildBank().map(q=>[q.id,q]));
function setup(){const DB=createLocalDB();for(const file of readdirSync(new URL('../../services/econ-response/migrations/',import.meta.url)).filter(n=>n.endsWith('.sql')).sort())DB.exec(readFileSync(new URL(`../../services/econ-response/migrations/${file}`,import.meta.url),'utf8'));const env={DB,ADMIN_TOKEN:'test-only-admin',ALLOW_BOOTSTRAP_ADMIN:'true',ALLOWED_ORIGINS:'https://ihelfrich.github.io'};return {env,call:async(path,data,token,method=data?'POST':'GET')=>{const res=await worker.fetch(new Request(`https://api.example${path}`,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(data?{body:JSON.stringify(data)}:{})}),env);return {status:res.status,...await res.json()};}};}
async function enrolled(t,mode='practice'){const p=await t.call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});assert.equal(p.status,200);const s=await t.call('/sessions',{course:'ap-micro',mode},p.token);assert.equal(s.status,200);const next=await t.call(`/sessions/${s.sessionId}/next`,{},p.token);assert.equal(next.status,200);return {p,s,next};}
function answer(next){const q=bank.get(next.item.id);return {eventId:crypto.randomUUID(),presentationId:next.presentationId,attemptNumber:1,response:fixtureAnswer(q),elapsedMs:5000,activeMs:4500,submittedAt:new Date().toISOString()};}
test('answer receipt proves durable storage and duplicate retry does not create another row',async()=>{const t=setup(),{p,s,next}=await enrolled(t);assert.equal(next.item.answer,undefined);assert.equal(next.item.answerIndex,undefined);const a=answer(next);const r=await t.call(`/sessions/${s.sessionId}/answers`,a,p.token);assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.persisted,true);assert.equal(r.correct,true);const retry=await t.call(`/sessions/${s.sessionId}/answers`,a,p.token);assert.equal(retry.receipt,r.receipt);const count=await t.env.DB.prepare('SELECT COUNT(*) AS n FROM responses').first();assert.equal(count.n,1);const conflict=await t.call(`/sessions/${s.sessionId}/answers`,{...a,activeMs:4000},p.token);assert.equal(conflict.status,200);assert.equal(conflict.persisted,true);assert.equal(conflict.countsTowardResult,false);assert.ok(conflict.receiptId);t.env.DB.close();});
test('profiles cannot read or write another participant session',async()=>{const t=setup(),a=await enrolled(t),b=await enrolled(t);const result=await t.call(`/sessions/${a.s.sessionId}/answers`,answer(a.next),b.p.token);assert.equal(result.status,404);assert.equal((await t.call(`/sessions/${a.s.sessionId}/report`,null,b.p.token)).status,404);t.env.DB.close();});
test('assessment withholds feedback, disallows retries and requires sign-in for assigned mode',async()=>{const t=setup(),{p,s,next}=await enrolled(t,'assessment');const a=answer(next),r=await t.call(`/sessions/${s.sessionId}/answers`,a,p.token);assert.equal(r.status,200);assert.equal(r.correct,undefined);assert.equal((await t.call(`/sessions/${s.sessionId}/hint`,{presentationId:next.presentationId},p.token)).status,403);assert.equal((await t.call('/sessions',{course:'ap-micro',mode:'assessment',assigned:true},p.token)).status,403);assert.equal((await t.call(`/sessions/${s.sessionId}/answers`,{...a,eventId:crypto.randomUUID(),attemptNumber:2},p.token)).countsTowardResult,false);await t.call(`/sessions/${s.sessionId}/complete`,{},p.token);const report=await t.call(`/sessions/${s.sessionId}/report`,null,p.token);assert.equal(report.rows[0].correct,true);t.env.DB.close();});
test('repeated next calls return the same outstanding presentation',async()=>{const t=setup(),{p,s,next}=await enrolled(t);const r=await t.call(`/sessions/${s.sessionId}/next`,{},p.token);assert.equal(r.presentationId,next.presentationId);t.env.DB.close();});
test('admin exports are private and record an audit entry',async()=>{const t=setup(),{p,s,next}=await enrolled(t);await t.call(`/sessions/${s.sessionId}/answers`,answer(next),p.token);assert.equal((await t.call('/admin/responses',null,p.token)).status,403);const exported=await t.call('/admin/responses',null,'test-only-admin');assert.equal(exported.rows.length,1);assert.equal(exported.hasMore,false);assert.equal((await t.env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log').first()).n,1);t.env.DB.close();});
test('untrusted origins and invalid consent are rejected',async()=>{const t=setup();assert.equal((await t.call('/profiles',{accepted:false,consentVersion:CONSENT_VERSION})).status,400);const r=await worker.fetch(new Request('https://api.example/health',{headers:{Origin:'https://untrusted.example'}}),t.env);assert.equal(r.status,403);t.env.DB.close();});
test('late and post-completion answers are retained exactly once but excluded from measurement',async()=>{
 for(const reason of ['late-receipt','after-completion']){
  const t=setup(),{p,s,next}=await enrolled(t,'assessment');
  if(reason==='late-receipt')await t.env.DB.prepare('UPDATE sessions SET expires_at=? WHERE id=?').bind('2000-01-01T00:00:00.000Z',s.sessionId).run();
  else await t.call(`/sessions/${s.sessionId}/complete`,{},p.token);
  const a=answer(next),r=await t.call(`/sessions/${s.sessionId}/answers`,a,p.token);
  assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.persisted,true);assert.equal(r.validity,reason);assert.equal(r.countsTowardResult,false);
  const retry=await t.call(`/sessions/${s.sessionId}/answers`,a,p.token);assert.equal(retry.validity,reason);assert.equal(retry.receipt,r.receipt);
  const stored=await t.env.DB.prepare('SELECT COUNT(*) AS n,calibration_eligible FROM responses').first();assert.equal(stored.n,1);assert.equal(stored.calibration_eligible,0);
  const report=await t.call(`/sessions/${s.sessionId}/report`,null,p.token);assert.equal(report.rows[0].countsTowardResult,false);assert.equal(report.rows[0].validity,reason);
  assert.equal((await t.call(`/sessions/${s.sessionId}/next`,{},p.token)).status,409);t.env.DB.close();
 }
});
test('instructor student pagination returns every profile once across multiple pages',async()=>{
 const t=setup(),ids=[];
 for(let i=0;i<205;i++){const id=crypto.randomUUID();ids.push(id);await t.env.DB.prepare('INSERT INTO participants (id,created_at,identity_kind,consent_version,consent_at,verified_email) VALUES (?,?,?,?,?,?)').bind(id,new Date().toISOString(),'account',CONSENT_VERSION,new Date().toISOString(),`synthetic-${i}@example.test`).run();}
 const {readAllPages}=await import('../../src/scripts/econ-pages.mjs');let requests=0;
 const rows=await readAllPages(async path=>{requests++;const page=await t.call(path,null,'test-only-admin');assert.equal(page.status,200);assert.ok(page.students.length<=100);return page;},'/admin/students','students');
 assert.equal(requests,3);assert.deepEqual(rows.map(r=>r.id),ids.sort());
 assert.equal((await t.call('/admin/students?after=invalid',null,'test-only-admin')).status,400);t.env.DB.close();
});
test('client list retrieval fails visibly if a cursor repeats',async()=>{
 const {readAllPages}=await import('../../src/scripts/econ-pages.mjs');
 await assert.rejects(readAllPages(async()=>({students:[],hasMore:true,nextCursor:'same'}),'/admin/students','students'),/did not advance/);
});
test('participant history export isolates owners and withholds unfinished assessment keys',async()=>{
 const t=setup(),a=await enrolled(t,'assessment'),b=await enrolled(t);
 await t.call(`/sessions/${a.s.sessionId}/answers`,answer(a.next),a.p.token);
 await t.call(`/sessions/${b.s.sessionId}/answers`,answer(b.next),b.p.token);
 const first=await t.call('/profile/responses',null,a.p.token);assert.equal(first.status,200);assert.equal(first.rows.length,1);assert.equal(first.rows[0].sessionId,a.s.sessionId);assert.equal(first.rows[0].correct,undefined);assert.equal(first.rows[0].item.answer,undefined);assert.equal(first.rows[0].item.answerIndex,undefined);assert.equal(first.rows[0].item.explanation,undefined);
 assert.equal(first.rows[0].selectedMisconceptions,undefined);assert.equal(first.rows[0].commonPitfalls,undefined);
 assert.equal((await t.call(`/profile/responses?after=${first.nextCursor}`,null,a.p.token)).rows.length,0);
 await t.call(`/sessions/${a.s.sessionId}/complete`,{},a.p.token);
 const completed=await t.call('/profile/responses',null,a.p.token);assert.equal(completed.rows[0].correct,true);assert.ok(completed.rows[0].explanation);
 assert.equal((await t.call('/profile/responses?after=-1',null,a.p.token)).status,400);t.env.DB.close();
});
test('a missing historical archive preserves outstanding answers and returns a recoverable error',async()=>{
 const t=setup(),{p,s,next}=await enrolled(t,'assessment');
 await t.env.DB.prepare('UPDATE sessions SET bank_version=? WHERE id=?').bind('previous-bank',s.sessionId).run();
 const outstanding=await t.call(`/sessions/${s.sessionId}/next`,{},p.token);assert.equal(outstanding.presentationId,next.presentationId);
 const saved=await t.call(`/sessions/${s.sessionId}/answers`,answer(next),p.token);assert.equal(saved.persisted,true);
 const finished=await t.call(`/sessions/${s.sessionId}/next`,{},p.token);assert.equal(finished.status,503);assert.equal(finished.done,undefined);
 assert.equal((await t.env.DB.prepare('SELECT COUNT(*) AS n FROM presentations WHERE session_id=?').bind(s.sessionId).first()).n,1);
 await t.call(`/sessions/${s.sessionId}/complete`,{},p.token);const report=await t.call(`/sessions/${s.sessionId}/report`,null,p.token);assert.equal(report.bankVersion,'previous-bank');assert.notEqual(report.currentBankVersion,report.bankVersion);assert.equal(report.rows.length,1);assert.equal(report.rows[0].correct,true);t.env.DB.close();
});
test('multipart partial credit is durably stored and excluded from binary calibration',async()=>{
 const t=setup(),{p,s,next}=await enrolled(t,'assessment');
 const item={...bank.get(next.item.id),format:'multipart',parts:[{id:'q',prompt:'Quantity',answer:20,tolerance:.005,points:2,explanation:'Solve quantity.'},{id:'p',prompt:'Price',answer:40,tolerance:.005,points:1,explanation:'Substitute quantity.'}]};
 await t.env.DB.prepare('UPDATE presentations SET item_snapshot_json=? WHERE id=?').bind(JSON.stringify(item),next.presentationId).run();
 const shown=await t.call(`/sessions/${s.sessionId}/next`,{},p.token);assert.equal(shown.item.parts[0].answer,undefined);
 const r=await t.call(`/sessions/${s.sessionId}/answers`,{...answer(next),response:{q:20,p:41}},p.token);assert.equal(r.persisted,true);assert.equal(r.score,undefined);
 const stored=await t.env.DB.prepare('SELECT score,correct,calibration_eligible,raw_answer_json FROM responses').first();assert.equal(stored.score,2/3);assert.equal(stored.correct,0);assert.equal(stored.calibration_eligible,0);assert.deepEqual(JSON.parse(stored.raw_answer_json),{q:20,p:41});
 await t.call(`/sessions/${s.sessionId}/complete`,{},p.token);const report=await t.call(`/sessions/${s.sessionId}/report`,null,p.token);assert.equal(report.rows[0].score,2/3);assert.equal(report.rows[0].parts[0].earned,2);t.env.DB.close();
});
test('malformed request bodies fail without creating participant or response records',async()=>{
 const t=setup();
 for(const raw of ['null','[]','1','"text"','{bad',JSON.stringify({accepted:true,consentVersion:CONSENT_VERSION,padding:'x'.repeat(9000)})]){
  const res=await worker.fetch(new Request('https://api.example/profiles',{method:'POST',headers:{'Content-Type':'application/json'},body:raw}),t.env);
  assert.equal(res.status,raw.length>8192?413:400);
 }
 assert.equal((await t.env.DB.prepare('SELECT COUNT(*) AS n FROM participants').first()).n,0);
 assert.equal((await t.env.DB.prepare('SELECT COUNT(*) AS n FROM responses').first()).n,0);t.env.DB.close();
});

test('concurrent sessions mark only one first exposure to a question family',async()=>{
 const t=setup(),p=await t.call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});
 const start=()=>t.call('/sessions',{course:'college-micro',mode:'assessment',topic:'1.2'},p.token);
 const sessions=await Promise.all([start(),start()]);sessions.forEach(s=>assert.equal(s.status,200));
 // Hold both presentation writes until both requests have finished their reads.
 const prepare=t.env.DB.prepare.bind(t.env.DB);let arrivals=0,release;
 const gate=new Promise(resolve=>{release=resolve;});
 t.env.DB.prepare=sql=>{const statement=prepare(sql);if(!sql.startsWith('INSERT INTO presentations'))return statement;return {bind(...args){const bound=statement.bind(...args);return {...bound,run:async()=>{if(++arrivals===2)release();await gate;return bound.run();}};}};};
 const questions=await Promise.all(sessions.map(s=>t.call(`/sessions/${s.sessionId}/next`,{},p.token)));
 questions.forEach(q=>{assert.equal(q.status,200);assert.equal(q.item.family,'mrs');});
 const rows=(await t.env.DB.prepare('SELECT first_family_exposure FROM presentations').all()).results;
 assert.equal(rows.length,2);assert.equal(rows.reduce((sum,r)=>sum+r.first_family_exposure,0),1);
 const receipts=await Promise.all(sessions.map((s,i)=>t.call(`/sessions/${s.sessionId}/answers`,answer(questions[i]),p.token)));
 receipts.forEach(r=>assert.equal(r.status,200));
 const evidence=await t.env.DB.prepare('SELECT SUM(calibration_eligible) AS n FROM responses').first();assert.equal(evidence.n,1);t.env.DB.close();
});

test('concurrent retries return one durable receipt and conflicting events cannot replace it',async()=>{
 const t=setup(),{p,s,next}=await enrolled(t,'assessment'),a=answer(next);
 const receipts=await Promise.all([t.call(`/sessions/${s.sessionId}/answers`,a,p.token),t.call(`/sessions/${s.sessionId}/answers`,a,p.token)]);
 receipts.forEach(r=>assert.equal(r.status,200));assert.equal(receipts[0].receipt,receipts[1].receipt);
 const conflict=await t.call(`/sessions/${s.sessionId}/answers`,{...a,eventId:crypto.randomUUID()},p.token);assert.equal(conflict.status,200);assert.equal(conflict.persisted,true);assert.equal(conflict.countsTowardResult,false);assert.ok(conflict.receiptId);
 const row=await t.env.DB.prepare('SELECT COUNT(*) AS n,event_id FROM responses').first();assert.equal(row.n,1);assert.equal(row.event_id,a.eventId);t.env.DB.close();
});

test('a hint committed during answer processing is captured at receipt time without retroactive changes',async()=>{
 const t=setup(),{p,s,next}=await enrolled(t,'practice');
 const prepare=t.env.DB.prepare.bind(t.env.DB);let injected=false;
 t.env.DB.prepare=sql=>{const statement=prepare(sql);if(!sql.startsWith('INSERT INTO responses'))return statement;return {bind(...args){const bound=statement.bind(...args);return {...bound,run:async()=>{
  if(!injected){injected=true;const hint=await t.call(`/sessions/${s.sessionId}/hint`,{presentationId:next.presentationId},p.token);assert.equal(hint.status,200);}
  return bound.run();
 }};}};};
 const receipt=await t.call(`/sessions/${s.sessionId}/answers`,answer(next),p.token);assert.equal(receipt.status,200);
 const stored=await t.env.DB.prepare('SELECT hints_used FROM responses').first();assert.equal(stored.hints_used,1);
 const later=await t.call(`/sessions/${s.sessionId}/hint`,{presentationId:next.presentationId},p.token);assert.equal(later.status,200);
 const unchanged=await t.env.DB.prepare('SELECT hints_used FROM responses').first();assert.equal(unchanged.hints_used,1);
 const report=await t.call(`/sessions/${s.sessionId}/report`,null,p.token);assert.equal(report.status,200);t.env.DB.close();
});

test('completion or expiry between selection and insertion cannot create another presentation',async()=>{
 for(const boundary of ['complete','expire']){
  const t=setup(),{p,s,next}=await enrolled(t,'assessment');await t.call(`/sessions/${s.sessionId}/answers`,answer(next),p.token);
  const prepare=t.env.DB.prepare.bind(t.env.DB);let injected=false;
  t.env.DB.prepare=sql=>{const statement=prepare(sql);if(!sql.startsWith('INSERT INTO presentations'))return statement;return {bind(...args){const bound=statement.bind(...args);return {...bound,run:async()=>{
   if(!injected){injected=true;if(boundary==='complete'){const completed=await t.call(`/sessions/${s.sessionId}/complete`,{},p.token);assert.equal(completed.status,200);}else await prepare('UPDATE sessions SET expires_at=? WHERE id=?').bind('2000-01-01T00:00:00.000Z',s.sessionId).run();}
   return bound.run();
  }};}};};
  const result=await t.call(`/sessions/${s.sessionId}/next`,{},p.token);assert.equal(result.status,409,boundary);assert.equal(result.presentationId,undefined);
  const stored=await prepare('SELECT COUNT(*) AS n FROM presentations WHERE session_id=?').bind(s.sessionId).first();assert.equal(stored.n,1,boundary);t.env.DB.close();
 }
});

test('an answer delayed past expiry is retained with the actual database receipt time and excluded from scoring',async()=>{
 const t=setup(),{p,s,next}=await enrolled(t,'assessment');const prepare=t.env.DB.prepare.bind(t.env.DB);let expiry,injected=false;
 t.env.DB.prepare=sql=>{const statement=prepare(sql);if(!sql.startsWith('INSERT INTO responses'))return statement;return {bind(...args){const bound=statement.bind(...args);return {...bound,run:async()=>{
  if(!injected){injected=true;expiry=new Date(Date.now()+50).toISOString();await prepare('UPDATE sessions SET expires_at=? WHERE id=?').bind(expiry,s.sessionId).run();await new Promise(resolve=>setTimeout(resolve,100));}
  return bound.run();
 }};}};};
 const payload=answer(next),receipt=await t.call(`/sessions/${s.sessionId}/answers`,payload,p.token);
 assert.equal(receipt.status,200);assert.equal(receipt.persisted,true);assert.equal(receipt.validity,'late-receipt');assert.equal(receipt.countsTowardResult,false);assert.ok(receipt.receipt>=expiry);
 const stored=await prepare('SELECT raw_answer_json,server_received_at,calibration_eligible FROM responses').first();assert.equal(stored.raw_answer_json,JSON.stringify(payload.response));assert.equal(stored.server_received_at,receipt.receipt);assert.equal(stored.calibration_eligible,0);
 const retry=await t.call(`/sessions/${s.sessionId}/answers`,payload,p.token);assert.equal(retry.receipt,receipt.receipt);assert.equal(retry.validity,'late-receipt');t.env.DB.close();
});

test('private history exports and student-directory reads identify the authenticated instructor',async()=>{
 const t=setup();t.env.INSTRUCTOR_SUBJECT_HASHES='synthetic-instructor-a,synthetic-instructor-b';
 const instructors=[];
 for(const subject of t.env.INSTRUCTOR_SUBJECT_HASHES.split(',')){
  const p=await t.call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});
  await t.env.DB.prepare("UPDATE participants SET identity_kind='account',identity_subject_hash=? WHERE id=?").bind(subject,p.participantId).run();instructors.push(p);
 }
 for(const p of instructors){assert.equal((await t.call('/admin/responses',null,p.token)).status,200);assert.equal((await t.call('/admin/students',null,p.token)).status,200);}
 const rows=(await t.env.DB.prepare('SELECT actor,action,details_json FROM audit_log ORDER BY rowid').all()).results;
 assert.deepEqual(rows.map(r=>[r.actor,r.action]),instructors.flatMap(p=>[[p.participantId,'response-export'],[p.participantId,'student-directory-read']]));
 assert.equal(rows.some(r=>r.details_json.includes('verified_email')),false);
 const assignment=await t.call('/admin/assignments',{title:'Synthetic audit test',course:'ap-micro',itemCount:6,maxAttempts:1,opensAt:new Date(Date.now()-1000).toISOString(),closesAt:new Date(Date.now()+60000).toISOString(),participantIds:[instructors[1].participantId]},instructors[0].token);assert.equal(assignment.status,200);
 assert.equal((await t.call('/admin/assignments/'+assignment.assignmentId,null,instructors[0].token)).status,200);
 const access=await t.env.DB.prepare("SELECT actor,target FROM audit_log WHERE action='assignment-report-read'").first();assert.equal(access.actor,instructors[0].participantId);assert.equal(access.target,assignment.assignmentId);
 const outsider=await t.call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});assert.equal((await t.call('/admin/responses',null,outsider.token)).status,403);
 assert.equal((await t.env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log').first()).n,6);t.env.DB.close();
});

test('response exports pin their ledger boundary while later answers continue arriving',async()=>{
 const t=setup(),{p,s,next}=await enrolled(t);await t.call(`/sessions/${s.sessionId}/answers`,answer(next),p.token);
 // Synthetic receipt fixtures isolate pagination from the interactive attempt limit.
 for(let i=2;i<=501;i++)await t.env.DB.prepare(`INSERT INTO responses (event_id,presentation_id,session_id,participant_id,attempt_number,raw_answer_json,correct,score,client_submitted_at,server_received_at,elapsed_ms,active_ms,hints_used,feedback_before_answer,validity,calibration_eligible,payload_sha256) SELECT ?,presentation_id,session_id,participant_id,?,raw_answer_json,correct,score,client_submitted_at,server_received_at,elapsed_ms,active_ms,hints_used,feedback_before_answer,validity,0,payload_sha256 FROM responses WHERE ledger_sequence=1`).bind(crypto.randomUUID(),i).run();
 for(const [route,token] of [['/profile/responses',p.token],['/admin/responses','test-only-admin']]){
  const first=await t.call(route,null,token);assert.equal(first.rows.length,500);assert.equal(first.hasMore,true);
  const before=first.snapshotThrough;
  await t.env.DB.prepare(`INSERT INTO responses (event_id,presentation_id,session_id,participant_id,attempt_number,raw_answer_json,correct,score,client_submitted_at,server_received_at,elapsed_ms,active_ms,hints_used,feedback_before_answer,validity,calibration_eligible,payload_sha256) SELECT ?,presentation_id,session_id,participant_id,?,raw_answer_json,correct,score,client_submitted_at,server_received_at,elapsed_ms,active_ms,hints_used,feedback_before_answer,validity,0,payload_sha256 FROM responses WHERE ledger_sequence=1`).bind(crypto.randomUUID(),before+1).run();
  const second=await t.call(route+'?after='+encodeURIComponent(first.nextCursor),null,token);assert.equal(second.status,200);assert.equal(second.snapshotThrough,before);assert.equal(second.rows.length,before-500);assert.equal(second.hasMore,false);
  const fresh=await t.call(route,null,token);assert.equal(fresh.snapshotThrough,before+1);
  assert.equal((await t.call(route+'?after=v1:10:2',null,token)).status,400);
 }
 t.env.DB.close();
});

test('instructor summary separates practice retries, first attempts, assessments and excluded receipts',async()=>{
 const t=setup(),practice=await enrolled(t,'practice'),a=answer(practice.next),item=bank.get(practice.next.item.id);
 const wrong=item.format==='choice'?(a.response+1)%item.options.length:item.format==='multipart'?Object.fromEntries(Object.entries(a.response).map(([k,v])=>[k,v+100])):a.response+100;
 await t.call(`/sessions/${practice.s.sessionId}/answers`,{...a,response:wrong},practice.p.token);
 await t.call(`/sessions/${practice.s.sessionId}/answers`,{...a,eventId:crypto.randomUUID(),attemptNumber:2},practice.p.token);
 const assessment=await enrolled(t,'assessment');await t.call(`/sessions/${assessment.s.sessionId}/answers`,answer(assessment.next),assessment.p.token);
 const late=await enrolled(t,'practice');await t.call(`/sessions/${late.s.sessionId}/complete`,{},late.p.token);await t.call(`/sessions/${late.s.sessionId}/answers`,answer(late.next),late.p.token);
 const report=await t.call('/admin/summary',null,'test-only-admin');assert.equal(report.status,200);assert.equal(report.courses.length,2);
 const p=report.courses.find(r=>r.mode==='practice'),d=report.courses.find(r=>r.mode==='assessment');
 assert.equal(p.responses,3);assert.equal(p.countedAttempts,2);assert.equal(p.excludedReceipts,1);assert.equal(p.attemptAccuracy,.5);assert.equal(p.firstAttempts,1);assert.equal(p.firstAttemptAccuracy,0);assert.equal(p.firstAttemptMeanCredit,0);
 assert.equal(d.responses,1);assert.equal(d.firstAttempts,1);assert.equal(d.firstAttemptAccuracy,1);assert.equal(d.firstAttemptMeanCredit,1);t.env.DB.close();
});

test('conflicting submissions have durable idempotent receipts and private exports without changing scores',async()=>{
 const t=setup(),{p,s,next}=await enrolled(t,'assessment'),a=answer(next),path=`/sessions/${s.sessionId}/answers`;
 const original=await t.call(path,a,p.token);
 const alternate={...a,eventId:crypto.randomUUID(),activeMs:4000};
 const receipts=await Promise.all([t.call(path,alternate,p.token),t.call(path,alternate,p.token)]);
 for(const r of receipts){assert.equal(r.status,200);assert.equal(r.persisted,true);assert.equal(r.countsTowardResult,false);assert.equal(r.correct,undefined);assert.equal(r.calibrationEligible,false);}
 assert.equal(receipts[0].receiptId,receipts[1].receiptId);assert.equal(receipts[0].receipt,receipts[1].receipt);
 const changed={...a,activeMs:3500};const conflict=await t.call(path,changed,p.token);assert.equal(conflict.validity,'idempotency-conflict');
 const originalRetry=await t.call(path,a,p.token);assert.equal(originalRetry.receipt,original.receipt);assert.equal(originalRetry.receiptId,undefined);
 const history=await t.call('/profile/unscored-submissions',null,p.token);assert.equal(history.rows.length,2);assert.deepEqual(JSON.parse(history.rows[0].payload_json),alternate);
 const stranger=await enrolled(t);assert.equal((await t.call('/profile/unscored-submissions',null,stranger.p.token)).rows.length,0);
 assert.equal((await t.call('/admin/unscored-submissions',null,p.token)).status,403);
 const exported=await t.call('/admin/unscored-submissions',null,'test-only-admin');assert.equal(exported.rows.length,2);
 assert.equal((await t.env.DB.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='unscored-submission-export'").first()).n,1);
 const summary=await t.call('/admin/summary',null,'test-only-admin');assert.equal(summary.courses[0].responses,1);
 assert.equal((await t.call(`/sessions/${s.sessionId}/report`,null,p.token)).rows.length,1);
 // An invalid shape and another participant's presentation are not accepted into this ledger.
 assert.equal((await t.call(path,{...a,eventId:crypto.randomUUID(),response:[]},p.token)).status,400);
 assert.equal((await t.call(path,{...a,eventId:crypto.randomUUID(),presentationId:stranger.next.presentationId},p.token)).status,404);
 assert.equal((await t.call('/profile/unscored-submissions',null,p.token)).rows.length,2);
 t.env.DB.close();
});

test('a retained out-of-sequence submission never becomes scored on a later retry',async()=>{
 const t=setup(),{p,s,next}=await enrolled(t),a=answer(next),path=`/sessions/${s.sessionId}/answers`,early={...a,eventId:crypto.randomUUID(),attemptNumber:2};
 const retained=await t.call(path,early,p.token);assert.equal(retained.validity,'attempt-sequence-conflict');
 await t.call(path,a,p.token);
 const retry=await t.call(path,early,p.token);assert.equal(retry.receiptId,retained.receiptId);assert.equal(retry.countsTowardResult,false);
 assert.equal((await t.env.DB.prepare('SELECT COUNT(*) AS n FROM responses').first()).n,1);
 const fresh=await t.call(path,{...early,eventId:crypto.randomUUID()},p.token);assert.equal(fresh.countsTowardResult,true);
 t.env.DB.close();
});

test('anonymous linking transfers separately retained submissions and preserves their receipt identity',async()=>{
 const {createChallenge,finishSignIn}=await import('../../services/econ-response/auth.mjs');
 const t=setup(),{p,s,next}=await enrolled(t),a=answer(next),path=`/sessions/${s.sessionId}/answers`;
 await t.call(path,a,p.token);const alternate={...a,eventId:crypto.randomUUID()};const receipt=await t.call(path,alternate,p.token);
 const anonymous=await t.env.DB.prepare('SELECT * FROM participants WHERE id=?').bind(p.participantId).first();
 t.env.GOOGLE_CLIENT_ID='test-only-client';const challenge=await createChallenge(t.env,anonymous);
 const signed=await finishSignIn(t.env,anonymous,{challengeId:challenge.challengeId,credential:'test-only',accepted:true,consentVersion:CONSENT_VERSION,linkAnonymous:true},async()=>({subjectHash:'test-link-submission',email:'link@example.test'}));
 const history=await t.call('/profile/unscored-submissions',null,signed.token);assert.equal(history.rows.length,1);assert.equal(history.rows[0].participant_id,signed.participantId);assert.equal(history.rows[0].receipt_id,receipt.receiptId);
 assert.equal((await t.call(path,alternate,signed.token)).receiptId,receipt.receiptId);
 assert.equal((await t.call('/profile/unscored-submissions',null,p.token)).status,401);t.env.DB.close();
});

test('unscored export pagination pins its own boundary while new submissions arrive',async()=>{
 const t=setup(),{p,s,next}=await enrolled(t),a=answer(next),path=`/sessions/${s.sessionId}/answers`;
 const retained=await t.call(path,{...a,attemptNumber:3},p.token);assert.ok(retained.receiptId);
 for(let i=0;i<500;i++)await t.env.DB.prepare("INSERT INTO unscored_submissions (receipt_id,participant_id,session_id,presentation_id,event_id,payload_sha256,payload_json,reason,server_received_at) VALUES (?,?,?,?,?,?,?,'attempt-sequence-conflict',?)").bind(crypto.randomUUID(),p.participantId,s.sessionId,next.presentationId,crypto.randomUUID(),`fixture-${i}`,'{}',new Date().toISOString()).run();
 const first=await t.call('/profile/unscored-submissions',null,p.token);assert.equal(first.rows.length,500);assert.equal(first.hasMore,true);assert.equal(first.snapshotThrough,501);
 await t.call(path,{...a,eventId:crypto.randomUUID(),attemptNumber:4},p.token);
 const last=await t.call(`/profile/unscored-submissions?after=${encodeURIComponent(first.nextCursor)}`,null,p.token);assert.equal(last.rows.length,1);assert.equal(last.hasMore,false);assert.equal(last.snapshotThrough,501);
 const refreshed=await t.call('/profile/unscored-submissions',null,p.token);assert.equal(refreshed.snapshotThrough,502);t.env.DB.close();
});

test('linking between authorization and insertion cannot strand an answer under the anonymous owner',async()=>{
 const {createChallenge,finishSignIn}=await import('../../services/econ-response/auth.mjs');
 for(const ledger of ['responses','unscored_submissions']){
  const t=setup(),{p,s,next}=await enrolled(t),a=answer(next),path=`/sessions/${s.sessionId}/answers`;
  if(ledger==='unscored_submissions')a.attemptNumber=3;
  t.env.GOOGLE_CLIENT_ID='test-only-client';
  const anonymous=await t.env.DB.prepare('SELECT * FROM participants WHERE id=?').bind(p.participantId).first();
  const challenge=await createChallenge(t.env,anonymous),prepare=t.env.DB.prepare.bind(t.env.DB);let signed;
  t.env.DB.prepare=sql=>{const statement=prepare(sql);if(!sql.startsWith(`INSERT INTO ${ledger} `))return statement;return {bind(...args){const bound=statement.bind(...args);return {...bound,run:async()=>{
   if(!signed)signed=await finishSignIn(t.env,anonymous,{challengeId:challenge.challengeId,credential:'test-only',accepted:true,consentVersion:CONSENT_VERSION,linkAnonymous:true},async()=>({subjectHash:'race-link',email:'race@example.test'}));
   return bound.run();
  }};}};};
  const interrupted=await t.call(path,a,p.token);assert.equal(interrupted.status,401,ledger);assert.equal(interrupted.persisted,undefined);
  assert.equal((await prepare(`SELECT COUNT(*) AS n FROM ${ledger} WHERE participant_id=?`).bind(p.participantId).first()).n,0);
  const retry=await t.call(path,a,signed.token);assert.equal(retry.status,200,ledger);assert.equal(retry.persisted,true);
  assert.equal((await prepare(`SELECT COUNT(*) AS n FROM ${ledger} WHERE participant_id=?`).bind(signed.participantId).first()).n,1);
  t.env.DB.close();
 }
});

test('bank archive rejects version reuse and detects missing chunks instead of ending sessions',async()=>{
 const {registerBank,archivedBank}=await import('../../services/econ-response/bank-archive.mjs');
 const t=setup(),items=[...bank.values()].filter(q=>q.course==='college-macro').map(q=>({...q,version:'archive-test'}));
 await registerBank(t.env.DB,'archive-test',items);await registerBank(t.env.DB,'archive-test',items);
 const archived=await archivedBank(t.env.DB,'archive-test','college-macro');assert.equal(archived.length,items.length);
 await assert.rejects(registerBank(t.env.DB,'archive-test',items.map((q,i)=>i? q:{...q,prompt:'Changed'})),/without a new version/);
 await assert.rejects(t.env.DB.prepare("UPDATE bank_chunks SET items_json='[]' WHERE version='archive-test'").run(),/immutable/);
 await t.env.DB.prepare("DELETE FROM bank_chunks WHERE version='archive-test' AND unit=?").bind(items[0].unit).run();
 await assert.rejects(archivedBank(t.env.DB,'archive-test','college-macro'),/incomplete/);t.env.DB.close();
});

test('presentations retain and export the exact parameters returned by selection',async()=>{
 const {itemParameters}=await import('../../src/lib/econ-practice/irt.mjs');
 const t=setup(),{p,s,next}=await enrolled(t,'assessment');
 const row=await t.env.DB.prepare('SELECT * FROM presentations WHERE id=?').bind(next.presentationId).first();
 await assert.rejects(t.env.DB.prepare('UPDATE presentations SET model_version=? WHERE id=?').bind('changed',next.presentationId).run(),/immutable/);
 const params=JSON.parse(row.measurement_parameters_json);assert.deepEqual(params,itemParameters(JSON.parse(row.item_snapshot_json)));assert.equal(params.modelVersion,row.model_version);
 await t.call(`/sessions/${s.sessionId}/answers`,answer(next),p.token);
 const exported=await t.call('/admin/responses',null,'test-only-admin');assert.deepEqual(JSON.parse(exported.rows[0].measurement_parameters_json),params);t.env.DB.close();
});

test('question library protects keys, audits access, and paginates the complete filtered bank',async()=>{
 const t=setup();try{
  const p=await t.call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});
  assert.equal((await t.call('/admin/questions',null,p.token)).status,403);
  assert.equal((await t.call('/admin/questions')).status,401);
  const ids=[];let cursor='',version='',hasMore=true;
  while(hasMore){const page=await t.call(`/admin/questions?course=ap-micro&unit=1&after=${encodeURIComponent(cursor)}${version?`&version=${encodeURIComponent(version)}`:''}`,null,'test-only-admin');assert.equal(page.status,200);assert.ok(page.items.length<=30);for(const q of page.items){assert.deepEqual(q,bank.get(q.id));assert.ok(page.hints[q.id].hintVersion);assert.ok(page.hints[q.id].hint);ids.push(q.id);}hasMore=page.hasMore;cursor=page.nextCursor;version=page.bankVersion;}
  assert.equal((await t.call('/admin/questions?version=old-bank',null,'test-only-admin')).status,409);
  assert.equal((await t.call('/admin/questions?after=some-id',null,'test-only-admin')).status,400);
  const expected=[...bank.values()].filter(q=>q.course==='ap-micro'&&q.unit===1).map(q=>q.id).sort();assert.deepEqual(ids,expected);
  assert.ok((await t.env.DB.prepare("SELECT COUNT(*) n FROM audit_log WHERE action='question-library-read'").first()).n>0);
  assert.equal((await t.call('/admin/questions?course=invalid',null,'test-only-admin')).status,400);
 }finally{t.env.DB.close();}
});

test('session report distinguishes planned, presented, unanswered and repeated attempts',async()=>{
 const t=setup();try{const {p,s,next}=await enrolled(t);let report=await t.call(`/sessions/${s.sessionId}/report`,null,p.token);assert.deepEqual(report.coverage,{planned:36,presented:1,unanswered:1,answered:0});const a=answer(next);await t.call(`/sessions/${s.sessionId}/answers`,a,p.token);await t.call(`/sessions/${s.sessionId}/answers`,{...a,eventId:crypto.randomUUID(),attemptNumber:2},p.token);await t.call(`/sessions/${s.sessionId}/next`,{},p.token);report=await t.call(`/sessions/${s.sessionId}/report`,null,p.token);assert.deepEqual(report.coverage,{planned:36,presented:2,unanswered:1,answered:1});assert.equal(report.rows.length,2);assert.deepEqual(report.rows.map(r=>r.attemptNumber),[1,2]);assert.ok(report.rows.every(r=>r.sequence===1&&r.presentationId===next.presentationId));}finally{t.env.DB.close();}
});

test('instructor assignment report separates unanswered questions from excluded receipts',async()=>{
 const t=setup();try{
  const {p,s,next}=await enrolled(t,'assessment'),assignmentId=crypto.randomUUID(),at=new Date().toISOString();
  await t.env.DB.prepare('INSERT INTO assignments (id,title,course,bank_version,item_count,max_attempts,opens_at,closes_at,created_at,created_by,unit_filter,topic_filter) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(assignmentId,'Test report','ap-micro',[...bank.values()][0].version,6,1,at,'2099-01-01T00:00:00Z',at,'test',0,'').run();
  await t.env.DB.prepare('UPDATE sessions SET assignment_id=?,assignment_attempt=1,target_count=6 WHERE id=?').bind(assignmentId,s.sessionId).run();
  const {assignmentReport}=await import('../../services/econ-response/assignments.mjs');
  let report=await assignmentReport(t.env,assignmentId);assert.equal(report.sessions[0].presented,1);assert.equal(report.sessions[0].unanswered,1);assert.equal(report.sessions[0].answered,0);
  await t.call(`/sessions/${s.sessionId}/complete`,{},p.token);await t.call(`/sessions/${s.sessionId}/answers`,answer(next),p.token);
  report=await assignmentReport(t.env,assignmentId);assert.equal(report.sessions[0].received,1);assert.equal(report.sessions[0].answered,0);assert.equal(report.sessions[0].unanswered,0);assert.equal(report.sessions[0].total_credit,0);assert.equal(report.sessions[0].separately_retained,0);
 }finally{t.env.DB.close();}
});

test('hint content and version are durable and counted atomically in the owner report',async()=>{
 const t=setup();try{const {p,s,next}=await enrolled(t);const hint=await t.call(`/sessions/${s.sessionId}/hint`,{presentationId:next.presentationId},p.token);assert.equal(hint.status,200);assert.ok(hint.hintId);const stored=await t.env.DB.prepare('SELECT * FROM hint_events WHERE id=?').bind(hint.hintId).first();assert.equal(stored.hint_text,hint.hint);assert.equal(stored.hint_version,hint.hintVersion);assert.equal((await t.env.DB.prepare('SELECT hints_used FROM presentations WHERE id=?').bind(next.presentationId).first()).hints_used,1);const report=await t.call(`/sessions/${s.sessionId}/report`,null,p.token);assert.equal(report.hints[0].id,hint.hintId);await assert.rejects(t.env.DB.prepare('UPDATE hint_events SET hint_text=? WHERE id=?').bind('changed',hint.hintId).run(),/immutable/);await t.call(`/sessions/${s.sessionId}/complete`,{},p.token);assert.equal((await t.call(`/sessions/${s.sessionId}/hint`,{presentationId:next.presentationId},p.token)).status,409);assert.equal((await t.env.DB.prepare('SELECT COUNT(*) n FROM hint_events').first()).n,1);}finally{t.env.DB.close();}
});

test('instructor hint export is private and freezes its ledger boundary across pages',async()=>{
 const t=setup();try{const {p,s,next}=await enrolled(t);assert.equal((await t.call('/admin/hints',null,p.token)).status,403);
 for(let i=0;i<501;i++)await t.env.DB.prepare('INSERT INTO hint_events (id,presentation_id,hint_version,hint_scope,hint_text) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),next.presentationId,'test','test','Synthetic guidance').run();
 const first=await t.call('/admin/hints',null,'test-only-admin');assert.equal(first.rows.length,500);assert.equal(first.hasMore,true);assert.equal(first.snapshotThrough,501);assert.equal(first.rows[0].participant_id,p.participantId);
 await t.call(`/sessions/${s.sessionId}/hint`,{presentationId:next.presentationId},p.token);
 const last=await t.call(`/admin/hints?after=${encodeURIComponent(first.nextCursor)}`,null,'test-only-admin');assert.equal(last.rows.length,1);assert.equal(last.hasMore,false);assert.equal(last.snapshotThrough,501);assert.equal((await t.env.DB.prepare("SELECT COUNT(*) n FROM audit_log WHERE action='hint-export'").first()).n,2);
 }finally{t.env.DB.close();}
});

test('learning notes require an owned answer and a finished diagnostic; history keeps the original item',async()=>{
 const t=setup();
 try{
  const {p,s,next}=await enrolled(t,'assessment'),event=answer(next);
  await t.call('/sessions/'+s.sessionId+'/answers',{...event,confidence:'sure'},p.token);
  const data={eventId:event.eventId,note:'The denominator is the labor force.'};
  assert.equal((await t.call('/profile/learning-note',data,p.token)).status,404);
  assert.equal((await t.call('/profile/responses',null,p.token)).rows[0].correct,undefined);
  await t.call('/sessions/'+s.sessionId+'/complete',{},p.token);
  const other=await t.call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});
  assert.equal((await t.call('/profile/learning-note',data,other.token)).status,404);
  assert.equal((await t.call('/profile/learning-note',data,p.token)).saved,true);
  const {rows}=await t.call('/profile/responses',null,p.token);
  assert.equal(rows[0].note,data.note);assert.equal(rows[0].confidence,'sure');
  assert.equal(rows[0].item.id,next.item.id);assert.match(rows[0].item.revision,/^[a-f0-9]{64}$/);
 }finally{t.env.DB.close();}
});

test('focused practice serves the requested skill; assessment cannot be narrowed through the practice filter',async()=>{
 const t=setup();
 try{
  const p=await t.call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});
  const selection={course:'ap-macro',unit:0,skill:'ap-macro:debt-stock'};
  assert.equal((await t.call('/sessions',{...selection,mode:'assessment'},p.token)).status,400);
  const s=await t.call('/sessions',{...selection,mode:'practice'},p.token);
  const first=await t.call('/sessions/'+s.sessionId+'/next',{},p.token);
  assert.equal(classifyItem(first.item).skill,selection.skill);
  assert.equal((await t.call('/sessions',{...selection,skill:'ap-macro:invented',mode:'practice'},p.token)).status,400);
 }finally{t.env.DB.close();}
});

test('assessment persists a graph and a direction response, withholding the rubric until completion',async t=>{
 const service=setup();
 t.after(()=>service.env.DB.close());
 const {p,s,next}=await enrolled(service,'assessment');
 const path='/sessions/'+s.sessionId;
 const item={
  ...bank.get(next.item.id),format:'structured',prompt:'A fuel shortage raises production costs. Shift the affected schedule and predict output.',
  activity:{kind:'scenario-cluster',fields:[
   {id:'diagram',kind:'graph',model:'adas',label:'Shift the affected schedule'},
   {id:'output',kind:'select',label:'Real GDP',options:[{id:'rises',label:'Rises'},{id:'falls',label:'Falls'}]},
  ]},
  key:{
   diagram:{answer:{ad:0,sras:-1,lras:0},explanation:'Higher costs reduce output at each price.'},
   output:{answer:'falls',explanation:'The new intersection lies left of the old one.'},
  }
 };
 await service.env.DB.prepare('UPDATE presentations SET item_snapshot_json=? WHERE id=?').bind(JSON.stringify(item),next.presentationId).run();
 const shown=await service.call(path+'/next',{},p.token);
 assert.equal(shown.item.key,undefined);assert.equal(shown.item.explanation,undefined);
 const invalid={...answer(next),response:{diagram:{ad:0,sras:-2},output:'rises'}};
 assert.equal((await service.call(path+'/answers',invalid,p.token)).status,400);
 const payload={...invalid,response:{diagram:{ad:0,sras:-2,lras:0},output:'rises'}};
 const receipt=await service.call(path+'/answers',payload,p.token);
 assert.equal(receipt.persisted,true);assert.equal(receipt.parts,undefined);
 const row=await service.env.DB.prepare('SELECT raw_answer_json,score,calibration_eligible FROM responses').first();
 assert.deepEqual(JSON.parse(row.raw_answer_json),payload.response);
 assert.equal(row.score,.5);assert.equal(row.calibration_eligible,0);
 assert.equal((await service.call(path+'/report',null,p.token)).rows[0].parts,undefined);
 await service.call(path+'/complete',{},p.token);
 const result=(await service.call(path+'/report',null,p.token)).rows[0];
 assert.equal(result.parts[0].correct,true);assert.equal(result.parts[1].answer,'Falls');
});

test('large unit archives split by UTF-8 bytes and missing overflow pages fail closed',async t=>{
 const {registerBank,archivedBank}=await import('../../services/econ-response/bank-archive.mjs');
 const {env}=setup();t.after(()=>env.DB.close());
 const version='page-test',course='ap-macro',unit=3;
 const items=Array.from({length:5},(_,i)=>({version,course,unit,id:'item-'+i,prompt:'é'.repeat(70000)}));
 await registerBank(env.DB,version,items);
 const overflow=await env.DB.prepare('SELECT COUNT(*) AS n FROM bank_chunk_pages WHERE version=?').bind(version).first();
 assert.equal(overflow.n,1);
 assert.deepEqual(await archivedBank(env.DB,version,course),items);
 await registerBank(env.DB,version,items.toReversed());
 await env.DB.prepare('DELETE FROM bank_chunk_pages WHERE version=?').bind(version).run();
 await assert.rejects(archivedBank(env.DB,version,course),/incomplete/);
});

test('a five-question drill can request a distinct twin in the same session', async t => {
 const service=setup();
 t.after(()=>service.env.DB.close());
 const p=await service.call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});
 const s=await service.call('/sessions',{course:'ap-micro',mode:'practice',drill:'five',skill:'ap-micro:opportunity-cost'},p.token);
 const route='/sessions/'+s.sessionId;
 let q=await service.call(route+'/next',{},p.token);
 const first=q.item;
 for(let sequence=1;sequence<=5;sequence++){
  assert.equal(q.sequence,sequence);
  assert.equal((await service.call(route+'/answers',answer(q),p.token)).status,200);
  q=await service.call(route+'/next',sequence===1?{twinOf:q.presentationId}:{},p.token);
  if(sequence===1){assert.equal(q.item.family,first.family);assert.notEqual(q.item.id,first.id);}
 }
 assert.equal(q.reason,'session-length');
 assert.equal((await service.call('/sessions',{course:'ap-micro',mode:'assessment',drill:'five'},p.token)).status,400);
});

test('the timed drill preserves the question on screen and stops issuing prompts at 90 seconds',async t=>{
 const service=setup();t.after(()=>service.env.DB.close());
 const p=await service.call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});
 const s=await service.call('/sessions',{course:'ap-micro',mode:'practice',drill:'ninety-seconds'},p.token);
 assert.equal(Date.parse(s.drillDeadline)-Date.parse(s.startedAt),90000);
 const route='/sessions/'+s.sessionId,q=await service.call(route+'/next',{},p.token);
 await service.env.DB.prepare('UPDATE sessions SET drill_deadline=? WHERE id=?').bind('2001-01-01T00:00:00Z',s.sessionId).run();
 assert.equal((await service.call(route+'/next',{},p.token)).presentationId,q.presentationId);
 assert.equal((await service.call(route+'/answers',answer(q),p.token)).countsTowardResult,true);
 assert.equal((await service.call(route+'/next',{},p.token)).reason,'drill-time-limit');
});

test('profile deletion requires a current owner-bound confirmation and preserves other learners and model releases',async t=>{
 const h=setup();t.after(()=>h.env.DB.close());
 const a=await enrolled(h,'assessment'),b=await enrolled(h);
 await h.call('/sessions/'+a.s.sessionId+'/answers',answer(a.next),a.p.token);
 await h.call('/sessions/'+b.s.sessionId+'/answers',answer(b.next),b.p.token);
 const sessions=await h.call('/profile/records/sessions?after=0',null,a.p.token);
 assert.deepEqual(sessions.rows.map(s=>s.id),[a.s.sessionId]);
 assert.equal((await h.call('/profile/records/sessions?after=invalid',null,a.p.token)).status,400);
 const attempts=await h.call('/profile/records/presentations',null,a.p.token);
 assert.equal(attempts.rows.length,1);assert.equal('item_snapshot_json' in attempts.rows[0],false);
 const challenge=await h.call('/profile/deletion-challenge',{},a.p.token);
 const payload={confirmation:challenge.confirmation,confirmText:'DELETE'};
 assert.equal((await h.call('/profile/delete',payload,b.p.token)).status,409);
 assert.equal((await h.call('/profile/delete',{...payload,confirmText:'no'},a.p.token)).status,400);
 assert.equal((await h.call('/profile/responses',null,a.p.token)).rows.length,1);
 await assert.rejects(h.env.DB.prepare('DELETE FROM session_model_pins WHERE session_id=?').bind(a.s.sessionId).run(),/retained/);
 assert.equal((await h.call('/profile/delete',payload,a.p.token)).deleted,true);
 assert.equal((await h.call('/profile',null,a.p.token)).status,401);
 assert.equal((await h.call('/privacy/deletion-receipt',{confirmation:payload.confirmation})).deleted,true);
 assert.equal((await h.call('/profile/responses',null,b.p.token)).rows.length,1);
 const db=h.env.DB;assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE participant_id=?').bind(a.p.participantId).first()).n,0);
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM privacy_confirmations').first()).n,0);
 assert.ok((await db.prepare('SELECT COUNT(*) AS n FROM bank_versions').first()).n>0);
});

test('the editorial queue ingests flags, reports first-response distractors and pins retirements to future sessions',async t=>{
 const h=setup();t.after(()=>h.env.DB.close());
 const p=await h.call('/profiles',{accepted:true,consentVersion:CONSENT_VERSION});
 const all=[...bank.values()].filter(q=>q.course==='ap-micro');
 const item=all.find(q=>q.format==='choice'&&all.filter(x=>x.family===q.family).length===1);
 const params={course:item.course,mode:'practice',skill:item.course+':'+item.family};
 const old=await h.call('/sessions',params,p.token),q=await h.call('/sessions/'+old.sessionId+'/next',{},p.token);
 assert.equal(q.item.id,item.id);
 const a=answer(q);a.response=(item.answerIndex+1)%item.options.length;await h.call('/sessions/'+old.sessionId+'/answers',a,p.token);
 assert.equal((await h.call('/profile/item-flag',{presentationId:q.presentationId,reason:'ambiguous',note:'Please review the framing.'},p.token)).saved,true);
 const admin='test-only-admin',path='/admin/item-quality?course=ap-micro&filter=review';
 assert.equal((await h.call(path,null,p.token)).status,403);
 const queue=await h.call(path,null,admin);assert.equal(queue.items.length,1);const row=queue.items[0];
 assert.equal(row.id,item.id);assert.equal(row.n,1);assert.equal(row.percentCorrect,0);assert.equal(row.options[a.response].n,1);assert.equal(row.flags[0].count,1);
 const note=await h.call('/admin/item-quality/flags?'+new URLSearchParams({version:item.version,item:item.id}),null,admin);assert.equal(note.rows[0].note,'Please review the framing.');
 const prior=await h.call('/sessions',params,p.token),decision={itemId:item.id,version:item.version,retired:true,rationale:'Retiring this version for a wording revision.'};
 await h.call('/admin/item-quality/decision',decision,admin);
 assert.equal((await h.call('/sessions',params,p.token)).status,400);
 assert.equal((await h.call('/sessions/'+prior.sessionId+'/next',{},p.token)).item.id,item.id);
 await h.call('/admin/item-quality/decision',{...decision,retired:false,rationale:'Editorial review confirms the original interpretation.'},admin);
 assert.equal((await h.call('/sessions',params,p.token)).status,200);
});
test('a skipped question advances once, stays unanswered and earns no mastery or diagnostic credit',async()=>{
 const t=setup();try{
  const {p,s,next}=await enrolled(t,'assessment'),url='/sessions/'+s.sessionId;
  const first={presentationId:next.presentationId};
  assert.equal((await t.call(url+'/skip',first,p.token)).skipped,true);
  const again=await t.call(url+'/next',{},p.token);
  assert.notEqual(again.item.id,next.item.id);assert.equal(again.sequence,2);
  assert.equal((await t.call(url+'/skip',first,p.token)).skipped,true);
  assert.equal((await t.call(url+'/next',{},p.token)).presentationId,again.presentationId);
  await t.call(url+'/answers',answer(again),p.token);
  assert.equal((await t.call(url+'/skip',{presentationId:again.presentationId},p.token)).status,409);
  await t.call(url+'/complete',{},p.token);const result=await t.call(url+'/report',null,p.token);
  assert.equal(result.coverage.unanswered,1);assert.equal(result.rows.length,1);assert.equal(result.rows[0].presentationId,again.presentationId);
 }finally{t.env.DB.close();}
});
