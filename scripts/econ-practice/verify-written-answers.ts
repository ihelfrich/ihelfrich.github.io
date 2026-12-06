import assert from 'node:assert/strict';

interface WrittenTask {id:string;scenario:string;parts:{ask:string;criteria:{model:string}[]}[]}
type Values = Record<string,number[]>;
type Verify = (scenario:number[], prompts:string[])=>Values;
const quantities=(text:string)=>(text.replaceAll('−','-').match(/(?<![\p{L}\p{N}])-?\d+(?:\.\d+)?/gu)??[]).map(Number);
const round=(n:number,places:number)=>Number(n.toFixed(places));
const pct=(end:number,start:number)=>100*(end-start)/start;
const real=(nominal:number,inflation:number)=>nominal/(1+inflation/100);

// Read the learner's inputs. Each key addresses one criterion within one part.
// Include intermediate displayed values, so a correct result cannot hide a wrong setup.
const calculate:Partial<Record<string,Verify>>={
 'harbor-multiplier':([mpc,g])=>{
   const multiplier=1/(1-mpc),induced=mpc*g,initial=g-induced;
   return {'0.0':[g],'0.1':[induced],'1.0':[1,1,mpc,multiplier],'1.1':[g*multiplier],
     '2.0':[induced],'2.1':[initial],'2.2':[initial*multiplier]};
 },
 'investment-loans':(_,prompts)=>{const [government,saving]=quantities(prompts[2]);return {'2.1':[saving-government]};},
 'labor-market-revision':([employed,seeking,outside,exit])=>{
   const original=employed+seeking,remaining=seeking-exit,current=employed+remaining;
   return {'0.0':[original],'0.1':[100,seeking,original,round(100*seeking/original,2)],'1.0':[remaining,current],
     '1.1':[round(100*remaining/current,2)],'1.2':[100*current/(original+outside)],'2.0':[employed]};
 },
 'frontier-relief':([radioA,crateA,radioB,crateB],prompts)=>{
   const trade=quantities(prompts[3].replace('three crates','3 crates'))[0];
   const first=crateA/radioA,second=crateB/radioB;
   return {'1.0':[first],'1.1':[second],'2.1':[second-first],'3.0':[trade-first],'3.1':[second-trade]};
 },
 'may-payroll':([,,first,,later,memoDay])=>({'0.0':[memoDay,first],'1.0':[Math.round((first-later)*1e6)]}),
 'basket-shares':([rise,weightA,weightB])=>({'0.0':[rise*weightA/100],'0.1':[rise*weightB/100]}),
 'repair-gdp':([,broker,repair])=>({'0.1':[broker],'0.2':[broker+repair]}),
 'potential-growth-gap':([start,end,potential])=>({'0.0':[pct(end,start)],'0.1':[round(pct(end,potential),2)]}),
 'credit-inflation':([face,expected,realized])=>{
   const before=real(face,expected),after=real(face,realized);
   return {'0.0':[before],'0.1':[after],'1.0':[before-after]};
 },
 'equilibrium-point':([demandIntercept,supplyIntercept,potential])=>{
   const y=(demandIntercept-supplyIntercept)/2;
   return {'0.0':[y],'0.1':[supplyIntercept+y],'1.0':[potential-y]};
 },
 'tax-relief':([mpc,cut],prompts)=>{
   const [purchase]=quantities(prompts[1]);
   return {'0.0':[mpc*cut],'0.1':[mpc*cut/(1-mpc)],'1.0':[purchase/(1-mpc)]};
 },
 'quantity-identity':([m0,v0,y0,m1,v1,y1])=>{
   const p0=m0*v0/y0,p1=m1*v1/y1;
   return {'0.0':[p0],'0.1':[p1],'1.0':[pct(p1,p0)]};
 },
 'debt-maturity':([debt,deficit,due])=>({'0.0':[due+deficit],'0.1':[debt+deficit]}),
 'banks-loss':([reserves,loans,securities,deposits,wholesale,loss])=>{
   const capital=reserves+loans+securities-deposits-wholesale;
   return {'0.0':[capital],'0.1':[capital-loss]};
 },
 'reserve-purchase':([purchase,ratio])=>({'0.0':[purchase],'1.0':[purchase/(ratio/100)]}),
 'interest-spread':([iorb,low,high])=>({'0.0':[100*(iorb-low)],'0.1':[100*(high-low)]}),
 'bond-sale':([price,coupon,sale])=>({'0.0':[sale+coupon-price],'0.1':[round(pct(sale+coupon,price),2)]}),
 'reciprocal-quote':([start,end])=>({'0.0':[1/start,1/end],'1.0':[-pct(end,start)],'1.1':[pct(1/end,1/start)]}),
 'portfolio-investor':([euros,euroRate,dollarRate,dollarsPerEuro,eurosPerDollar])=>({
   '0.0':[euros*(1+euroRate/100)],'0.1':[euros*dollarsPerEuro*(1+dollarRate/100)*eurosPerDollar]}),
 'trade-deficit':([exports,imports,income,transfers])=>{
   const net=exports-imports,current=net+income+transfers;
   return {'0.0':[net],'0.1':[current],'1.0':[-current]};
 },
 'relative-prices':([price,start,end])=>({'0.0':[price/start],'0.1':[price/end]}),
 'ppc-segments':([x0,y0,x1,y1,x2,y2],prompts)=>{
   const [machine,meals]=quantities(prompts[1]);
   assert.equal(machine,x1);assert.ok(meals<y1,'The stated comparison bundle must be inside the frontier.');
   return {'0.0':[(y0-y1)/(x1-x0)],'0.1':[(y1-y2)/(x2-x1)],'1.1':[y1]};
 },
 'scarce-room':([chosen,forgone])=>({'0.1':[forgone],'1.0':[chosen-forgone]}),
};
const conceptual=new Set(['kiln-fuel','expected-inflation','reserves-debate','foreign-concert','gdp-welfare-care',
 'stabilizer-law','shapiro-study','natural-rate','innovation-growth','fiscal-monetary-mix','training-policy',
 'money-transactions','funds-saver','exchange-intervention','ferry-supply','museum-demand','hidden-cost']);

