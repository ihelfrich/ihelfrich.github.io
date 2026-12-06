import {readAllPages} from '../econ-pages.mjs';
import {createIndexedOutbox} from './indexed-outbox.ts';
export function localPaperKeys(owner){
 return Object.keys(localStorage).filter(k=>k.startsWith('econ-paper:'+owner+':')||k.startsWith('econ-paper-start:'+owner+':')||k.startsWith('econ-offline-request:'+owner+':'));
}
export async function collectProfileExport(request){
 const profile=await request('/profile');
 const [rows,unscoredSubmissions,assignments,sessions,presentations,hints,papers,paperRevisions,rubricScores,flags]=await Promise.all([
  readAllPages(request,'/profile/responses','rows'),readAllPages(request,'/profile/unscored-submissions','rows'),readAllPages(request,'/assignments','assignments'),
  ...['sessions','presentations','hints','papers','paperRevisions','rubricScores','flags'].map(part=>readAllPages(request,'/profile/records/'+part,'rows'))]);
 const classes=profile.identityKind==='account'?await request('/classes'):undefined;
 const writtenPapers=[];
 for(const p of papers)writtenPapers.push(await request('/papers/'+p.id));
 const ids=new Set(sessions.map(s=>s.id));
 const queue=createIndexedOutbox(localStorage,window.indexedDB);
 const pendingAnswers=(await queue.list()).filter(e=>ids.has(e.sessionId));
 const downloaded=[];
 if(window.indexedDB){
  const store=await import('./offline-store.mjs');
  for(const pack of await store.listPacks()){
   if(!ids.has(pack.id))continue;
   const localHints=[];
   for(const c of pack.cards){const entry=await store.readHints(c.presentationId);if(entry)localHints.push(entry);}
   downloaded.push({id:pack.id,version:pack.version,unit:pack.unit,answers:await store.listAnswers(pack.id),localHints});
  }
 }
 const paperDrafts=Object.fromEntries(localPaperKeys(profile.participantId).filter(k=>k.startsWith('econ-paper:')).map(k=>[k,JSON.parse(localStorage.getItem(k))]));
 if((await request('/profile')).participantId!==profile.participantId)throw Error('The profile changed. Download again from the original profile.');
 return {formatVersion:2,exportedAt:new Date().toISOString(),participantId:profile.participantId,profile,classes,flags,rows,unscoredSubmissions,sessions,presentations,hints,assignments,writtenPapers,paperRevisions,rubricScores,device:{pendingAnswers,paperDrafts,downloaded}};
}
export async function downloadProfile(request){
 const report=await collectProfileExport(request);
 const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='my-economics-practice-data.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 return report;
}
