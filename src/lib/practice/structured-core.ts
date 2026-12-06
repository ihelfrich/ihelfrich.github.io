import {models,gradeShifts,describe,type Shifts} from '../../../packages/practice-graphs/models.ts';
import type {Field,Activity} from './structured.ts';
export type {Field,Activity} from './structured.ts';
export type Answer=string|number|string[]|Shifts;
export interface Criterion {answer:Answer;explanation:string;tolerance?:number;points?:number}
export interface StructuredItem { activity:Activity; key:Record<string,Criterion>; explanation:string }
export function isRecord(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value);}
export function fits(field:Field,value:unknown):boolean{
  if(field.kind==='number')return ['number','string'].includes(typeof value)&&String(value).trim().length>0&&String(value).length<=100&&Number.isFinite(Number(value));
  if(field.kind==='graph')return isRecord(value)&&Object.keys(value).length===models[field.model].curves.length&&
    models[field.model].curves.every(c=>Object.hasOwn(value,c.id)&&Number.isInteger(value[c.id])&&Math.abs(Number(value[c.id]))<=3);
  const ids=field.options.map(o=>o.id);
  if(field.kind==='select')return typeof value==='string'&&ids.includes(value);
  return Array.isArray(value)&&value.length>0&&value.length<=ids.length&&new Set(value).size===value.length&&value.every(v=>typeof v==='string'&&ids.includes(v))&&
    (field.kind!=='order'||value.length===ids.length);
}
export function validStructured(item:{activity:Activity},response:unknown):response is Record<string,Answer>{
  const fields=item.activity.fields;
  return isRecord(response)&&Object.keys(response).length===fields.length&&fields.every(f=>Object.hasOwn(response,f.id)&&fits(f,response[f.id]));
}
export function formatField(field:Field,value:unknown):string{
  if(!fits(field,value))return 'Unanswered';
  if(field.kind==='number')return String(value)+' '+field.unit;
  if(field.kind==='graph')return describe(models[field.model],value as Shifts);
  const labels=new Map(field.options.map(o=>[o.id,o.label]));
  if(Array.isArray(value))return value.map(v=>labels.get(v)??v).join(field.kind==='order'?' → ':', ');
  return labels.get(String(value))??String(value);
}
function fraction(field:Field,value:Answer,key:Criterion) {
  if(field.kind==='number')return Number(Math.abs(Number(value)-Number(key.answer))<=(key.tolerance??0));
  if(field.kind==='graph')return Number(gradeShifts(models[field.model],value as Shifts,key.answer as Shifts).correct);
  if(field.kind==='select')return Number(value===key.answer);
  const actual=value as string[],right=key.answer as string[];
  if(field.kind==='order')return actual.filter((v,i)=>v===right[i]).length/right.length;
  const hits=actual.filter(v=>right.includes(v)).length;
  return Math.max(0,(hits-(actual.length-hits))/right.length);
}
export function gradeStructured(item:StructuredItem,response:unknown){
  if(!validStructured(item,response))throw new Error('Incomplete structured response.');
  const parts=item.activity.fields.map(field=>{
    const key=item.key[field.id],possible=key.points??1,credit=fraction(field,response[field.id],key);
    return {id:field.id,correct:credit===1,earned:credit*possible,possible};
  });
  const possible=parts.reduce((s,p)=>s+p.possible,0),earned=parts.reduce((s,p)=>s+p.earned,0);
  return {parts,possible,earned,score:earned/possible,correct:parts.every(p=>p.correct)};
}
