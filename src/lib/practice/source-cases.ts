// Dated observations are kept with their original units. Only the invoice is hypothetical.
const fed = {iorb:4.90, reverseRepo:4.80, effective:4.83, low:4.75, high:5.00};
const treasury = {prior:{receipts:4896.1,outlays:6271.6},current:{receipts:4439.3,outlays:6134.5}};
const exchange = {parity:7.46038, reference:7.4592,invoice:2400};
const round=(n:number,places:number)=>Number(n.toFixed(places));
const billion=(n:number)=>n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});
const dkk=(n:number)=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const spread=round((fed.iorb-fed.effective)*100,2);
const deficit=(outlays:number,receipts:number)=>round(outlays-receipts,1);
const alternative=deficit(treasury.current.outlays,treasury.prior.receipts);
const actual=deficit(treasury.current.outlays,treasury.current.receipts);
const difference=round(exchange.invoice*(exchange.parity-exchange.reference),2);
export const sourceCases={
  4:{
    title:'What did overnight money actually cost?',image:'overnight-desk',width:718,
    alt:'A bank analyst studies two screens beside the vault in an evening operations room.',
    story:'At the overnight desk, a trainee copies the rate paid on reserve balances into a column for the federal funds market. Her colleague asks to see the trades. The implementation note and the market report are dated the same day, but they measure different things.',
    caption:'U.S. overnight rates, September 19, 2024',columns:['Measure','Percent per year'],
    rows:[['Federal funds target range',fed.low.toFixed(2)+'–'+fed.high.toFixed(2)],['Interest on reserve balances',fed.iorb.toFixed(2)],['Overnight reverse repo offering rate',fed.reverseRepo.toFixed(2)],['Effective federal funds rate',fed.effective.toFixed(2)]],
    ask:'By how many basis points did interest on reserve balances exceed the effective federal funds rate?',unit:'Basis points',answer:spread,
    hint:'Subtract the observed market rate from the rate on reserve balances. One percentage point equals 100 basis points.',
    work:'('+fed.iorb.toFixed(2)+' − '+fed.effective.toFixed(2)+') × 100 = '+spread+' basis points. The New York Fed’s effective rate fell inside the FOMC’s target range. Copying the reserve rate into the market-rate column would erase a real difference.',
    sources:[{label:'Federal Reserve implementation note',url:'https://www.federalreserve.gov/newsevents/pressreleases/monetary20240918a1.htm'},{label:'New York Fed market observation',url:'https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=2024-09-19&endDate=2024-09-19'}],
  },
  5:{
    title:'Spending fell. How did the deficit grow?',image:'budget-ledgers',width:712,
    alt:'An analyst compares two color-coded ledgers laid open side by side.',
    story:'A budget editor sees federal outlays fall and pencils in a smaller deficit. Her colleague opens the receipts ledger. Hold one column fixed to see which change drove the result.',
    caption:'U.S. federal budget flows, billions of dollars. Outlays are shown as positive spending.',columns:['Fiscal year','Receipts','Outlays'],
    rows:[['2022',billion(treasury.prior.receipts),billion(treasury.prior.outlays)],['2023',billion(treasury.current.receipts),billion(treasury.current.outlays)]],
    ask:'Keep actual 2023 outlays, but suppose receipts had stayed at their 2022 level. How large would the 2023 deficit have been? Enter a positive amount.',unit:'Billions of dollars',answer:alternative,
    hint:'Use the outlays from the second row and the receipts from the first row.',
    work:billion(treasury.current.outlays)+' − '+billion(treasury.prior.receipts)+' = '+billion(alternative)+' billion dollars. The actual deficit was '+billion(actual)+' billion. Receipts fell by '+billion(actual-alternative)+' billion, more than the '+billion(treasury.prior.outlays-treasury.current.outlays)+' billion decline in outlays. The two columns reconcile the change in the deficit. They do not tell us what caused receipts to fall.',
    sources:[{label:'U.S. Treasury, FY 2023 changes in cash balance',url:'https://fiscal.treasury.gov/accounting/us-financial-report/2023/statements-of-change-cash-balance'}],
  },
  6:{
    title:'A euro invoice on the Copenhagen waterfront',image:'harbor-invoice',width:718,
    alt:'A bicycle courier hands a paper invoice to a printer beside a ferry in Copenhagen.',
    story:'In this fictional delivery, the printer owes a supplier €2,400. She budgets in Danish kroner. Her notebook has Denmark’s central rate, and the ECB publishes a different reference rate on the invoice date. How much does the distinction matter on this order?',
    caption:'Danish kroner per euro, September 19, 2024',columns:['Quote','DKK per EUR'],
    rows:[['Danish central rate',String(exchange.parity)],['ECB daily reference rate',String(exchange.reference)]],
    ask:'How many fewer kroner does the €2,400 invoice cost at the ECB reference rate than at central parity? Round to the nearest øre (0.01 krone).',unit:'Danish kroner',answer:difference,
    hint:'Both quotes are kroner per euro. Multiply the euro invoice by each quote before rounding.',
    work:'At parity, €'+exchange.invoice.toLocaleString('en-US')+' corresponds to DKK '+dkk(exchange.invoice*exchange.parity)+'. At the ECB reference rate it corresponds to DKK '+dkk(exchange.invoice*exchange.reference)+'. The unrounded difference is '+(exchange.invoice*(exchange.parity-exchange.reference)).toFixed(3)+' kroner, or DKK '+dkk(difference)+'. The bank’s transaction price and fees would determine the printer’s actual payment.',
    sources:[{label:'Danmarks Nationalbank, exchange-rate policy',url:'https://www.nationalbanken.dk/en/what-we-do/stable-prices-monetary-policy-and-the-danish-economy/exchange-rates'},{label:'ECB daily observation for DKK per EUR',url:'https://data-api.ecb.europa.eu/service/data/EXR/D.DKK.EUR.SP00.A?startPeriod=2024-09-19&endPeriod=2024-09-19&format=csvdata'}],
  },
};
export type SourceUnit=keyof typeof sourceCases;
