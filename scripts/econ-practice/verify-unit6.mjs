import assert from 'node:assert/strict';
export function checkUnit6(id,q){
 const v=[...q.prompt.replace(/(\d),(?=\d{3})/g,'$1').matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>Number(m[0])),expected={};
 switch(id.slice(3)){
 case 'cross-rate':assert.ok(Math.abs(parseFloat(q.correct)-v[1]/v[0])<=.000501);break;
 case 'invoice':expected.before=v[0]*v[1];expected.after=v[0]*v[2];break;
 case 'export-price':expected.before=v[0]/v[1];expected.after=v[0]/v[2];break;
 case 'external-balance':expected.trade=v[0]-v[1];expected.current=expected.trade+v[2]+v[3];expected.financial=-expected.current;break;
 case 'saving-gap':expected.saving=v[0]-v[1]-v[2];expected.current=v[0]-v.slice(1).reduce((s,x)=>s+x,0);break;
 case 'portfolio':expected.domestic=v[0]+v[0]*v[1]/100;expected.foreign=v[0]*(v[4]/v[3])*(1+v[2]/100);break;
 case 'clearing':expected.price=(v[0]-v[2])/(v[1]+v[3]);expected.volume=v[2]+v[3]*expected.price;break;
 case 'danish-parity':expected.invoice=1200*7.46038;break;
 }
 for(const f of q.activity?.fields??[])if(f.kind==='number')assert.ok(Object.hasOwn(expected,f.id)&&Math.abs(expected[f.id]-q.key[f.id].answer)<1e-7,id+' '+f.id);
}
