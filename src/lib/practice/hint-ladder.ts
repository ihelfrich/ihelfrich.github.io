import { hintFor } from '../econ-practice/hints.mjs';

type Steps = readonly [string, string, string];
const ladders: Record<string, Steps> = {
  opportunity: ['Which output did the country give up?', 'Write the units of the requested cost as food per machine.', 'Place food forgone above the fraction bar and the additional machines below it.'],
  gdp: ['Which expenditures may already include imports?', 'Add purchases by households, businesses and government. Account for trade separately.', 'Add exports to domestic spending, then subtract the imports already included in expenditure.'],
  deflator: ['Ask how much of the nominal value comes from prices relative to the base year.', 'Express the index as a multiple of base-year prices.', 'Divide the nominal value by the deflator divided by 100.'],
  unemployment: ['Who belongs in the labor force?', 'Combine employed people and unemployed people seeking work.', 'Divide the number seeking work by that combined group, then express the result as a percentage.'],
  participation: ['Which people are taking part in the labor market?', 'The numerator includes workers who have jobs and people seeking work.', 'Use the working-age population as the denominator and convert the fraction to percent.'],
  inflation: ['Which observation gives the starting price level?', 'Subtract the earlier index from the later one to get the change in index points.', 'Divide that change by the earlier index before multiplying by 100.'],
  'real-interest': ['Think about what repayment will buy.', 'An expected loss of purchasing power reduces the expected real return on a nominal loan.', 'Use the approximate Fisher relation and subtract expected inflation from the nominal interest rate.'],
  multiplier: ['After the first purchase, what fraction of the income received is spent again?', 'Each round of spending is MPC times the preceding round.', 'Sum the rounds by dividing the initial spending change by one minus MPC.'],
  'tax-multiplier': ['A tax increase changes disposable income first. What happens to consumption?', 'The first change in spending equals the negative of the tax increase times MPC.', 'Divide that first spending change by one minus MPC, retaining its sign.'],
  'balanced-budget': ['Which part of a government purchase enters expenditure immediately? What part of a tax increase changes consumption?', 'Calculate the direct spending increase and the initial consumption decrease separately.', 'Add those signed changes, then apply the spending multiplier to their sum.'],
  'bond-price': ['Which amount did the investor pay? Which amount will the investor receive?', 'Subtract the purchase price from the payment at maturity to find the dollar return.', 'Divide the dollar return by the amount invested today, then convert to percent.'],
  'bank-reserves': ['Which reserves must stay against deposits in the stated banking regime?', 'Multiply transaction deposits by the reserve requirement as a decimal.', 'Deduct this requirement from the reserves the bank actually holds.'],
  'deposit-multiplier': ['Trace the reserve injection through more than one bank.', 'Each bank keeps the required share of new deposits and lends the rest under the stated assumptions.', 'Divide the reserve injection by the required reserve ratio for maximum total deposit expansion.'],
  'quantity-theory': ['Which changes increase nominal spending?', 'In growth rates, nominal spending combines money growth and velocity growth.', 'Subtract real output growth from nominal spending growth to obtain approximate inflation.'],
  debt: ['Is each number a stock at a date or a flow during the year?', 'A deficit adds to outstanding debt over the period.', 'Add the stated deficit once. Its total already includes interest.'],
  growth: ['How do you measure output produced per hour?', 'Divide output by hours in each period. The denominator here stays fixed.', 'Subtract initial productivity from final productivity, divide by initial productivity and convert to percent.'],
  exchange: ['Write the currency name after every number.', 'The price starts in foreign currency. The answer must be in domestic currency.', 'Choose multiplication or division so the foreign-currency units cancel.'],
  'current-account': ['Group cross-border payments into trade, primary income and transfers.', 'Use the signed net amount for each component.', 'Add the three signed balances. A net outward transfer reduces the sum.'],
  'supply-shock': ['Is the shock a change in customer spending or in firms’ costs?', 'Compare what firms supply at the same price level before and after the energy cost increase.', 'Keep AD fixed and find the new intersection with SRAS. Read both axes.'],
  phillips: ['Compare two situations at the same unemployment rate.', 'Hold unemployment fixed and change only expected inflation in the short-run relation.', 'Find where the new inflation rate lies vertically relative to the old point.'],
  'loanable-funds': ['Identify who is borrowing additional funds.', 'Keep the private schedules fixed and add government borrowing to total demand.', 'Find the new real rate, then follow private investment demand to its new quantity.'],
  'ample-reserves': ['Does the central bank need to make reserves scarce in this scenario?', 'Consider what a bank can earn on a safe balance when administered rates rise.', 'Compare the incentive to lend overnight before and after the administered rate changes.'],
};
type Item = { course: string; family: string; topic: string; teaching?: { hintLadder?: Steps } };
export function hintsForPresentation(item: Item): readonly string[] {
  return item.teaching?.hintLadder ?? (item.course === 'ap-macro' ? ladders[item.family] : undefined) ?? [hintFor(item).hint];
}
