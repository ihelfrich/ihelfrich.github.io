const errors={
 price:['price-as-demand','A changed equilibrium price is an outcome; by itself it does not identify a shift of aggregate demand.'],
 capacity:['actual-as-capacity','Output actually produced and output sustainable at normal utilization can diverge.'],
 ad:['spending-as-cause','AD changes when planned purchases change at a given price level.'],
 sras:['cost-as-cause','SRAS changes when firms offer a different quantity at a given price level.'],
 lras:['capacity-as-cause','LRAS requires a change in sustainable production, not just a temporary spending or input-cost change.'],
 supply:['opposite-sign-test','The supply-driven classification requires price and quantity surprises of reliably opposite signs.'],
 demand:['same-sign-test','The demand-driven classification requires price and quantity surprises of reliably matching signs.'],
 ambiguous:['significance-test','Ambiguous applies when the method cannot reliably assign the two relevant signs.'],
 policy:['policy-identification','A pair of surprises does not identify the particular policy, shock or institution responsible.'],
 exclusive:['simultaneous-shocks','A classification by signs cannot rule out a second, simultaneous shock.'],
 reinforce:['policy-alignment','Reinforcement requires the two actions to push planned spending in the same direction.'],
 offset:['policy-offset','Offsetting effects require the two actions to move planned spending in opposite directions.'],
 neutral:['neutral-policy','With interest-sensitive borrowing, a rate change changes planned investment.'],
 human:['human-capital','Human capital is productive knowledge or skill embodied in workers.'],
 physical:['physical-capital','Physical capital consists of productive equipment, structures or infrastructure.'],
 technology:['technology-input','Technology changes how efficiently given inputs can be combined.'],
 admin:['administered-rate','A securities transaction can change reserve quantities without changing an administered return.'],
 reserve:['reserves-vs-rate','Changing the rate paid on reserves does not by itself change the number of reserves supplied.'],
 arb:['outside-option','The direct change in the payoff on reserve balances occurs when the administered interest rate changes.'],
 scarce:['scarce-vs-ample','This argument relies on reserve scarcity; ample-reserves implementation uses administered returns.'],
 above:['gap-sign','Above potential requires actual output at this date to exceed potential output.'],
 below:['gap-sign','Below potential requires actual output at this date to be less than potential output.'],
 flow:['vintage-as-flow','The two publications describe the same reference month. The interval between publication dates is not a new observation of employment change.'],
 fixed:['target-as-retail-quote','A central parity does not guarantee the transaction price or remove retail fees.'],
 first:['producer-ranking','Absolute output and the within-producer opportunity cost are different comparisons.'],
 second:['producer-ranking','A producer can be faster at both operations while sacrificing more alternative output on this particular one.'],
};
export function fieldFeedback(field,criterion,skill){
 if(!['select','multi'].includes(field.kind))return [];
 const correct=new Set(Array.isArray(criterion.answer)?criterion.answer:[criterion.answer]);
 return field.options.filter(o=>!correct.has(o.id)).map(o=>{
  let reason=errors[o.id];
  if(['up','down','same','unknown'].includes(o.id)){
   const why=o.id==='same'?'An unchanged outcome requires no net change in this variable.':o.id==='unknown'?'Unknown magnitudes do not prevent a directional conclusion when the model identifies a single signed impulse.':criterion.answer==='unknown'?'Inferring a definite direction assumes one of the opposing effects dominates. The information supplied does not establish that ranking.':'This direction conflicts with the response of '+field.label.toLowerCase()+' to the stated event.';
   reason=[skill.misconception,why];
  }
  if(!reason)throw Error('Missing distractor reasoning for '+field.id+' / '+o.id);
  return {field:field.id,option:o.label,misconception:reason[0],explanation:reason[1]+' '+criterion.explanation};
 });
}
