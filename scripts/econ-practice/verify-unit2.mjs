import assert from 'node:assert/strict';
export function checkUnit2(id,q){
 const v=[...q.prompt.matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>Number(m[0])),expected={};let mc;
 switch(id.slice(3)){
  case 'back-to-search':{
   const [pop,old,employed,reenter]=v;expected.change=100*(old+reenter)/pop-100*old/pop;
   expected.rate=100*(1-employed/(old+reenter));break;
  }
  case 'inventories':expected.gdp=v[0]*v[2];expected.consumption=v[1]*v[2];expected.investment=expected.gdp-expected.consumption;break;
  case 'value-added':mc=v[1]-v[0];break;
  case 'labor-flows':{
   const [e,u,inactive,leave]=v,force=e+u-leave;expected.rate=100*(1-e/force);expected.participation=100*force/(e+u+inactive);break;
  }
  case 'basket':{
   const [x,y,p,r,p1,r1]=v;expected.base=x*p+y*r;expected.new=x*p1+y*r1;expected.index=expected.new/expected.base*100;break;
  }
  case 'real-output':mc=v[0]*100/v[1];break;
  case 'output-gap':expected.growth=100*(v[1]-v[0])/v[0];expected.gap=100*(v[1]/v[2]-1);break;
  case 'inflation-transfer':expected.expected=100*v[0]/(100+v[1]);expected.actual=100*v[0]/(100+v[2]);break;
  case 'payroll-vintage':expected.vintage=-20537;expected.revision=-20687-expected.vintage;break;
 }
 if(mc!==undefined)assert.ok(Math.abs(parseFloat(q.correct)-mc)<=.000501,id);
 for(const field of q.activity?.fields??[])if(field.kind==='number')assert.ok(Object.hasOwn(expected,field.id)&&Math.abs(expected[field.id]-q.key[field.id].answer)<1e-7,id+' '+field.id);
}
