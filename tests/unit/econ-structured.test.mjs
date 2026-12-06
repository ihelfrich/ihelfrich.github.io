import test from 'node:test';
import assert from 'node:assert/strict';
import {checkRubric,gradeStructured,validStructured,formatField} from '../../src/lib/practice/structured.ts';
const options=['tax','price','output'].map(id=>({id,label:id}));
const fields=[
 {id:'choose',label:'Select all',kind:'multi',options},
 {id:'sequence',label:'Order',kind:'order',options},
 {id:'change',label:'Change',kind:'number',unit:'percent'},
];
const q={activity:{kind:'scenario-cluster',fields},key:{
 choose:{answer:['price','output'],explanation:'Two variables change.'},
 sequence:{answer:['tax','price','output'],explanation:'Follow the sequence.'},
 change:{answer:100*(105-100)/100,tolerance:.01,explanation:'Compute the percentage change.'},
},explanation:'Track the shock.'};
test('multiple selection penalizes false positives, sequence earns position credit, units grade by tolerance',()=>{
 checkRubric(q);
 const r={choose:['tax','price','output'],sequence:['tax','output','price'],change:'5.009'};
 assert.deepEqual(gradeStructured(q,r).parts.map(p=>p.earned),[.5,1/3,1]);
 for(const x of [null,{}, {...r,choose:[]},{...r,choose:['price','price']},{...r,sequence:['output']},{...r,change:' '},{...r,unknown:true}])assert.equal(validStructured(q,x),false);
 assert.throws(()=>checkRubric({...q,key:{...q.key,change:{...q.key.change,tolerance:-.1}}}));
 assert.equal(formatField(fields[1],null),'Unanswered');
});
