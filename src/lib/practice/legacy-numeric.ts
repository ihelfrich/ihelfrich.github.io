// Independent recomputation from the numbers the learner actually sees.
type Calculation = { operands: number; solve: (...values: number[]) => number };
const percentChange = (before: number, after: number) => 100 * (after - before) / before;
const calculations: Record<string, Calculation> = {
  opportunity: { operands: 2, solve: (machines, food) => food / machines },
  gdp: { operands: 5, solve: (c, i, g, x, m) => c + i + g + x - m },
  deflator: { operands: 3, solve: (nominal, index, base) => nominal * base / index },
  unemployment: { operands: 2, solve: (employed, unemployed) => 100 * unemployed / (employed + unemployed) },
  participation: { operands: 3, solve: (population, employed, unemployed) => 100 * (employed + unemployed) / population },
  inflation: { operands: 2, solve: percentChange },
  'real-interest': { operands: 2, solve: (nominal, expectedInflation) => nominal - expectedInflation },
  multiplier: { operands: 2, solve: (mpc, spending) => spending / (1 - mpc) },
  'tax-multiplier': { operands: 2, solve: (mpc, taxes) => -taxes * mpc / (1 - mpc) },
  'balanced-budget': { operands: 2, solve: (mpc, change) => (change - mpc * change) / (1 - mpc) },
  'bond-price': { operands: 2, solve: (face, price) => percentChange(price, face) },
  'bank-reserves': { operands: 3, solve: (rate, deposits, reserves) => reserves - rate * deposits / 100 },
  'deposit-multiplier': { operands: 2, solve: (ratio, injection) => injection / ratio },
  'quantity-theory': { operands: 2, solve: (moneyGrowth, outputGrowth) => moneyGrowth - outputGrowth },
  debt: { operands: 2, solve: (stock, deficit) => stock + deficit },
  growth: { operands: 2, solve: percentChange },
  exchange: { operands: 2, solve: (quote, foreignPrice) => quote * foreignPrice },
  'current-account': { operands: 3, solve: (exportsNet, incomeNet, transfersNet) => exportsNet + incomeNet + transfersNet },
};

export function recomputeLegacyMacro(family: string, stem: string): number {
  const calculation = calculations[family];
  if (!calculation) throw new Error('Missing independent verifier for ' + family);
  const matches = stem.replaceAll('−', '-').match(/-?\d+(?:\.\d+)?/g) ?? [];
  if (matches.length !== calculation.operands) throw new Error('Unexpected operands in ' + family);
  const result = calculation.solve(...matches.map(Number));
  if (!Number.isFinite(result)) throw new Error('Nonfinite solution in ' + family);
  return result;
}
