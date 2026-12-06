import assert from 'node:assert/strict';
export function checkUnit1(id,q){
 const v=[...q.prompt.matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>Number(m[0])),expected={};
 if(id==='u1-terms'||id==='u1-specialize'){
  const a=v[1]/v[0],b=v[3]/v[2];
  expected.one=a;expected.two=b;expected.producer=v[4]-Math.min(a,b);expected.buyer=Math.max(a,b)-v[4];
  if(id==='u1-specialize')assert.equal(q.key.assignment.answer,a<b?'first':'second');
 }else if(id==='u1-frontier-trades'){
  expected.first=-(v[3]-v[1])/(v[2]-v[0]);expected.second=-(v[5]-v[3])/(v[4]-v[2]);
 }else if(id==='u1-auction-book'){
  const bids=[[v[0],v[1],v[2]],[v[3],v[4],v[5]],[v[6],v[7],v[8]]];
  const match=bids.filter(([,d,s])=>d===s);assert.equal(match.length,1);
  expected.price=match[0][0];expected.volume=match[0][1];
 }else if(id==='u1-price-adjustment'){
  const [a,d,b,s,p]=v;expected.excess=a-b-(d+s)*p;expected.clearing=(a-b)/(s+d);
 }
 for(const f of q.activity?.fields??[])if(f.kind==='number')assert.ok(Object.hasOwn(expected,f.id)&&Math.abs(expected[f.id]-q.key[f.id].answer)<1e-7,id+' '+f.id);
}
