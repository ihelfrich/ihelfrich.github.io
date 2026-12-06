import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {createLocalDB} from '../../services/econ-response/local-db.mjs';
import {issueCredential} from '../../services/econ-response/auth.mjs';
import worker from '../../services/econ-response/worker.mjs';
import {CONSENT_VERSION} from '../../services/econ-response/common.mjs';
test('a tutor can teach only their roster, and the heatmap excludes private work and unfinished diagnostics',async t=>{
 const DB=createLocalDB();t.after(()=>DB.close());
 const base=new URL('../../services/econ-response/migrations/',import.meta.url);
 for(const f of readdirSync(base).filter(f=>f.endsWith('.sql')).sort())DB.exec(readFileSync(new URL(f,base),'utf8'));
 const env={DB,CLASS_TUTOR_SUBJECT_HASHES:'tutor-a,tutor-b'};
 async function account(subject){
  const id=crypto.randomUUID(),at=new Date().toISOString();
  await DB.prepare('INSERT INTO participants(id,created_at,identity_kind,identity_subject_hash,verified_email,consent_version,consent_at) VALUES (?,?,\'account\',?,?,?,?)').bind(id,at,subject,subject+'@example.test',CONSENT_VERSION,at).run();
  return {id,...await issueCredential(env,id,'account')};
 }
 async function call(path,data,user){
  const r=await worker.fetch(new Request('http://localhost'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+user.token},...(data?{body:JSON.stringify(data)}:{})}),env);
  return {status:r.status,...await r.json()};
 }
 const a=await account('tutor-a'),b=await account('tutor-b'),student=await account('student'),other=await account('other');
 const group=await call('/classes',{course:'ap-micro',title:'Seminar'},a);assert.equal(group.status,200);
 const g='/classes/'+group.id;
 assert.equal((await call(g,null,b)).status,404);assert.equal((await call(g,null,student)).status,403);
 assert.equal((await call('/admin/students',null,a)).status,403);
 assert.equal((await call('/classes/join',{code:group.code,shareAssigned:false},student)).status,400);
 const payload={title:'Opportunity costs',itemCount:6,maxAttempts:1,opensAt:new Date(Date.now()-60000).toISOString(),closesAt:new Date(Date.now()+86400000).toISOString(),
 skills:['ap-micro:opportunity-cost'],feedbackMode:'practice',durationMinutes:15};
 const task=await call(g+'/assignments',payload,a);assert.equal(task.status,200,JSON.stringify(task));
 await call('/classes/join',{code:group.code,shareAssigned:true},student);
 const list=await call('/assignments',null,student);assert.equal(list.assignments.length,1);
 assert.equal((await call('/assignments',null,other)).assignments.length,0);
 const start=()=>call('/sessions',{assignmentId:task.assignmentId,requestId:crypto.randomUUID()},student);
 const session=await start();assert.equal(session.mode,'practice');const route='/sessions/'+session.sessionId;
 const q=await call(route+'/next',{},student);assert.equal(q.item.family,'opportunity-cost');
 const answer=q=>({eventId:crypto.randomUUID(),presentationId:q.presentationId,attemptNumber:1,response:'0',elapsedMs:4500,activeMs:4000,confidence:'sure',submittedAt:new Date().toISOString()});
 assert.equal((await call(route+'/answers',answer(q),student)).status,200);
 const privateSession=await call('/sessions',{course:'ap-micro',mode:'practice',skill:'ap-micro:opportunity-cost'},student);
 const priv='/sessions/'+privateSession.sessionId;await call(priv+'/answers',answer(await call(priv+'/next',{},student)),student);
 const diagnostic=await call(g+'/assignments',{...payload,skills:[],feedbackMode:'assessment',title:'Diagnostic'},a);
 const diag=await call('/sessions',{assignmentId:diagnostic.assignmentId,requestId:crypto.randomUUID()},student);
 const d='/sessions/'+diag.sessionId,next=await call(d+'/next',{},student);
 const raw=next.item.format==='choice'?0:next.item.format==='multipart'?Object.fromEntries(next.item.parts.map(p=>[p.id,'0'])):'0';
 assert.equal((await call(d+'/answers',{...answer(next),response:raw},student)).status,200);
 const report=await call(g,null,a);assert.equal(report.students.length,1);assert.equal(report.students[0].answered,1);assert.equal(report.students[0].activeMs,4000);
 assert.equal(report.students[0].confidence.sure.count,1);assert.equal(report.students[0].mistakes.length,1);
 await call(d+'/complete',{},student);assert.equal((await call(g,null,a)).students[0].answered,2);
 const macro=await call('/classes',{course:'ap-macro',title:'Macro review'},a);
 await call('/classes/join',{code:macro.code,shareAssigned:true},student);
 const exam=await call('/classes/'+macro.id+'/exams',{...payload,template:'form-1',title:'Midterm'},a);
 const examData={template:'form-1',id:crypto.randomUUID(),assignmentId:exam.examId,timed:true};
 assert.equal((await call('/papers',examData,other)).status,404);
 const paper=await call('/papers',examData,student);assert.equal(paper.mc.length,60);assert.equal(paper.review,undefined);
 assert.equal((await call('/papers',examData,student)).id,paper.id);
 assert.equal((await call('/papers',{...examData,id:crypto.randomUUID()},student)).status,409);
 const examRoster=await call('/classes/'+macro.id,null,a);assert.equal(examRoster.examAttempts.length,1);
 assert.equal((await call('/classes',null,student)).exams[0].id,exam.examId);
 await DB.prepare('UPDATE paper_attempts SET due_at=? WHERE id=?').bind('2000-01-01T00:00:00Z',paper.id).run();
 assert.equal((await call('/papers/'+paper.id,null,student)).stage,'complete');
 const rot=await call(g+'/rotate',{},a);assert.notEqual(rot.code,group.code);
 assert.equal((await call('/classes/join',{code:group.code,shareAssigned:true},other)).status,404);
 await call(g+'/leave',{},student);assert.equal((await call(g,null,a)).students.length,0);assert.equal((await call('/assignments',null,student)).assignments.length,0);
});
