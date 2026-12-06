// Verify the released units and numeric values independently from the generators.
import assert from 'node:assert/strict';
const value=(prompt,pattern)=>{
 const match=prompt.match(pattern);
 assert.ok(match,'Could not extract '+pattern+' from '+prompt);
 return Number(match[1]);
};
export function checkUnit3(family,q){
 const text=q.prompt,expected={},f=family.replace(/^u3-/,'');
 if(f==='output-survey'){
  const [low,dl,sl,middle,match,high,dh,sh,potential]=[...text.matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>Number(m[0]));
  assert.ok(low<middle&&middle<high&&dl>sl&&dh<sh);expected.gdp=match;expected.gap=match-potential;
 }else if(['purchase-rounds','tax-rounds','balanced-package'].includes(f)){
  const purchases=value(text,/purchases change by (-?[\d.]+) billion/),taxes=value(text,/taxes change by (-?[\d.]+) billion/);
  const c=value(text,/spend ([\d.]+) cents of each/)/100;
  expected.initial=purchases-c*taxes;
  expected.next=c*expected.initial;
  expected.total=(purchases-c*taxes)/(1-c);
 }else if(f.startsWith('close-')){
  const actual=value(text,/Actual output is ([\d.]+) billion/),potential=value(text,/potential output is ([\d.]+) billion/);
  const c=value(text,/consume is ([\d.]+)\./);
  expected.gap=potential-actual;
  expected.instrument=f==='close-purchases'?expected.gap*(1-c):expected.gap*(1-1/c);
 }else if(f==='stabilizer-budget'){
  const dy=value(text,/income changes by (-?[\d.]+) billion/);
  const t=value(text,/collects ([\d.]+) cents/)/100,b=value(text,/reduces benefits by ([\d.]+) cents/)/100;
  Object.assign(expected,{revenue:t*dy,benefits:-b*dy,disposable:(1-t-b)*dy});
 }else if(f==='stabilizer-output'){
  const dg=value(text,/Purchases change by (-?[\d.]+) billion/),c=value(text,/spend ([\d.]+) percent/)/100,t=value(text,/receipts change by ([\d.]+) cents/)/100;
  expected.lump=dg/(1-c);
  expected.proportional=dg/(1-c+c*t);
 }else if(f==='inventory-adjust'){
  const y=value(text,/At output of ([\d.]+) billion/),u=value(text,/inventory change of (-?[\d.]+) billion/),c=value(text,/by ([\d.]+) dollars per extra/);
  expected.planned=y-u;expected.equilibrium=y-u/(1-c);
 }else if(f==='equilibrium-read'){
  const a=value(text,/P = ([\d.]+) −/),b=value(text,/ − ([\d.]+)Y/),k=value(text,/P = Y − ([\d.]+)\./),potential=value(text,/LRAS stands at Y = ([\d.]+)\./);
  const output=(a+k)/(b+1),price=a-b*output;
  assert.ok(Math.abs(price-(output-k))<1e-7);
  Object.assign(expected,{actual:output,level:price,gap:output-potential});
 }else if(f==='inflation-decomposition'){
  // Values in FRBSF Economic Letter 2022-15, Fig. 2 and accompanying text.
  expected.gap=6.3-1.5;expected.uncertain=expected.gap-2.5-1.4;expected.share=250/expected.gap;
 }
 for(const field of q.activity.fields.filter(f=>f.kind==='number')){
  const key=q.key[field.id];
  assert.ok(Object.hasOwn(expected,field.id),family+' missing independent verifier for '+field.id);
  assert.ok(Number.isFinite(key.answer)&&Math.abs(key.answer-expected[field.id])<1e-7,family+' '+field.id+' key '+key.answer+' disagrees with '+expected[field.id]);
 }
}
