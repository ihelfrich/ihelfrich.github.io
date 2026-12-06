import { createOutbox } from '../econ-outbox.mjs';

interface Event { sessionId:string; payload:{eventId:string; presentationId:string; submittedAt:string; [key:string]:unknown} }
interface Receipt {eventId:string;persisted:boolean}
function result<T>(request:IDBRequest<T>) {
  return new Promise<T>((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
}
function completed(tx:IDBTransaction) {
  return new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??new Error('Pending-answer storage transaction aborted.'));tx.onerror=()=>reject(tx.error);});
}
export function createIndexedOutbox(storage:Storage, factory:IDBFactory|undefined) {
  const legacy=createOutbox(storage);
  // Browsers without IndexedDB can use the original receipt-backed queue.
  if(!factory)return legacy;
  let opening:Promise<IDBDatabase>|undefined;
  function database(){
    if(!opening){
      const open=factory!.open('economics-practice-answers',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('pending',{keyPath:'payload.eventId'});
      opening=result(open).then(db=>{db.onversionchange=()=>{db.close();opening=undefined;};return db;})
        .catch(error=>{opening=undefined;throw error;});
    }
    return opening;
  }
  async function write(event:Event,remove:boolean){
    const db=await database(),tx=db.transaction('pending','readwrite');
    const done=completed(tx),store=tx.objectStore('pending');
    // Read and compare within the same transaction before inserting or deleting.
    const read=store.get(event.payload.eventId);
    let conflict=false;
    read.onsuccess=()=>{
      if(read.result && JSON.stringify(read.result)!==JSON.stringify(event)){conflict=true;tx.abort();return;}
      if(remove)store.delete(event.payload.eventId);else if(!read.result)store.add(event);
    };
    try{await done;}catch(error){if(conflict)throw new Error('Pending answer ID conflict. Existing answer preserved.');throw error;}
  }
  return {
    async enqueue(event:Event){
      if(!event.sessionId||!event.payload?.eventId)throw new Error('Invalid pending answer.');
      await write(event,false);
    },
    async list():Promise<Event[]>{
      const db=await database(),tx=db.transaction('pending','readonly');
      const recent:Event[]=await result(tx.objectStore('pending').getAll());
      const byId=new Map<string,Event>();
      for(const event of [...legacy.list(),...recent]){
        const previous=byId.get(event.payload.eventId);
        if(previous&&JSON.stringify(previous)!==JSON.stringify(event))throw new Error('Different copies of a pending answer have been preserved.');
        byId.set(event.payload.eventId,event);
      }
      return [...byId.values()].sort((a,b)=>a.payload.submittedAt.localeCompare(b.payload.submittedAt)||a.payload.eventId.localeCompare(b.payload.eventId));
    },
    async discardSessions(ids:Set<string>){
      for(const event of await this.list())if(ids.has(event.sessionId))await write(event,true);
      legacy.discardSessions(ids);
    },
    async acknowledge(event:Event,receipt:Receipt){
      if(receipt.persisted!==true||receipt.eventId!==event.payload.eventId)throw new Error('Missing storage receipt.');
      await write(event,true);
      // Old clients may have outstanding localStorage records. Delete only on the real matching receipt.
      legacy.acknowledge(event,receipt);
    },
  };
}
