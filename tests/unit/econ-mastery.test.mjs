import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeLearning,estimate,skillStatus,recommendReview,interleave,mixedPracticePool } from '../../src/lib/practice/mastery.ts';
import { macroSkills,macroSkillById,legacyFamilySkill } from '../../src/lib/practice/macro-skills.ts';
import { buildBank } from '../../src/lib/econ-practice/index.mjs';
const event=(i,spec={})=>({eventId:'e'+i,presentationId:'p'+i,itemId:'i'+i,skill:'adas',context:'port',received:i*86400000,score:1,hints:0,...spec});
test('the skill graph covers every Fall 2026 CED topic and maps all legacy Macro families',()=>{
  const totals=[6,7,9,7,7,6];
  for(const [i,total] of totals.entries())for(let t=1;t<=total;t++)assert.ok(macroSkills.some(s=>s.ced===`${i+1}.${t}`));
  assert.equal(macroSkillById.size,macroSkills.length);
  function visit(id,visited=new Set()){assert.ok(!visited.has(id));const s=macroSkillById.get(id);assert.ok(s);for(const prereq of s.prerequisites)visit(prereq,new Set([...visited,id]));}
  for(const s of macroSkills)visit(s.id);
  for(const q of buildBank().filter(q=>q.course==='ap-macro'))assert.ok(macroSkillById.has(q.primarySkill??legacyFamilySkill[q.family]),q.id);
});
test('mastery requires independent work in distinct contexts and expires when review is due',()=>{
  const series=[event(1),event(2),event(3),event(4)];
  const state=events=>summarizeLearning(events).get('adas');
  assert.equal(skillStatus(state(series),series[3].received),'Practiced');
  const last=event(5,{context:'ferry',confidence:'sure'});
  const s=state([...series,last,last,{...last,eventId:'retry'}]);
  assert.equal(s.responses,5);assert.equal(s.confidence.sure.count,1);
  assert.equal(skillStatus(s,last.received),'Mastered');
  assert.equal(skillStatus(s,s.due+1),'Practiced');assert.deepEqual(recommendReview([s],s.due+1),[s]);
  assert.ok(estimate(state(series.map(e=>({...e,hints:1}))))<estimate(state(series)));
  assert.equal(skillStatus(state(series.map(e=>({...e,hints:1}))),last.received),'Learning');
});
test('mixed sets rotate skill before returning to a second question',()=>{
  assert.deepEqual(interleave([{skill:'a',n:1},{skill:'a',n:2},{skill:'b',n:3}],3).map(x=>x.n),[1,3,2]);
});
test('simulated learners recover independent success probabilities',t=>{
  let seed=41927; const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
  const truth=[],first=[],last=[];
  for(let i=0;i<250;i++){
    const p=.05+.9*rng(), rows=[];
    for(let j=0;j<60;j++)rows.push(event(j,{score:Number(rng()<p),context:'context-'+j%4,received:j*1800000}));
    truth.push(p);first.push(estimate(summarizeLearning(rows.slice(0,6)).get('adas')));last.push(estimate(summarizeLearning(rows).get('adas')));
  }
  const avg=a=>a.reduce((s,n)=>s+n,0)/a.length;
  const cov=(a,b)=>{const x=avg(a),y=avg(b);return avg(a.map((v,i)=>(v-x)*(b[i]-y)));};
  const r=cov(truth,last)/Math.sqrt(cov(truth,truth)*cov(last,last));
  const mae=a=>avg(a.map((v,i)=>Math.abs(v-truth[i])));
  t.diagnostic(JSON.stringify({learners:truth.length,observations:60,correlation:r,earlyMAE:mae(first),finalMAE:mae(last)}));
  assert.ok(r>=.8);assert.ok(mae(last)<mae(first));
});

test('the live mixed pool avoids the last skill, honors available skills and exhausts items',()=>{
  const items=['a','a','b','c'].map((family,i)=>({course:'test',family,id:String(i)}));
  assert.deepEqual(mixedPracticePool(items,[{itemId:'0'}]).map(q=>q.family),['b','c']);
  assert.deepEqual(mixedPracticePool(items,[{itemId:'0'},{itemId:'2'},{itemId:'3'}]).map(q=>q.id),['1']);
  assert.deepEqual(mixedPracticePool(items,items.map(q=>({itemId:q.id}))),[]);
});