export function verifyWrittenAnswers(tasks:WrittenTask[]){
 let quantitative=0,criteria=0,values=0;
 assert.equal(new Set(tasks.map(t=>t.id)).size,tasks.length,'Duplicate written task');
 for(const task of tasks){
   const formula=calculate[task.id];
   assert.ok(formula||conceptual.has(task.id),'Classify new written task '+task.id);
   const expected=formula?formula(quantities(task.scenario),task.parts.map(p=>p.ask)):{};
   if(formula)quantitative++;
   task.parts.forEach((part,i)=>part.criteria.forEach(({model},j)=>{
     const key=i+'.'+j,where=task.id+' '+key;
     assert.doesNotMatch(model,/\d+\.\d{8,}/,'Display precision: '+where);
     const text=task.id==='quantity-identity'&&key==='1.0'?model.replace(/\bzero\b/,'0'):model;
     const printed=quantities(text),answers=expected[key]??[];
     assert.equal(printed.length,answers.length,'Count of numerical values: '+where);
     printed.forEach((number,k)=>assert.ok(Number.isFinite(answers[k])&&Math.abs(number-answers[k])<1e-8,
       where+': displayed '+number+', recomputed '+answers[k]));
     if(answers.length){criteria++;values+=answers.length;delete expected[key];}
   }));
   assert.deepEqual(Object.keys(expected),[],'Missing rubric criteria: '+task.id);
 }
 assert.equal(tasks.length,Object.keys(calculate).length+conceptual.size,'Incomplete written edition');
 return {tasks:tasks.length,quantitative,conceptual:tasks.length-quantitative,numericalCriteria:criteria,values};
}
