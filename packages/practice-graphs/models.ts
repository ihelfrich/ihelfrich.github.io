type Sloped = { kind:'line'; intercept:number; slope:number };
type Vertical = { kind:'vertical'; at:number };
type Cycle = { kind:'cycle'; intercept:number; slope:number; amplitude:number };
export type Curve = { id:string; label:string; shiftAxis:'x'|'y' } & (Sloped|Vertical|Cycle);
export interface Model {
  title:string; x:string; y:string; xMax:number; yMax:number; note:string;
  curves:Curve[]; equilibrium?:[string,string];
}
const line=(id:string,label:string,intercept:number,slope:number,shiftAxis:'x'|'y'='x'):Curve=>({id,label,kind:'line',intercept,slope,shiftAxis});
const vertical=(id:string,label:string,at:number):Curve=>({id,label,kind:'vertical',at,shiftAxis:'x'});
export const models:Record<string,Model>={
  adas:{title:'Aggregate demand and supply',x:'Real GDP (index)',y:'Price level (index)',xMax:12,yMax:12,
    note:'Short-run equilibrium is the intersection of AD and SRAS. LRAS marks potential output.',
    curves:[line('ad','AD',11,-.8),line('sras','SRAS',1.4,.8),vertical('lras','LRAS',6)],equilibrium:['ad','sras']},
  ppc:{title:'Production possibilities',x:'Machines per week',y:'Crates of food per week',xMax:14,yMax:14,
    note:'This straight frontier has constant opportunity cost. A parallel outward shift increases capacity for both goods.',
    curves:[line('ppc','PPC',10,-1,'y')]},
  phillips:{title:'Phillips curves',x:'Unemployment (%)',y:'Inflation (%)',xMax:12,yMax:12,
    note:'Changing expected inflation shifts the short-run curve vertically. The long-run curve marks the natural rate of unemployment.',
    curves:[line('srpc','SRPC',8,-.6,'y'),vertical('lrpc','LRPC',5)],equilibrium:['srpc','lrpc']},
  money:{title:'Money market',x:'Money balances (billions)',y:'Nominal interest rate (%)',xMax:12,yMax:12,
    note:'This limited-reserves model fixes the nominal money supply. An ample-reserves central bank can change an administered rate without making reserves scarce.',
    curves:[line('md','Money demand',10,-.7),vertical('ms','Money supply',6)],equilibrium:['md','ms']},
  funds:{title:'Loanable funds',x:'Funds per year (billions)',y:'Real interest rate (%)',xMax:12,yMax:12,
    note:'The borrowing schedule includes public and private demand. Saving supplies funds. An increase in public borrowing shifts demand at each real interest rate.',
    curves:[line('borrow','Borrowing',10,-.7),line('save','Saving',1.6,.7)],equilibrium:['borrow','save']},
  fx:{title:'Foreign exchange',x:'Euros traded per day (millions)',y:'Dollars per euro',xMax:12,yMax:3,
    note:'The market shown is for euros. A higher dollar price of a euro means euro appreciation against the dollar.',
    curves:[line('euro-demand','Euro demand',2.2,-.13),line('euro-supply','Euro supply',.64,.13)],equilibrium:['euro-demand','euro-supply']},
  market:{title:'Supply and demand',x:'Trips per day (thousands)',y:'Fare (dollars)',xMax:12,yMax:12,
    note:'At the intersection, riders and operators agree on the number of trips at the same fare.',
    curves:[line('demand','Demand',11,-.8),line('supply','Supply',1.4,.8)],equilibrium:['demand','supply']},
  cycle:{title:'Business cycle',x:'Time (quarters)',y:'Real GDP (index)',xMax:12,yMax:12,
    note:'Compare actual output with trend at the same date. A negative gap can persist while output grows. The oscillation is illustrative.',
    curves:[line('trend','Potential output',4,.35,'y'),{id:'actual',label:'Actual output',kind:'cycle',intercept:4,slope:.35,amplitude:1.6,shiftAxis:'y'}]},
};
export type Shifts=Record<string,number>;
export type Point={x:number;y:number};
const wave=(x:number)=>Math.sin(x*Math.PI/3);
export function shifted(curve:Curve,steps:number):Curve {
  if(!Number.isInteger(steps)||Math.abs(steps)>3)throw new Error('Shift must be an integer from −3 to 3.');
  if(curve.kind==='vertical')return {...curve,at:curve.at+steps};
  const increment=curve.shiftAxis==='y'?steps:-curve.slope*steps;
  return {...curve,intercept:curve.intercept+increment};
}
export function valueAt(curve:Curve,x:number):number|undefined {
  if(curve.kind==='vertical')return undefined;
  return curve.intercept+curve.slope*x+(curve.kind==='cycle'?curve.amplitude*wave(x):0);
}
export function intersection(a:Curve,b:Curve):Point|undefined{
  if(a.kind==='cycle'||b.kind==='cycle')throw new Error('Cycle intersections are not market equilibria.');
  if(a.kind==='vertical')return b.kind==='vertical'?undefined:{x:a.at,y:valueAt(b,a.at)!};
  if(b.kind==='vertical')return {x:b.at,y:valueAt(a,b.at)!};
  if(a.slope===b.slope)return undefined;
  const x=(b.intercept-a.intercept)/(a.slope-b.slope);return {x,y:valueAt(a,x)!};
}
export function equilibrium(model:Model,shifts:Shifts):Point|undefined{
  if(!model.equilibrium)return undefined;
  const [a,b]=model.equilibrium.map(id=>{const c=model.curves.find(c=>c.id===id)!;return shifted(c,shifts[id]??0);});
  return intersection(a,b);
}
export const number=(n:number)=>Number(n.toFixed(2)).toString();
export function describe(model:Model,shifts:Shifts,showEquilibrium=true){
  const lines=model.curves.map(c=>{
    const step=shifts[c.id]??0;
    if(!step)return c.label+' stays in its initial position.';
    const dir=c.shiftAxis==='x'?(step>0?'right':'left'):(step>0?'up':'down');
    return c.label+' shifts '+dir+' by '+Math.abs(step)+' axis '+(Math.abs(step)===1?'unit.':'units.');
  });
  const before=equilibrium(model,{}),after=equilibrium(model,shifts);
  if(showEquilibrium&&before&&after)lines.push(model.x+': '+number(before.x)+' → '+number(after.x)+'. '+model.y+': '+number(before.y)+' → '+number(after.y)+'.');
  return lines.join(' ');
}
export function gradeShifts(model:Model,actual:Shifts,expected:Shifts){
  const known=new Set(model.curves.map(c=>c.id));
  for(const state of [actual,expected])if(Object.entries(state).some(([id,n])=>!known.has(id)||!Number.isInteger(n)||Math.abs(n)>3))throw new Error('Invalid graph response.');
  // Count requested shifts only when all untouched curves stay in place.
  const parts=model.curves.map(c=>({id:c.id,correct:Math.sign(actual[c.id]??0)===Math.sign(expected[c.id]??0)}));
  return {correct:parts.every(p=>p.correct),parts};
}

export function gradeEquilibriumPoint(model:Model,shifts:Shifts,point:{x:number;y:number;label:string}|undefined,required:string,tolerance:number){
  const target=equilibrium(model,shifts);
  return !!target&&!!point&&point.label.trim().toUpperCase()===required.toUpperCase()&&
    Math.abs(point.x-target.x)<=tolerance&&Math.abs(point.y-target.y)<=tolerance;
}
