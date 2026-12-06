import {macroSkillById,legacyFamilySkill} from '../../../src/lib/practice/macro-skills.ts';
import {hintsForPresentation} from '../../../src/lib/practice/hint-ladder.ts';
import rationales from './legacy-rationales.json' with {type:'json'};
const extra={
 trade:['Compare the opportunities each country gives up to make one unit.','Compute the cost of wheat in cloth for each country.','Assign wheat to the lower-cost producer, then compare the reciprocal costs for cloth.'],
 cycle:['Read actual and potential output as levels at the same date.','Subtract potential output from actual output.','Use the sign of that difference to classify the gap.'],
 'demand-policy':['Which component of planned expenditure does the policy change?','Hold the price level fixed and trace the purchase into total spending.','Ask which schedule records expenditure at different price levels.'],
 'money-functions':['Focus on the action performed with money in the example.','Compare quoting prices, settling purchases and carrying value into the future.','Identify the function that allows unlike goods to be valued on the same scale.'],
 'longrun-money':['Write the quantity identity in levels.','Hold velocity and long-run real output fixed.','Trace the proportional change in the left side into the price level on the right.'],
 appreciation:['Write the foreign currency one unit of domestic currency buys.','Compare that buying power before and after the change.','Check the reciprocal quotation as a consistency test.'],
 'capital-flows':['Compare the returns available to investors under the stated risk assumptions.','Identify the currency needed to purchase the more attractive assets.','Trace the resulting portfolio order into the foreign-exchange market.'],
 'macro-ppf-idle':['Locate unemployed resources relative to the frontier.','Separate the bundle actually produced from the set that could be produced.','Check whether the economy acquired any additional productive inputs.'],
 'macro-trade-price':['Write each country’s forgone output beside the market exchange price.','Compare making one unit domestically with obtaining it through trade.','At an endpoint, check the gain of each partner separately.'],
 'macro-used-goods':['Identify which good or service was produced in the current year.','Keep the transfer of ownership separate from the service arranging it.','Compare the timing of manufacturing and brokerage.'],
 'macro-transfers':['Identify what the government receives in return for the payment.','Separate a purchase of current production from a redistribution of income.','A household may spend its transfer later. Evaluate the transfer itself first.'],
 'macro-inventory':['Locate the period of production.','Identify who holds the unsold output at the end of that period.','Use the investment component for changes in business inventories.'],
 'macro-import-cpi':['Identify where the product was made and who bought it.','Compare the consumer basket with the set of domestic final products.','Evaluate whether the import enters either index directly.'],
 'macro-discouraged':['Did anyone start working when the person stopped searching?','Remove the departing searcher from unemployment and the labor force.','Compare the resulting unemployment fraction with the initial one.'],
 'macro-natural-rate':['Imagine output at its sustainable level.','Ask which job searches and skill mismatches could still occur.','Distinguish those causes from unemployment due to weak aggregate demand.'],
 'macro-unexpected-inflation':['Start from the nominal amount the contract promises.','Compare the repayment’s purchasing power at expected and actual prices.','Trace who delivers and who receives that real purchasing power.'],
 'macro-stabilizers':['Check whether a new legislative vote was required.','Follow the existing rule as incomes and eligibility change.','Compare the household spending response with and without the automatic payment.'],
 'macro-longrun-adjustment':['Start with the output gap and conditions in the labor market.','Follow nominal wages into firms’ unit costs.','At a fixed price level, ask how the lower costs change the output firms offer.'],
 'macro-wealth-money':['Identify what happens if the owner tries to use the asset directly at a store.','Distinguish having value from being accepted as payment.','An asset may need to be sold before it can settle a transaction.'],
 'macro-bond-direction':['Hold the promised cash flows and payment dates fixed.','Compare those flows to the newly available market yield.','The existing bond’s price adjusts until a new buyer earns a competitive return.'],
 'macro-bank-capital':['Classify reserves as an asset of the bank.','Write assets equal liabilities plus equity.','Compare the settlement function with the balance-sheet residual that absorbs losses.'],
 'macro-money-demand':['At the old nominal rate, do people want to hold more balances?','Keep the nominal money supply at the value specified.','Ask how the return on alternative assets must change to clear the market.'],
 'macro-longrun-phillips':['Ask whether repeated surprises can remain surprises indefinitely.','Compare short-run inflation expectations with their adjusted long-run value.','Identify the long-run unemployment rate consistent with adjusted expectations.'],
 'macro-capital-deepening':['Keep labor and technology fixed while adding equipment.','Separate the level of output from the additional output of the next machine.','A diminishing but positive marginal product has two distinct implications.'],
 'macro-real-exchange':['Keep the stated nominal quotation fixed.','Express domestic and foreign baskets in a common currency.','Compare the basket prices after the change in the domestic price level.'],
 'macro-ca-saving':['Write the current account as national saving minus investment under the stated conventions.','Compare the two levels without assuming either is negative.','Identify whether residents need financing from abroad.'],
 'macro-capital-risk':['Start with promised rather than realized returns.','Allow for the probability of repayment and the value of foreign currency at maturity.','Compare expected returns after risk, holding other relevant conditions explicit.'],
};
const formulas={
 opportunity:'Food forgone / extra machines',gdp:'C + I + G + X − M',deflator:'Nominal output × base index / current deflator',
 unemployment:'100 × unemployed / (employed + unemployed)',participation:'100 × (employed + unemployed) / eligible population',
 inflation:'100 × (new index − initial index) / initial index','real-interest':'Nominal interest rate − expected inflation rate',
 multiplier:'Autonomous additional purchases / (1 − MPC)','tax-multiplier':'−MPC × tax change / (1 − MPC)',
 'balanced-budget':'(Purchase change − MPC × equal tax change) / (1 − MPC)','bond-price':'100 × (maturity payment − price paid) / price paid',
 'bank-reserves':'Reserves held − required ratio × deposits','deposit-multiplier':'New reserves / required ratio',
 'quantity-theory':'Money growth + velocity growth − real output growth',debt:'Opening debt + total deficit',
 growth:'100 × (ending output − starting output) / starting output, with hours fixed',exchange:'Foreign price × domestic currency per foreign unit',
 'current-account':'Net exports + net primary income + net current transfers',
};
const revisedStems={
 'capital-flows':'The domestic real interest rate rises one percentage point relative to foreign rates. Risk, expected inflation and expected exchange rates stay fixed. The currency floats. Which way do financial capital and the exchange rate initially move?',
 'macro-ca-saving':'Domestic investment exceeds national saving. Assume zero capital transfers and no statistical discrepancy. What does this imply about the current account?',
};
export function addLegacyTeaching(q){
 const id=legacyFamilySkill[q.family],skill=macroSkillById.get(id);
 if(!skill)throw new Error('Missing CED mapping for '+q.family);
 const hints=extra[q.family]??hintsForPresentation(q);
 if(hints.length!==3)throw new Error('Missing three hints for '+q.family);
 const distractorRationales=q.format==='choice'?q.options.filter((_,i)=>i!==q.answerIndex).map(option=>{
  const explanation=rationales[q.family]?.[option];if(!explanation)throw new Error('Missing option rationale: '+q.family+' / '+option);
  return {option,misconception:skill.misconception,explanation};
 }):[];
 const workedSolution=q.format==='numeric'?[formulas[q.family]+'.',q.explanation,'Using the stated values gives '+q.answerDisplay+' in the requested units.']:[q.explanation];
 const teaching={primarySkill:id,secondarySkills:[],cedTopic:skill.ced,misconceptions:[skill.misconception],hintLadder:hints,distractorRationales,
 expectedSeconds:q.format==='choice'?50:75,difficultyPrior:q.difficulty,workedSolution,author:'Economics Practice',reviewedOn:'2026-12-05',sources:[]};
 return {...q,prompt:revisedStems[q.family]??q.prompt,topic:skill.ced,unit:Number(skill.ced.split('.')[0]),primarySkill:id,cedTopic:skill.ced,contextId:'legacy-'+q.family,teaching};
}
