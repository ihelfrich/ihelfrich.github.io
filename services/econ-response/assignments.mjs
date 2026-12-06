import {retiredItems} from './item-quality.mjs';
import {classifyItem} from '../../src/lib/practice/mastery.ts';
import {stoppingPolicy} from './stopping.mjs';
import {prepareSessionModels,sessionModelPinStatement} from './session-models.mjs';
import {knownCourse,validCourseUnit} from '../../src/lib/econ-practice/curriculum.mjs';
import {ensureCurrentBank,archivedBank} from './bank-archive.mjs';
import {listPage} from './pagination.mjs';
import {iso,uuid,query,all,requireValue,HttpError} from './common.mjs';
import {BANK_VERSION,courses,buildBank} from '../../src/lib/econ-practice/index.mjs';
const bank=buildBank();
export async function createAssignment(env,instructor,b,classId=null){
 requireValue(typeof b.title==='string'&&b.title.trim().length>0&&b.title.length<=160,'Provide an assignment title.');requireValue(knownCourse(b.course),'Unknown course.');
 requireValue(validCourseUnit(b.course,b.unit??0,{allowAll:true}),'Invalid unit.');
 requireValue(typeof (b.topic??'')==='string','Invalid topic.');
 requireValue(Number.isInteger(b.itemCount)&&b.itemCount>=6&&b.itemCount<=48,'Use 6–48 items.');requireValue(Number.isInteger(b.maxAttempts)&&b.maxAttempts>=1&&b.maxAttempts<=10,'Use 1–10 attempts.');
 requireValue(Number.isFinite(Date.parse(b.opensAt))&&Number.isFinite(Date.parse(b.closesAt))&&Date.parse(b.closesAt)>Date.parse(b.opensAt),'Provide valid opening and closing times.');
 const mode=classId?(b.feedbackMode??'assessment'):'assessment',skills=classId?(b.skills??[]):[],minutes=classId?(b.durationMinutes??null):null;
 requireValue(['assessment','practice'].includes(mode)&&Array.isArray(skills)&&skills.length<=50&&skills.every(k=>typeof k==='string'&&k.startsWith(b.course+':')),'Invalid feedback mode or skills.');
 requireValue(minutes===null||Number.isInteger(minutes)&&minutes>=1&&minutes<=180,'Choose a quiz duration from 1 to 180 minutes.');
 const retired=await retiredItems(env.DB,BANK_VERSION);
 const eligible=bank.filter(q=>!retired.includes(q.id)&&q.course===b.course&&(!b.unit||q.unit===b.unit)&&(!b.topic||q.topic===b.topic)&&(!skills.length||skills.includes(classifyItem(q).skill)));
 requireValue(skills.every(k=>eligible.some(q=>classifyItem(q).skill===k)),'A selected skill has no questions in this unit.');
 requireValue((mode==='assessment'?new Set(eligible.map(q=>q.family)).size:eligible.length)>=b.itemCount,'Not enough distinct question families or practice variants in that coverage.');
 const policyKind=mode==='practice'?'fixed':(b.stoppingPolicy??'fixed');stoppingPolicy({kind:policyKind,maxItems:b.itemCount,units:eligible.map(q=>q.unit)});
 let students=[];
 if(!classId){
  requireValue(Array.isArray(b.participantIds)&&b.participantIds.length>0&&b.participantIds.length<=100,'Assign to 1–100 signed-in student profiles.');students=[...new Set(b.participantIds)];
  for(const id of students){const p=await query(env.DB,'SELECT id FROM participants WHERE id=? AND identity_kind=? AND disabled_at IS NULL',id,'account').first();requireValue(p,'Every recipient must be a current signed-in student profile.');}
 }
 await ensureCurrentBank(env.DB);
 const id=uuid();await env.DB.batch([
  query(env.DB,'INSERT INTO assignments (id,title,course,bank_version,unit_filter,topic_filter,item_count,max_attempts,opens_at,closes_at,created_at,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',id,b.title.trim(),b.course,BANK_VERSION,b.unit??0,b.topic??'',b.itemCount,b.maxAttempts,new Date(b.opensAt).toISOString(),new Date(b.closesAt).toISOString(),iso(),instructor.id),
  query(env.DB,'UPDATE assignments SET stopping_policy=?,class_id=?,skill_set=?,duration_minutes=?,feedback_mode=?,item_exclusions=? WHERE id=?',policyKind,classId,skills.length?JSON.stringify(skills):null,minutes,mode,retired.length?JSON.stringify(retired):null,id),
  ...(classId?[query(env.DB,'INSERT INTO assignment_members SELECT ?,participant_id FROM teaching_members WHERE class_id=?',id,classId)]:[]),
  ...students.map(p=>query(env.DB,'INSERT INTO assignment_members VALUES (?,?)',id,p)),
  query(env.DB,'INSERT INTO audit_log VALUES (?,?,?,?,?,?)',uuid(),iso(),instructor.id,'assignment-created',id,JSON.stringify({participants:students.length,course:b.course,itemCount:b.itemCount}))
 ]);return {assignmentId:id};
}
export async function listAssignments(env,p,after=''){return listPage(await all(env.DB,`SELECT a.*, (SELECT COUNT(*) FROM sessions s WHERE s.assignment_id=a.id AND s.participant_id=?) AS attempts FROM assignments a JOIN assignment_members m ON m.assignment_id=a.id WHERE m.participant_id=? AND a.disabled_at IS NULL AND a.id>? ORDER BY a.id LIMIT 101`,p.id,p.id,after),'assignments');}
export async function startAssignment(env,p,b){
 requireValue(p.identity_kind==='account','Assigned assessments require a verified account.',403);
 requireValue(typeof b.requestId==='string'&&/^[a-f0-9-]{36}$/.test(b.requestId),'Provide a session request ID.');
 const existing=await query(env.DB,'SELECT * FROM sessions WHERE id=?',b.requestId).first();if(existing){requireValue(existing.participant_id===p.id&&existing.assignment_id===b.assignmentId,'Session request conflict.',409);return {sessionId:existing.id,course:existing.course,mode:existing.mode,bankVersion:existing.bank_version,assignmentId:existing.assignment_id,quizDeadline:existing.expires_at};}
 const a=await query(env.DB,`SELECT a.* FROM assignments a JOIN assignment_members m ON m.assignment_id=a.id WHERE a.id=? AND m.participant_id=? AND a.disabled_at IS NULL`,b.assignmentId,p.id).first();requireValue(a,'Assignment not available to this profile.',404);
 const exclude=new Set(JSON.parse(a.item_exclusions??'[]'));
 const archived=(await archivedBank(env.DB,a.bank_version,a.course)).filter(q=>!exclude.has(q.id));requireValue(a.opens_at<=iso()&&a.closes_at>iso(),'The assignment is not open.',403);
 // The unique assignment/participant/attempt index serializes concurrent slot claims.
 const previous=await query(env.DB,'SELECT COUNT(*) AS n FROM sessions WHERE assignment_id=? AND participant_id=?',a.id,p.id).first();requireValue(previous.n<a.max_attempts,'No assignment attempts remain.',409);
 const skills=a.skill_set?JSON.parse(a.skill_set):[],mode=a.feedback_mode??'assessment';
 const policy=stoppingPolicy({kind:a.stopping_policy,maxItems:a.item_count,units:archived.filter(q=>(!skills.length||skills.includes(classifyItem(q).skill))&&(!a.unit_filter||q.unit===a.unit_filter)&&(!a.topic_filter||q.topic===a.topic_filter)).map(q=>q.unit)});
 const at=iso(),expires=a.duration_minutes?new Date(Math.min(Date.parse(a.closes_at),Date.parse(at)+a.duration_minutes*60000)).toISOString():a.closes_at,plan=mode==='assessment'?await prepareSessionModels(env,{bankVersion:a.bank_version,course:a.course,unit:a.unit_filter,topic:a.topic_filter,targetCount:a.item_count},archived):null;
 try{await env.DB.batch([query(env.DB,`INSERT INTO sessions (id,participant_id,course,mode,bank_version,started_at,token_hash,expires_at,assigned,unit_filter,topic_filter,assignment_id,assignment_attempt,target_count) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? FROM assignment_members m JOIN assignments a ON a.id=m.assignment_id WHERE m.assignment_id=? AND m.participant_id=? AND a.disabled_at IS NULL AND a.opens_at<=? AND a.closes_at>?`,b.requestId,p.id,a.course,mode,a.bank_version,at,'participant-auth',expires,1,a.unit_filter,a.topic_filter,a.id,previous.n+1,a.item_count,a.id,p.id,at,at),...(plan?[sessionModelPinStatement(env,b.requestId,plan,at)]:[]),query(env.DB,'UPDATE sessions SET stopping_policy_json=?,skill_set=?,item_exclusions=? WHERE id=?',JSON.stringify(policy),a.skill_set,a.item_exclusions,b.requestId)]);}catch(error){const raced=await query(env.DB,'SELECT * FROM sessions WHERE id=? AND participant_id=? AND assignment_id=?',b.requestId,p.id,a.id).first();if(!raced)throw new HttpError(409,String(error.message).includes('json_valid')?'Calibration release changed while starting. Please retry.':'An assignment attempt was started concurrently. Reload your assignments.');}
 const persisted=await query(env.DB,'SELECT id FROM sessions WHERE id=? AND participant_id=? AND assignment_id=?',b.requestId,p.id,a.id).first();requireValue(persisted,'Assignment membership changed. Refresh your assignments.',409);
 return {sessionId:b.requestId,course:a.course,mode,bankVersion:a.bank_version,assignmentId:a.id,...(a.duration_minutes?{quizDeadline:expires}:{})};
}
export async function assignmentReport(env,id){
 const a=await query(env.DB,'SELECT * FROM assignments WHERE id=?',id).first();requireValue(a,'Assignment not found.',404);
 const students=await all(env.DB,`SELECT p.id,p.verified_email FROM participants p JOIN assignment_members m ON m.participant_id=p.id WHERE m.assignment_id=? ORDER BY p.id`,id);
 const sessions=await all(env.DB,`SELECT s.id,s.participant_id,s.assignment_attempt,s.started_at,s.completed_at,s.target_count,(SELECT COUNT(*) FROM presentations p WHERE p.session_id=s.id) AS presented,(SELECT COUNT(*) FROM presentations p WHERE p.session_id=s.id AND NOT EXISTS (SELECT 1 FROM responses rr WHERE rr.presentation_id=p.id)) AS unanswered,(SELECT COUNT(*) FROM unscored_submissions u WHERE u.session_id=s.id) AS separately_retained,COUNT(r.event_id) AS received,COALESCE(SUM(CASE WHEN r.validity NOT IN ('late-receipt','after-completion') THEN 1 ELSE 0 END),0) AS answered,COALESCE(SUM(CASE WHEN r.validity NOT IN ('late-receipt','after-completion') THEN r.correct ELSE 0 END),0) AS correct,COALESCE(SUM(CASE WHEN r.validity NOT IN ('late-receipt','after-completion') THEN r.score ELSE 0 END),0) AS total_credit FROM sessions s LEFT JOIN responses r ON r.session_id=s.id AND r.attempt_number=1 WHERE s.assignment_id=? GROUP BY s.id ORDER BY s.started_at`,id);
 return {assignment:a,students,sessions,interpretation:'Observed first-attempt counts; no standardized score or mastery claim.'};
}
