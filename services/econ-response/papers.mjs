import {retiredItems} from './item-quality.mjs';
import {BANK_VERSION} from '../../src/lib/econ-practice/index.mjs';
import {examForms} from '../../content/practice/ap-macro/exam-forms.mjs';
import {freeResponse,freeById,publicFRQ} from '../../content/practice/ap-macro/free-response/index.mjs';
import {models,gradeShifts,gradeEquilibriumPoint} from '../../packages/practice-graphs/models.ts';
import {all,query,requireValue,iso,hash} from './common.mjs';
const uuidPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const publicMC=({id,unit,prompt,options,sources})=>({id,unit,prompt,options,sources});
const deadline=(min,timed)=>timed?new Date(Date.now()+min*60_000).toISOString():null;
export function paperCatalog(){
 return {exams:examForms().map(({id,title,mc,frq})=>({id,title,multipleChoice:mc.length,written:frq.length})),
  frqs:freeResponse.map(({id,title,kind,unit,points})=>({id,title,kind,unit,points}))};
}
function getTemplate(id){
 if(id?.startsWith('form-'))return examForms().find(f=>f.id===id);
 const frq=freeById.get(id);return frq?{id:frq.id,title:frq.title,version:frq.version,mc:[],frq:[frq]}:null;
}
async function load(db,owner,id){
 const at=iso();
 await query(db,"UPDATE paper_attempts SET stage='complete',completed_at=due_at,deadline=NULL WHERE id=? AND participant_id=? AND stage!='complete' AND due_at<=?",id,owner,at).run();
 await query(db,`UPDATE paper_attempts SET stage=CASE stage WHEN 'mc' THEN 'break' ELSE 'complete' END,
 completed_at=CASE stage WHEN 'frq' THEN deadline ELSE NULL END,deadline=NULL
 WHERE id=? AND participant_id=? AND stage IN ('mc','frq') AND deadline<=?`,id,owner,at).run();
 const row=await query(db,'SELECT * FROM paper_attempts WHERE id=? AND participant_id=?',id,owner).first();
 requireValue(row,'Paper not found.',404);return row;
}
function validWriting(item,value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==item.parts.length)return false;
 return item.parts.every((part,i)=>{
  const entry=value['p'+i];
  if(!entry||typeof entry!=='object'||Array.isArray(entry)||typeof entry.text!=='string'||entry.text.length>4000)return false;
  if(!part.graph)return Object.keys(entry).length===1;
  const model=models[part.graph.model],curves=model.curves,point=entry.point;
  if(point!==undefined&&(!point||typeof point!=='object'||Array.isArray(point)||Object.keys(point).length!==3||
    !Number.isFinite(point.x)||point.x<0||point.x>model.xMax||!Number.isFinite(point.y)||point.y<0||point.y>model.yMax||
    typeof point.label!=='string'||!point.label.trim()||point.label.length>12))return false;
  return Object.keys(entry).every(k=>['text','shifts','point'].includes(k))&&entry.shifts&&typeof entry.shifts==='object'&&Object.keys(entry.shifts).length===curves.length&&curves.every(c=>Number.isInteger(entry.shifts[c.id])&&Math.abs(entry.shifts[c.id])<=3);
 });
}
function gradeDiagram(graph,entry){
 const model=models[graph.model],shiftCorrect=!!entry&&gradeShifts(model,entry.shifts,graph.shift).correct;
 if(!graph.point)return {graphCorrect:shiftCorrect};
 const pointCorrect=!!entry&&gradeEquilibriumPoint(model,entry.shifts,entry.point,graph.point.label,graph.point.tolerance);
 return {graphCorrect:shiftCorrect&&pointCorrect,shiftCorrect,pointCorrect};
}
function review(snapshot,answers,marks){
 const byId=new Map(answers.map(a=>[a.item_id,JSON.parse(a.answer)]));
 const mc=snapshot.mc.map(item=>{const value=byId.get(item.id);return {id:item.id,correct:value===item.answerIndex,answered:value!==undefined,
  key:item.options[item.answerIndex],explanation:item.explanation,selectedRationale:item.rationales[item.options[value]]};});
 const frq=snapshot.frq.map(item=>{
  const response=byId.get(item.id),own=marks.find(m=>m.item_id===item.id);
  return {id:item.id,pitfall:item.pitfall,sources:item.sources??[],marks:own?JSON.parse(own.marks):null,parts:item.parts.map((part,i)=>({
   ask:part.ask,criteria:part.criteria,...(part.graph?gradeDiagram(part.graph,response?.['p'+i]):{}),
  }))};
 });
 return {mc,frq};
}
async function view(db,row){
 const s=JSON.parse(row.snapshot);
 const answers=await all(db,'SELECT item_id,event_id,answer,revision,received_at FROM paper_answers WHERE attempt_id=?',row.id);
 const mc=s.mc.map(publicMC);
 return {id:row.id,title:s.title,template:row.template,version:row.version,timed:!!row.timed,stage:row.stage,deadline:row.deadline,completedAt:row.completed_at,
  mc,frq:row.stage==='mc'||row.stage==='break'?[]:s.frq.map(publicFRQ),
  answers:Object.fromEntries(answers.map(a=>[a.item_id,{value:JSON.parse(a.answer),revision:a.revision,receipt:a.received_at}])),
  ...(row.stage==='complete'?{review:review(s,answers,await all(db,'SELECT item_id,marks FROM paper_self_scores WHERE attempt_id=?',row.id))}:{})};
}
export async function papers(request,db,participant,path,body){
 const method=request.method;
 if(path==='/papers'&&method==='GET')return {attempts:await all(db,'SELECT id,template,version,stage,created_at,completed_at FROM paper_attempts WHERE participant_id=? ORDER BY created_at DESC LIMIT 100',participant.id)};
 if(path==='/papers'&&method==='POST'){
  const b=await body(request);
  requireValue(typeof b.timed==='boolean'&&uuidPattern.test(b.id),'Invalid paper selection.');
  let assigned=null,template;
  if(b.assignmentId!==undefined){
   requireValue(participant.identity_kind==='account'&&typeof b.assignmentId==='string'&&b.timed,'Sign in for an assigned timed exam.',403);
   assigned=await query(db,`SELECT e.* FROM class_exams e JOIN teaching_classes c ON c.id=e.class_id JOIN teaching_members m ON m.class_id=c.id WHERE e.id=? AND m.participant_id=? AND c.archived_at IS NULL`,b.assignmentId,participant.id).first();
   requireValue(assigned&&assigned.template===b.template,'Exam not assigned to this profile.',404);template=JSON.parse(assigned.snapshot);
  }else template=getTemplate(b.template);
  requireValue(template,'Invalid paper selection.');
  const existing=await query(db,'SELECT id FROM paper_attempts WHERE id=? AND participant_id=?',b.id,participant.id).first();
  if(!existing){
   if(!assigned&&template.mc.length){
    const retired=new Set(await retiredItems(db,BANK_VERSION));requireValue(!template.mc.some(q=>retired.has(q.id)),'This exam form is under editorial review. Choose a different form.',409);
   }
   const count=await query(db,"SELECT count(*) AS n FROM paper_attempts WHERE participant_id=? AND created_at>strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')",participant.id).first();
   requireValue(count.n<100,'Daily paper limit reached.',429);
   const stage=template.mc.length?'mc':'frq',minutes=stage==='mc'?70:template.frq[0].kind==='long'?30:15;
   if(assigned){
    const at=iso();requireValue(assigned.opens_at<=at&&assigned.closes_at>at,'The assigned exam is closed.',403);
    const sectionEnd=new Date(Math.min(Date.parse(assigned.closes_at),Date.now()+70*60000)).toISOString();
    const saved=await query(db,`INSERT INTO paper_attempts(id,participant_id,template,version,snapshot,timed,stage,created_at,deadline,class_exam_id,assigned_attempt,due_at)
     SELECT ?,?,e.template,e.version,e.snapshot,1,'mc',?,?,e.id,1+(SELECT COUNT(*) FROM paper_attempts p WHERE p.class_exam_id=e.id AND p.participant_id=?),e.closes_at
     FROM class_exams e JOIN teaching_members m ON m.class_id=e.class_id JOIN teaching_classes c ON c.id=e.class_id
     WHERE e.id=? AND m.participant_id=? AND c.archived_at IS NULL AND e.opens_at<=? AND e.closes_at>?
     AND (SELECT COUNT(*) FROM paper_attempts p WHERE p.class_exam_id=e.id AND p.participant_id=?)<e.max_attempts ON CONFLICT(id) DO NOTHING`,b.id,participant.id,at,sectionEnd,participant.id,assigned.id,participant.id,at,at,participant.id).run();
    if(!saved.meta.changes){const retry=await query(db,'SELECT id FROM paper_attempts WHERE id=? AND participant_id=? AND class_exam_id=?',b.id,participant.id,assigned.id).first();requireValue(retry,'No assigned exam attempts remain.',409);}
   }else await query(db,'INSERT INTO paper_attempts(id,participant_id,template,version,snapshot,timed,stage,created_at,deadline) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',b.id,participant.id,template.id,template.version,JSON.stringify(template),Number(b.timed),stage,iso(),deadline(minutes,b.timed)).run();
  }
  const row=await load(db,participant.id,b.id);requireValue(row.template===b.template&&!!row.timed===b.timed&&row.class_exam_id===(b.assignmentId??null),'The attempt identifier already belongs to different settings.',409);return view(db,row);
 }
 const match=path.match(/^\/papers\/([a-f0-9-]{36})(?:\/(answers|advance|marks))?$/);
 requireValue(match,'Unknown paper route.',404);
 const [,id,action]=match,row=await load(db,participant.id,id);
 if(!action&&method==='GET')return view(db,row);
 requireValue(method==='POST','Method not allowed.',405);const b=await body(request,128000),s=JSON.parse(row.snapshot);
 if(action==='advance'){
  const next={mc:'break',break:'frq',frq:'complete'}[b.from];
  requireValue(!!next,'Invalid paper stage.');
  if(row.stage===b.from){
   await query(db,'UPDATE paper_attempts SET stage=?,deadline=?,completed_at=? WHERE id=? AND participant_id=? AND stage=?',next,next==='frq'?(row.due_at?new Date(Math.min(Date.parse(row.due_at),Date.now()+60*60000)).toISOString():deadline(60,row.timed)):null,next==='complete'?iso():null,id,participant.id,b.from).run();
  }else requireValue(row.stage===next,'The paper has already advanced.',409);
  return view(db,await load(db,participant.id,id));
 }
 if(action==='answers'){
  requireValue(typeof b.eventId==='string'&&uuidPattern.test(b.eventId)&&typeof b.item==='string'&&Number.isInteger(b.revision)&&b.revision>=1&&b.revision<=100000,'Invalid answer event.');
  const payload=JSON.stringify(b.value);requireValue(typeof payload==='string','Missing answer.');
  const digest=await hash(JSON.stringify([b.item,b.revision,b.value]));
  const existing=await query(db,'SELECT * FROM paper_receipts WHERE attempt_id=? AND event_id=?',id,b.eventId).first();
  if(existing){requireValue(existing.payload_hash===digest,'Event identifier already used.',409);return {receipt:existing.received_at,revision:existing.revision};}
  const card=s.mc.find(c=>c.id===b.item),frq=s.frq.find(f=>f.id===b.item),stage=card?'mc':'frq';
  requireValue(row.stage===stage,'This section has closed.',409);
  requireValue(card?Number.isInteger(b.value)&&b.value>=0&&b.value<card.options.length:frq&&validWriting(frq,b.value),'Invalid answer for this question.');
  const at=iso();
  await db.batch([
   query(db,`INSERT INTO paper_answers(attempt_id,item_id,event_id,answer,revision,received_at)
   SELECT id,?,?,?,?,? FROM paper_attempts WHERE id=? AND participant_id=? AND stage=? AND (deadline IS NULL OR deadline>?)
   AND NOT EXISTS(SELECT 1 FROM paper_receipts WHERE attempt_id=? AND event_id=?)
   AND COALESCE((SELECT revision FROM paper_answers WHERE attempt_id=? AND item_id=?),0)=?
   ON CONFLICT(attempt_id,item_id) DO UPDATE SET event_id=excluded.event_id,answer=excluded.answer,revision=excluded.revision,received_at=excluded.received_at`,b.item,b.eventId,payload,b.revision,at,id,participant.id,stage,at,id,b.eventId,id,b.item,b.revision-1),
   query(db,`INSERT INTO paper_receipts(attempt_id,event_id,item_id,payload_hash,revision,received_at,response_json)
   SELECT attempt_id,event_id,item_id,?,revision,received_at,answer FROM paper_answers WHERE attempt_id=? AND item_id=? AND event_id=?
   ON CONFLICT(attempt_id,event_id) DO NOTHING`,digest,id,b.item,b.eventId)
  ]);
  const saved=await query(db,'SELECT payload_hash,received_at,revision FROM paper_receipts WHERE attempt_id=? AND event_id=?',id,b.eventId).first();
  requireValue(saved?.payload_hash===digest,'The answer changed elsewhere or this section closed. Reload the paper before saving.',409);
  return {receipt:saved.received_at,revision:saved.revision};
 }
 if(action==='marks'){
  const item=s.frq.find(f=>f.id===b.item);requireValue(row.stage==='complete'&&item,'Complete the writing section before self-scoring.',409);
  requireValue(Array.isArray(b.marks)&&b.marks.length===item.points&&b.marks.every(m=>typeof m==='boolean'),'Select the individual rubric points.');
  const stored=await query(db,'SELECT answer FROM paper_answers WHERE attempt_id=? AND item_id=?',id,b.item).first();
  requireValue(stored,'Only a submitted response can receive points.',409);
  const response=JSON.parse(stored.answer);let offset=0;
  for(const [i,part] of item.parts.entries()){
   if(part.graph)b.marks[offset]=gradeDiagram(part.graph,response['p'+i]).graphCorrect;
   else if(!response['p'+i].text.trim())for(let j=0;j<part.criteria.length;j++)b.marks[offset+j]=false;
   offset+=part.criteria.length;
  }
  await query(db,'INSERT INTO paper_self_scores(attempt_id,item_id,marks,updated_at) VALUES(?,?,?,?) ON CONFLICT(attempt_id,item_id) DO UPDATE SET marks=excluded.marks,updated_at=excluded.updated_at',id,b.item,JSON.stringify(b.marks),iso()).run();
  return {marks:b.marks,earned:b.marks.filter(Boolean).length,possible:item.points};
 }
 requireValue(false,'Unknown paper route.',404);
}
