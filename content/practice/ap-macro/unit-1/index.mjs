import {register,activity,choices,numberPart,option,selection,direction,graphPart,sign} from '../authoring.mjs';

const crews=[
 ['relief-depot','Spider-Man','the Flash','radios repaired','crates delivered'],
 ['ferry','the island crew','the mainland crew','boats inspected','ropes spliced'],
 ['museum','the print team','the archive team','prints mounted','boxes catalogued'],
 ['market','the growers’ cooperative','the distributors’ team','orders packed','baskets assembled'],
 ['storm','the day crew','the night crew','generators serviced','water filters installed'],
 ['clinic','the field team','the depot team','kits assembled','cases shipped'],
];
const tradeHints=['Choose one output as the unit you want to gain.','Within each team, divide the alternative output forgone by units gained. Use the same units for both teams.','A strictly beneficial exchange price must lie between the two opportunity costs.'];
for(const [id,skill,title,count] of [
 ['specialize','comparative-advantage','Assign work to the lower-opportunity-cost producer',12],['terms','trade-terms','Evaluate an exchange price for both teams',12],
])register({id:'u1-'+id,skill,title,count,make:n=>{
 const [ctx,one,two,x,y]=crews[n%6],k=n%21,rev=Math.floor(n/6)%2,slow=3+k%7,fast=slow+2+k%5;
 const low=2+k%3,high=low+2+2*(k%2),a=rev?high:low,b=rev?low:high,trade=(a+b)/2;
 const prompt='Hypothetical '+ctx.replaceAll('-',' ')+' case. In one hour, '+one+' can produce either '+slow+' units of X ('+x+') or '+(slow*a)+' units of Y ('+y+'). In one hour, '+two+' can produce either '+fast+' units of X or '+(fast*b)+' units of Y. Assume constant opportunity costs.';
 const tasks=id==='specialize'?[
  numberPart('one','First team’s opportunity cost of one X','units of Y',a,'Divide the first team’s maximum Y by its maximum X.'),
  numberPart('two','Second team’s opportunity cost of one X','units of Y',b,'Repeat the calculation within the second team.'),
  selection('select','assignment','Who has comparative advantage in X?',[option('first',one),option('second',two)],a<b?'first':'second','The lower Y forgone per extra X identifies the producer with comparative advantage in X.')
 ]:[
  numberPart('producer','Seller’s gain per X relative to making Y directly','units of Y',trade-low,'The seller receives '+trade+' Y and forgoes '+low+' Y to produce an X.'),
  numberPart('buyer','Buyer’s saving per X relative to producing it internally','units of Y',high-trade,'The buyer pays '+trade+' Y for an X that would have cost '+high+' Y to make internally.')
 ];
 return activity(id==='terms'?'comparison':'scenario-cluster',prompt+(id==='terms'?' The lower-cost X producer sells one X at '+trade+' units of Y. Calculate both sides’ gains.':''),tasks,tradeHints,ctx);
}});
const constraints=[
 ['studio','A studio has free donated paint but one printing press for two simultaneous commissions.','Press time'],
 ['clinic','Medicines are donated, but two patients need the clinic’s only operating room at the same time.','Operating-room time'],
 ['ferry','Two routes need the same ferry during a tide window. Fuel is fully prepaid.','Ferry availability during the tide window'],
 ['archive','Two fragile collections need the same climate-controlled room, which can hold only one.','Protected storage space'],
 ['relief','Two neighborhoods need immediate deliveries, and the depot has one available driver.','Driver time'],
 ['market','Several growers can use a refrigerated stall, but only one more stall fits before the market opens.','Refrigerated stall capacity'],
];
register({id:'u1-scarce-resource',skill:'scarcity',title:'Identify the resource that forces a choice',count:6,make:n=>{
 const [ctx,event,resource]=constraints[n%6];
 return choices(event+' Which constraint creates the immediate trade-off?',resource,[
 ['The absence of a posted price','free-as-unlimited','Charging no price does not create additional usable capacity.'],
 ['The cost of all alternatives added together','sum-alternatives','A resource bottleneck limits simultaneous uses. The cost of a choice depends on the best forgone use.'],
 ['The number of people who know about the project','awareness','The case specifies competing demands on capacity even with the current participants.']
 ],['There are two desirable uses for the same '+resource.toLowerCase()+'. Choosing one displaces the other.'],['Identify the two uses competing at the same time.','Ask what extra unit of a resource would let both proceed.','Separate a zero monetary price from physical availability.'],ctx);
}});
const ppc=[
 ['capacity','Both industries gain access to more productive machinery and can make more of either good with the same labor.','out'],
 ['storm','Permanent storm damage destroys productive equipment used by both industries.','in'],
 ['recovery','Previously idle workers return to unchanged productive jobs during a recovery.','same'],
 ['efficiency','Managers begin using existing machines that were idle because shifts were poorly coordinated.','same'],
 ['expansion','A permanent rise in effective labor supply expands production opportunities in both industries.','out'],
 ['loss','The productive workforce permanently shrinks in both industries.','in'],
];
register({id:'u1-frontier-event',skill:'ppc-utilization',title:'Distinguish utilization from a change in capacity',count:6,make:n=>{
 const [ctx,event,key]=ppc[n%6],step=key==='out'?1:key==='in'?-1:0;
 return activity('graph-shift',event+' Use a parallel shift in the graph to represent equal changes in both intercepts when the event changes capacity. Leave the frontier alone if the event changes only utilization.',[
 graphPart('ppc',{ppc:step},step?'The best attainable combinations change, so the frontier shifts '+(step>0?'outward.':'inward.'):'Returning idle resources to use changes realized production within the existing feasible set.'),
 direction('maximum','Maximum feasible Y at a fixed interior quantity of X',sign(step),'Hold X fixed and compare the height of the two attainable frontiers.')],['Distinguish what the economy produces from what it can feasibly produce.','Ask whether the event changes either maximum when all available inputs are used.','A move from inside the frontier toward it uses existing capacity.'],ctx);
}});
register({id:'u1-frontier-trades',skill:'opportunity-cost',title:'Read a segment of a nonlinear production frontier',count:10,make:n=>{
 const x0=4+n%7,y0=90+n%13,dx=2+n%3,c1=2+n%4,c2=c1+2,one=y0-c1*dx,two=one-c2*dx;
 return activity('table-completion','Three adjacent efficient bundles (X, Y) along a hypothetical frontier are ('+x0+', '+y0+'), ('+(x0+dx)+', '+one+') and ('+(x0+2*dx)+', '+two+'). Between each adjacent pair, the frontier is straight.',[
  numberPart('first','Y forgone per extra X on the first segment','units of Y',c1,'Divide the first decrease in Y by the first increase in X.'),
  numberPart('second','Y forgone per extra X on the second segment','units of Y',c2,'Repeat with the two endpoints of the second segment.'),
  direction('marginal','Opportunity cost as production moves to the second segment','up','Resource reallocation sacrifices more Y per added X on the second segment.')],
 ['Read adjacent bundles rather than the two most distant endpoints.','Take the absolute decrease in Y divided by the increase in X for each segment.','Compare the two marginal costs in the same units.'],'piecewise-ppc');
}});
const demand=[
 ['substitute','A parallel rail service raises its fare, making ferry trips relatively attractive.','demand',1],
 ['work-home','Workers travel less often after employers expand remote work.','demand',-1],
 ['visitors','A new museum attracts many passengers who use the ferry to reach it.','demand',1],
 ['bus','A competing bus line cuts fares substantially.','demand',-1],
 ['concert','A waterfront festival increases the number of people who want ferry trips at each fare.','demand',1],
 ['closure','A popular island venue closes for repairs and fewer visitors want ferry trips.','demand',-1],
];
const supply=[
 ['fuel','The cost of marine fuel rises for ferry operators.','supply',-1],
 ['docking','A new docking system cuts operating cost per trip.','supply',1],
 ['insurance','A new fee increases the cost of insuring each departure.','supply',-1],
 ['repair','Cheaper replacement parts reduce the operating cost per trip.','supply',1],
 ['surcharge','A port surcharge raises the cost of operating a crossing.','supply',-1],
 ['schedule','A technology reduces the crew time needed per crossing.','supply',1],
];
for(const [curve,list,skill] of [['demand',demand,'demand-shift'],['supply',supply,'supply-shift']]){
 register({id:'u1-'+curve+'-graph',skill,title:'Show a change in ferry '+curve,count:6,make:n=>{
  const [ctx,event,,d]=list[n%6],ds=curve==='demand';
  return activity('graph-shift',event+' Use the ferry-trip market. Hold the other schedule fixed.',[
   graphPart('market',{demand:ds?d:0,supply:ds?0:d},'At the original fare, the quantity '+(ds?'buyers want':'operators offer')+' changes. This shifts the '+curve+' schedule.'),
   direction('fare','Equilibrium fare',sign(ds?d:-d),'The new intersection with the unchanged schedule determines the fare.'),
   direction('trips','Equilibrium number of trips',sign(d),'Read the horizontal coordinate of the new intersection.')],
   ['Identify whose willingness to transact changes at the original price.','Distinguish an outside determinant from the subsequent change in the market fare.','At the shifted curve’s intersection with the unchanged curve, read both coordinates.'],ctx);
 }});
}
register({id:'u1-price-adjustment',skill:'market-equilibrium',title:'Diagnose a surplus or shortage at a posted price',count:12,make:n=>{
 const k=n%19,eq=10+n%6,price=eq+(n%2?2:-2),base=40+k,ds=2+n%3,ss=2+n%4;
 const a=base+ds*eq,b=base-ss*eq,qd=a-ds*price,qs=b+ss*price;
 return activity('scenario-cluster','Demand for a local service is Qd = '+a+' − '+ds+'P; supply is Qs = '+b+' + '+ss+'P. Quantities are appointments per day, prices are dollars, and the posted price is '+price+'. No price control prevents adjustment.',[
 numberPart('excess','Quantity demanded minus quantity supplied at the posted price','appointments per day',qd-qs,'Use the posted price in both schedules. Positive excess demand means some buyers cannot obtain appointments.'),
 direction('price','Direction of competitive price pressure',sign(qd-qs),'Excess demand puts upward pressure on price; excess supply puts downward pressure on price.'),
 numberPart('clearing','Price that clears the market','dollars',eq,'Set scheduled demand equal to scheduled supply. The clearing price is '+eq+' dollars.')],
 ['Evaluate each schedule before deciding whether there is a surplus or shortage.','Keep the sign of demand minus supply.','Find the price at which that difference is zero.'],'posted-price');
}});
