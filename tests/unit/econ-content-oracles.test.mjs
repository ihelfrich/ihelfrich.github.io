import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBank} from '../../src/lib/econ-practice/index.mjs';
const bank=buildBank().filter(q=>q.course==='ap-micro');
// Parse the student-visible quantities, independently of generator indexes.
// These checks cover arithmetic/feasibility, not empirical item quality.
const numbers=q=>[...q.prompt.matchAll(/\d+(?:\.\d+)?/g)].map(m=>Number(m[0]));
const oracles={
 'opportunity-cost':([hours,wage,duration])=>wage*duration,
 'ppc-slope':([bicycles,meals])=>meals/bicycles,
 'comparative-output':([at,ac,bt,bc])=>bc/bt,
 'comparative-input':([report,presentation])=>presentation/report,
 'net-benefit':([benefit,explicit,implicit])=>benefit-explicit-implicit,
 'marginal-choice':v=>v.slice(0,4).filter(mb=>mb>v[4]).length,
 'utility-dollar':([px,mux,py])=>mux*py/px,
 'demand-elasticity':([dp,dq])=>dq/dp,
 'midpoint-elasticity':([p0,p1,q0,q1])=>Math.abs(((q1-q0)/((q1+q0)/2))/((p1-p0)/((p1+p0)/2))),
 'supply-elasticity':([dp,dq])=>dq/dp,
 'cross-elasticity':([dp,dq])=>dq/dp,
 'income-elasticity':([di,dq])=>-dq/di,
 'equilibrium-quantity':([a,b,c])=>(a-c)/(b+1),
 'equilibrium-price':([a,b,c])=>c+(a-c)/(b+1),
 'consumer-surplus':([a,b,p])=>(a-p)**2/(2*b),
 'producer-surplus':([c,p])=>(p-c)**2/2,
 'shift-equilibrium':([a0,a1,c])=>(a1-c)/2-(a0-c)/2,
 'ceiling-shortage':([a,b,d,p])=>(a-b*p)-d*p,
 'floor-surplus':([a,b,d,p])=>d*p-(a-b*p),
 'tax-quantity':([a,c,t])=>(a-c-t)/2,
 'tax-incidence':([d,s,t])=>t*d/(d+s),
 'tax-dwl':([t,dq])=>t*dq/2,
 'imports':([d,s])=>d-s,
 'tariff-revenue':([t,d,s])=>t*(d-s)
};
test('unit 1–2 numeric keys agree with student-visible data and independent economic identities',()=>{
 for(const [family,oracle] of Object.entries(oracles)){
  const items=bank.filter(q=>q.family===family);assert.equal(items.length,24,family);
  for(const q of items){const expected=oracle(numbers(q));assert.ok(Number.isFinite(expected)&&Math.abs(q.answer-expected)<=0.000501,`${q.id}: ${q.answer} versus ${expected}`);}
 }
});
test('revised numeric families vary correct answers and include distinct marginal decisions',()=>{
 for(const family of ['ppc-slope','comparative-output','comparative-input','marginal-choice','demand-elasticity','supply-elasticity','producer-surplus','shift-equilibrium'])assert.ok(new Set(bank.filter(q=>q.family===family).map(q=>q.answer)).size>=5,family);
 assert.deepEqual([...new Set(bank.filter(q=>q.family==='marginal-choice').map(q=>q.answer))].sort(),[0,1,2,3,4]);
 const elasticity=bank.filter(q=>q.family==='demand-elasticity');assert.ok(elasticity.some(q=>q.answer<1)&&elasticity.some(q=>q.answer===1)&&elasticity.some(q=>q.answer>1));
});

