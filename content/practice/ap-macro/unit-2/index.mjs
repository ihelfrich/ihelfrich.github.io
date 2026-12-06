import {register,activity,numberPart,option,selection,direction,sign,numericalChoices,choices,fmt} from '../authoring.mjs';
import employment from '../../sources/us-payrolls-april-2020.json' with {type:'json'};

const sectors=['bread','bus rides','bottled milk','energy','printed books','repair services'];
const h={
 national:['Identify current domestic production.','Separate intermediate inputs from final sales and note any output still in inventory.','Count an addition to inventories when production occurs, even if a buyer has yet to appear.'],
 prices:['Keep quantities fixed for a fixed-basket index.','Reprice the same basket using each period’s prices.','Divide the new cost by the original cost and separate the index level from the percentage increase.'],
 labor:['Classify each group by employment and active job search.','The labor force includes employed people and unemployed active searchers.','Use the labor force for unemployment and the eligible population for participation.'],
 cycle:['Read actual and potential output for the same period.','A change over time answers a different question from a gap at a single date.','Express an output gap relative to potential output unless the question asks for a level difference.'],
};
function calculation(id,n){
 const k=n%23,c=n%6;
 if(id==='inventories'){
  const production=120+3*k,sales=100+2*k,price=4+c;
  return activity('table-completion','A domestic producer makes '+production+' units of '+sectors[c]+' using only domestic inputs. It sells '+sales+' newly produced units to households at '+price+' dollars per unit and holds the rest as finished inventory valued at that same price. No unit was imported or taken from old inventory.',[
   numberPart('consumption','Contribution of current sales to consumption','dollars',sales*price,'Value only the units bought by households.'),
   numberPart('investment','Contribution to inventory investment','dollars',(production-sales)*price,'Unsold current production increases business inventories.'),
   numberPart('gdp','Contribution of this final production to GDP','dollars',production*price,'Sum consumption and inventory investment. The result equals the value of all newly produced final units.')],h.national,'inventory-'+c);
 }
 if(id==='value-added'){
  const raw=15+k,component=raw+10+c,final=component+65+2*k;
  return numericalChoices('A domestic raw-material producer sells inputs for '+raw+' million to a domestic processor. The processor sells all its output for '+component+' million to a domestic final producer, which sells the finished goods for '+final+' million. No other inputs, inventories or imports enter the chain. How much value did the processor add?', 'million dollars',component-raw,[
    [component,'gross-sales','The processor’s sales include the raw inputs it purchased.'],[final-component,'wrong-stage','This is the last producer’s contribution.'],[final,'whole-chain','The final selling price covers value added at all three stages.']
  ],['Subtract the processor’s purchases of intermediate inputs from its sales. The difference measures its own contribution.'],h.national,'processing-'+c);
 }
 if(id==='labor-flows'){
  const e=510+12*k,u=31+k,inactive=130+k,leave=2+c;
  return activity('scenario-cluster','A household survey counts '+e+' employed, '+u+' unemployed active job seekers and '+inactive+' people outside the labor force. Later, '+leave+' previously unemployed people stop searching and take no job. All other people retain their status.',[
   numberPart('rate','New unemployment rate','percent',100*(u-leave)/(e+u-leave),'Remove the people who stopped searching from both unemployment and the labor force.'),
   numberPart('participation','New participation rate','percent',100*(e+u-leave)/(e+u+inactive),'The survey population is unchanged. The numerator falls by the number who stopped searching.'),
   direction('employment','Number employed','same','No one entered a job, so the decline in unemployment does not indicate an increase in employment.')],h.labor,'labor-force');
 }
 if(id==='basket'){
  const q0=4+c,q1=3+c,p0=5+k,p1=2+c,a=p0+2,b=p1+1,base=q0*p0+q1*p1,cost=q0*a+q1*b;
  return activity('table-completion','A household basket contains '+q0+' units of '+sectors[c]+' and '+q1+' units of another good. Base prices are '+p0+' and '+p1+' dollars respectively. New prices are '+a+' and '+b+' dollars. Keep the base quantities fixed.',[
   numberPart('base','Cost at base prices','dollars',base,'Multiply each base price by its basket quantity and add.'),
   numberPart('new','Cost at new prices','dollars',cost,'Use the original quantities again at the new prices.'),
   numberPart('index','New index with base equal to 100','index points',100*cost/base,'Divide the new basket cost by the base cost, then multiply by 100.')],h.prices,'basket-'+c);
 }
 if(id==='real-output'){
  const real=220+4*k,def=105+c*3,nom=real*def/100;
  return numericalChoices('Nominal domestic output is '+fmt(nom)+' billion current dollars. The GDP deflator is '+def+' with base 100. What is real GDP in billions of base-year dollars?', 'billion',real,[
   [nom,'nominal-as-real','Current-dollar spending incorporates the price increase since the base year.'],[nom*def/100,'multiply-index','Multiplying by the relative price level inflates nominal GDP again.'],[nom/def,'scale-of-index','An index with base 100 must first be converted to a ratio.']
  ],['The deflator measures nominal GDP divided by real GDP, multiplied by 100.','Divide nominal GDP by '+fmt(def/100)+' to recover base-year output.'],h.prices,'deflator');
 }
 if(id==='output-gap'){
  const y0=300+4*k,y1=y0+4+c,potential=y1+(n%2?-1:1)*(9+c);
  return activity('comparison','Actual real output rises from '+y0+' to '+y1+' billion. Potential output at the second date is '+potential+' billion. Distinguish growth from the current position in the business cycle.',[
   numberPart('growth','Growth of actual output','percent',100*(y1/y0-1),'Measure the change relative to the previous actual output.'),
   numberPart('gap','Signed output gap at the second date','percent of potential',100*(y1-potential)/potential,'At that date subtract potential from actual, then scale by potential.'),
   selection('select','position','Position at the second date',[option('above','Above potential'),option('below','Below potential')],y1>potential?'above':'below','The sign of the current gap determines the position even when actual output is increasing.')],h.cycle,'cycle');
 }
 const principal=300+10*k,expected=2+c,actual=expected+(n%2?-1:1)*(1+c/2);
 return activity('comparison','A fixed nominal repayment of '+principal+' dollars is due after one year. Expected inflation was '+expected+'%, while actual inflation is '+actual+'%. Value the payment in purchasing power at origination.',[
  numberPart('expected','Expected real value of repayment','origination dollars',principal/(1+expected/100),'Deflate the fixed repayment by the expected gross inflation factor.'),
  numberPart('actual','Realized real value','origination dollars',principal/(1+actual/100),'Use actual inflation for the purchasing power ultimately delivered.'),
  direction('lender','Real repayment relative to what the lender expected',sign(expected-actual),'Unexpectedly high inflation transfers purchasing power from the lender to the borrower on a fixed nominal claim. Unexpectedly low inflation reverses that comparison.')],
 ['Start with the contracted nominal dollar amount.','Deflate twice, once using expected inflation and once using realized inflation.','Compare the lender’s realized purchasing power with the original expectation.'],'fixed-claim');
}
for(const [id,skill,title,count] of [
 ['inventories','expenditure-gdp','Reconcile production, retail sales and unsold stocks',8],['value-added','gdp-boundary','Attribute output to a single stage of production',8],
 ['labor-flows','unemployment-rate','Track an exit from active job search',10],['basket','price-index','Reprice a fixed household basket',8],
 ['real-output','real-gdp','Recover output in common prices',8],['output-gap','output-gap','Compare growth and the output gap',8],['inflation-transfer','inflation-transfer','Measure purchasing power on a fixed loan',8]
])register({id:'u2-'+id,skill,title,count,make:n=>calculation(id,n)});
const omissions=[
 ['care','An adult replaces paid care with equally effective unpaid care at home.','Household production outside the market becomes less visible.'],
 ['pollution','A factory expands sales while residents bear an unpriced increase in pollution.','A cost to health or environmental quality is absent from the sales figure.'],
 ['leisure','Workers voluntarily reduce paid hours and value the additional leisure.','GDP does not assign a market value to the extra leisure.'],
 ['distribution','Output per resident grows while all gains accrue to the richest households.','An average does not describe the distribution of gains.'],
 ['cleanup','A storm destroys homes, and reconstruction generates new measured output.','Rebuilding is current production even though destruction reduced the stock of wealth.'],
 ['safety','A free public safety innovation improves lives with little additional measured spending.','Market production alone need not capture the full benefit of the improvement.'],
];
register({id:'u2-gdp-welfare',skill:'gdp-welfare',title:'Identify what GDP misses in a welfare comparison',count:6,make:n=>{
 const [ctx,event,claim]=omissions[n%6];
 return choices(event+' Which observation best explains why the change in GDP alone cannot settle the welfare comparison?',claim,[
 ['Nominal and real GDP always move in opposite directions.','price-output','A change in the price level may affect nominal GDP, but it does not explain the specific missing welfare information here.'],
 ['GDP counts all changes in asset values as current production.','stock-flow','Revaluation of existing assets is generally outside current production.'],
 ['GDP per person measures the well-being of every individual in the economy.','average-as-individual','An average market-production measure cannot describe every household’s outcome.']
 ],[claim],['Identify the specific benefit or cost in this case.','Ask whether it enters measured current market production.','Keep the GDP accounting rule separate from the welfare comparison.'],ctx);
}});
const statuses=[
 ['search','After leaving a job voluntarily, an experienced dockworker actively searches for an existing vacancy.','Frictional'],
 ['match','A builder searches for a job in a new city where firms are hiring builders.','Frictional'],
 ['software','A new production system eliminates a job. Local vacancies require a qualification the worker lacks.','Structural'],
 ['relocation','Local plants permanently close, while vacancies for comparable workers are in regions the worker cannot reach.','Structural'],
 ['orders','A qualified driver is laid off in an economy-wide downturn and expects to be recalled as orders recover.','Cyclical'],
 ['recession','A restaurant lays off a trained cook when aggregate demand falls below its sustainable level.','Cyclical']
];
register({id:'u2-unemployment-types',skill:'natural-unemployment',title:'Identify the source of unemployment',count:6,make:n=>{
 const [ctx,event,right]=statuses[n%6];const why={Frictional:'The search or matching process takes time even when suitable jobs exist.',Structural:'Vacancies and workers differ in skills or feasible location.',Cyclical:'Weak aggregate demand leaves employable resources idle.',Seasonal:'A recurring calendar pattern would need to explain the job loss.'};
 return choices(event+' Which type of unemployment best fits?',right,Object.keys(why).filter(x=>x!==right).map(x=>[x,'unemployment-type',why[x]]),[why[right]],['Look for a suitable vacancy the worker could take.','If vacancies exist, distinguish temporary search from a persistent mismatch.','If employment fell with economy-wide demand, consider the business cycle.'],ctx);
}});
register({id:'u2-payroll-vintage',skill:'output-gap',title:'Read a revision to the April 2020 payroll estimate',count:1,make:()=>{
 const [a,b]=employment.observations;const result=activity('scenario-cluster','BLS estimated the April 2020 change in nonfarm payroll employment at '+a.value+' thousand jobs in its May 8 release and '+b.value+' thousand in its June 5 release. A researcher is reconstructing what policymakers knew on May 15, 2020.',[
 numberPart('vintage','Estimate available on May 15','thousand jobs',a.value,'The June publication was still in the future on May 15.'),
 numberPart('revision','Signed revision (new estimate minus first estimate)','thousand jobs',b.value-a.value,'Both releases describe April. The later estimate makes the contraction larger.'),
 selection('select','meaning','What does the revision measure?',[option('estimate','A change in the estimate for the same month'),option('flow','Additional jobs lost between the two release dates')],'estimate','The observation period stays fixed while the source vintage changes.')],
 ['Write the observation month and each release date separately.','Exclude sources published after the decision date when reconstructing real-time information.','Subtract the first signed estimate from the later signed estimate.'],'bls-payroll');
 return {...result,sources:employment.observations.map(o=>({title:'BLS Employment Situation release',url:o.source,vintage:o.vintage}))};
}});
const coverage=[
 ['imported-coffee','The price of imported coffee bought by local households rises. The coffee is in the consumer basket.','up','same'],
 ['foreign-phone','The price of an imported handset in the fixed household basket falls.','down','same'],
 ['export-motor','Prices rise for domestically produced industrial motors sold exclusively abroad.','same','up'],
 ['export-freight','The price of a domestically produced logistics service purchased exclusively by foreign firms falls.','same','down'],
 ['local-bread','Prices rise for domestically produced bread purchased by local households and included in the consumer basket.','up','up'],
 ['local-cuts','The price of a domestically produced haircut purchased by local households and included in the consumer basket falls.','down','down'],
];
register({id:'u2-coverage',skill:'price-coverage',title:'Compare consumer and domestic output prices',count:6,make:n=>{
 const [ctx,event,cpi,deflator]=coverage[n%6];
 return activity('direction-grid',event+' Assume every other price and all quantities are unchanged. Predict the direct effect on each index.',[
 direction('consumer','Fixed household consumer price index',cpi,'The consumer index prices the household basket regardless of where the goods in it were produced.'),
 direction('domestic','GDP deflator',deflator,'The deflator covers current domestic final production, including exports and excluding imports.')],
 ['Identify the buyer and the place of production independently.','Ask whether the item enters the consumer basket.','Ask whether the item is part of domestic final output. A foreign buyer does not remove an export from GDP.'],ctx);
}});
