import {register,activity,direction,graphPart,option,selection,numberPart,sign} from '../authoring.mjs';

const fiscal=[
 ['drainage','funds additional drainage construction',1],
 ['rail','cancels planned track repairs',-1],
 ['transfers','raises lump-sum transfers to households with a positive MPC',1],
 ['surtax','introduces a lump-sum surtax on current household income',-1],
];
const monetary=[
 ['lower','lowers the policy rate',1],['higher','raises the policy rate',-1],
];
for(const task of ['impact','objectives'])register({id:'u5-policy-'+task,skill:'policy-mix',title:task==='impact'?'Combine two short-run demand shocks':'Choose a policy mix for an output gap',count:8,make:n=>{
 const [f,policy,fs]=fiscal[n%4],[m,rate,ms]=monetary[Math.floor(n/4)%2];
 const combined=fs===ms?sign(fs):'unknown';
 const context=f+'-'+m;
 if(task==='impact')return activity('direction-grid','The legislature '+policy+' while the central bank '+rate+'. Consider a short-run AD–AS model with spare capacity, fixed inflation expectations, interest-sensitive investment and upward-sloping SRAS. The relative sizes of the policy changes are unknown.',[
  direction('fiscal','Fiscal contribution to AD',sign(fs),'The budget measure changes planned expenditure at each price level.'),
  direction('monetary','Monetary contribution to AD',sign(ms),'With inflation expectations fixed, a change in the policy rate changes the real cost of borrowing in the same direction.'),
  direction('output','Combined effect on short-run output',combined,fs===ms?'Both measures move spending the same way, so the direction of the output response follows.':'The two spending effects oppose each other. Their relative magnitudes determine the net effect.')],
  ['Trace each instrument while holding the other one fixed.','Ask whether the two spending effects reinforce or oppose each other.','An unknown magnitude matters for the sign when the two effects point in opposite directions.'],context);
 const gap=ms>0?'below':'above',desired=ms>0?'increase':'decrease';
 const opt=[option('reinforce','Reinforce the fiscal change'),option('offset','Offset the fiscal change'),option('neutral','Leave planned spending unaffected')];
 return activity('comparison','Actual output is '+gap+' potential. The legislature '+policy+'. The central bank wants total spending to '+desired+'. To that end, it '+rate+'. Hold expected inflation fixed and let investment respond to the real borrowing rate.',[
  selection('select','interaction','How does the proposed monetary measure interact with the fiscal measure?',opt,ms===fs?'reinforce':'offset','The rate change pushes spending '+(ms>0?'up':'down')+' while the fiscal measure pushes it '+(fs>0?'up.':'down.')),
  direction('total','Predicted change in aggregate demand without magnitudes',combined,ms===fs?'Both demand impulses point the same way.':'The policy goal alone does not determine the strength of the actions.')],
  ['Read the proposed actions separately from the central bank’s stated goal.','Translate the rate decision into investment spending.','Compare the two resulting spending directions before predicting their sum.'],context);
}});
const beliefs=[
 ['wage-contract','Negotiators revise expected inflation upward before settling new wage contracts.',1],
 ['targets','A credible new monetary regime lowers expected inflation.',-1],
 ['rents','A sustained inflation burst leads employers and workers to expect faster future price growth.',1],
 ['disinflation','After a persistent disinflation, wage setters lower the inflation rate built into contracts.',-1],
 ['survey','Surveyed firms raise the inflation rate they expect over the lives of wage agreements.',1],
 ['contracts','New contracts reflect a downward revision to the expected rate of inflation.',-1],
];
register({id:'u5-phillips-graph',skill:'phillips-adjustment',title:'Move the short-run Phillips curve',count:6,make:n=>{
 const [ctx,event,d]=beliefs[n%6];
 return activity('graph-shift',event+' Assume the natural rate of unemployment and supply conditions stay fixed. Show the change in the short-run inflation–unemployment relationship.',[
 graphPart('phillips',{srpc:d,lrpc:0},'At any given unemployment rate, inflation moves in the direction of expected inflation. The long-run natural-rate line stays fixed.'),
 direction('inflation','Inflation predicted at the original unemployment rate',sign(d),'Hold the horizontal coordinate fixed when comparing the two short-run schedules.')],
 ['Which axis shows inflation?','Locate the inflation rate associated with a fixed unemployment rate.','Revised expectations change that vertical coordinate across the schedule.'],ctx);
}});
register({id:'u5-phillips-infer',skill:'phillips-adjustment',title:'Separate expectations from a labor-market movement',count:18,make:n=>{
 const k=n%26,u=3+k%4,exp=2+k%5,slope=[.4,.6,.8][n%3],natural=u+1,du=(n%2?1:-1)*(.5+n%3);
 const pi=exp-slope*(u-natural),after=exp-slope*(u+du-natural);
 return activity('scenario-cluster','In a hypothetical expectations-augmented Phillips curve, inflation equals expected inflation minus '+slope+' times the unemployment gap. Expected inflation is '+exp+'%, the natural rate is '+natural+'%, and current unemployment is '+u+'%. Actual unemployment then changes by '+du+' percentage points with expectations fixed.',[
 numberPart('before','Initial inflation','percent',pi,'The unemployment gap is '+(u-natural)+' percentage points. Apply the slope to this signed difference.'),
 numberPart('after','Inflation after the unemployment change','percent',after,'Keep expectations and the natural rate fixed and substitute the new unemployment rate.'),
 direction('curve','Position of the short-run Phillips curve','same','An unemployment change at fixed expectations selects a different point along the same schedule.')],
 ['Use actual unemployment minus the natural rate.','Write the inflation prediction before and after the unemployment change.','Check whether any parameter of the schedule itself changed.'],'contract-model');
}});
const growth=[
 ['apprentices','paid apprenticeships permanently improve workers’ skills','training','human',1],
 ['roads','renewal of freight roads cuts delivery time permanently','roads','physical',1],
 ['invention','a publicly documented process raises output with the same inputs','invention','technology',1],
 ['abandonment','permanent abandonment of public transport assets reduces attainable production','assets','physical',-1],
 ['skills-loss','a persistent loss of specialized training lowers workers’ skills','skills','human',-1],
 ['process-loss','a productive technique becomes unavailable to all producers','process','technology',-1],
];
register({id:'u5-growth-policy',skill:'growth-policy',title:'Identify the channel from policy to capacity',count:6,make:n=>{
 const [ctx,event,,key,d]=growth[n%6],opts=[option('human','Human capital'),option('physical','Physical capital'),option('technology','Technology')];
 return activity('scenario-cluster','Suppose '+event+'. Treat the policy’s lasting productive effect separately from any initial change in spending. Move only LRAS in the graph.',[
 selection('select','channel','Which productive input or method changes directly?',opts,key,'The mechanism in this case changes '+opts.find(o=>o.id===key).label.toLowerCase()+'.'),
 graphPart('adas',{ad:0,sras:0,lras:d},'At normal utilization, the economy can sustain '+(d>0?'more':'less')+' output. The LRAS schedule moves '+(d>0?'right.':'left.'))],
 ['Identify what producers could still use after the initial project ends.','Separate workers’ skills, durable equipment and ways of combining inputs.','Translate the lasting change into attainable real production.'],ctx);
}});
const borrowing=[
 ['water','more bonds to finance a water project',1],['debt-buyback','fewer new bonds after receipts increase',-1],
 ['repairs','more debt to repair roads',1],['surplus','fewer bonds following a budget surplus',-1],
 ['rail','more debt to rebuild a rail terminal',1],['subsidy','fewer new bonds after a spending program expires',-1],
];
register({id:'u5-borrowing-graph',skill:'crowding-out',title:'Show public borrowing in the funds market',count:6,make:n=>{
 const [ctx,change,d]=borrowing[n%6];
 return activity('graph-shift','The treasury issues '+change+'. Show the immediate change in a closed loanable-funds market whose demand schedule includes both public borrowing and private investment. Hold the private investment and saving schedules fixed.',[
 graphPart('funds',{borrow:d,save:0},'The public component changes aggregate borrowing demand at each real rate. Saving then responds to the new equilibrium rate.'),
 direction('private','Private investment',sign(-d),'With a downward-sloping private investment schedule, the rate response moves firms along that schedule.')],
 ['Read the definition of the demand schedule in this particular diagram.','Compare total amounts demanded at the same real interest rate.','After shifting the appropriate schedule, read private investment from its own unchanged relationship to the rate.'],ctx);
}});
const treasury={title:'U.S. Treasury, Statements of Changes in Cash Balance from Budget and Other Activities',url:'https://fiscal.treasury.gov/accounting/us-financial-report/2023/statements-of-change-cash-balance',vintage:'Financial Report of the United States Government, fiscal years 2023 and 2022.'};
register({id:'u5-treasury-accounts',skill:'debt-stock',title:'Reconcile two fiscal years of Treasury budget data',count:1,make:()=>{
 const r22=4896.1,r23=4439.3,o22=6271.6,o23=6134.5;
 const a=activity('table-completion','Treasury reported FY 2022 receipts of 4,896.1 billion dollars and outlays of 6,271.6 billion. FY 2023 receipts were 4,439.3 billion and outlays were 6,134.5 billion. Reconcile the deficit increase even though spending fell. Give deficits as positive numbers.',[
  numberPart('prior','FY 2022 budget deficit','billion dollars',o22-r22,'Subtract receipts from outlays within FY 2022.'),
  numberPart('current','FY 2023 budget deficit','billion dollars',o23-r23,'Repeat the calculation using the FY 2023 flows.'),
  numberPart('change','Change in deficit from FY 2022 to FY 2023','billion dollars',(o23-r23)-(o22-r22),'The fall in receipts exceeded the fall in outlays. Their difference widened the deficit.')],
  ['Take both flows from the same fiscal year.','A deficit is positive here when outlays exceed receipts.','Compare the two resulting deficits, then check the result using the change in each flow.'],'us-treasury');
 return {...a,sources:[treasury]};
}});
