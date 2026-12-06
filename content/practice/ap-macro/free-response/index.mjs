import {long} from './long.mjs';
import {short} from './short.mjs';
import {markets} from './markets.mjs';
export const freeResponse=[...long,...short,...markets].map(item=>({...item,kind:item.points>=9?'long':'short',version:'2026.12.frq1'}));
export const freeById=new Map(freeResponse.map(item=>[item.id,item]));
export function publicFRQ(item){
 return {id:item.id,title:item.title,unit:item.unit,kind:item.kind,version:item.version,scenario:item.scenario,points:item.points,
 parts:item.parts.map((p,i)=>({id:'p'+i,ask:p.ask,points:p.criteria.length,...(p.graph?{model:p.graph.model}:{})}))};
}
