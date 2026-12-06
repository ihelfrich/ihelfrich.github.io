// A receipt updates the original submission by ID. Locally saved answers survive retries and tab switches.
const open=indexedDB.open('economics-practice-downloads',1);
open.onupgradeneeded=()=>{
 const db=open.result;
 db.createObjectStore('packs',{keyPath:'id'}).createIndex('owner','owner');
 db.createObjectStore('answers',{keyPath:'presentationId'}).createIndex('pack','pack');
 db.createObjectStore('hints',{keyPath:'presentationId'});
};
const result=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
const database=result(open);
async function transaction(name,mode,operation){
 const db=await database,tx=db.transaction(name,mode);
 const finished=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error??new Error('The browser could not store your work.'));});
 const value=operation(tx.objectStore(name));
 const [data]=await Promise.all([result(value),finished]);return data;
}
export const savePack=pack=>transaction('packs','readwrite',s=>s.put(pack));
export const listPacks=()=>transaction('packs','readonly',s=>s.getAll());
export const listAnswers=id=>transaction('answers','readonly',s=>s.index('pack').getAll(id));
export const saveAnswer=entry=>transaction('answers','readwrite',s=>s.add(entry));
export const saveReceipt=(entry,receipt)=>transaction('answers','readwrite',s=>s.put({...entry,receipt}));
export const readHints=id=>transaction('hints','readonly',s=>s.get(id));
export function revealHint(presentationId,level){
 return transaction('hints','readwrite',s=>{
  const req=s.get(presentationId);
  req.addEventListener('success',()=>s.put({presentationId,level:Math.max(req.result?.level??0,level)}));
  return req;
 });
}
export async function removePack(pack){
 const db=await database,tx=db.transaction(['packs','answers','hints'],'readwrite');
 const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});
 for(const c of pack.cards){tx.objectStore('answers').delete(c.presentationId);tx.objectStore('hints').delete(c.presentationId);}
 tx.objectStore('packs').delete(pack.id);await done;
}
