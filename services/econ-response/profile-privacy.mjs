import {query,all,requireValue,hash,secret,iso} from './common.mjs';

const records={
 flags:{base:'item_flags r',owner:'r.participant_id',fields:'r.id,r.presentation_id,r.item_id,r.item_version,r.reason,r.note,r.created_at'},
 sessions:{base:'sessions r',owner:'r.participant_id',fields:'r.id,r.course,r.mode,r.bank_version,r.started_at,r.completed_at,r.expires_at,r.unit_filter,r.topic_filter,r.practice_skill,r.practice_order,r.offline_pack,r.drill_deadline,r.assignment_id,r.terminal_reason'},
 presentations:{base:'presentations r JOIN sessions s ON s.id=r.session_id',owner:'s.participant_id',fields:'r.id,r.session_id,r.item_id,r.item_version,r.family_id,r.topic,r.unit,r.presented_at,r.sequence,r.hints_used,r.skipped_at'},
 hints:{base:'hint_events r JOIN presentations q ON q.id=r.presentation_id JOIN sessions s ON s.id=q.session_id',owner:'s.participant_id',fields:'r.id,r.presentation_id,r.hint_version,r.hint_scope,r.hint_text,r.server_received_at'},
 papers:{base:'paper_attempts r',owner:'r.participant_id',fields:'r.id,r.template,r.version,r.timed,r.stage,r.created_at,r.deadline,r.completed_at,r.class_exam_id,r.assigned_attempt,r.due_at'},
 paperRevisions:{base:'paper_receipts r JOIN paper_attempts p ON p.id=r.attempt_id',owner:'p.participant_id',fields:'r.attempt_id,r.event_id,r.item_id,r.revision,r.received_at,r.response_json'},
 rubricScores:{base:'paper_self_scores r JOIN paper_attempts p ON p.id=r.attempt_id',owner:'p.participant_id',fields:'r.attempt_id,r.item_id,r.marks,r.updated_at'},
};
export async function profileRecords(db,owner,kind,cursor){
 requireValue(Object.hasOwn(records,kind),'Unknown export data.',404);
 const {base,owner:field,fields}=records[kind];
 const parts=/^p1:(\d{1,16}):(\d{1,16})$/.exec(cursor);
 requireValue(parts||cursor===''||cursor==='0','Invalid export cursor.');
 const after=parts?Number(parts[1]):0;
 const until=parts?Number(parts[2]):(await query(db,'SELECT COALESCE(MAX(r.rowid),0) AS n FROM '+base+' WHERE '+field+'=?',owner).first()).n;
 requireValue(Number.isSafeInteger(after)&&Number.isSafeInteger(until)&&after<=until,'Invalid export cursor.');
 const raw=await all(db,'SELECT r.rowid AS ordinal,'+fields+' FROM '+base+' WHERE '+field+'=? AND r.rowid>? AND r.rowid<=? ORDER BY r.rowid LIMIT 201',owner,after,until);
 const rows=raw.slice(0,200);
 return {rows:rows.map(({ordinal,...rest})=>rest),hasMore:raw.length>200,nextCursor:rows.length?'p1:'+rows.at(-1).ordinal+':'+until:null};
}
export async function deletionChallenge(db,owner){
 const token=secret(),expiresAt=new Date(Date.now()+10*60000).toISOString();
 await query(db,'INSERT INTO privacy_confirmations(participant_id,token_hash,expires_at,claimed) VALUES(?,?,?,0) ON CONFLICT(participant_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at,claimed=0',owner,await hash(token),expiresAt).run();
 return {confirmation:token,expiresAt};
}
export async function deletionReceipt(db,b){
 requireValue(typeof b.confirmation==='string'&&/^[a-f0-9]{64}$/.test(b.confirmation),'Invalid deletion receipt.');
 const row=await query(db,'SELECT deleted_at FROM privacy_deletion_receipts WHERE token_hash=?',await hash(b.confirmation)).first();
 requireValue(row,'Deletion has not been confirmed.',404);return {deleted:true,deletedAt:row.deleted_at};
}
export async function deleteOwnProfile(db,owner,b){
 requireValue(b.confirmText==='DELETE'&&typeof b.confirmation==='string'&&/^[a-f0-9]{64}$/.test(b.confirmation),'Confirm deletion of your own profile.');
 const tokenHash=await hash(b.confirmation),at=iso();
 const gate='EXISTS(SELECT 1 FROM privacy_confirmations WHERE participant_id=? AND token_hash=? AND claimed=1)';
 const ownSessions='SELECT id FROM sessions WHERE participant_id=?';
 const ownPresentations='SELECT id FROM presentations WHERE session_id IN ('+ownSessions+')';
 const where=[
  ['item_flags','participant_id=?'],
  ['learning_notes','event_id IN (SELECT event_id FROM responses WHERE participant_id=?)'],
  ['hint_events','presentation_id IN ('+ownPresentations+')'],
  ['unscored_submissions','participant_id=?'],['responses','participant_id=?'],
  ['session_model_pins','session_id IN ('+ownSessions+')'],['presentations','session_id IN ('+ownSessions+')'],
  ['paper_attempts','participant_id=?'],['sessions','participant_id=?'],['assignment_members','participant_id=?'],
  ['auth_challenges','participant_id=?'],['credentials','participant_id=?'],
  ['audit_log',"action='explicit-anonymous-link' AND actor=?"],
 ];
 const results=await db.batch([
  query(db,'UPDATE privacy_confirmations SET claimed=1 WHERE participant_id=? AND token_hash=? AND expires_at>? AND claimed=0',owner,tokenHash,at),
  query(db,'UPDATE assignments SET disabled_at=? WHERE class_id IN (SELECT id FROM teaching_classes WHERE owner_id=?) AND '+gate,at,owner,owner,tokenHash),
  query(db,'UPDATE teaching_classes SET owner_id=NULL,code_hash=NULL,archived_at=? WHERE owner_id=? AND '+gate,at,owner,owner,tokenHash),
  ...where.map(([table,filter])=>query(db,'DELETE FROM '+table+' WHERE '+filter+' AND '+gate,owner,owner,tokenHash)),
  query(db,'INSERT INTO privacy_deletion_receipts(token_hash,deleted_at) SELECT token_hash,? FROM privacy_confirmations WHERE participant_id=? AND token_hash=? AND claimed=1',at,owner,tokenHash),
  query(db,'DELETE FROM participants WHERE id=? AND '+gate,owner,owner,tokenHash)
 ]);
 requireValue(results[0].meta.changes===1&&results.at(-1).meta.changes===1,'Deletion confirmation expired or changed. Your profile was not deleted.',409);
 return {deleted:true,deletedAt:at};
}
