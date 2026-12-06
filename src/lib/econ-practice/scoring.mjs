import {gradeStructured,validStructured,formatField} from '../practice/structured-core.ts';
// Rubric parts are distinct observations for feedback, not independent IRT items.
const finiteAnswer=value=>(typeof value==='number'||typeof value==='string')&&String(value).trim()!==''&&Number.isFinite(Number(value));
export function gradeResponse(item,response){
 if(item.format==='structured')return gradeStructured(item,response);
 if(item.format==='multipart'){
  if(!Array.isArray(item.parts)||item.parts.length===0||new Set(item.parts.map(p=>p.id)).size!==item.parts.length)throw new Error('Invalid multipart rubric');
  const object=response&&typeof response==='object'&&!Array.isArray(response)?response:{};
  const parts=item.parts.map(part=>{
   if(!Number.isFinite(part.points)||part.points<=0||!Number.isFinite(part.answer)||!Number.isFinite(part.tolerance)||part.tolerance<0)throw new Error('Invalid numeric rubric part');
   const correct=finiteAnswer(object[part.id])&&Math.abs(Number(object[part.id])-part.answer)<=part.tolerance;
   return {id:part.id,correct,earned:correct?part.points:0,possible:part.points};
  });
  const earned=parts.reduce((s,p)=>s+p.earned,0),possible=parts.reduce((s,p)=>s+p.possible,0);
  return {correct:earned===possible,score:earned/possible,earned,possible,parts};
 }
 const correct=item.format==='choice'?Number.isInteger(response)&&response>=0&&response<item.options.length&&response===item.answerIndex:finiteAnswer(response)&&Math.abs(Number(response)-item.answer)<=item.tolerance;
 return {correct,score:Number(correct),earned:Number(correct),possible:1};
}
export function publicQuestion(item){
 const {answer,answerDisplay,answerIndex,explanation,tolerance,parts,key,teaching,workedSolution,distractorRationales,hintLadder,...visible}=item;
 if(teaching?.sources?.length)visible.sources=teaching.sources;
 if(parts)visible.parts=parts.map(({id,prompt,points})=>({id,prompt,points}));
 return visible;
}
export function selectedDistractors(item,response){
 const rationales=item.teaching?.distractorRationales??[];
 if(item.format==='choice')return rationales.filter(r=>r.option===item.options[response]);
 if(item.format!=='structured'||!response||typeof response!=='object')return [];
 return rationales.filter(r=>{
  const field=item.activity.fields.find(f=>f.id===r.field);
  const selected=response[r.field],ids=Array.isArray(selected)?selected:[selected];
  return field?.options?.some(o=>ids.includes(o.id)&&o.label===r.option);
 });
}
export function responseFeedback(item,response){
 const result=gradeResponse(item,response);
 const selected=result.correct?[]:selectedDistractors(item,response);
 const tags=[...new Set(selected.map(r=>r.misconception).filter(Boolean))];
 const review=tags.length?{selectedMisconceptions:tags}:item.teaching?.misconceptions?.length?{commonPitfalls:item.teaching.misconceptions}:{};
 if(item.format==='structured'){
  const parts=result.parts.map((part,index)=>{
   const field=item.activity.fields[index],criterion=item.key[field.id];
   const reasons=selected.filter(r=>r.field===field.id);
   return {...part,label:field.label,answer:formatField(field,criterion.answer),explanation:reasons.length?reasons.map(r=>r.explanation).join(' '):criterion.explanation};
  });
  return {...result,...review,parts,answer:parts.map(part=>part.answer).join('; '),explanation:item.explanation};
 }
 if(item.format==='multipart')return {...result,...review,answer:item.parts.map(p=>`${p.id}: ${p.answerDisplay??p.answer}`).join('; '),explanation:item.explanation,parts:result.parts.map((p,i)=>({...p,answer:item.parts[i].answerDisplay??String(item.parts[i].answer),explanation:item.parts[i].explanation}))};
 const teaching=item.teaching,rationale=selected[0];
 return {...result,...review,...(teaching?.workedSolution?.length?{workedSolution:teaching.workedSolution}:{}),...(rationale?{selectedRationale:rationale.explanation}:{}),answer:item.format==='choice'?item.options[item.answerIndex]:item.answerDisplay,explanation:item.explanation};
}
export function validResponseShape(item,response){
 if(item.format==='structured')return validStructured(item,response);
 if(item.format==='choice')return Number.isInteger(response)&&response>=0&&response<item.options.length;
 if(item.format==='multipart')return !!response&&typeof response==='object'&&!Array.isArray(response)&&Object.keys(response).length===item.parts.length&&item.parts.every(p=>Object.hasOwn(response,p.id)&&finiteAnswer(response[p.id])&&String(response[p.id]).length<=100);
 return finiteAnswer(response)&&String(response).length<=100;
}
