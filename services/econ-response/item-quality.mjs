import {all,query,requireValue,iso,uuid} from './common.mjs';
const latest=`SELECT item_id,retired,rationale,reviewed_at FROM (
 SELECT item_id,retired,rationale,reviewed_at,ROW_NUMBER() OVER(PARTITION BY item_id ORDER BY reviewed_at DESC,rowid DESC) AS seq
 FROM item_editorial_decisions WHERE item_version=?) WHERE seq=1`;
export async function retiredItems(db,version){
 return (await all(db,latest,version)).filter(r=>r.retired).map(r=>r.item_id);
}
export async function flagItem(db,p,b){
 const reasons=['ambiguous','wrong-key','figure','accessibility','other'];
 requireValue(typeof b.presentationId==='string'&&reasons.includes(b.reason)&&typeof b.note==='string'&&b.note.length<=300,'Choose a reason and use at most 300 characters.');
 const at=iso(),saved=await query(db,`INSERT INTO item_flags(id,presentation_id,participant_id,item_id,item_version,reason,note,created_at)
 SELECT ?,pr.id,s.participant_id,pr.item_id,pr.item_version,?,?,? FROM presentations pr JOIN sessions s ON s.id=pr.session_id WHERE pr.id=? AND s.participant_id=?
 ON CONFLICT(presentation_id) DO UPDATE SET reason=excluded.reason,note=excluded.note`,uuid(),b.reason,b.note,at,b.presentationId,p.id).run();
 requireValue(saved.meta.changes===1,'Presentation unavailable.',404);return {saved:true};
}
export async function editorialDecision(db,instructor,b,bank,version){
 requireValue(b.version===version&&bank.some(q=>q.id===b.itemId),'Choose an item in the current edition.');
 requireValue(typeof b.retired==='boolean'&&typeof b.rationale==='string'&&b.rationale.trim().length>=8&&b.rationale.length<=400,'Record a short explanation for this decision.');
 const decision=uuid(),at=iso();
 await db.batch([query(db,'INSERT INTO item_editorial_decisions VALUES (?,?,?,?,?,?,?)',decision,b.itemId,version,Number(b.retired),b.rationale.trim(),instructor.id,at),
  query(db,'INSERT INTO audit_log VALUES(?,?,?,?,?,?)',uuid(),at,instructor.id,'item-editorial-review',b.itemId,JSON.stringify({decision,version,retired:b.retired}))]);
 return {saved:true,retired:b.retired,version};
}
// Corrected item–rest correlation. The other items come from the same occasion, unit and calibration model.
// Each learner supplies at most one retained observation per item.
export function itemRest(r){
 if(!r||r.n<30)return null;
 const vx=r.n*r.xx-r.x*r.x,vy=r.n*r.yy-r.y*r.y;
 if(vx<=0||vy<=0)return null;
 return Math.max(-1,Math.min(1,(r.n*r.xy-r.x*r.y)/Math.sqrt(vx*vy)));
}
export async function itemQuality(db,u,bank,version){
 const course=u.searchParams.get('course')??'ap-macro',after=u.searchParams.get('after')??'',filter=u.searchParams.get('filter')??'review';
 requireValue(['all','review'].includes(filter)&&bank.some(q=>q.course===course)&&after.length<=180,'Invalid item filter.');
 const edition=bank.filter(q=>q.course===course).sort((a,b)=>a.id<b.id?-1:1);
 const summary=await all(db,`SELECT pr.item_id,COUNT(*) AS n,SUM(r.correct) AS correct,AVG(r.score) AS credit,
 AVG(r.active_ms) AS activeMs,AVG(CASE WHEN r.hints_used>0 THEN 1.0 ELSE 0 END) AS hintRate,
 SUM(CASE WHEN s.mode='practice' THEN 1 ELSE 0 END) AS practice
 FROM responses r JOIN presentations pr ON pr.id=r.presentation_id JOIN sessions s ON s.id=r.session_id
 WHERE s.course=? AND pr.item_version=? AND r.attempt_number=1 AND r.validity NOT IN ('late-receipt','after-completion')
 AND (s.mode='practice' OR s.completed_at IS NOT NULL) GROUP BY pr.item_id`,course,version);
 const correlations=await all(db,`WITH eligible AS (
 SELECT pr.item_id,s.participant_id,s.id AS sid,pr.unit,pr.model_version,r.correct AS x,r.ledger_sequence,
 SUM(r.correct) OVER(PARTITION BY s.id,pr.unit,pr.model_version) AS total,
 COUNT(*) OVER(PARTITION BY s.id,pr.unit,pr.model_version) AS items
 FROM responses r JOIN presentations pr ON pr.id=r.presentation_id JOIN sessions s ON s.id=r.session_id
 WHERE s.course=? AND pr.item_version=? AND s.mode='assessment' AND s.completed_at IS NOT NULL AND r.calibration_eligible=1),
 pairs AS (SELECT item_id,model_version,x,1.0*(total-x)/(items-1) AS y,ROW_NUMBER() OVER(PARTITION BY item_id,participant_id,model_version ORDER BY ledger_sequence) AS seq FROM eligible WHERE items>=4)
 SELECT item_id,model_version,COUNT(*) AS n,SUM(x) AS x,SUM(y) AS y,SUM(x*x) AS xx,SUM(y*y) AS yy,SUM(x*y) AS xy FROM pairs WHERE seq=1 GROUP BY item_id,model_version`,course,version);
 const distributions=await all(db,`SELECT pr.item_id,CAST(r.raw_answer_json AS INTEGER) AS optionIndex,COUNT(*) AS n
 FROM responses r JOIN presentations pr ON pr.id=r.presentation_id JOIN sessions s ON s.id=r.session_id
 WHERE s.course=? AND pr.item_version=? AND json_extract(pr.item_snapshot_json,'$.format')='choice'
 AND r.attempt_number=1 AND r.validity NOT IN ('late-receipt','after-completion') AND (s.mode='practice' OR s.completed_at IS NOT NULL)
 GROUP BY pr.item_id,optionIndex`,course,version);
 const flags=await all(db,'SELECT item_id,reason,COUNT(*) AS n FROM item_flags WHERE item_version=? GROUP BY item_id,reason',version);
 const decisions=new Map((await all(db,latest,version)).map(d=>[d.item_id,d]));
 const metrics=new Map(summary.map(r=>[r.item_id,r]));
 const group=records=>{const m=new Map();for(const r of records){if(!m.has(r.item_id))m.set(r.item_id,[]);m.get(r.item_id).push(r);}return m;};
 const byModel=group(correlations),byOption=group(distributions),byFlag=group(flags);
 const rows=[];
 for(const q of edition){
  if(q.id<=after)continue;
  const m=metrics.get(q.id),models=(byModel.get(q.id)??[]).map(r=>({id:r.model_version,n:r.n,r:itemRest(r)}));
  const submitted=byFlag.get(q.id)??[],decision=decisions.get(q.id);
  const weak=models.some(r=>r.r!==null&&r.r<.1);
  if(filter==='review'&&!weak&&!submitted.length&&!decision?.retired)continue;
  const bins=byOption.get(q.id)??[];
  rows.push({id:q.id,version,unit:q.unit,title:q.title,prompt:q.prompt,n:m?.n??0,practice:m?.practice??0,percentCorrect:m?100*m.correct/m.n:null,meanCredit:m?.credit??null,
   meanActiveMs:m?.activeMs??null,hintRate:m?.hintRate??null,options:q.options?.map((label,i)=>({label,n:bins.find(b=>b.optionIndex===i)?.n??0})),models,weak,flags:submitted.map(f=>({reason:f.reason,count:f.n})),decision:decision??null});
  if(rows.length===31)break;
 }
 const page=rows.slice(0,30);return {version,items:page,hasMore:rows.length>30,nextCursor:page.at(-1)?.id??null};
}
export async function flagNotes(db,url){
 const id=url.searchParams.get('item')??'',version=url.searchParams.get('version')??'',after=Number(url.searchParams.get('after')??0);
 requireValue(id.length<=160&&version.length<=100&&Number.isSafeInteger(after)&&after>=0,'Invalid flag filter.');
 const rows=await all(db,'SELECT rowid AS cursor,reason,note,created_at FROM item_flags WHERE item_id=? AND item_version=? AND rowid>? ORDER BY rowid LIMIT 51',id,version,after);
 return {rows:rows.slice(0,50),hasMore:rows.length>50,nextCursor:rows.slice(0,50).at(-1)?.cursor??null};
}
