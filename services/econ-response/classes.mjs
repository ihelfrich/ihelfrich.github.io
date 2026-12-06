import {all,query,requireValue,uuid,hash,iso,HttpError} from './common.mjs';
import {retiredItems} from './item-quality.mjs';
import {BANK_VERSION} from '../../src/lib/econ-practice/index.mjs';
import {examForms} from '../../content/practice/ap-macro/exam-forms.mjs';
import {isInstructor} from './auth.mjs';
import {createAssignment} from './assignments.mjs';
import {knownCourse} from '../../src/lib/econ-practice/curriculum.mjs';
import {classifyItem} from '../../src/lib/practice/mastery.ts';

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const invite=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>alphabet[b%32]).join('');
export const canTeach=(p,env)=>isInstructor(p,env)||(p.identity_kind==='account'&&(env.CLASS_TUTOR_SUBJECT_HASHES??'').split(',').map(x=>x.trim()).filter(Boolean).includes(p.identity_subject_hash));
const consent='class-assigned-work-v1';
async function owned(db,id,p,env){
 requireValue(canTeach(p,env),'Tutor access required.',403);
 const row=await query(db,'SELECT id,title,course FROM teaching_classes WHERE id=? AND owner_id=? AND archived_at IS NULL',id,p.id).first();
 requireValue(row,'Class not available.',404);return row;
}
async function dashboard(db,group){
 const members=await all(db,`SELECT p.id,p.verified_email AS email,m.joined_at AS joinedAt FROM teaching_members m JOIN participants p ON p.id=m.participant_id WHERE m.class_id=? ORDER BY m.joined_at,p.id`,group.id);
 const tasks=await all(db,'SELECT id,title,feedback_mode,unit_filter,skill_set,item_count,duration_minutes,opens_at,closes_at FROM assignments WHERE class_id=? AND disabled_at IS NULL ORDER BY created_at DESC',group.id);
 const started=await all(db,`SELECT s.participant_id AS id,s.assignment_id AS assignmentId,count(*) AS sessions FROM sessions s JOIN assignments a ON a.id=s.assignment_id JOIN teaching_members m ON m.participant_id=s.participant_id AND m.class_id=a.class_id WHERE a.class_id=? GROUP BY s.participant_id,s.assignment_id`,group.id);
 const exams=await all(db,'SELECT id,title,template,opens_at,closes_at,max_attempts FROM class_exams WHERE class_id=? ORDER BY created_at DESC',group.id);
 const examAttempts=await all(db,`SELECT p.id,p.class_exam_id,p.participant_id,p.stage,p.due_at,p.completed_at,
 (SELECT SUM(json_array_length(m.marks)) FROM paper_self_scores m WHERE m.attempt_id=p.id) AS rubricPointsReviewed,
 (SELECT SUM(entry.value) FROM paper_self_scores m,json_each(m.marks) entry WHERE m.attempt_id=p.id) AS rubricPointsEarned,
 CASE WHEN p.stage='complete' THEN (SELECT COUNT(*) FROM json_each(p.snapshot,'$.mc') card
    JOIN paper_answers a ON a.attempt_id=p.id AND a.item_id=json_extract(card.value,'$.id')
    WHERE json_extract(a.answer,'$')=json_extract(card.value,'$.answerIndex')) END AS mcCorrect,
 json_array_length(p.snapshot,'$.mc') AS mcPossible
 FROM paper_attempts p JOIN class_exams e ON e.id=p.class_exam_id JOIN teaching_members m ON m.participant_id=p.participant_id AND m.class_id=e.class_id WHERE e.class_id=? ORDER BY p.created_at,p.id`,group.id);
 const people=new Map(members.map(m=>[m.id,{...m,started:[],skills:{},activeMs:0,assisted:0,answered:0,confidence:{},mistakes:[]}]));
 for(const r of started)people.get(r.id)?.started.push(r.assignmentId);
 const skills={},misconceptions={};
 // A high-water mark keeps pagination bounded while a class works. Only assigned sessions enter this report.
 const until=(await query(db,'SELECT COALESCE(MAX(ledger_sequence),0) AS n FROM responses').first()).n;
 let after=0;
 for(;;){
  const rows=await all(db,`SELECT r.ledger_sequence,r.participant_id,r.score,r.confidence,r.hints_used,r.active_ms,r.correct,r.raw_answer_json,q.item_snapshot_json
    FROM responses r JOIN sessions s ON s.id=r.session_id JOIN assignments a ON a.id=s.assignment_id JOIN presentations q ON q.id=r.presentation_id
    JOIN teaching_members m ON m.participant_id=r.participant_id AND m.class_id=a.class_id
    WHERE a.class_id=? AND r.ledger_sequence>? AND r.ledger_sequence<=? AND r.attempt_number=1 AND r.validity NOT IN ('late-receipt','after-completion')
    AND (s.mode='practice' OR s.completed_at IS NOT NULL) ORDER BY r.ledger_sequence LIMIT 200`,group.id,after,until);
  for(const r of rows){
   const person=people.get(r.participant_id);if(!person)continue;
   const item=JSON.parse(r.item_snapshot_json),skill=classifyItem(item).skill;
   for(const map of [skills,person.skills]){
    const cell=map[skill]??={attempts:0,credit:0,correct:0};cell.attempts++;cell.credit+=r.score;cell.correct+=r.correct;
   }
   person.answered++;person.activeMs+=r.active_ms;person.assisted+=Number(r.hints_used>0);
   if(r.confidence){const c=person.confidence[r.confidence]??={count:0,correct:0};c.count++;c.correct+=r.correct;}
   if(!r.correct){
    const raw=JSON.parse(r.raw_answer_json),rationales=item.teaching?.distractorRationales??[];
    const selected=item.format==='choice'?rationales.filter(x=>x.option===item.options[raw]):
      item.format==='structured'?rationales.filter(x=>{const f=item.activity.fields.find(f=>f.id===x.field),values=[raw[x.field]].flat();
       return f?.options?.some(o=>values.includes(o.id)&&o.label===x.option);}):[];
    const tags=[...new Set(selected.map(x=>x.misconception).filter(Boolean))];
    for(const tag of tags)misconceptions[tag]=(misconceptions[tag]??0)+1;
    person.mistakes.unshift({itemId:item.id,skill,title:item.title,prompt:item.prompt,explanation:item.explanation,tags});
    if(person.mistakes.length>10)person.mistakes.pop();
   }
  }
  if(rows.length<200)break;after=rows.at(-1).ledger_sequence;
 }
 return {group,tasks,exams,examAttempts,students:[...people.values()],skills,misconceptions,scope:'First attempts on assigned practice and completed diagnostics in this class.'};
}
export async function classes(request,env,p,path,body){
 requireValue(p.identity_kind==='account','Sign in with Google to use a class.',403);
 const method=request.method;
 if(path==='/classes'&&method==='GET'){
  const joined=await all(env.DB,'SELECT c.id,c.title,c.course,m.joined_at FROM teaching_classes c JOIN teaching_members m ON m.class_id=c.id WHERE m.participant_id=? AND c.archived_at IS NULL ORDER BY c.created_at',p.id);
  const teacher=canTeach(p,env),owned=teacher?await all(env.DB,'SELECT id,title,course FROM teaching_classes WHERE owner_id=? AND archived_at IS NULL ORDER BY created_at',p.id):[];
  const exams=await all(env.DB,`SELECT e.id,e.title,e.template,e.opens_at,e.closes_at,e.max_attempts,c.title AS classTitle,
  (SELECT COUNT(*) FROM paper_attempts p WHERE p.class_exam_id=e.id AND p.participant_id=?) AS attempts
  FROM class_exams e JOIN teaching_classes c ON c.id=e.class_id JOIN teaching_members m ON m.class_id=c.id WHERE m.participant_id=? AND c.archived_at IS NULL ORDER BY e.closes_at`,p.id,p.id);
  return {joined,owned,exams,canTeach:teacher};
 }
 if(path==='/classes'&&method==='POST'){
  requireValue(canTeach(p,env),'Tutor access required.',403);
  const b=await body(request);requireValue(typeof b.title==='string'&&b.title.trim().length>=1&&b.title.trim().length<=120&&knownCourse(b.course),'Provide a class title and course.');
  const id=uuid(),code=invite();await query(env.DB,'INSERT INTO teaching_classes(id,owner_id,title,course,code_hash,created_at) VALUES(?,?,?,?,?,?)',id,p.id,b.title.trim(),b.course,await hash(code),iso()).run();
  return {id,code,title:b.title.trim()};
 }
 if(path==='/classes/join'&&method==='POST'){
  const b=await body(request),code=String(b.code??'').trim().toUpperCase().replaceAll('-','');
  requireValue(b.shareAssigned===true&&code.length===16,'Enter a class code and agree to share assigned work.');
  const digest=await hash(code),group=await query(env.DB,'SELECT id,title FROM teaching_classes WHERE code_hash=? AND archived_at IS NULL',digest).first();
  requireValue(group,'Class invite unavailable.',404);
  const results=await env.DB.batch([
   query(env.DB,'INSERT INTO teaching_members SELECT id,?,?,? FROM teaching_classes WHERE id=? AND code_hash=? AND archived_at IS NULL ON CONFLICT(class_id,participant_id) DO UPDATE SET consent_version=excluded.consent_version',p.id,iso(),consent,group.id,digest),
   query(env.DB,'INSERT OR IGNORE INTO assignment_members SELECT a.id,m.participant_id FROM assignments a JOIN teaching_members m ON m.class_id=a.class_id WHERE a.class_id=? AND m.participant_id=? AND a.disabled_at IS NULL',group.id,p.id)
  ]);requireValue(results[0].meta.changes===1,'Class invite changed.',409);return {joined:true,...group};
 }
 const match=path.match(/^\/classes\/([a-f0-9-]{36})(?:\/(rotate|assignments|exams|leave))?$/);requireValue(match,'Unknown class route.',404);
 if(match[2]==='leave'&&method==='POST'){
  await env.DB.batch([
   query(env.DB,'DELETE FROM assignment_members WHERE participant_id=? AND assignment_id IN (SELECT id FROM assignments WHERE class_id=?)',p.id,match[1]),
   query(env.DB,'DELETE FROM teaching_members WHERE class_id=? AND participant_id=?',match[1],p.id)
  ]);return {left:true};
 }
 const group=await owned(env.DB,match[1],p,env);
 if(!match[2]&&method==='GET')return dashboard(env.DB,group);
 if(match[2]==='rotate'&&method==='POST'){const code=invite();await query(env.DB,'UPDATE teaching_classes SET code_hash=? WHERE id=? AND owner_id=?',await hash(code),group.id,p.id).run();return {code};}
 if(match[2]==='exams'&&method==='POST'){
  const b=await body(request),template=examForms().find(f=>f.id===b.template);
  requireValue(group.course==='ap-macro'&&template,'Choose an AP Macro exam form.');
  requireValue(typeof b.title==='string'&&b.title.trim().length>0&&b.title.length<=160,'Provide an exam title.');
  requireValue(Number.isFinite(Date.parse(b.opensAt))&&Number.isFinite(Date.parse(b.closesAt))&&Date.parse(b.closesAt)>Date.parse(b.opensAt),'Provide valid opening and closing times.');
  requireValue(Number.isInteger(b.maxAttempts)&&b.maxAttempts>=1&&b.maxAttempts<=10,'Choose 1–10 attempts.');
  const retired=new Set(await retiredItems(env.DB,BANK_VERSION));requireValue(!template.mc.some(q=>retired.has(q.id)),'This exam form is under editorial review. Choose a different form.',409);
  const id=uuid();await query(env.DB,'INSERT INTO class_exams(id,class_id,title,template,version,snapshot,opens_at,closes_at,max_attempts,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
   id,group.id,b.title.trim(),template.id,template.version,JSON.stringify(template),new Date(b.opensAt).toISOString(),new Date(b.closesAt).toISOString(),b.maxAttempts,iso()).run();
  return {examId:id};
 }
 if(match[2]==='assignments'&&method==='POST'){const b=await body(request);return createAssignment(env,p,{...b,course:group.course},group.id);}
 throw new HttpError(405,'Method not allowed.');
}
