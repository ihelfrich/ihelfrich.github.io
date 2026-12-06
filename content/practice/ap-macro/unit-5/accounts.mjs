import {register,activity,numberPart,fmt} from '../authoring.mjs';

const sectors=['rice milling','water filtration','freight handling','district heating','refrigerated storage','paper recycling'];
const funds=['a coastal rail project','the expansion of public clinics','grid repairs','a freight terminal','a drinking-water plant','a rural fiber network'];
const hints={
 price:['Start with MV = PY and keep both dates in the same units.','Money times turnover gives nominal spending. Divide by real production to recover a price level.','A percentage change divides the change by the starting level. Gross growth factors multiply.'],
 budget:['Consider one fiscal year at a time.','Add interest once when converting a primary balance to the total balance.','Only the financing assumptions stated in the question connect the flow deficit to the debt stock.'],
 growth:['Put the same output and input measures on both sides of the comparison.','Write both levels before forming a growth rate.','Divide the change in a level or ratio by its own initial value.'],
 borrowing:['Set total borrowing equal to saving at a common real interest rate.','An extra unit of government borrowing need not displace a full unit of private investment when saving responds.','Check that the change in saving equals the combined change in public and private borrowing.'],
};
const specs=[
 ['quantity-prices','money-growth','Recover price levels from money and turnover',24],
 ['quantity-velocity','money-growth','Infer a change in the velocity of money',18],
 ['primary-deficit','debt-stock','Reconcile a primary balance and public debt',24],
 ['debt-ratio','debt-stock','Separate debt growth from a change in its GDP share',18],
 ['funds-displacement','crowding-out','Allocate a borrowing shock between savers and firms',24],
 ['saving-schedule','crowding-out','Evaluate cheaper or more expensive investment finance',18],
 ['hourly-product','productivity','Measure output per hour across two periods',24],
 ['capital-per-worker','productivity','Distinguish capital accumulation from capital deepening',18],
 ['investment-replacement','growth-policy','Compare new investment with depreciation',18],
];
function make(id,n){
 const context=n%6,k=n%31;
 const part=(id,label,unit,v,why)=>numberPart(id,label,unit,v,why);
 let prompt,parts,guide;
 if(id.startsWith('quantity-')){
  const m0=100+2*k,v0=3+context%3,y0=100+5*k;
  const m1=m0+5+(k%11),v1=v0+(k%3-1)*.25,y1=y0+3+(k%8);
  const nominal0=m0*v0,nominal1=m1*v1,price0=nominal0/y0,price1=nominal1/y1;
  if(id==='quantity-prices'){
   prompt='A hypothetical central bank reports money balances of '+m0+' billion and turnover of '+v0+' in year A. In year B balances are '+m1+' billion and turnover is '+v1+'. Real output is '+y0+' billion in A and '+y1+' billion in B, in common base-year prices. Use MV = PY and report P as a ratio.';
   parts=[part('before','Year A price level','ratio',price0,'Nominal spending is '+nominal0+' billion. Divide by '+y0+' billion of real output.'),
    part('after','Year B price level','ratio',price1,'In year B money times velocity is '+fmt(nominal1)+' billion. Divide by year B real output.'),
    part('inflation','Exact inflation between A and B','percent',100*(price1/price0-1),'Divide the new price level by the old one, subtract one and multiply by 100. Use unrounded intermediate values.')];
  }else{
   prompt='Nominal GDP moves from '+nominal0+' to '+fmt(nominal1)+' billion. Average money balances move from '+m0+' to '+m1+' billion over the same two years. A newspaper assumes a constant velocity. Recover the two implied velocities and test that assumption numerically.';
   parts=[part('before','Initial velocity','turnovers per year',v0,'Divide initial nominal GDP by initial money.'),part('after','Final velocity','turnovers per year',v1,'Divide final nominal GDP by final money.'),part('change','Signed change in velocity','turnovers per year',v1-v0,'Compare the two ratios directly. Zero is consistent with constant velocity over these two dates.')];
  }guide=hints.price;
 }else if(id==='primary-deficit'||id==='debt-ratio'){
  const opening=500+11*k,primary=(k%2?1:-1)*(9+k),interest=12+k%9,deficit=primary+interest,gdp0=800+21*k,gdp1=gdp0+40+k;
  if(id==='primary-deficit'){
   prompt='A hypothetical treasury opens the year with debt of '+opening+' billion. Noninterest spending minus receipts is '+primary+' billion. Interest payments are '+interest+' billion. The treasury finances the entire balance by issuing or retiring debt. Assume no valuation changes, asset sales or change in cash.';
   parts=[part('deficit','Overall deficit (use a negative number for a surplus)','billions',deficit,'Combine the primary deficit with interest payments: '+primary+' + '+interest+' = '+deficit+'.'),part('closing','Closing debt stock','billions',opening+deficit,'Add the full deficit once to opening debt. Interest has already entered that deficit.')];
  }else{
   prompt='Opening debt is '+opening+' billion and nominal GDP in the opening year is '+gdp0+' billion. The following year has an overall deficit of '+deficit+' billion and nominal GDP of '+gdp1+' billion. Every unit of deficit is borrowed, and there are no other financing adjustments.';
   parts=[part('opening','Opening debt-to-GDP ratio','percent',100*opening/gdp0,'Use nominal GDP for the same year as the debt figure.'),
    part('closing','Closing debt-to-GDP ratio','percent',100*(opening+deficit)/gdp1,'Add the deficit to opening debt before dividing by the new nominal GDP.'),
    part('difference','Closing ratio minus opening ratio','percentage points',100*((opening+deficit)/gdp1-opening/gdp0),'Subtract the two percentage shares. GDP growth can lower the ratio even when the debt stock rises.')];
  }guide=hints.budget;
 }else if(id==='funds-displacement'||id==='saving-schedule'){
  const a=70+2*k,b=2+context%3,h=25+k,s=3+k%4,g=10+k%8,shift=(k%2?1:-1)*(4+k%12);
  const r0=(a+g-h)/(b+s);
  const borrow=id==='funds-displacement',r1=r0+(borrow?1:-1)*shift/(b+s);
  const di=-b*(r1-r0),ds=s*(r1-r0)+(borrow?0:shift);
  prompt='In a closed loanable-funds market, private investment is I = '+a+' − '+b+'r, saving is S = '+h+' + '+s+'r and public borrowing begins at '+g+'. Quantities are billions per year and r is in percentage points. '+(borrow?'A financing revision for '+funds[context]+' changes public borrowing by '+shift+' billion.':'A change in households’ saving plans shifts the saving intercept by '+shift+' billion, with public borrowing fixed.')+' Use signed changes.';
  parts=[part('rate','Change in the equilibrium real rate','percentage points',r1-r0,'Equate saving with investment plus public borrowing before and after the change. The new real rate is '+fmt(r1)+'%, compared with '+fmt(r0)+'% initially.'),
   part('private','Change in private investment','billions per year',di,'Private investment changes by −'+b+' times the change in the real rate.'),
   part('saving','Change in realized saving','billions per year',ds,'Include any saving-intercept shift and the movement along saving induced by the new rate.')];guide=hints.borrowing;
 }else if(id==='hourly-product'){
  const h0=40+2*k,h1=h0+context+2,p0=5+k%6,p1=p0+(k%3-1)*.5,y0=p0*h0,y1=p1*h1;
  prompt='A '+sectors[context]+' cooperative records '+y0+' physical units in '+h0+' labor hours before a reorganization and '+fmt(y1)+' units in '+h1+' hours afterward. Product quality and the definition of a unit stay fixed. Measure labor productivity at both dates.';
  parts=[part('initial','Initial output per hour','units per hour',p0,'Divide the initial physical output by the hours used to produce it.'),part('final','Final output per hour','units per hour',p1,'Use the second period’s hours and output together.'),part('growth','Change in labor productivity','percent',100*(p1/p0-1),'Compare the hourly output rates. More total output can coincide with lower hourly output.')];guide=hints.growth;
 }else if(id==='capital-per-worker'){
  const workers0=40+2*k,workers1=workers0+context+1,cap0=workers0*(3+k%5),cap1=cap0+2*(k%17)-6;
  prompt='A regional '+sectors[context]+' industry initially uses '+cap0+' standardized machines and '+workers0+' workers. A year later it uses '+cap1+' comparable machines and '+workers1+' workers. Use the two capital-labor ratios to measure capital deepening.';
  parts=[part('initial','Initial machines per worker','machines per worker',cap0/workers0,'Divide the initial equipment stock by the initial labor force.'),part('final','Final machines per worker','machines per worker',cap1/workers1,'Form the ratio with the updated equipment stock and labor force.'),part('change','Change in machines per worker','percent',100*((cap1/workers1)/(cap0/workers0)-1),'The capital stock can rise while capital available to each worker falls.')];guide=hints.growth;
 }else{
  const stock=180+10*k,investment=10+2*(k%13),rate=[4,5,6,8,10,12][context],wear=rate*stock/100;
  prompt='The '+sectors[context]+' sector starts with real productive capital of '+stock+' million units. Gross investment is '+investment+' million during the year. Depreciation equals '+rate+'% of the opening stock. Assume new investment enters the productive stock at year end.';
  parts=[part('wear','Capital consumed during the year','million units',wear,'Apply depreciation to the opening stock.'),part('net','Net investment','million units',investment-wear,'Subtract worn-out capital from gross additions.'),part('closing','Closing productive stock','million units',stock+investment-wear,'Add net investment to opening capital. Productive capacity rises through this channel only if net investment is positive.')];guide=hints.growth;
 }
 return activity('table-completion',prompt,parts,guide,id.startsWith('quantity')?'money-and-output':sectors[context]);
}
for(const [id,skill,title,count] of specs)register({id:'u5-'+id,skill,title,count,make:n=>make(id,n)});
