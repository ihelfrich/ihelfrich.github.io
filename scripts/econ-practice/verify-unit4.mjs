import assert from 'node:assert/strict';
export function checkUnit4(id,q){
 const v=[...q.prompt.matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>Number(m[0])),expected={};let result;
 switch(id.slice(3)){
  case 'discount':result=v[0]/(1+v[1]/100);break;
  case 'return':result=100*((v[2]+v[1])/v[0]-1);break;
  case 'real-loan':case 'inflation-surprise':{
   const pi=id.endsWith('real-loan')?v[1]:v[2];result=100*(v[0]-pi)/(100+pi);break;
  }
  case 'net-worth':case 'loan-writeoff':result=v[0]+v[1]+v[2]-v[3]-v[4]-(v[5]??0);break;
  case 'reserve-limit':expected.required=v[0]*v[2]/100;expected.loan=v[1]-expected.required;break;
  case 'system-bound':expected.first=0;expected.deposits=v[0]*100/v[1];expected.loans=expected.deposits;break;
  case 'money-demand':expected.initial=(v[0]-v[2])/v[1];expected.final=expected.initial-v[3]/v[1];break;
  case 'saving-investment':expected.rate=(v[2]-v[0])/(v[1]+v[3]);expected.volume=v[2]-v[3]*expected.rate;break;
  case 'fed-corridor':expected.width=(5-4.75)*100;expected.iorb=(4.90-4.75)*100;expected.spread=(4.90-4.80)*100;break;
 }
 if(result!==undefined){
  assert.ok(Number.isFinite(result)&&Math.abs(parseFloat(q.correct)-result)<=.000501,id+' option '+q.correct+' vs '+result);
 }else if(q.format==='choice'){
  const why={'ferry':'Unit of account','wages':'Medium of exchange','winter':'Store of value','quotes':'Unit of account','clinic':'Medium of exchange','reserve':'Store of value'};
  assert.equal(q.correct,why[q.contextId]);
 }else for(const field of q.activity.fields.filter(f=>f.kind==='number')){
  assert.ok(Object.hasOwn(expected,field.id)&&Math.abs(q.key[field.id].answer-expected[field.id])<1e-7,id+' '+field.id);
 }
}
