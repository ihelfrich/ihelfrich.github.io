// Construct a synthetic pre-redesign database, take an online SQLite backup, and
// apply the real migrations only to the restored copy. No learner paths are accepted.
import assert from 'node:assert/strict';
import {DatabaseSync,backup} from 'node:sqlite';
import {mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {buildBank} from '../../src/lib/econ-practice/index.mjs';
import {createLocalDB} from '../../services/econ-response/local-db.mjs';
import {archivedBank} from '../../services/econ-response/bank-archive.mjs';
const dir=mkdtempSync(join(tmpdir(),'practice-restore-')),legacy=join(dir,'legacy.sqlite'),copy=join(dir,'recovery.sqlite');
const migrations=new URL('../../services/econ-response/migrations/',import.meta.url);
const files=readdirSync(migrations).filter(f=>f.endsWith('.sql')).sort();
const before=files.filter(f=>Number(f.slice(0,4))<=14),after=files.slice(before.length);
const hash=s=>createHash('sha256').update(s).digest('hex');
const version='2026.10.13.35',stamp='2026-10-14T10:00:00.000Z';
const item=buildBank({originalMacro:true}).find(q=>q.course==='ap-macro'&&q.format==='numeric'&&q.version===version);
const snapshot=JSON.stringify(item),chunk=JSON.stringify([item]);
const manifest=JSON.stringify({version,itemCount:1,chunks:[{course:item.course,unit:item.unit,count:1,sha256:hash(chunk)}]});
const event='restore-event',raw=JSON.stringify(item.answer),payload=hash(raw);
const readLedger=db=>db.prepare('SELECT r.ledger_sequence,r.event_id,r.raw_answer_json,r.correct,r.payload_sha256,p.item_snapshot_json,s.bank_version FROM responses r JOIN presentations p ON p.id=r.presentation_id JOIN sessions s ON s.id=r.session_id ORDER BY r.ledger_sequence').all();
let db,restored,adapter;
try{
 db=new DatabaseSync(legacy);for(const f of before)db.exec(readFileSync(new URL(f,migrations),'utf8'));
 const add=(name,record)=>{
  const cols=Object.keys(record);
  db.prepare('INSERT INTO '+name+' ('+cols.join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')').run(...Object.values(record));
 };
 add('participants',{id:'learner',created_at:stamp,identity_kind:'anonymous',consent_version:'fixture-consent',consent_at:stamp});
 add('sessions',{id:'session',participant_id:'learner',course:item.course,mode:'practice',bank_version:version,started_at:stamp,token_hash:'synthetic-hash',expires_at:stamp});
 add('presentations',{id:'shown',session_id:'session',item_id:item.id,item_version:version,family_id:item.family,topic:item.topic,unit:item.unit,presented_at:stamp,selection_probability:1,selection_pool_size:1,selection_engine_version:'fixture',model_version:'provisional',first_family_exposure:1,item_snapshot_json:snapshot});
 add('responses',{event_id:event,presentation_id:'shown',session_id:'session',participant_id:'learner',attempt_number:1,raw_answer_json:raw,correct:1,score:1,client_submitted_at:stamp,server_received_at:stamp,elapsed_ms:20000,active_ms:14000,hints_used:0,feedback_before_answer:0,validity:'valid',calibration_eligible:0,payload_sha256:payload});
 add('bank_versions',{version,manifest_json:manifest,manifest_sha256:hash(manifest),created_at:stamp});
 add('bank_chunks',{version,course:item.course,unit:item.unit,items_json:chunk});
 const original=readLedger(db);
 await backup(db,copy);restored=new DatabaseSync(copy);assert.deepEqual(readLedger(restored),original);
 const recoveryStart=performance.now();
 for(const name of after)restored.exec(readFileSync(new URL(name,migrations),'utf8'));
 assert.deepEqual(readLedger(restored),original);
 assert.equal(restored.prepare('SELECT confidence FROM responses').get().confidence,null);
 assert.deepEqual(restored.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('responses') WHERE name='confidence'").get().n,0);
 adapter=createLocalDB(copy);
 const saved=await archivedBank(adapter,version,item.course);
 assert.deepEqual(saved.find(q=>q.id===item.id),item);
 const report={scope:'New temporary synthetic SQLite database, online snapshot and isolated restore. No production data.',legacyBank:version,
  baselineSchema:before.at(-1),applied:after,ledgerRows:original.length,matchingPayloadHash:true,matchingQuestionSnapshot:true,
  archivedQuestionRead:true,confidenceDefault:null,foreignKeyViolations:0,integrity:'ok',originalDatabaseUntouched:true,recoveryMs:Math.round(performance.now()-recoveryStart)};
 if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{adapter?.close();restored?.close();db?.close();rmSync(dir,{recursive:true,force:true});}
