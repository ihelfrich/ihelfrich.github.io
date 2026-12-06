import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {itemQuality,itemRest} from '../../services/econ-response/item-quality.mjs';
import {createLocalDB} from '../../services/econ-response/local-db.mjs';
import {buildBank,BANK_VERSION} from '../../src/lib/econ-practice/index.mjs';

test('corrected point-biserials use distinct learners and same-occasion rest scores, split by model',async t=>{
 assert.equal(itemRest({n:29}),null);assert.equal(itemRest({n:30,x:0,y:1,xx:0,yy:2,xy:0}),null);
 const db=createLocalDB();t.after(()=>db.close());
 const base=new URL('../../services/econ-response/migrations/',import.meta.url);
 for(const f of readdirSync(base).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,base),'utf8'));
 const bank=buildBank(),items=bank.filter(q=>q.course==='ap-micro'&&q.unit===1&&q.format==='choice').slice(0,4);
 for(let i=0;i<34;i++){
  const id=crypto.randomUUID(),sid=crypto.randomUUID(),at=new Date().toISOString();
  const statements=[db.prepare("INSERT INTO participants(id,created_at,identity_kind,consent_version,consent_at) VALUES(?,?,'anonymous','test',?)").bind(id,at,at),
   db.prepare("INSERT INTO sessions(id,participant_id,course,mode,bank_version,started_at,completed_at,token_hash,expires_at) VALUES(?,?,'ap-micro','assessment',?,?,?,'test',?)").bind(sid,id,BANK_VERSION,at,at,at)];
  items.forEach((q,j)=>{
   const pr=crypto.randomUUID(),model=i>=30?'second-model':'first-model';
   const correct=Number(j===0?i%2===0:i%2===1);
   statements.push(db.prepare("INSERT INTO presentations(id,session_id,item_id,item_version,family_id,topic,unit,presented_at,selection_probability,selection_pool_size,selection_engine_version,model_version,first_family_exposure,item_snapshot_json,sequence) VALUES(?,?,?,?,?,?,1,?,1,1,'test',?,1,?,?)").bind(pr,sid,q.id,q.version,q.family,q.topic,at,model,JSON.stringify(q),j+1));
   statements.push(db.prepare("INSERT INTO responses(event_id,presentation_id,session_id,participant_id,attempt_number,raw_answer_json,correct,score,client_submitted_at,server_received_at,elapsed_ms,active_ms,hints_used,feedback_before_answer,validity,calibration_eligible,payload_sha256) VALUES(?,?,?,?,1,?,?,?,?,?,5000,4500,0,0,'valid',1,'test')").bind(crypto.randomUUID(),pr,sid,id,JSON.stringify(correct?q.answerIndex:(q.answerIndex+1)%4),correct,correct,at,at));
  });await db.batch(statements);
 }
 const report=await itemQuality(db,new URL('https://local.test/?course=ap-micro&filter=review'),bank,BANK_VERSION);
 const item=report.items.find(q=>q.id===items[0].id);assert.ok(item?.weak);assert.equal(item.percentCorrect,50);
 assert.equal(item.models.find(m=>m.id==='first-model').r,-1);assert.equal(item.models.find(m=>m.id==='second-model').r,null);
});
