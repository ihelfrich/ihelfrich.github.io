import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {buildBank,BANK_VERSION} from '../../src/lib/econ-practice/index.mjs';
import {macroSkills,macroSkillById} from '../../src/lib/practice/macro-skills.ts';
import {recomputeLegacyMacro} from '../../src/lib/practice/legacy-numeric.ts';
import {teachingSchema} from '../../src/lib/practice/content.ts';
import {formatField,checkRubric} from '../../src/lib/practice/structured.ts';
import {canonicalJSON} from '../../src/lib/econ-practice/canonical-json.mjs';
import {freeResponse} from '../../content/practice/ap-macro/free-response/index.mjs';
import {examForms} from '../../content/practice/ap-macro/exam-forms.mjs';
import {lessonNotes} from '../../content/practice/ap-macro/lesson-notes.mjs';
import {workedExamples} from '../../content/practice/ap-macro/lesson-examples.mjs';
const bank=buildBank().filter(q=>q.course==='ap-macro'),ids=new Set(),topics=new Map(),types=new Set(),positions=[0,0,0,0];
const originals=buildBank({originalMacro:true}).filter(q=>q.course==='ap-macro');
const units=[0,0,0,0,0,0],weights=[7.5,14.5,22,20.5,25,11.5],floor=[90,120,200,170,200,100];
const sha=s=>createHash('sha256').update(s).digest('hex');
let graphs=0,legacyNumeric=0,choiceCount=0,optionFeedback=0;
for(const q of bank){
 assert.ok(!ids.has(q.id));ids.add(q.id);units[q.unit-1]++;const t=teachingSchema.parse(q.teaching);
 assert.equal(q.topic,t.cedTopic);assert.equal(q.unit,Number(t.cedTopic.split('.')[0]));
 const skill=macroSkillById.get(t.primarySkill);assert.equal(skill?.ced,t.cedTopic);
 assert.ok(t.hintLadder.every(x=>x.trim().length>12)&&new Set(t.hintLadder).size===3);
 assert.ok(t.workedSolution.length>0&&t.misconceptions.length>0&&q.review==='reviewed-for-release');
 assert.ok(q.prompt&&!/undefined|\b(?:NaN|Infinity)\b|\d+\.\d{8,}/.test(q.prompt));
 assert.ok(!/all of the above|none of the above/i.test([q.prompt,...(q.options??[])].join(' ')));
 assert.ok(q.explanation?.trim());
 topics.set(t.cedTopic,1+(topics.get(t.cedTopic)??0));types.add(q.activity?.kind??q.format);
 if(q.format==='numeric'){assert.ok(Math.abs(recomputeLegacyMacro(q.family,q.prompt)-q.answer)<=.000501);legacyNumeric++;}
 if(q.format==='choice'){choiceCount++;positions[q.answerIndex]++;assert.equal(new Set(q.options).size,4);assert.ok(q.options[q.answerIndex]);
  for(const [i,o] of q.options.entries())if(i!==q.answerIndex){assert.ok(t.distractorRationales.some(r=>r.option===o),q.id);optionFeedback++;}}
 if(q.format==='structured'){
  checkRubric(q);
  for(const field of q.activity.fields){
   if(field.kind==='graph')graphs++;
   if(!['select','multi'].includes(field.kind))continue;
   const key=q.key[field.id].answer,correct=new Set(Array.isArray(key)?key:[key]);
   for(const o of field.options)if(!correct.has(o.id)){assert.ok(t.distractorRationales.some(r=>r.field===field.id&&r.option===o.label),q.id);optionFeedback++;}
  }
 }
}
for(const s of macroSkills){assert.ok(topics.get(s.ced)>=6,s.ced);assert.ok(lessonNotes[s.id]?.length===3&&workedExamples[s.id]?.length===2);}
units.forEach((n,i)=>{assert.ok(n>=floor[i]);assert.ok(Math.abs(n*100/bank.length-weights[i])<=3);});
positions.forEach(n=>assert.ok(n>=choiceCount*.12&&n<=choiceCount*.4));
assert.ok(graphs>=60&&types.size>=8&&freeResponse.length>=40&&examForms().length===5);
const newCount=bank.length-originals.length;assert.ok(newCount>=600);
const metrics={version:BANK_VERSION,allItems:bank.length,newVariants:newCount,legacyItemsWithFeedback:originals.length,legacyNumeric,units,topics:Object.fromEntries([...topics].sort()),
 formats:[...types].sort(),graphInteractions:graphs,rationales:optionFeedback,choiceKeyPositions:positions,skillLessons:macroSkills.length,
 writtenTasks:freeResponse.length,examForms:examForms().length,examMultipleChoice:new Set(examForms().flatMap(f=>f.mc.map(q=>q.id))).size};
const lock={...metrics,bankHash:sha(canonicalJSON(bank)),writingHash:sha(canonicalJSON(freeResponse)),examHash:sha(canonicalJSON(examForms())),lessonHash:sha(canonicalJSON([lessonNotes,workedExamples]))};
const file='content/practice/ap-macro/reviewed-release.json';
if(process.argv.includes('--lock-reviewed'))writeFileSync(file,JSON.stringify(lock,null,2)+'\n');else assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),lock,'Release content changed since review.');
if(process.argv.includes('--sample')){
 const keyed=q=>q.format==='numeric'?q.answerDisplay:q.format==='choice'?q.options[q.answerIndex]:q.activity.fields.map(f=>f.label+' — '+formatField(f,q.key[f.id].answer)).join(' / ');
 const sample=[...bank].sort((a,b)=>sha('December 2026 sample|'+a.id).localeCompare(sha('December 2026 sample|'+b.id))).slice(0,100);
 const rows=sample.map((q,i)=>'## '+(i+1)+'. '+q.title+'\n\n'+q.id+' · CED '+q.cedTopic+' · '+(q.activity?.kind??q.format)+'\n\n'+q.prompt+'\n\n**Key.** '+keyed(q)+'\n\n**Reasoning.** '+q.explanation+'\n');
 writeFileSync('docs/REVIEW-SAMPLE.md','# AP Macro release-candidate spot check\n\nThis reproducible sample orders item IDs by a salted SHA-256 hash and takes the first 100. It covers '+new Set(sample.map(q=>q.family)).size+' families. The checks exercise the keys and field coverage. A classroom reviewer can use the printed prompts and solutions to judge clarity, convention and instructional fit.\n\nThe release distinguishes exact and approximate Fisher rates, limited and ample reserves, the sign convention for financial inflows, and which side of a funds market includes government borrowing. These are working editorial choices. Dr. Helfrich has not signed off on the sample.\n\n'+rows.join('\n'));
}
console.log(JSON.stringify(metrics));
