import {hintFor} from '../../../src/lib/econ-practice/hints.mjs';
import {choiceNotes} from './choice-notes.mjs';
import {familySteps,topicSteps} from './scaffolds.mjs';

const misconception={
 '1.1':'scarcity-versus-shortage','1.2':'allocation-versus-capacity','1.3':'frontier-versus-utilization','1.4':'absolute-versus-comparative-advantage','1.5':'sunk-versus-avoidable-cost','1.6':'average-versus-marginal-benefit',
 '2.1':'demand-shift-versus-movement','2.2':'supply-shift-versus-movement','2.3':'slope-versus-elasticity','2.4':'supply-adjustment-horizon','2.5':'elasticity-sign-and-denominator','2.6':'value-versus-surplus','2.7':'simultaneous-shift-ambiguity','2.8':'policy-wedge-and-incidence','2.9':'domestic-purchases-versus-imports',
 '3.1':'average-versus-marginal-product','3.2':'total-versus-unit-cost','3.3':'returns-to-scale-versus-variable-input','3.4':'accounting-versus-economic-profit','3.5':'profit-level-versus-marginal-condition','3.6':'shutdown-versus-exit','3.7':'firm-versus-market-demand',
 '4.1':'differentiation-and-entry','4.2':'marginal-revenue-versus-price','4.3':'resale-and-elasticity','4.4':'break-even-versus-efficiency','4.5':'best-response-versus-joint-profit',
 '5.1':'marginal-product-versus-revenue-product','5.2':'factor-demand-versus-supply','5.3':'average-versus-marginal-input-return','5.4':'wage-versus-marginal-factor-cost',
 '6.1':'efficiency-versus-distribution','6.2':'private-versus-social-margin','6.3':'rivalry-versus-excludability','6.4':'fixed-versus-marginal-policy-cost','6.5':'shares-versus-absolute-incomes',
};
export function addMicroTeaching(item){
 if(item.teaching)return item;
 const tag=misconception[item.topic],f=item.family,steps=familySteps[f]??topicSteps[item.topic];
 if(!tag||steps?.length!==2)throw new Error('Missing Micro scaffolding for '+f);
 const distractorRationales=[];
 if(item.format==='choice'){
  for(const [i,option] of item.options.entries()){
   if(i===item.answerIndex)continue;
   const explanation=choiceNotes[f]?.[option];
   if(!explanation)throw new Error('Unreviewed alternative in '+f+': '+option);
   distractorRationales.push({option,misconception:tag,explanation});
  }
 }
 const workedSolution=item.format==='multipart'?item.parts.map(p=>p.explanation+' '+p.prompt+' = '+p.answer+'.'):
   item.format==='numeric'?[steps[1],item.explanation,'The requested value is '+item.answerDisplay+'.']:[item.explanation];
 const prompt=f==='positive-consumption'
  ?'Each additional vaccination benefits other people as well as the person getting the shot. Assume no other distortions. The market and the social optimum both have positive, interior quantities. How does the market quantity compare with the efficient quantity?'
  :item.prompt;
 return {...item,prompt,primarySkill:f,cedTopic:item.topic,review:'reviewed-for-release',teaching:{
  primarySkill:f,secondarySkills:[],cedTopic:item.topic,misconceptions:[tag],expectedSeconds:item.format==='multipart'?140:item.format==='numeric'?65:50,
  difficultyPrior:item.difficulty,hintLadder:[hintFor(item).hint,...steps],workedSolution,distractorRationales,
  author:'Economics Practice',reviewedOn:'2026-12-06',sources:[]}};
}
