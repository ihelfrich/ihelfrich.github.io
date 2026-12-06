import {register,activity,numberPart} from './authoring.mjs';

register({id:'u1-auction-book',skill:'market-equilibrium',title:'Find the clearing price from the ferry auction',count:3,make:n=>{
 const price=8+n,units=18+2*n,delta=2+n;
 const prompt='Ferry companies submit buy and sell orders for dock slots. At $'+(price-1)+' there are '+(units+delta)+' bids and '+(units-delta)+' offers. At $'+price+' there are '+units+' bids and '+units+' offers. At $'+(price+1)+' there are '+(units-delta)+' bids and '+(units+delta)+' offers. Each order is for one slot. Identify the price that clears all orders willing to trade at that price and the number traded.';
 return activity('table-completion',prompt,[
  numberPart('price','Clearing price','dollars per slot',price,'At $'+price+' the number of bids matches the number of offers.'),
  numberPart('volume','Volume at that price','slots',units,'Each trade pairs a buyer with a seller. The '+units+' matched pairs trade '+units+' slots.')],
  ['Compare bids and offers at each quoted price.','Find the row with neither excess demand nor excess supply.','Each completed trade uses one order from each side. Count the pairs.'],'dock-slot-auction');
}});

register({id:'u2-back-to-search',skill:'participation',title:'Read a labor-force transition from a household panel',count:3,make:n=>{
 const pop=500+20*n,lf=300+10*n,returning=10+2*n,employment=260+8*n;
 const prompt='A household panel follows the same '+pop+' working-age residents. Initially '+lf+' are in the labor force, including '+employment+' who are employed. In the next interview '+returning+' people who had stopped looking have resumed active job search. They are available to work and have yet to find jobs. Everyone else keeps their original status. Find the change in participation in percentage points and the new unemployment rate.';
 return activity('table-completion',prompt,[
  numberPart('change','Change in participation','percentage points',returning/pop*100,'The labor force gains '+returning+' people while the population stays at '+pop+'. The difference in participation rates is 100 times '+returning+' divided by '+pop+'.'),
  numberPart('rate','New unemployment rate','percent',100*(lf+returning-employment)/(lf+returning),'The new labor force is '+(lf+returning)+'. Subtract the '+employment+' employed people to get the unemployed numerator.')],
  ['Classify someone who is available and has resumed active search.','Keep the population denominator fixed for participation. Let the labor-force denominator change for unemployment.','Calculate the change in the labor force over population, then the new unemployed count over the new labor force.'],'household-panel-reentry');
}});

register({id:'u3-output-survey',skill:'adas-equilibrium',title:'Read the intersection in a production survey',count:3,make:n=>{
 const price=96+2*n,y=160+4*n,d=8+2*n,potential=y+d;
 const prompt='A regional production survey reports plans at three price-index levels. At '+(price-4)+', buyers plan '+(y+d)+' billion in real purchases and firms plan '+(y-d)+' billion in output. At '+price+', each side plans '+y+' billion. At '+(price+4)+', buyers plan '+(y-d)+' billion and firms plan '+(y+d)+' billion. Potential GDP is '+potential+' billion. Find short-run equilibrium GDP and the signed gap, actual minus potential.';
 return activity('table-completion',prompt,[
  numberPart('gdp','Short-run equilibrium GDP','billions',y,'At index '+price+' planned purchases equal planned production of '+y+' billion.'),
  numberPart('gap','Signed output gap','billions',y-potential,'Subtract sustainable output of '+potential+' from actual equilibrium GDP of '+y+' billion.')],
  ['At equilibrium the two short-run plans can both be realized.','Compare planned expenditures and production at each price index.','Use the output in the matching row, then subtract potential output from it.'],'regional-quantity-survey');
}});
