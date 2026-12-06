import {readAllPages} from '../econ-pages.mjs';
import {createIndexedOutbox} from './indexed-outbox.ts';
import {localPaperKeys,downloadProfile} from './profile-export.mjs';
const $=id=>document.getElementById(id),api=$('privacy-app').dataset.api,key='econ-privacy-deletion-v1';
const profile=()=>JSON.parse(localStorage.getItem('econ-profile-v1')||'null');
let verified=null,busy=false;
async function request(path,data,token=profile()?.token){
 const res=await fetch(api+path,{method:data?'POST':'GET',cache:'no-store',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
 const payload=await res.json();if(!res.ok){const e=Error(payload.error??'Request failed.');e.status=res.status;throw e;}return payload;
}
function ready(){
 $('privacy-download').disabled=!verified||busy;
 $('privacy-delete').disabled=!verified||busy||$('privacy-phrase').value!=='DELETE';
}
async function clean(record){
 const ids=new Set(record.sessions);
 await createIndexedOutbox(localStorage,window.indexedDB).discardSessions(ids);
 if(window.indexedDB){const store=await import('./offline-store.mjs');for(const pack of await store.listPacks())if(ids.has(pack.id)||pack.owner===record.owner)await store.removePack(pack);}
 for(const k of localPaperKeys(record.owner))localStorage.removeItem(k);
 for(const k of Object.keys(localStorage)){
  if(k.startsWith('econ-paper:')&&record.papers.includes(k.split(':')[2]))localStorage.removeItem(k);
 }
 if(ids.has(JSON.parse(localStorage.getItem('econ-session-v1')||'null')?.sessionId))localStorage.removeItem('econ-session-v1');
 for(const k of ['econ-profile-v1','econ-unlinked-anonymous-profile-v1']){
  if(JSON.parse(localStorage.getItem(k)||'null')?.participantId===record.owner)localStorage.removeItem(k);
 }
 localStorage.removeItem(key);verified=null;$('privacy-phrase').value='';
 $('privacy-status').textContent='Deletion confirmed. This profile’s saved work has been cleared from the service and this browser.';
}
async function reconcile(){
 const record=JSON.parse(localStorage.getItem(key)||'null');
 if(!record)return false;
 try{const receipt=await request('/privacy/deletion-receipt',{confirmation:record.confirmation},null);if(receipt.deleted){await clean(record);return true;}}
 catch(e){if(e.status!==404)throw e;}
 return false;
}
async function run(fn){if(busy)return;busy=true;ready();try{await fn();}catch(e){$('privacy-status').textContent=e.message;}finally{busy=false;ready();}}
$('privacy-download').addEventListener('click',()=>run(async()=>{await downloadProfile(request);$('privacy-status').textContent='Your data export is ready.';}));
$('privacy-phrase').addEventListener('input',ready);
$('privacy-delete').addEventListener('click',()=>run(async()=>{
 if(!verified||verified.participantId!==profile()?.participantId||$('privacy-phrase').value!=='DELETE')throw Error('Confirm the current profile before deleting.');
 if(await reconcile())return;
 const owner=verified.participantId,token=profile().token,owned=(path,data)=>request(path,data,token);
 const [sessions,papers]=await Promise.all(['sessions','papers'].map(part=>readAllPages(owned,'/profile/records/'+part,'rows')));
 const {confirmation}=await owned('/profile/deletion-challenge',{});
 const record={owner,sessions:sessions.map(s=>s.id),papers:papers.map(p=>p.id),confirmation};
 localStorage.setItem(key,JSON.stringify(record));
 const status=await owned('/profile/delete',{confirmation,confirmText:'DELETE'});
 if(status.deleted)await clean(record);
}));
window.addEventListener('storage',e=>{if(e.key==='econ-profile-v1'){verified=null;ready();$('privacy-status').textContent='The active profile changed. Reload to manage its data.';}});
run(async()=>{if(await reconcile())return;if(!profile()?.token){$('privacy-status').textContent='Open practice to start or restore a profile on this device.';return;}verified=await request('/profile');$('privacy-status').textContent=verified.email?'Signed in as '+verified.email:'Managing this browser’s anonymous profile.';});
