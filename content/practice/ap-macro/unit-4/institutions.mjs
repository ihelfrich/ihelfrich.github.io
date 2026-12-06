import {register,activity,choices,direction,numberPart,graphPart,option,selection,sign} from '../authoring.mjs';

const functions=[
 ['ferry','A ferry company posts every fare and compares route costs in dollars. Which function explains why the accounts use a common scale?','Unit of account'],
 ['wages','A commuter hands over currency at the ticket window and receives a ticket. Which function matters at the moment of payment?','Medium of exchange'],
 ['winter','A shop keeps part of its summer receipts in currency to pay a winter bill. Which function connects the two dates?','Store of value'],
 ['quotes','A buyer compares two pumps because both suppliers quote their prices in the same currency. Which function makes the quotes readily comparable?','Unit of account'],
 ['clinic','A clinic accepts a patient’s payment without asking whether the patient produces supplies the clinic needs. Which function eliminates the double coincidence of wants?','Medium of exchange'],
 ['reserve','An artist saves part of a cash award in an envelope to purchase supplies later. Which function is being used between receipt and purchase?','Store of value'],
];
register({id:'u4-money-uses',skill:'money-functions',title:'Identify the function of money in an actual decision',count:6,make:n=>{
 const [ctx,prompt,correct]=functions[n%6];
 const why={'Unit of account':'A common measuring unit lets people quote prices, keep accounts and compare alternatives.','Medium of exchange':'Acceptance in payment lets exchange occur without matching two people’s wants directly.','Store of value':'Holding purchasing power across dates allows someone to receive income now and spend later.','Measure of physical capacity':'Money prices value transactions in a common unit. Physical productive capacity also depends on quantities and technology.'};
 return choices(prompt,correct,Object.keys(why).filter(v=>v!==correct).map(v=>[v,'function-confusion',why[v]]),[why[correct]],['Identify the action highlighted in the question.','Distinguish the unit used to quote a price from the instrument handed over in payment.','Look for a time gap if the economic purpose is holding purchasing power.'],ctx);
}});
const events=[
 ['payroll','More transactions take place at every nominal rate as real activity expands.','md',1],
 ['settlement','A new settlement system lets firms finance the same purchases while holding fewer transaction balances.','md',-1],
 ['purchase','The central bank purchases securities and increases the nominal money stock.','ms',1],
 ['sale','The central bank sells securities and reduces the nominal money stock.','ms',-1],
 ['cash','Households decide to keep larger liquid balances at each nominal rate.','md',1],
 ['clearing','Faster check clearing reduces the desired stock of transaction balances at each rate.','md',-1],
];
register({id:'u4-money-shifts',skill:'money-market',title:'Separate money demand and supply in a limited-reserves model',count:6,make:n=>{
 const [ctx,event,curve,d]=events[n%6];
 return activity('graph-shift','In a hypothetical limited-reserves model, '+event[0].toLowerCase()+event.slice(1)+' Assume no other change. Shift the affected money-market schedule.',[
 graphPart('money',{md:curve==='md'?d:0,ms:curve==='ms'?d:0},curve==='md'?'Desired balances change at a given interest rate. The nominal money stock stays fixed.':'The nominal stock of balances changes. The demand schedule stays in place.'),
 direction('rate','Equilibrium nominal rate',sign(curve==='md'?d:-d),'At the new intersection, adjust the opportunity cost of holding money until people hold the supplied balances.')],
 ['Identify who changes their behavior at the original interest rate.','Distinguish the stock of balances supplied from desired holdings.','At the old rate, ask whether balances are now scarce or plentiful.'],ctx);
}});
const frameworks=[
 ['ample-up','ample reserves','raises the interest rate paid on reserve balances','up'],
 ['ample-down','ample reserves','lowers the interest rate paid on reserve balances','down'],
 ['limited-buy','limited reserves','purchases securities from banks and adds reserves','down'],
 ['limited-sell','limited reserves','sells securities to banks and drains reserves','up'],
];
register({id:'u4-policy-transmission',skill:'monetary-policy',title:'Trace the instrument through borrowing costs to spending',count:4,make:n=>{
 const [ctx,regime,tool,rate]=frameworks[n%4],higher=rate==='up';
 return activity('sequence','A central bank operating with '+regime+' '+tool+'. Expected inflation stays fixed, banks can transmit rate changes, and investment responds to real borrowing costs. Order these effects after the instrument changes.',[
 selection('order','chain','Order the transmission mechanism',[
 option('spending',higher?'Aggregate demand falls.':'Aggregate demand rises.'),
 option('cost',higher?'Interest-sensitive borrowers face a higher real cost of funds.':'Interest-sensitive borrowers face a lower real cost of funds.'),
 option('rate',higher?'Short-term market rates rise.':'Short-term market rates fall.'),
 option('invest',higher?'Fewer investment projects cover their financing cost.':'More investment projects cover their financing cost.')],['rate','cost','invest','spending'],'The instrument influences short rates. At fixed expected inflation, real financing costs move with nominal rates, changing investment and planned spending.')],
 ['Start in the market where the central bank implements its decision.','Convert nominal to real costs before evaluating investment projects.','Private investment contributes directly to planned aggregate expenditure.'],ctx);
}});
register({id:'u4-policy-tools',skill:'monetary-policy',title:'Identify the implementation mechanism',count:4,make:n=>{
 const [ctx,regime,tool]=frameworks[n%4],ample=ctx.startsWith('ample');
 return activity('multi-select','The central bank '+tool+' in a system with '+regime+'. Select both statements that belong in the explanation of this specific intervention.',[
 selection('multi','claims','Select the two supported claims',[
 option('admin','The authority changes an administered return available to eligible banks.'),
 option('reserve','The securities transaction changes the quantity of reserves supplied.'),
 option('arb','The attractiveness of reserve balances relative to other short-term assets changes directly.'),
 option('scarce','With reserves scarce, their quantity affects the clearing overnight rate.')
 ],ample?['admin','arb']:['reserve','scarce'],ample?'An administered-rate change alters the payoff on an available asset. It need not create reserve scarcity.':'The open-market transaction changes the supply of scarce reserves, moving the market along its demand schedule.')],
 ['Read the operating regime before choosing an instrument.','Separate a change in the return on an asset from a change in the quantity supplied.','Identify the mechanism of the named intervention rather than every operation a central bank could conduct.'],ctx);
}});
const savings=[
 ['retirement','Households plan to save more at every real interest rate.','save',1],
 ['pensions','Households draw on savings and plan to save less at every real rate.','save',-1],
 ['patents','A new productive technology makes additional business projects viable at each real rate.','borrow',1],
 ['capacity','Expected demand falls and firms cancel planned equipment projects at each real rate.','borrow',-1],
 ['saving-incentive','An incentive increases planned household saving at every real rate.','save',1],
 ['construction','Construction firms expect lower returns and reduce their borrowing plans at each real rate.','borrow',-1],
];
register({id:'u4-funds-shifts',skill:'loanable-funds',title:'Trace a private saving or investment shift',count:6,make:n=>{
 const [ctx,event,curve,d]=savings[n%6];
 return activity('graph-shift',event+' Use the closed-economy loanable-funds graph. Hold public borrowing and other private schedules fixed.',[
 graphPart('funds',{borrow:curve==='borrow'?d:0,save:curve==='save'?d:0},'At a given rate, the described change shifts the '+(curve==='save'?'saving supply':'borrowing demand')+' schedule.'),
 direction('rate','Equilibrium real rate',sign(curve==='save'?-d:d),'Locate the price of loanable funds at the new intersection.'),
 direction('volume','Equilibrium flow of funds',sign(d),'The new intersection also gives the amount saved and borrowed per period.')],['Identify the side of the market whose plans change.','Evaluate its quantity at an unchanged real interest rate.','After shifting that schedule, read the new rate and quantity together.'],ctx);
}});
const source={title:'Federal Reserve, Implementation Note issued September 18, 2024',url:'https://www.federalreserve.gov/newsevents/pressreleases/monetary20240918a1.htm',vintage:'Rates effective September 19, 2024.'};
register({id:'u4-fed-corridor',skill:'monetary-policy',title:'Read an actual Federal Reserve implementation note',count:1,make:()=>{
 const low=4.75,high=5,iorb=4.9,rrp=4.8;
 const q=activity('table-completion','Effective September 19, 2024, the federal funds target range was 4.75–5.00%. The Federal Reserve set interest on reserve balances at 4.90% and its overnight reverse repo offering rate at 4.80%. Calculate the spreads in basis points. One basis point is 0.01 percentage point.',[
 numberPart('width','Width of target range','basis points',100*(high-low),'Subtract the lower endpoint from the upper and convert to basis points.'),
 numberPart('iorb','Interest on reserve balances above the lower endpoint','basis points',100*(iorb-low),'Compare the administered return with the lower endpoint of the target, using the same units.'),
 numberPart('spread','Interest on reserve balances above the reverse repo offering rate','basis points',100*(iorb-rrp),'Subtract one administered rate from the other. The effective federal funds rate is a distinct market outcome.')],['Locate the two endpoints and the two administered rates separately.','Differences between quoted percentages are in percentage points.','Multiply a percentage-point difference by 100 to express it in basis points.'],'fed-implementation');
 return {...q,sources:[source]};
}});
