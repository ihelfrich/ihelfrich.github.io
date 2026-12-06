import {activity,numberPart,option,register,selection} from '../authoring.mjs';
const url='https://www.frbsf.org/research-and-insights/publications/economic-letter/2022/06/how-much-do-supply-and-demand-drive-inflation/';
const source={title:'Adam Shapiro, How Much Do Supply and Demand Drive Inflation?',url,vintage:'FRBSF Economic Letter 2022-15, June 21, 2022. Observation through April 2022.'};
const period={baseline:1.5,april:6.3,supply:2.5,demand:1.4};
register({id:'u3-inflation-decomposition',skill:'shock-equilibrium',title:'Account for the April 2022 inflation gap',count:1,make:()=>{
 const {baseline,april,supply,demand}=period,gap=april-baseline;
 const prompt='In a June 2022 San Francisco Fed study, 12-month PCE inflation in April 2022 was '+april+'%, compared with a 2010–19 average of '+baseline+'%. Relative to their own pre-pandemic averages, the supply-driven contribution rose by '+supply+' percentage points and the demand-driven contribution by '+demand+'. Use this vintage to reconcile the change.';
 const result=activity('table-completion',prompt,[
  numberPart('gap','Difference from the pre-pandemic average','percentage points',gap,'Subtract the earlier inflation rate from the April rate. This is a difference between two rates.'),
  numberPart('uncertain','Remaining change assigned to ambiguous categories','percentage points',gap-supply-demand,'Subtract both identified contributions from the total increase.'),
  numberPart('share','Share of the increase assigned to supply-driven categories','percent',100*supply/gap,'Divide the change in the supply contribution by the increase in inflation, then multiply by 100. Round to two decimals.',.01)],
  ['Compare April with the same baseline throughout the calculation.','A contribution here measures part of the change in inflation, in percentage points.','To find a share, use the change in total inflation as the denominator.'],'frbsf-april-2022');
 return {...result,sources:[source]};
}});
const classifications=[
 ['hospital visits',1,1,'demand'],['motor repairs',-1,1,'supply'],['train fares',1,-1,'supply'],
 ['restaurant meals',-1,-1,'demand'],['furniture',0,1,'ambiguous'],['hotel stays',-1,0,'ambiguous'],
];
const diff=v=>v>0?'clearly above forecast':v<0?'clearly below forecast':'statistically indistinguishable from forecast';
register({id:'u3-inflation-signs',skill:'shock-equilibrium',title:'Read a price and quantity surprise',count:6,make:n=>{
 const [sector,p,q,key]=classifications[n%classifications.length];
 const options=[option('supply','Supply-driven'),option('demand','Demand-driven'),option('ambiguous','Ambiguous')];
 const why=key==='ambiguous'?'One surprise cannot be distinguished from zero. Its sign provides insufficient evidence for this classification.':key==='supply'?'The surprises have opposite signs, the pattern a supply shift generates along a fixed demand curve.':'The surprises have the same sign, the pattern a demand shift generates along a fixed supply curve.';
 const result=activity('error-spotting','In a hypothetical category-month for '+sector+', price is '+diff(p)+' and quantity is '+diff(q)+'. A classmate says price alone identifies the cause. Apply the price-and-quantity classification used in the June 2022 San Francisco Fed study.',[
  selection('select','driver','Which label fits the observations?',options,key,why),
  selection('select','inference','What can this method establish?',[
   option('pattern','The joint surprises fit a model-based classification.'),
   option('policy','The surprise identifies one particular government policy.'),
   option('exclusive','The label rules out simultaneous changes in supply and demand.')],'pattern','The method classifies unexpected comovement. More than one event can affect a category in the same month.')],
  ['Compare each observation with its own forecast.','Look for a meaningful departure in both variables.','Sketch one curve shifting. Compare the signs of the resulting price and quantity changes.'],'forecast-'+n%6);
 return {...result,sources:[source]};
}});
