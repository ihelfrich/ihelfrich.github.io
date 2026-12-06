import {long} from './long.mjs';
import {short} from './short.mjs';
import {markets} from './markets.mjs';
const evidence={
 'may-payroll':[
  {title:'BLS Employment Situation, May 8, 2020',url:'https://www.bls.gov/news.release/archives/empsit_05082020.htm'},
  {title:'BLS Employment Situation, June 5, 2020',url:'https://www.bls.gov/news.release/archives/empsit_06052020.htm'}],
 'shapiro-study':[{title:'Adam Shapiro, Supply- and Demand-Driven Inflation, FRBSF Economic Letter (2022)',url:'https://www.frbsf.org/research-and-insights/publications/economic-letter/2022/06/how-much-do-supply-and-demand-drive-inflation/'}],
};
const revisions={'reciprocal-quote':'2026.12.frq4','fiscal-monetary-mix':'2026.12.frq3','kiln-fuel':'2026.12.frq2','may-payroll':'2026.12.frq2','shapiro-study':'2026.12.frq2'};
export const freeResponse=[...long,...short,...markets].map(item=>({...item,kind:item.points>=9?'long':'short',
 ...(evidence[item.id]?{sources:evidence[item.id]}:{}),version:revisions[item.id]??'2026.12.frq1'}));
export const freeById=new Map(freeResponse.map(item=>[item.id,item]));
export function publicFRQ(item){
 return {id:item.id,title:item.title,unit:item.unit,kind:item.kind,version:item.version,scenario:item.scenario,points:item.points,
 parts:item.parts.map((p,i)=>({id:'p'+i,ask:p.ask,points:p.criteria.length,...(p.graph?{model:p.graph.model,...(p.graph.point?{pointLabel:p.graph.point.label}:{})}:{})}))};
}
