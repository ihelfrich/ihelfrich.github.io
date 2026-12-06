import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBank} from '../../src/lib/econ-practice/index.mjs';
import {microOutcome} from '../../packages/practice-graphs/micro-models.ts';
import {validStructured,gradeStructured} from '../../src/lib/practice/structured-core.ts';
import {legacyItemSchema} from '../../src/lib/practice/content.ts';
const items=buildBank().filter(q=>q.course==='ap-micro'&&q.activity?.kind==='point-placement');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' mismatches '+b);
test('28 plotted questions use independent market, cost and welfare identities',()=>{
 assert.equal(items.length,28);
 for(const item of items){
  legacyItemSchema.parse(item);
  const {model,setting}=item.activity.fields[0],r=microOutcome(model,setting),{x:q,y:p}=item.key.position.answer;
  const measure=Object.fromEntries(r.observations.map(v=>[v.label,v.value]));
  if(model==='costs'){
   const f=(7+setting)**2*((7+setting)/3-2),tc=x=>f+12*x-2*x*x+x**3/6;
   near(p,tc(q)/q);near(p,(tc(q+.0001)-tc(q-.0001))/.0002);
   assert.ok(p<tc(q-.1)/(q-.1)&&p<tc(q+.1)/(q+.1));near(measure['Shutdown threshold'],6);
  }else if(model==='welfare'){
   near(44-q,p);near(p-(4+q),setting*2);
   near(measure['Consumer surplus']+measure['Producer surplus']+measure['Tax revenue']+measure['Deadweight loss'],400);
  }else if(model==='externality'){
   near(p,52-q);near(p,4+q+2*(setting+1));
   const total=x=>48*x-x*x-2*(setting+1)*x;
   near(total(q)-total(24),measure['Loss from excess production']);
  }else{
   const profit=x=>(60-2*x-4-2*setting)*x;
   near(p,60-2*q);assert.ok(profit(q)>profit(q+.1)&&profit(q)>profit(q-.1));
   assert.ok(p>4+2*setting);
  }
 }
});
test('point grading distinguishes quantity, price and label, and rejects missing or out-of-bounds coordinates',()=>{
 for(const item of items){
  const right=item.key.position.answer,grade=position=>gradeStructured(item,{position});
  assert.equal(grade({...right,label:right.label.toLowerCase()}).correct,true);
  assert.equal(grade({...right,label:'Z'}).earned,2);
  assert.equal(grade({...right,y:right.y+1}).earned,2);
  assert.equal(validStructured(item,{position:{...right,x:-1}}),false);
  assert.equal(validStructured(item,{position:{x:right.x,label:'B'}}),false);
 }
});
test('all Micro teaching editions retain skill identity and cover every distractor with a distinct rationale',()=>{
 const bank=buildBank().filter(q=>q.course==='ap-micro');
 assert.equal(bank.length,1344);let wrong=0;
 for(const item of bank){
  const t=item.teaching;
  assert.equal(t.primarySkill,item.family,item.id);assert.equal(t.cedTopic,item.topic,item.id);
  assert.equal(new Set(t.hintLadder).size,3,item.id);assert.ok(t.hintLadder.every(s=>s.length>=20));
  assert.ok(t.workedSolution.length&&t.expectedSeconds>0&&t.difficultyPrior>=1&&t.misconceptions.length);
  if(item.format==='choice'){
   const alternatives=item.options.filter((_,i)=>i!==item.answerIndex);
   assert.deepEqual(t.distractorRationales.map(r=>r.option).sort(),alternatives.sort());
   assert.equal(new Set(t.distractorRationales.map(r=>r.explanation)).size,alternatives.length);wrong+=alternatives.length;
  }
 }
 assert.equal(wrong,276);
});
