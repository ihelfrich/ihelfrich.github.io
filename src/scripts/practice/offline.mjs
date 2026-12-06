import {renderAnswerInputs,readAnswerInputs,formatResponse} from '../econ-answer-form.mjs';
import {renderGraph} from '../../lib/econ-practice/figures.mjs';
import {responseFeedback,validResponseShape} from '../../lib/econ-practice/scoring.mjs';
import {renderPracticeFeedback} from '../../lib/practice/feedback.ts';
const hintsForPresentation=item=>item.teaching.hintLadder;
import {savePack,listPacks,listAnswers,saveAnswer,saveReceipt,readHints,revealHint} from './offline-store.mjs';

const $=id=>document.getElementById(id),api=$('download-app').dataset.api;
const courseSelect=$('download-course');
function updateUnits(){
 const course=courseSelect.selectedOptions[0];
 $('download-unit').replaceChildren(...JSON.parse(course.dataset.units).map((name,i)=>new Option((i+1)+'. '+name,String(i+1))));
}
const initial=new URLSearchParams(location.search);
if([...courseSelect.options].some(o=>o.value===initial.get('course')))courseSelect.value=initial.get('course');
updateUnits();
if(/^[1-6]$/.test(initial.get('unit')??''))$('download-unit').value=initial.get('unit');
courseSelect.addEventListener('change',updateUnits);
function courseName(id){return [...courseSelect.options].find(o=>o.value===id)?.textContent??id;}
const profile=()=>JSON.parse(localStorage.getItem('econ-profile-v1')||'null');
const usable=p=>p?.token&&!p.needsReauthentication&&!p.linkPending&&!p.recoveryParticipantId&&!p.recoveryAnonymousToken;
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
const notice=text=>{$('download-status').textContent=text;};
let renderID=0,activeMs=0,visibleSince=null,revealing=false;
let pack=null,index=0,hintLevel=0,openedAt=0,answer=null,submitting=false,downloading=false,syncing;
async function request(path,token,data){
 if(!api)throw Error('The response service is unavailable.');
 const res=await fetch(api+path,{method:data?'POST':'GET',cache:'no-store',
  headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},
  ...(data?{body:JSON.stringify(data)}:{})});
 const result=await res.json();if(!res.ok)throw Error(result.error??'The response service is unavailable.');return result;
}
const reportError=e=>notice(e.message||'Unable to save. Check available browser storage.');
function on(id,type,fn){$(id).addEventListener(type,e=>{Promise.resolve(fn(e)).catch(reportError);});}
function enableDownload(){
 $('download').disabled=downloading||!$('download-consent').checked||!navigator.onLine;
 courseSelect.disabled=downloading;$('download-unit').disabled=downloading;
}
function verifyOwner(){const p=profile();if(!usable(p)||p.participantId!==pack?.owner)throw Error('Return to the profile that downloaded these questions.');return p;}
async function refreshList(){
 const owner=profile(),box=$('download-list');box.replaceChildren();
 const all=await listPacks(),mine=usable(owner)?all.filter(p=>p.owner===owner.participantId):[];
 $('download-recover').hidden=!(usable(owner)&&owner.identityKind==='account'&&all.some(p=>p.owner!==owner.participantId));
 for(const saved of mine.sort((a,b)=>b.created.localeCompare(a.created))){
  const rows=await listAnswers(saved.id),button=el('button',courseName(saved.course)+' · Unit '+saved.unit+' · '+rows.length+' of '+saved.cards.length+' answered');
  button.type='button';button.addEventListener('click',async()=>{try{
   if(pack?.id!==saved.id||$('download-work').hidden){pack=saved;index=Math.max(0,saved.cards.findIndex(c=>!rows.some(r=>r.presentationId===c.presentationId)));}
   await draw();
  }catch(e){reportError(e);}});box.append(button);
 }
 if(!mine.length)box.append(el('p','This profile has no saved question sets on this device.'));
 $('download-sync').hidden=!mine.length;enableDownload();
}
on('download-recover','click',async()=>{
 const p=profile();if(!usable(p)||p.identityKind!=='account')return;
 let recovered=0;
 for(const local of await listPacks()){
  if(local.owner===p.participantId)continue;
  const res=await fetch(api+'/offline/packs/'+local.id,{headers:{Authorization:'Bearer '+p.token},cache:'no-store'});
  if(res.status===404)continue;
  if(!res.ok)throw Error('The service could not verify ownership. Your downloads are still on this device.');
  const confirmed=await res.json();
  if(confirmed.id!==local.id||profile()?.participantId!==p.participantId)throw Error('The profile changed during recovery.');
  await savePack({...local,owner:p.participantId});recovered++;
 }
 await refreshList();await sync();notice(recovered+' downloads verified for this account.');
});
async function sync(){
 if(syncing)return syncing;
 syncing=(async()=>{
  const owner=profile();if(!usable(owner)||!navigator.onLine)return;
  let sent=0;
  for(const local of await listPacks()){
   if(local.owner!==owner.participantId)continue;
   for(const row of await listAnswers(local.id)){
    if(row.receipt)continue;
    if(profile()?.participantId!==owner.participantId)return;
    const receipt=await request('/sessions/'+local.id+'/answers',owner.token,row.payload);
    if(receipt.eventId!==row.payload.eventId||!receipt.persisted||receipt.receiptId)throw Error('The server could not confirm the original scored answer. Your copy remains on this device.');
    await saveReceipt(row,receipt);sent++;
    if(answer?.presentationId===row.presentationId){answer={...row,receipt};showReceipt();}
   }
  }
  if(sent)notice(sent+' saved '+(sent===1?'answer has':'answers have')+' a server receipt.');
 })().finally(()=>{syncing=null;});
 return syncing;
}
async function shellReady(){
 if(!('serviceWorker' in navigator))throw Error('This browser cannot save the app for offline use.');
 const reg=await navigator.serviceWorker.register('/economics-practice/offline-sw.js',{scope:'/economics-practice/'});
 const worker=reg.installing??reg.waiting??reg.active;
 if(!worker)throw Error('The offline app could not be installed. Retry while connected.');
 if(worker.state!=='activated')await new Promise((resolve,reject)=>{
  const check=()=>{if(worker.state==='activated'||worker.state==='redundant'){clearTimeout(timer);worker.removeEventListener('statechange',check);worker.state==='activated'?resolve():reject(Error('The offline app could not be installed.'));}};
  const timer=setTimeout(()=>{worker.removeEventListener('statechange',check);reject(Error('Offline installation timed out. Retry while connected.'));},25000);
  worker.addEventListener('statechange',check);check();
 });
}
on('download-consent','change',enableDownload);
on('download','click',async()=>{
 if(downloading||!$('download-consent').checked)return;
 downloading=true;enableDownload();notice('Saving the app and questions…');
 try{
  await shellReady();let p=profile();
  if(p&&!usable(p))throw Error('Restore your profile on the practice home first.');
  if(!p){const health=await request('/health');p=await request('/profiles',null,{accepted:true,consentVersion:health.consentVersion});localStorage.setItem('econ-profile-v1',JSON.stringify(p));}
  const course=courseSelect.value,unit=Number($('download-unit').value);
  // Preserve a Macro download ID created before the course picker was introduced.
  const key='econ-offline-request:'+p.participantId+':'+(course==='ap-macro'?'':course+':')+unit;
  const id=localStorage.getItem(key)||crypto.randomUUID();localStorage.setItem(key,id);
  const data=await request('/offline/packs',p.token,{id,course,unit});
  if(profile()?.participantId!==p.participantId)throw Error('The profile changed during download. Open the original profile and retry.');
  pack={...data,created:new Date().toISOString(),owner:p.participantId};await savePack(pack);localStorage.removeItem(key);
  index=0;await refreshList();await draw();notice(pack.cards.length+' questions are ready offline.');
 }finally{downloading=false;enableDownload();}
});
function showReceipt(){
 $('answer-status').textContent=answer?.receipt?(answer.receipt.countsTowardResult===false?'Saved to your history after this set expired.':'Saved to your practice profile.'):'Saved on this device. Waiting for a server receipt.';
}
async function draw(){
 verifyOwner();const drawID=++renderID,card=pack.cards[index],q=card.item;
 const [rows,hint]=await Promise.all([listAnswers(pack.id),readHints(card.presentationId)]);
 if(drawID!==renderID||pack?.owner!==profile()?.participantId)return;
 answer=rows.find(r=>r.presentationId===card.presentationId);hintLevel=hint?.level??0;openedAt=performance.now();activeMs=0;visibleSince=document.hidden?null:openedAt;
 $('download-work').hidden=false;$('download-meta').textContent=courseName(pack.course)+' · Unit '+q.unit+' · Question '+(index+1)+' of '+pack.cards.length;
 $('download-prompt').textContent=q.prompt;$('download-prompt').focus();$('download-figure').innerHTML=renderGraph(q.graph);
 $('download-hints').replaceChildren(...hintsForPresentation(q).slice(0,hintLevel).map(h=>el('li',h)));
 $('download-hint').hidden=!!answer||hintLevel>=hintsForPresentation(q).length;
 $('download-form').hidden=!!answer;$('download-feedback').replaceChildren();$('answer-status').textContent='';
 $('download-confidence').value='';$('download-prev').disabled=index===0;$('download-next').disabled=index===pack.cards.length-1;
 if(answer){
  renderPracticeFeedback($('download-feedback'),responseFeedback(q,answer.payload.response));
  $('download-feedback').prepend(el('p','Your answer: '+formatResponse(q,answer.payload.response)));showReceipt();
 }else renderAnswerInputs($('download-fields'),q);
}
on('download-hint','click',async()=>{
 verifyOwner();const card=pack.cards[index],steps=hintsForPresentation(card.item);
 if(answer||revealing||hintLevel>=steps.length)return;
 revealing=true;try{await revealHint(card.presentationId,hintLevel+1);hintLevel++;$('download-hints').append(el('li',steps[hintLevel-1]));$('download-hint').hidden=hintLevel>=steps.length;}finally{revealing=false;}
});
on('download-form','submit',async e=>{
 e.preventDefault();if(submitting||answer)return;verifyOwner();submitting=true;
 try{
  const card=pack.cards[index],response=readAnswerInputs($('download-fields'),card.item);
  if(!validResponseShape(card.item,response))throw Error('Answer every part of the question.');
  const elapsedMs=Math.min(86400000,Math.max(0,Math.round(performance.now()-openedAt)));
  const confidence=$('download-confidence').value;
  const payload={eventId:crypto.randomUUID(),presentationId:card.presentationId,attemptNumber:1,response,submittedAt:new Date().toISOString(),elapsedMs,activeMs:Math.min(elapsedMs,Math.round(activeMs+(visibleSince===null?0:performance.now()-visibleSince))),offlineHints:hintLevel,...(confidence?{confidence}:{})};
  await saveAnswer({pack:pack.id,presentationId:card.presentationId,payload});
  await draw();await refreshList();
  sync().catch(()=>notice('Your answers are saved on this device. Reconnect to sync.'));
 }finally{submitting=false;}
});
on('download-next','click',async()=>{if(index+1<pack.cards.length){index++;await draw();}});
on('download-prev','click',async()=>{if(index>0){index--;await draw();}});
on('download-sync','click',async()=>{if(!navigator.onLine){notice('Reconnect to sync your saved answers.');return;}await sync();notice('Every saved answer for this profile has a receipt.');});
document.addEventListener('visibilitychange',()=>{
 if(!pack||answer)return;
 if(document.hidden&&visibleSince!==null){activeMs+=performance.now()-visibleSince;visibleSince=null;}
 else if(!document.hidden&&visibleSince===null)visibleSince=performance.now();
});
window.addEventListener('pageshow',()=>{if(pack&&profile()?.participantId!==pack.owner){pack=null;answer=null;$('download-work').hidden=true;refreshList().catch(reportError);}});
window.addEventListener('storage',e=>{if(e.key==='econ-profile-v1'){pack=null;answer=null;$('download-work').hidden=true;refreshList().catch(reportError);}});
window.addEventListener('online',()=>{enableDownload();sync().catch(reportError);});
window.addEventListener('offline',enableDownload);
refreshList().then(sync).catch(reportError);
