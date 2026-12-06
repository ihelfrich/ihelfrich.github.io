import {register,activity,numberPart,numericalChoices,option,selection,direction,graphPart,sign,fmt} from '../authoring.mjs';

const traded=['laboratory sensors','ceramic tiles','bicycle hubs','film rights','roasted coffee','machine tools'];
const hintsFX=['Write the units of the quotation as a fraction.','Choose multiplication or division so that the currency you start with cancels.','Check the answer by reversing the trade at the same rate.'];
const hintsFlows=['Start from the perspective of residents of the named home economy.','Keep production, income and transfers separate from asset trades.','State the sign convention for financial inflows before combining the accounts.'];
function make(id,n){
 const k=n%24,c=n%6,good=traded[c],a=[1.05,1.20,1.35,1.50,1.65,1.80][c],b=a+((n%2)?-.10:.15),price=60+4*k;
 if(id==='cross-rate'){
  const foreign=4+c/2+k/4;
  return numericalChoices('A trader can buy one euro for '+fmt(a)+' dollars. One euro also buys '+fmt(foreign)+' units of currency R. With no fees or bid–ask spread, how many units of R does one dollar buy?','R per dollar',foreign/a,[
   [a/foreign,'inverse-quote','This gives dollars per unit of R, the reciprocal of the requested price.'],[a*foreign,'uncancelled-units','Multiplying both quotes leaves two euro denominators. Reverse one quotation first.'],[foreign,'skip-dollar-leg','This is R per euro, before converting from dollars.']
  ],['One dollar buys 1 / '+fmt(a)+' euros. Each of those euros buys '+fmt(foreign)+' R.','Multiply the two legs to obtain '+fmt(foreign/a)+' R per dollar.'],hintsFX,'cross-rate-'+c);
 }
 if(id==='invoice'){
  return activity('comparison','A U.S. retailer owes '+price+' euros for '+good+'. The dollar price of one euro changes from '+fmt(a)+' to '+fmt(b)+'. Assume the euro-denominated invoice is fixed and ignore fees.',[
   numberPart('before','Invoice at the initial rate','dollars',price*a,'Multiply the number of euros owed by the initial dollars required per euro.'),
   numberPart('after','Invoice at the new rate','dollars',price*b,'Use the same euro amount with the new dollar price.'),
   direction('euro','Value of the euro against the dollar',sign(b-a),'One euro now buys '+(b>a?'more':'fewer')+' dollars.')],hintsFX,'invoice-'+good);
 }
 if(id==='export-price'){
  return activity('scenario-cluster','A U.S. seller keeps the dollar price of '+good+' at '+price+' dollars. The exchange rate changes from '+fmt(a)+' to '+fmt(b)+' dollars per euro. Assume foreign buyers pay the converted price in euros and demand slopes down.',[
   numberPart('before','Initial price to a euro-area buyer','euros',price/a,'Divide the dollar sticker price by the dollars obtained from one euro.'),
   numberPart('after','New price to a euro-area buyer','euros',price/b,'The sticker price in dollars stays fixed while the exchange rate changes.'),
   direction('quantity','Quantity demanded abroad, other conditions fixed',sign(b-a),'The foreign-currency price moves '+(b>a?'down':'up')+', so quantity demanded moves in the opposite direction.')],hintsFX,'foreign-buyer-'+good);
 }
 if(id==='external-balance'){
  const x=30+2*k,m=42+k,income=5-c,transfers=-3-k%5;
  return activity('table-completion','For one year, a hypothetical economy records exports of '+x+' billion, imports of '+m+' billion, net primary income of '+income+' billion and net current transfers of '+transfers+' billion. Assume no capital-account transactions, reserve changes or statistical discrepancy. Define net financial inflow as foreign acquisition of home assets minus home acquisition of foreign assets.',[
   numberPart('trade','Goods and services balance','billions',x-m,'Subtract imported goods and services from exports.'),
   numberPart('current','Current-account balance','billions',x-m+income+transfers,'Add net income and transfers to net exports.'),
   numberPart('financial','Balancing net financial inflow','billions',m-x-income-transfers,'With the stated inflow convention, the two balances sum to zero.')],hintsFlows,'external-ledger');
 }
 if(id==='saving-gap'){
  const gdp=400+12*k,consumption=240+6*k,g=65+k,inv=80+4*k;
  return activity('scenario-cluster','In an open economy, national disposable income equals GDP of '+gdp+' billion. Consumption is '+consumption+' billion, government purchases are '+g+' billion and investment is '+inv+' billion. There is no net foreign income or transfer flow.',[
   numberPart('saving','National saving','billions',gdp-consumption-g,'National saving is income less private consumption and government purchases.'),
   numberPart('current','Current-account balance','billions',gdp-consumption-g-inv,'Saving in excess of domestic investment finances net lending abroad; a shortfall requires financing from abroad.')],hintsFlows,'national-saving');
 }
 if(id==='portfolio'){
  const interest=3+c,home=4+k%4,expected=a*(1+((n%2)?-.03:.02));

  return activity('comparison','A U.S. investor has 1,000 dollars. A dollar deposit pays '+home+'% in one year. A euro deposit pays '+interest+'%. The spot quote is '+fmt(a)+' dollars per euro; the investor expects '+fmt(expected)+' dollars per euro at maturity. Treat that forecast as certain for this exercise and ignore taxes, costs and differences in default risk.',[
   numberPart('domestic','Terminal value of dollar deposit','dollars',1000*(1+home/100),'Apply the domestic gross interest factor to the initial dollar investment.'),
   numberPart('foreign','Expected dollar value of euro deposit','dollars',1000/a*(1+interest/100)*Number(fmt(expected)),'Convert dollars to euros at the spot quote, earn euro interest, and convert the proceeds back at the stated expected quote.')],
  ['Start both investments with the same dollar amount.','The euro investment requires two separate currency conversions.','Use the expected future quote only when converting the euro proceeds back to dollars.'],'portfolio-'+c);
 }
 const demand=75+3*k,supply=19+k,slope=5+c,offer=4+k%3,px=(demand-supply)/(slope+offer);
 return activity('table-completion','The market for euros in a hypothetical economy has Qd = '+demand+' − '+slope+'p and Qs = '+supply+' + '+offer+'p. Quantities are millions of euros per day and p is domestic currency units per euro.',[
 numberPart('price','Exchange rate that clears the market','domestic currency per euro',px,'Set euro demand equal to euro supply and solve for p.'),
 numberPart('volume','Euros traded per day','millions',demand-slope*px,'Substitute the market-clearing exchange rate into either euro schedule.')],['Keep the euro as the commodity on the horizontal axis.','Set the two quantities equal at a single price.','Check the traded quantity from both schedules using the unrounded price.'],'fx-market');
}
for(const [id,skill,title,count] of [
 ['cross-rate','exchange-quote','Recover a cross rate without reversing the quote',12],['invoice','exchange-quote','Reprice a fixed foreign-currency invoice',12],
 ['export-price','exchange-net-exports','Trace exchange-rate pass-through to an export customer',12],['external-balance','current-account','Reconcile current transactions with financing',12],
 ['saving-gap','current-account','Connect saving and investment to external lending',12],['portfolio','international-flows','Compare investments after currency conversion',12],
 ['clearing','fx-equilibrium','Find the exchange rate and trading volume',12],
])register({id:'u6-'+id,skill,title,count,make:n=>make(id,n)});
const shifts=[
 ['tourists','U.S. tourists plan more visits to the euro area and buy euros to pay local expenses.','euro-demand',1],
 ['tourism-home','Euro-area travelers plan more U.S. vacations and sell euros for dollars.','euro-supply',1],
 ['foreign-bonds','For the same expected currency and risk conditions, U.S. investors increase purchases of euro-denominated bonds.','euro-demand',1],
 ['euro-portfolios','Euro-area investors buy more U.S. bonds and sell euros to obtain dollars.','euro-supply',1],
 ['imports','U.S. importers cut purchases from the euro area and need fewer euros for settlement.','euro-demand',-1],
 ['inward-tourism','Euro-area residents cut their U.S. travel plans and offer fewer euros for dollars.','euro-supply',-1],
];
register({id:'u6-fx-graph',skill:'fx-equilibrium',title:'Show a currency order in the market for euros',count:6,make:n=>{
 const [ctx,event,curve,d]=shifts[n%6],isDemand=curve==='euro-demand';
 return activity('graph-shift',event+' Other transactions and expectations stay fixed. Show the initial shift in the market for euros at a floating exchange rate.',[
 graphPart('fx',{'euro-demand':isDemand?d:0,'euro-supply':isDemand?0:d},'The initiating transaction changes euro '+(isDemand?'demand':'supply')+' at the original quoted rate.'),
 direction('price','Dollar price of one euro',sign(isDemand?d:-d),'The new intersection determines the dollar price of the currency on the horizontal axis.')],['Name the currency being bought or sold.','Keep the horizontal axis in euros throughout.','Distinguish the initial shift from the equilibrium response on the other schedule.'],ctx);
}});
register({id:'u6-policy-portfolio',skill:'fx-policy',title:'Follow a policy-induced portfolio order',count:4,make:n=>{
 const c=n%6,eu=c%2===0,d=c<2?1:-1,currency=eu?'euro':'dollar';
 const curve=eu?'euro-demand':'euro-supply';
 return activity('graph-shift','A policy change '+(d>0?'raises':'lowers')+' the expected return on '+currency+' assets relative to otherwise comparable foreign assets. '+(eu?'U.S. investors adjust their purchases of euro assets.':'Euro-area investors adjust their purchases of dollar assets.')+' Hold expected exchange rates, risk and all other flows fixed. Use the euro market.',[
 graphPart('fx',{'euro-demand':eu?d:0,'euro-supply':eu?0:d},'For these investors, a change in '+currency+'-asset purchases changes the '+(eu?'demand for':'supply of')+' euros.'),
 direction('price','Dollar price of the euro',sign(eu?d:-d),'The model includes the specified portfolio order only. Read the new dollar-per-euro price at the intersection.')],
 ['Identify the investor’s starting currency.','Determine which currency the investor needs to make the asset purchase.','Trace that order into one side of the euro market.'],curve+'-'+d);
}});
const dnb={title:'Danmarks Nationalbank, Exchange rates',url:'https://www.nationalbanken.dk/en/what-we-do/stable-prices-monetary-policy-and-the-danish-economy/exchange-rates',vintage:'Central parity and quotation convention checked December 5, 2026.'};
register({id:'u6-danish-parity',skill:'exchange-quote',title:'Distinguish a central parity from a spot quote',count:1,make:()=>{
 const parity=7.46038,invoice=1200;
 const q=activity('scenario-cluster','Danmarks Nationalbank gives a central rate of 7.46038 Danish kroner per euro. A hypothetical Danish buyer budgets for a 1,200-euro invoice at exactly this parity.',[
  numberPart('invoice','Invoice valued at parity','Danish kroner',invoice*parity,'Multiply the euro obligation by kroner per euro.'),
  selection('select','settlement','What else determines the actual payment in kroner?',[
   option('quote','The executable exchange rate and any fees on the settlement date.'),
   option('fixed','Nothing else, because central parity guarantees that every customer trades at that rate.')],'quote','A monetary policy target and a customer’s executable exchange quote serve different purposes.')],
  ['Write down which currency the invoice requests and which currency the buyer holds.','A rate expressed as kroner per euro converts a euro obligation by multiplication.','Separate a benchmark for policy from a price available for a specific transaction.'],'danish-krone');
 return {...q,sources:[dnb]};
}});
register({id:'u6-peg-response',skill:'fx-policy',title:'Track intervention at an exchange-rate target',count:2,make:n=>{
 const weak=n%2===0;
 return activity('direction-grid','In a hypothetical fixed-rate system, the home currency would '+(weak?'depreciate':'appreciate')+' against the euro if left to clear freely. The home central bank intervenes in the spot market to defend the target. Assume adequate reserves and no sterilization. How do its holdings and the domestic monetary base respond to the intervention?',[
 direction('reserves','Central bank holdings of euro reserves',weak?'down':'up',weak?'The bank sells euros to obtain and support its home currency.':'The bank buys euros with newly supplied home currency.'),
 direction('base','Domestic monetary base',weak?'down':'up',weak?'The authority absorbs home currency. Without sterilization this reduces the monetary base.':'The authority supplies home currency. Without sterilization this expands the monetary base.')],
 ['Identify which currency is under upward or downward pressure.','To support its currency, the authority buys it. To restrain it, the authority sells it.','Trace what the authority gives up and receives on its balance sheet.'],'peg-'+(weak?'weak':'strong'));
}});
