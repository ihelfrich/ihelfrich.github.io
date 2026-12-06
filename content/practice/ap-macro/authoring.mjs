// These functions run in the private bank compiler and response service.
import {fieldFeedback} from './field-feedback.mjs';
import {family} from '../../../src/lib/econ-practice/bank.mjs';
import {macroSkillById} from '../../../src/lib/practice/macro-skills.ts';

export const option=(id,label)=>({id,label});
const directions=[option('up','Increase'),option('down','Decrease'),option('same','Stay unchanged'),option('unknown','Cannot determine from the information given')];
export function direction(id,label,answer,explanation){return {field:{id,label,kind:'select',options:directions},criterion:{answer,explanation}};}
export function numberPart(id,label,unit,answer,explanation,tolerance=.005){return {field:{id,label,unit,kind:'number'},criterion:{answer,tolerance,explanation}};}
export function graphPart(model,answer,explanation){return {field:{id:'diagram',label:'Move the affected curves',kind:'graph',model},criterion:{answer,explanation}};}
export function selection(kind,id,label,options,answer,explanation){return {field:{id,label,kind,options},criterion:{answer,explanation}};}
export function activity(kind,prompt,parts,hints,contextId){
 const fields=parts.map(p=>p.field),key=Object.fromEntries(parts.map(p=>[p.field.id,p.criterion]));
 const steps=parts.map(p=>p.criterion.explanation);
 return {format:'structured',activity:{kind,fields},key,prompt,explanation:steps.join(' '),steps,hints,contextId};
}
export function register({id,skill,title,count,make,difficulty=3}){
 const target=macroSkillById.get(skill);
 if(!target)throw new Error('Unknown skill '+skill);
 function build(n){
  const {steps,hints,sources=[],rationales=[],...item}=make(n);
  const teaching={primarySkill:skill,secondarySkills:[],cedTopic:target.ced,misconceptions:[target.misconception],
   expectedSeconds:Math.max(40,(item.activity?.fields.length??1)*35),difficultyPrior:difficulty,hintLadder:hints,
   workedSolution:steps,distractorRationales:item.activity?item.activity.fields.flatMap(f=>fieldFeedback(f,item.key[f.id],target)):rationales,author:'Economics Practice',reviewedOn:'2026-12-05',sources};
  const result={...item,primarySkill:skill,cedTopic:target.ced,teaching,review:'draft-awaiting-content-audit'};
  return result;
 }
 family(id,target.ced,title,difficulty,build,'ap-macro',count,{reviewedVariants:true});
}
export const sign=(v)=>v>0?'up':v<0?'down':'same';
export const fmt=(v)=>String(Number(v.toFixed(3)));

export function choices(prompt,correct,alternatives,steps,hints,contextId){
 if(new Set([correct,...alternatives.map(a=>a[0])]).size!==4)throw new Error('Choice options coincide for '+prompt);
 const rationales=alternatives.map(([option,misconception,explanation])=>({option,misconception,explanation}));
 return {format:'choice',prompt,correct,wrong:alternatives.map(a=>a[0]),explanation:steps.join(' '),steps,hints,contextId,rationales};
}
export function numericalChoices(prompt,unit,correct,alternatives,steps,hints,contextId){
 const display=v=>fmt(v)+' '+unit;
 return choices(prompt,display(correct),alternatives.map(([v,id,why])=>[display(v),id,why]),steps,hints,contextId);
}