const upperOracles={
 'marginal-product':([l,q0,q1])=>q1-q0,
 'average-product':([l,q])=>q/l,
 'marginal-cost':([q0,q1,c0,c1])=>(c1-c0)/(q1-q0),
 'average-variable-cost':([q,tc,fc])=>(tc-fc)/q,
 'fixed-cost':([q,atc,avc])=>q*(atc-avc),
 'economic-profit':([revenue,explicit,implicit])=>revenue-explicit-implicit,
 'accounting-profit':([revenue,explicit])=>revenue-explicit,
 'competitive-output':([intercept,slope,price])=>(price-intercept)/slope,
 'profit-rectangle':([q,p,atc])=>q*(p-atc),
 'shutdown-loss':([fc])=>fc,
 'competitive-revenue':([p])=>p,
 'monopoly-output':([a,b,mra,mrb,mc])=>(mra-mc)/mrb,
 'monopoly-price':([a,b,mra,mrb,mc])=>a-b*(mra-mc)/mrb,
 'monopoly-dwl':([mc,a,b,qm,qe])=>(qe-qm)*(a-b*qm-mc)/2,
 'mrp':([mp,p])=>mp*p,
 'hiring-rule':([a,b,w])=>(a-w)/b,
 'least-cost':([mpl,w,r])=>mpl*r/w,
 'monopsony-employment':([supplyIntercept,mfcIntercept,mfcSlope,mrpIntercept])=>(mrpIntercept-mfcIntercept)/(mfcSlope+1),
 'monopsony-wage':([intercept,mrpIntercept,l])=>intercept+l,
 'efficient-quantity':([benefitIntercept,costIntercept,costSlope])=>(benefitIntercept-costIntercept)/(1+costSlope),
 'negative-externality':([damage])=>damage,
 'externality-output':([benefitIntercept,costIntercept,damage])=>(benefitIntercept-costIntercept-damage)/2,
 'positive-externality':([benefit])=>benefit,
 'public-good-sum':v=>v.reduce((a,b)=>a+b,0),
 'regulation':([mc,q,atc])=>q*(atc-mc),
 'income-share':([income,total])=>100*income/total
};
test('unit 3–6 numeric keys agree with student-visible data and independent economic identities',()=>{
 for(const [family,oracle] of Object.entries(upperOracles)){
  const items=bank.filter(q=>q.family===family);assert.equal(items.length,24,family);
  for(const q of items){const expected=oracle(numbers(q));assert.ok(Number.isFinite(expected)&&Math.abs(q.answer-expected)<=0.000501,`${q.id}: ${q.answer} versus ${expected}`);}
 }
});
test('every numeric AP Micro family agrees with its economic identity for 1,000 generator settings',async()=>{
 const {families}=await import('../../src/lib/econ-practice/index.mjs');
 const all={...oracles,...upperOracles};
 const numeric=families.filter(f=>f.course==='ap-micro'&&f.make(0).format==='numeric');
 assert.equal(numeric.length,Object.keys(all).length);
 for(const f of numeric)for(let n=0;n<1000;n++){
  const item=f.make(n),expected=all[f.id](numbers(item));
  assert.ok(Number.isFinite(expected)&&Math.abs(item.answer-expected)<=.000501,f.id+' setting '+n);
 }
});

test('all 600 Micro downloads have distinct stems, independently verified keys and complete feedback',async()=>{
 const {offlineEdition}=await import('../../services/econ-response/offline.mjs');
 const {teachingSchema}=await import('../../src/lib/practice/content.ts');
 const published=buildBank(),known=new Set([...published,...offlineEdition()].map(q=>q.prompt.trim()));
 const ids=new Set(published.map(q=>q.id)),oracle={...oracles,...upperOracles},counts=Array(6).fill(0);
 const items=offlineEdition('ap-micro');assert.equal(items.length,600);
 for(const item of items){
  assert.equal(item.course,'ap-micro');assert.equal(item.format,'numeric');
  assert.ok(!known.has(item.prompt.trim())&&!ids.has(item.id),item.id);
  known.add(item.prompt.trim());ids.add(item.id);counts[item.unit-1]++;
  teachingSchema.parse(item.teaching);
  const expected=oracle[item.family](numbers(item));assert.ok(Math.abs(item.answer-expected)<=0.000501,item.id);
 }
 assert.deepEqual(counts,[84,204,132,36,60,84]);
});
