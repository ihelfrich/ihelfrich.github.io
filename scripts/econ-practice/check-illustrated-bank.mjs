import assert from 'node:assert/strict';
import {families,buildBank} from '../../src/lib/econ-practice/index.mjs';
import {checkRubric,gradeStructured} from '../../src/lib/practice/structured.ts';
import {teachingSchema} from '../../src/lib/practice/content.ts';
import {checkUnit3} from './verify-unit3.mjs';
import {checkUnit5} from './verify-unit5.mjs';
import {checkUnit4} from './verify-unit4.mjs';
import {checkUnit2} from './verify-unit2.mjs';
import {checkUnit6} from './verify-unit6.mjs';
import {checkUnit1} from './verify-unit1.mjs';
const verifiers={u1:checkUnit1,u6:checkUnit6,u2:checkUnit2,u3:checkUnit3,u4:checkUnit4,u5:checkUnit5};
const seen=new Set(),totals=new Map();
let seeds=0;
for(const family of families.filter(f=>Object.hasOwn(verifiers,f.id.split('-')[0]))){
 for(let i=0;i<1000;i++){
  const q=family.make(i);
  teachingSchema.parse(q.teaching);verifiers[family.id.split('-')[0]](family.id,q);
  if(q.format==='structured'){
   checkRubric(q);
   const solution=Object.fromEntries(Object.entries(q.key).map(([id,k])=>[id,k.answer]));
   assert.equal(gradeStructured(q,solution).score,1);
  }else{
   assert.equal(q.format,'choice');assert.equal(q.wrong.length,3);
   assert.equal(new Set([q.correct,...q.wrong]).size,4);
   assert.deepEqual(q.teaching.distractorRationales.map(r=>r.option).sort(),[...q.wrong].sort());
  }
  assert.equal(new Set(q.teaching.hintLadder).size,3);
  assert.equal(q.cedTopic,family.topic);
  if(i<family.count){
   const identity=JSON.stringify([q.prompt,q.activity?.kind??q.format,q.activity?.fields.map(f=>f.label)]);
   assert.ok(!seen.has(identity),'Repeated prompt and task in '+family.id+' at '+i);seen.add(identity);
  }
  seeds++;
 }
}
for(const q of buildBank().filter(q=>q.course==='ap-macro'&&q.teaching))totals.set(q.unit,1+(totals.get(q.unit)??0));
assert.ok(seeds>0);
console.log(JSON.stringify({items:Object.fromEntries(totals),distinctTasks:seen.size,seedChecks:seeds}));
