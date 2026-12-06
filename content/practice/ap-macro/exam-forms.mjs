// Fixed forms are assembled server-side. The client receives only prompts until completion.
import {buildBank} from '../../../src/lib/econ-practice/index.mjs';
import {freeResponse} from './free-response/index.mjs';
import {fmt} from './authoring.mjs';
const perUnit=[5,9,13,12,14,7];
const hash=(text)=>{let h=2166136261;for(const c of text)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const ordered=(rows,seed)=>[...rows].sort((a,b)=>hash(seed+'|'+a.id)-hash(seed+'|'+b.id)||a.id.localeCompare(b.id));
function quantitative(q){
 const f=q.family.replace(/^u\d-/,'');const k=Object.fromEntries(Object.entries(q.key).map(([id,v])=>[id,v.answer]));
 const v=[...q.prompt.replace(/(\d),(?=\d{3})/g,'$1').matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>Number(m[0]));
 switch(f){
 case 'specialize':return ['one',[1/k.one,k.two,1/k.two],['Takes the reciprocal of the requested cost.','Uses the second producer’s technology.','Uses the other producer and reverses the units.']];
 case 'frontier-trades':return ['second',[k.first,1/k.second,(k.first+k.second)/2],['Uses the earlier segment.','Expresses X per Y rather than Y per X.','Averages slopes across both segments.']];
 case 'price-adjustment':return ['excess',[-k.excess,Math.abs(k.excess)/2,v[0]-v[1]*v[4]],['Reverses demand minus supply.','Halves the imbalance without a market-clearing reason.','Reports quantity demanded rather than excess demand.']];
 case 'basket':return ['index',[k.new,k.new-k.base,100*k.base/k.new],['Reports the new cost in dollars.','Reports a dollar difference, not an index.','Inverts the ratio of costs.']];
 case 'labor-flows':return ['rate',[100*(v[1]-v[3])/(v[0]+v[1]+v[2]),100*v[1]/(v[0]+v[1]),100*(v[1]-v[3])/(v[0]+v[1])],['Uses the eligible population as denominator.','Uses both initial counts despite withdrawal.','Updates the unemployed count but leaves the old labor force in the denominator.']];
 case 'inventories':return ['investment',[k.gdp,k.consumption,v[0]-v[1]],['Counts all production as unsold.','Uses the sold units instead of the unsold units.','Counts physical units without applying the price.']];
 case 'purchase-rounds':case 'tax-rounds':case 'balanced-package':return ['total',[k.initial,k.next,k.initial+k.next],['Stops after the initial spending change.','Counts only the first induced round.','Stops after two rounds instead of summing all rounds.']];
 case 'close-purchases':case 'close-taxes':return ['instrument',[k.gap,-k.instrument,k.gap*k.gap/k.instrument],['Confuses the required output change with the size of the instrument.','Reverses the required policy direction.','Multiplies the gap by the multiplier rather than dividing by it.']];
 case 'stabilizer-budget':return ['disposable',[v[0],v[0]-k.revenue,v[0]+k.benefits],['Ignores taxes and benefits.','Accounts for tax receipts but omits benefits.','Accounts for benefits but omits taxes.']];
 case 'inventory-adjust':return ['planned',[v[0],v[0]+v[1],k.equilibrium],['Substitutes actual production for planned expenditure.','Adds unplanned inventory accumulation instead of subtracting it.','Reports eventual equilibrium rather than spending at the initial output.']];
 case 'equilibrium-read':return ['actual',[k.level,v[3],k.gap],['Reports the vertical price coordinate instead of real output.','Reads potential output from LRAS.','Confuses a gap with the output level.']];
 case 'primary-deficit':return ['closing',[v[0]+v[1],v[0]+v[1]+2*v[2],k.deficit],['Omits interest from the primary balance.','Adds interest twice.','Reports a one-year flow instead of a stock.']];
 case 'debt-ratio':return ['closing',[k.opening,100*v[0]/v[3],100*(v[0]+v[2])/v[1]],['Uses both opening values.','Updates GDP but omits the deficit from the numerator.','Updates debt but divides by opening-year GDP.']];
 case 'funds-displacement':case 'saving-schedule':return ['private',[-k.private,k.saving,v[5]],['Reverses the direction of the private investment response.','Reports the change in saving.','Equates the initial schedule shift with the private investment response.']];
 case 'hourly-product':return ['growth',[100*(v[2]/v[0]-1),100*(v[3]/v[1]-1),k.final],['Calculates growth of total output.','Calculates growth of labor hours.','Reports the final level of productivity, not its percent change.']];
 case 'capital-per-worker':return ['final',[k.initial,v[2]/v[1],v[3]/v[2]],['Uses the initial capital-labor ratio.','Uses final capital with the initial workforce.','Reports workers per machine.']];
 case 'investment-replacement':return ['net',[v[1],k.wear,k.closing],['Reports gross purchases.','Reports depreciation rather than net investment.','Reports the resulting capital stock.']];
 case 'quantity-prices':return ['after',[v[2]*v[3],v[2]/v[5],k.before],['Gives nominal spending rather than a price level.','Leaves velocity out of MV = PY.','Reports the earlier price level.']];
 case 'quantity-velocity':return ['after',[k.before,v[1]/v[2],v[3]/v[1]],['Uses the initial year.','Divides new nominal spending by old money balances.','Inverts money turnover.']];
 case 'invoice':return ['after',[k.before,v[0]/v[2],v[2]],['Uses the earlier exchange rate.','Divides by dollars per euro when the invoice is in euros.','Reports only the exchange rate.']];
 case 'saving-gap':return ['current',[k.saving,-k.current,v[0]-v[1]-v[3]],['Omits domestic investment.','Reverses the financing sign.','Omits government purchases in computing national saving.']];
 case 'external-balance':return ['current',[k.trade,k.trade+v[2],k.financial],['Counts trade alone.','Omits net transfers.','Reverses the current-account sign.']];
 case 'portfolio':return ['foreign',[k.domestic,v[0]*(1+v[2]/100),v[0]*(1+v[2]/100)*v[3]/v[4]],['Reports the domestic deposit payoff.','Ignores the exchange-rate change.','Reverses the terminal and initial exchange rates.']];
 default:return null;
 }
}
function asCard(q){
 let correct,wrongs,explanations,prompt=q.prompt;
 if(q.format==='choice'){
  correct=q.options[q.answerIndex];wrongs=q.options.filter(o=>o!==correct);
  explanations=wrongs.map(o=>q.teaching.distractorRationales.find(r=>r.option===o)?.explanation);
 }else if(q.format==='structured'){
  const data=quantitative(q);if(!data)return null;
  const [id,wrong,why]=data,field=q.activity.fields.find(f=>f.id===id);
  if(!field||wrong.some(v=>!Number.isFinite(v)))return null;
  const show=n=>fmt(n)+' '+field.unit;
  correct=show(q.key[id].answer);wrongs=wrong.map(show);explanations=why;
  prompt=q.prompt.replace(/ Enter signed changes in billions\. A reduction has a negative sign\./,'').replace(/ Use signed changes\./,'')+' Select the '+field.label.charAt(0).toLowerCase()+field.label.slice(1)+'.';
 }else return null;
 if(new Set([correct,...wrongs]).size!==4||explanations.some(e=>!e))return null;
 const options=ordered([correct,...wrongs].map(id=>({id})),q.id+'-exam').map(o=>o.id);
 return {id:q.id,family:q.family,unit:q.unit,prompt,options,answerIndex:options.indexOf(correct),explanation:q.explanation,
 rationales:Object.fromEntries(wrongs.map((w,i)=>[w,explanations[i]])),sources:q.teaching.sources};
}
let cached;
export function examForms(){
 if(cached)return cached;
 const cards=buildBank().filter(q=>q.course==='ap-macro').map(asCard).filter(Boolean);
 const claimed=new Set(),long=freeResponse.filter(f=>f.kind==='long'),short=freeResponse.filter(f=>f.kind==='short');
 cached=Array.from({length:5},(_,index)=>{
  const id='form-'+(index+1),items=[];
  for(const [u,count] of perUnit.entries()){
   const groups=new Map();
   for(const card of ordered(cards.filter(c=>c.unit===u+1&&!claimed.has(c.id)),id)){
    if(!groups.has(card.family))groups.set(card.family,[]);groups.get(card.family).push(card);
   }
   let selected=0;
   while(selected<count){
    let available=false;
    for(const group of groups.values()){const card=group.pop();if(!card)continue;available=true;items.push(card);claimed.add(card.id);if(++selected===count)break;}
    if(!available)throw new Error('Insufficient distinct questions in unit '+(u+1)+' in '+id);
   }
  }
  return {id,title:'Practice exam '+(index+1),version:'2026.12.forms3',mc:ordered(items,id+'-sequence'),frq:[long[index],short[index],short[index+16]]};
 });
 return cached;
}
