import {families,buildBank,BANK_VERSION} from '../../src/lib/econ-practice/index.mjs';
import {buildVariant} from '../../src/lib/econ-practice/bank.mjs';
import {addLegacyTeaching} from '../../content/practice/ap-macro/legacy-teaching.mjs';
import {addMicroTeaching} from '../../content/practice/ap-micro/teaching.mjs';
import {contentRevision} from '../../src/lib/practice/revision.ts';
import {itemParameters} from '../../src/lib/econ-practice/irt.mjs';
import {stoppingPolicy} from './stopping.mjs';
import {query,all,iso,uuid,requireValue} from './common.mjs';

const edition=BANK_VERSION+'.offline.1';
const compiled=new Map();
export function offlineEdition(course='ap-macro'){
 if(compiled.has(course))return compiled.get(course);
 if(!['ap-macro','ap-micro'].includes(course))throw new RangeError('No downloadable bank for '+course);
 const seen=new Set(buildBank().map(q=>q.prompt.trim())),bank=[];
 for(const f of families.filter(f=>f.course===course)){
  if(!/^u[1-6]-/.test(f.id)&&f.make(0).format!=='numeric')continue;
  for(let n=f.count;n<f.count+12;n++){
   const item=buildVariant(f,n,'offline:'+f.course+':'+f.id+':'+(n+1));
   if(seen.has(item.prompt.trim()))continue;
   seen.add(item.prompt.trim());
   const taught=course==='ap-micro'?addMicroTeaching(item):item.teaching?item:addLegacyTeaching(item);
   bank.push({...taught,version:edition});
  }
 }
 compiled.set(course,bank);
 return bank;
}
export async function readPack(db,owner,id){
 const session=await query(db,'SELECT id,course,unit_filter,bank_version FROM sessions WHERE id=? AND participant_id=? AND offline_pack=1',id,owner).first();
 if(!session)return null;
 const rows=await all(db,'SELECT id,item_snapshot_json FROM presentations WHERE session_id=? ORDER BY sequence',id);
 return {id:session.id,course:session.course,unit:session.unit_filter,version:session.bank_version,
  cards:rows.map(r=>({presentationId:r.id,item:JSON.parse(r.item_snapshot_json)}))};
}
export async function openOfflinePack(db,p,{id,course,unit}){
 requireValue(typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id),'Invalid download ID.');
 requireValue(['ap-macro','ap-micro'].includes(course)&&Number.isInteger(unit)&&unit>=1&&unit<=6,'Choose an AP Economics course and a unit from 1 to 6.');
 const check=pack=>{requireValue(pack.course===course&&pack.unit===unit,'Download ID already used for a different unit.',409);return pack;};
 const prior=await readPack(db,p.id,id);if(prior)return check(prior);
 const recent=await query(db,'SELECT COUNT(*) AS n FROM sessions WHERE participant_id=? AND started_at>?',p.id,new Date(Date.now()-86400000).toISOString()).first();
 requireValue(recent.n<100,'Daily session limit reached.',429);
 const candidates=offlineEdition(course).filter(q=>q.unit===unit);
 requireValue(candidates.length,'This unit has no offline edition.',503);

 // First draw without replacement uniformly across the remaining families, then within a family.
 const groups=new Map(),cards=[];
 for(const item of candidates){if(!groups.has(item.family))groups.set(item.family,[]);groups.get(item.family).push(item);}
 while(cards.length<Math.min(candidates.length,12)){
  let keys=[...groups.keys()].filter(k=>groups.get(k).length&&!cards.slice(-(groups.size-1||1)).some(c=>c.item.family===k));
  if(!keys.length)keys=[...groups.keys()].filter(k=>groups.get(k).length);
  const family=keys[Math.floor(Math.random()*keys.length)],pool=groups.get(family);
  const probability=1/(keys.length*pool.length),size=keys.reduce((total,k)=>total+groups.get(k).length,0);
  const [source]=pool.splice(Math.floor(Math.random()*pool.length),1);
  cards.push({item:{...source,revision:await contentRevision(source)},probability,size});
 }
 const created=iso(),expires=new Date(Date.now()+365*86400000).toISOString();
 const statements=[query(db,`INSERT INTO sessions (id,participant_id,course,mode,bank_version,started_at,token_hash,expires_at,unit_filter,target_count,stopping_policy_json,offline_pack)
 VALUES (?,?,?,'practice',?,?,'participant-auth',?,?,?,?,1)`,id,p.id,course,edition,created,expires,unit,cards.length,JSON.stringify(stoppingPolicy({kind:'fixed',maxItems:cards.length,units:[unit]})))];
 for(const [i,{item,probability,size}] of cards.entries()){
  const params=itemParameters(item);
  statements.push(query(db,`INSERT INTO presentations (id,session_id,item_id,item_version,family_id,topic,unit,presented_at,selection_probability,selection_pool_size,selection_engine_version,model_version,first_family_exposure,item_snapshot_json,sequence,measurement_parameters_json)
  VALUES (?,?,?,?,?,?,?,?,?,?,'offline-family-draw-v1',?,0,?,?,?)`,uuid(),id,item.id,item.version,item.family,item.topic,item.unit,created,probability,size,params.modelVersion,JSON.stringify(item),i+1,JSON.stringify(params)));
 }
 try{await db.batch(statements);}catch(e){const raced=await readPack(db,p.id,id);if(raced)return check(raced);throw e;}
 return check(await readPack(db,p.id,id));
}
