import {family} from '../../../src/lib/econ-practice/bank.mjs';
import {microOutcome,displayNumber} from '../../../packages/practice-graphs/micro-models.ts';

const tasks={
 costs:{topic:'3.2',title:'Break-even at the print shop',letter:'B',ask:'Mark B where the shop just breaks even at its lowest sustainable average total cost.',
   reason:'On the rising portion of MC, marginal cost crosses average total cost at its minimum. The lower MC–AVC intersection gives the shutdown threshold.',
   hints:['Which costs must the price cover for economic profit to be zero?','Average total cost includes overhead per run. Find the point where adding output changes from lowering ATC to raising it.','Use the rising MC intersection with ATC. Read quantity horizontally and cost per run vertically.'],tag:'shutdown-versus-break-even'},
 welfare:{topic:'2.8',title:'Buyer price after a ticket tax',letter:'B',ask:'Mark B at the number of tickets sold and the gross price a buyer pays.',
   reason:'Demand intersects tax-inclusive supply at the quantity traded. At that same quantity the original supply curve gives the seller’s net price.',
   hints:['Which two prices can differ when the city taxes a ticket?','The buyer pays enough to cover the seller’s willingness to accept plus the tax.','Set demand equal to supply plus the tax, then use demand to read the buyer’s price.'],tag:'net-versus-gross-price'},
 externality:{topic:'6.2',title:'The efficient number of dye batches',letter:'S',ask:'Mark S at the efficient output and the marginal benefit of the last batch at that output.',
   reason:'A batch creates gains up to the point where marginal benefit equals the full marginal social cost. The private cost curve omits the damage to residents.',
   hints:['Who bears a cost without receiving payment?','Add the downstream damage to the private cost of the marginal batch.','Use the intersection of marginal benefit and social marginal cost. Read both coordinates there.'],tag:'private-versus-social-cost'},
 monopoly:{topic:'4.2',title:'The publisher’s price and quantity',letter:'M',ask:'Mark M at the publisher’s profit-maximizing quantity and the price readers pay.',
   reason:'Marginal revenue equals marginal cost at the best interior quantity. Readers pay the price on demand at that quantity. Marginal revenue includes the loss on existing sales from cutting their price.',
   hints:['The next copy changes revenue on which sales?','Find the output where the next copy adds as much revenue as cost.','Keep that output fixed and move vertically to demand to read the selling price.'],tag:'marginal-revenue-versus-price'},
};
for(const [model,t] of Object.entries(tasks)){
 const id='plot-'+model;
 family(id,t.topic,t.title,3,n=>{
  const setting=n%7,r=microOutcome(model,setting),answer={...r.point,label:t.letter};
  const step=t.letter+' belongs at ('+displayNumber(r.point.x)+', '+displayNumber(r.point.y)+').';
  const explanation=t.reason+' '+step;
  return {format:'structured',prompt:r.description+' '+t.ask,contextId:model,
    activity:{kind:'point-placement',fields:[{kind:'plot-point',id:'position',label:t.ask,model,setting}]},
    key:{position:{answer,tolerance:.06,points:3,explanation}},explanation,primarySkill:id,cedTopic:t.topic,
    teaching:{primarySkill:id,secondarySkills:[],cedTopic:t.topic,misconceptions:[t.tag],expectedSeconds:100,difficultyPrior:3,
      hintLadder:t.hints,workedSolution:[t.reason,step],distractorRationales:[],author:'Economics Practice',reviewedOn:'2026-12-06',sources:[]},
    review:'reviewed-for-release'};
 },'ap-micro',7);
}
