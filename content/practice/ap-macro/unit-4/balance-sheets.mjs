import {register,activity,numberPart,numericalChoices,fmt} from '../authoring.mjs';

const lenders=['a coastal credit union','a rural savings bank','a neighborhood bank','a regional commercial bank','a cooperative lender','a community bank'];
const contexts=['a cold-storage project','a freight depot','a district heating plant','a ferry terminal','a treatment plant','a transit renewal'];
const rows=[
 ['discount','bond-yield','Price a one-year discount bond',18],
 ['return','bond-yield','Calculate a holding-period return',18],
 ['real-loan','real-interest','Convert a contractual rate into an expected real return',18],
 ['inflation-surprise','real-interest','Evaluate a lender’s unexpected real return',12],
 ['net-worth','bank-balance-sheet','Recover bank equity from a balance sheet',18],
 ['loan-writeoff','bank-balance-sheet','Trace a loan write-off through equity',18],
 ['reserve-limit','deposit-expansion','Find a bank’s immediate lending capacity',18],
 ['system-bound','deposit-expansion','Distinguish new reserves, deposits and loans',18],
 ['money-demand','money-market','Clear a limited-reserves money market',18],
 ['saving-investment','loanable-funds','Clear a competitive loanable-funds market',18],
];
const bondHints=['Put each cash flow on a timeline.','Keep the price paid today separate from the payment received later.','A yield or return uses the amount invested as its denominator.'];
const rateHints=['Translate nominal purchasing power into real purchasing power.','A net rate of 4% corresponds to a gross factor of 1.04.','Divide the gross nominal return by the relevant gross inflation factor before subtracting one.'];
const bankHints=['Classify loans and reserves as assets, and customer deposits as liabilities.','Use the accounting identity that assets equal liabilities plus equity.','A transaction can change the composition of assets while leaving their total constant.'];
const reserveHints=['Read whether the question concerns one bank or the entire banking system.','Distinguish total reserves, required reserves and excess reserves.','Track the source of the new reserves and whether the first transaction created a customer deposit.'];
function make(id,n){
 const k=n%29,ctx=n%6,name=lenders[ctx],project=contexts[ctx];
 let question,steps,correct,wrongs,unit,hints;
 if(id==='discount'){
  const face=1000+50*k,yieldPct=3+ctx,price=face/(1+yieldPct/100);
  question='A one-year zero-coupon bond used to finance '+project+' pays '+face+' dollars at maturity. Comparable safe bonds yield '+yieldPct+'% per year. What price gives a buyer that yield, assuming payment is certain?';
  correct=price;unit='dollars';hints=bondHints;
  steps=['Paying P today produces a gross return of '+face+' / P in one year.','Equate that ratio to '+fmt(1+yieldPct/100)+' and solve for P. The price is '+fmt(price)+' dollars.'];
  wrongs=[[face,'face-as-price','Paying face value for a zero-coupon bond produces no return.'],[face*(1+yieldPct/100),'compound-backwards','This compounds the future payment forward instead of discounting it to today.'],[face*(1-yieldPct/100),'discount-on-face','The quoted yield is earned on the price paid. Subtracting interest computed on face value uses the wrong base.']];
 }else if(id==='return'){
  const buy=80+k,sell=buy+7+ctx,coupon=2+k%3;
  question='A saver buys a bond for '+buy+' dollars, receives a coupon of '+coupon+' dollars, and sells it a year later for '+sell+' dollars. What percentage return did the saver earn over the holding period?';
  const gain=sell-buy;correct=100*(gain+coupon)/buy;unit='percent';hints=bondHints;
  steps=['Combine the coupon with the capital gain of '+gain+' dollars.','Divide total earnings by the '+buy+' dollars invested and multiply by 100.'];
  wrongs=[[100*gain/buy,'ignore-coupon','The change in sale price misses the cash coupon.'],[100*coupon/buy,'ignore-gain','Coupon yield alone misses the gain on resale.'],[100*(gain+coupon)/sell,'exit-base','A return measures earnings relative to the initial investment, not the sale proceeds.']];
 }else if(id==='real-loan'||id==='inflation-surprise'){
  const r=14+k%8,expected=2+ctx/2,actual=expected+1+k%3;
  const real=(p)=>100*((1+r/100)/(1+p/100)-1);
  question='A lender financing '+project+' contracts at a nominal rate of '+r+'% for one year. Expected inflation is '+expected+'%; actual inflation turns out to be '+actual+'%. '+(id==='real-loan'?'Calculate the expected real rate at origination.':'Calculate the realized real rate after repayment.')+' Use the exact Fisher relation and report to three decimals.';
  const p=id==='real-loan'?expected:actual;
  correct=real(p);unit='percent';hints=rateHints;
  steps=['One nominal dollar invested returns '+fmt(1+r/100)+' dollars.','Deflate that gross return by '+fmt(1+p/100)+' and subtract the initial unit of purchasing power.'];
  wrongs=[[r-p,'approximate-fisher','Nominal interest minus inflation is the first-order approximation. This question requests the exact gross-return calculation.'],[r,'nominal-as-real','The nominal rate does not account for the change in the purchasing power of repayment.'],[r+p,'inflation-sign','Inflation erodes purchasing power and therefore cannot be added to nominal interest to obtain the real rate.']];
 }else if(id==='net-worth'||id==='loan-writeoff'){
  const reserves=12+k,loans=75+2*k,bonds=22+ctx,deposits=80+2*k,borrowed=9+ctx,loss=2+k%7,capital=reserves+loans+bonds-deposits-borrowed;
  question='For '+name+', reserves are '+reserves+' million, loans are '+loans+' million and securities are '+bonds+' million. Deposits are '+deposits+' million and wholesale borrowing is '+borrowed+' million. These are its only assets and liabilities. '+(id==='loan-writeoff'?'The bank writes off '+loss+' million of loans with no offsetting allowance, insurance or new capital. What is equity immediately afterward?':'What is the bank’s equity?');
  const amount=id==='loan-writeoff'?loss:0;correct=capital-amount;unit='million dollars';hints=bankHints;
  steps=['Assets sum to '+(reserves+loans+bonds)+' million before any write-off. Debts to depositors and wholesale lenders sum to '+(deposits+borrowed)+' million.','Equity is the remainder after deducting liabilities'+(amount?' and the loan loss':'')+', or '+correct+' million.'];
  wrongs=[[correct+borrowed,'omit-wholesale','Wholesale borrowing is a liability, even though it is not a customer deposit.'],[correct+bonds,'securities-twice','Securities already appear in total assets. Counting them again overstates net worth.'],[correct+deposits,'deposits-as-capital','Deposits belong to customers. Omitting them from liabilities treats their claims as the bank’s equity.']];
 }else if(id==='reserve-limit'||id==='system-bound'){
  const ratio=[5,10,20,25,8,12.5][ctx],d=160+4*k,excess=3+k,injection=8+k;
  if(id==='reserve-limit'){
   const req=ratio*d/100,total=req+excess;
   return activity('table-completion','In a textbook limited-reserves system, '+name+' has checkable deposits of '+d+' million, reserves of '+fmt(total)+' million, and a required reserve ratio of '+ratio+'%. A new loan is immediately spent and clears in full to another bank. Assume no further inflows or borrowing.',[
    numberPart('required','Reserves that must remain against existing deposits','million dollars',req,'Apply the reserve ratio to existing deposits.'),
    numberPart('loan','Largest new loan the bank can settle','million dollars',excess,'After settlement, the new loan’s deposit has left. The bank must retain reserves against its original deposits.')],reserveHints,'single-bank-'+ctx);
  }
  const deposits=injection/(ratio/100);
  return activity('comparison','In a hypothetical limited-reserves system, the central bank buys '+injection+' million in securities directly from banks. Required reserves are '+ratio+'% of deposits. All loan proceeds return as deposits, banks keep no excess reserves at the endpoint, no cash leaks out, and lending demand is sufficient. Initially the system has no excess reserves.',[
   numberPart('first','Immediate increase in customer deposits from the purchase itself','million dollars',0,'The seller is a bank. Its securities fall and its reserves rise. No customer received a deposit in this swap.'),
   numberPart('deposits','Maximum system-wide increase in deposits at the endpoint','million dollars',deposits,'At the endpoint, the additional required reserves equal the reserve injection. Divide '+injection+' by '+fmt(ratio/100)+'.'),
   numberPart('loans','Increase in outstanding loans at that endpoint','million dollars',deposits,'The initial purchase was an exchange of bank assets. Under these assumptions all additional customer deposits originate in new lending.')],reserveHints,'bank-asset-purchase');
 }else if(id==='money-demand'||id==='saving-investment'){
  if(id==='money-demand'){
   const intercept=130+2*k,slope=4+ctx,stock=intercept-slope*(4+ctx),inc=2+k%9;
   return activity('scenario-cluster','In a limited-reserves model, nominal money demand is M = '+intercept+' − '+slope+'i, where i is the nominal rate in percentage points. The nominal money stock is '+stock+' billion and then rises by '+inc+' billion. Hold real output and prices fixed.',[
   numberPart('initial','Initial equilibrium nominal interest rate','percent',(intercept-stock)/slope,'Set the money stock equal to money demanded.'),
   numberPart('final','New equilibrium nominal interest rate','percent',(intercept-stock-inc)/slope,'The larger money stock clears at a lower nominal rate. Solve the same schedule for the new stock.')],['Identify the fixed supply of balances before and after the intervention.','Interest is the opportunity cost of holding noninterest-bearing balances in this model.','Substitute each money stock into the same money-demand equation.'],'limited-money');
  }
  const a=40+k,b=2+k%5,c=100+3*k,d=3+ctx,rate=(c-a)/(b+d);
  return activity('scenario-cluster','A closed economy has planned saving S = '+a+' + '+b+'r and private borrowing B = '+c+' − '+d+'r, in billions per year. There is no public borrowing. The real interest rate r is measured in percentage points.',[
   numberPart('rate','Equilibrium real rate','percent',rate,'Set saving equal to borrowing and solve for the common rate.'),
   numberPart('volume','Funds transacted at equilibrium','billions per year',a+b*rate,'Substitute the rate into either schedule. The saving and borrowing quantities agree.')],['Both schedules describe flows per year.','Find the rate at which planned saving equals planned borrowing.','Use the unrounded rate when calculating the traded volume.'],'closed-funds');
 }
 return numericalChoices(question,unit,correct,wrongs,steps,hints,project);
}
for(const [id,skill,title,count] of rows)register({id:'u4-'+id,skill,title,count,make:n=>make(id,n)});
