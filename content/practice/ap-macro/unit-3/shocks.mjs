import {activity,direction,graphPart,numberPart,option,register,selection,sign} from '../authoring.mjs';

// Signs describe the affected schedule, with other schedules initially fixed.
const demand=[
 ['household-saving','Households build emergency funds after a banking scare. At every price level, they postpone replacing working appliances.',-1],
 ['export-orders','Overseas buyers win new contracts and order more domestically produced equipment at every price level.',1],
 ['factory-investment','A change in expected future sales causes businesses throughout the economy to cancel equipment orders.',-1],
 ['public-orders','Parliament releases funds for previously unfunded transit repairs. Orders go to domestic firms and taxes stay fixed.',1],
 ['pension-wealth','A fall in household pension wealth leads families to cut current purchases at each price level.',-1],
 ['investment-allowance','A temporary investment allowance brings private orders for new domestic machinery forward.',1],
 ['foreign-recession','A recession in a large trading partner reduces its purchases of domestic goods at every domestic price level.',-1],
 ['disaster-rebuilding','Insurers release previously frozen reconstruction funds. Households increase orders for domestically produced materials.',1],
];
const costs=[
 ['bakery-fuel','A disruption raises the cost of fuel used throughout the economy, including at bakeries and freight depots.',-1],
 ['shipping-insurance','A reopening of shipping lanes cuts the insurance cost of imported production inputs across industries.',1],
 ['power-tariff','A temporary tariff raises electricity costs for domestic producers throughout the economy.',-1],
 ['freight-delays','A rail backlog clears. Firms across industries pay less to obtain the same intermediate inputs.',1],
 ['coverage-cost','A new mandatory insurance fee raises the cost per hour of employing workers throughout the economy.',-1],
 ['fuel-rebate','A temporary rebate pays firms a fixed amount for each unit of production fuel they use.',1],
 ['materials-inspection','A temporary inspection rule adds a fee per unit of widely used industrial materials.',-1],
 ['distribution-fees','A temporary agreement cuts delivery charges paid per shipment by producers across the economy.',1],
];
const capacity=[
 ['grid','A permanent grid upgrade lets factories produce more with the same resources.',1],
 ['erosion','Persistent soil erosion destroys part of the productive capacity of a predominantly agricultural economy.',-1],
 ['training','A broad vocational program raises workers’ productive skills permanently.',1],
 ['floodplain','Repeated floods permanently remove productive land from use.',-1],
 ['irrigation','New irrigation systems permanently raise attainable yields across the farm sector.',1],
 ['capital-stock','Firms permanently scrap more productive machinery than they replace.',-1],
];
const choices=[option('ad','Aggregate demand'),option('sras','Short-run aggregate supply'),option('lras','Long-run aggregate supply')];
const hintsDemand=['Identify who changed planned expenditure.','Ask whether spending changed at the same price level.','Hold both supply schedules fixed and follow the demand curve to its new intersection.'];
const hintsCost=['Trace the change in the cost of producing a unit.','At yesterday’s price, would firms offer more or less output?','Hold aggregate demand and potential output fixed while moving the short-run supply schedule.'];
function shock(n,supply,task){
 const [context,event,d]=(supply?costs:demand)[n%(supply?costs:demand).length];
 const state={ad:supply?0:d,sras:supply?d:0,lras:0};
 const rising=d>0,price=sign(supply?-d:d),output=sign(d);
 const moved=supply?'Short-run aggregate supply':'Aggregate demand';
 const why=supply?'At a given selling price, '+(rising?'lower':'higher')+' unit costs make '+(rising?'more':'less')+' production profitable.':'At a given price level, total planned purchases '+(rising?'increase':'decrease')+'.';
 const eventText=event+' Assume a downward-sloping AD curve, upward-sloping SRAS, and no other shock or policy response.';
 const translate=graphPart('adas',state,why+' '+moved+' shifts '+(rising?'right.':'left.'));
 const q=direction('output','Short-run real GDP',output,'At the new AD–SRAS intersection, real production '+(rising?'rises.':'falls.'));
 const p=direction('prices','Short-run price level',price,'The new intersection lies '+(price==='up'?'above':'below')+' the original price level.');
 const potential=direction('potential','Potential output','same','The event changes spending or current input cost. The economy retains its labor, capital and technology.');
 if(task==='shift')return activity('graph-shift',eventText+' Show the immediate change in the graph and predict the new price level.',[translate,p],supply?hintsCost:hintsDemand,context);
 if(task==='grid')return activity('direction-grid',eventText+' Predict the short-run changes and distinguish actual from potential output.',[q,p,potential],supply?hintsCost:hintsDemand,context);
 const wrong=supply?'A student shifts AD because the price level changes.':'A student moves along the original AD curve because equilibrium prices change.';
 const reason=selection('select','reason','Which claim repairs the argument?',[
  option('shift',supply?'Firms change output at each selling price.':'Planned purchases change at each price level.'),
  option('price','Any equilibrium price change shifts aggregate demand.'),
  option('capacity','All changes in actual output also change potential output.')],'shift',why);
 return activity('error-spotting',eventText+' '+wrong,[reason,selection('select','schedule','Which schedule shifts?',choices,supply?'sras':'ad',why)],supply?hintsCost:hintsDemand,context);
}
for(const [supply,id,skill] of [[false,'demand','aggregate-demand'],[true,'supply','short-run-supply']]){
 for(const [task,title] of [['shift','Draw the impact'],['grid','Trace prices and output'],['error','Repair the reasoning']]){
  register({id:'u3-'+id+'-'+task,skill:task==='grid'?'shock-equilibrium':skill,title:title+(supply?' of a cost shock':' of a spending shock'),count:8,make:n=>shock(n,supply,task)});
 }
}
register({id:'u3-capacity-graph',skill:'potential-output',title:'Locate a permanent capacity change',count:6,make:n=>{
 const [context,event,d]=capacity[n%capacity.length];
 return activity('graph-shift',event+' Isolate the long-run supply schedule in this diagram. Leave both short-run schedules at their starting positions.',[
  graphPart('adas',{ad:0,sras:0,lras:d},'Potential output is the sustainable level of production. The long-run schedule moves '+(d>0?'right as capacity expands.':'left as capacity contracts.')),
  direction('potential','Sustainable real GDP',sign(d),'The permanent change alters what the economy can produce at normal resource utilization.')],
  ['Identify the productive resource in the case.','Which schedule marks normal sustainable output at any price level?','Shift the vertical schedule in the direction of the capacity change.'],context);
}});
register({id:'u3-wage-sequence',skill:'wage-adjustment',title:'Trace adjustment without stabilization policy',count:8,make:n=>{
 const [context,event,d]=demand[n%demand.length];
 const hot=d>0;
 const options=[option('return','Actual output returns to potential.'),option('wages',hot?'Nominal wages rise as labor becomes scarce.':'Nominal wages ease as unemployment persists.'),
  option('gap',hot?'Actual output moves above potential.':'Actual output moves below potential.'),option('supply',hot?'Higher unit labor costs shift SRAS left.':'Lower unit labor costs shift SRAS right.')];
 return activity('sequence','Starting from long-run equilibrium, '+event[0].toLowerCase()+event.slice(1)+' The demand change persists. Assume flexible nominal wages in the long run, unchanged productivity, and no stabilization policy. Order the adjustment after the shock.',[
  selection('order','chain','Sequence the four events',options,['gap','wages','supply','return'],'Spending opens the output gap. Labor-market pressure changes nominal wages and unit costs. SRAS then shifts until actual output again equals potential.')],
  ['Begin with the impact before wage contracts adjust.','Relate the gap to tightness or slack in the labor market.','Translate nominal wage adjustment into a supply shift at each price level.'],context);
}});
register({id:'u3-equilibrium-read',skill:'adas-equilibrium',title:'Recover a short-run equilibrium and its output gap',count:18,make:n=>{
 const rate=[1,2,3][n%3],y=130+5*(n%30),p=85+2*(n%15),potential=y+[10,-15,0,20,-5,5][n%6];
 const ad=p+rate*y,sras=p-y;
 const parts=[numberPart('actual','Short-run output','billions',y,'Set both inverse schedules equal. Output is ('+ad+' − ('+sras+')) / '+(rate+1)+' = '+y+' billion.'),
 numberPart('level','Equilibrium price level','index points',p,'Substitute output into SRAS to get '+p+' index points.'),
 numberPart('gap','Actual output minus potential output','billions',y-potential,'The vertical LRAS line marks '+potential+' billion. Subtract that benchmark from actual production.')];
 return activity('scenario-cluster','A hypothetical planning office estimates the short-run schedules P = '+ad+' − '+rate+'Y and P = Y − '+Math.abs(sras)+'. P is a price index and Y is real GDP in billions. LRAS stands at Y = '+potential+'. Recover the equilibrium and output gap.',parts,
 ['The two short-run schedules must give the same price at actual output.','Set the two expressions for P equal, solve for Y, and substitute back.','Compare the resulting output with the vertical long-run schedule. Retain the sign of the gap.'],'planning-equations');
}});
