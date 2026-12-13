const REQUIRED = ['county_id', 'year', 'mortality_rate', 'treatment_2014', 'population_weight_2013'];

/** Summarize the released, balanced county panel without rounding its values. */
export function readMedicaidDidPanel(csv) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const columns = header.split(',');
  const positions = Object.fromEntries(columns.map((name, index) => [name, index]));
  for (const name of REQUIRED)
    if (positions[name] === undefined) throw new Error(`The county panel is missing ${name}.`);

  const cells = new Map();
  const counties = new Set();
  const seen = new Set();
  for (const [index, line] of lines.entries()) {
    if (!line) continue;
    const fields = line.split(',');
    const county = fields[positions.county_id];
    const year = Number(fields[positions.year]);
    const treated = Number(fields[positions.treatment_2014]);
    const outcome = Number(fields[positions.mortality_rate]);
    const weight = Number(fields[positions.population_weight_2013]);
    if (!county || !Number.isInteger(year) || (treated !== 0 && treated !== 1) ||
        !Number.isFinite(outcome) || !Number.isFinite(weight) || weight <= 0)
      throw new Error(`The county panel has an invalid value on data row ${index + 1}.`);
    const identity = `${county}:${year}`;
    if (seen.has(identity)) throw new Error(`The county panel repeats county ${county} in ${year}.`);
    seen.add(identity);
    counties.add(county);
    const key = `${year}:${treated}`;
    const cell = cells.get(key) || { count: 0, sum: 0, weight: 0, weightedSum: 0 };
    cell.count += 1;
    cell.sum += outcome;
    cell.weight += weight;
    cell.weightedSum += weight * outcome;
    cells.set(key, cell);
  }

  function mean(year, treated, weighted = false) {
    const cell = cells.get(`${year}:${treated}`);
    if (!cell?.count) throw new Error(`No county outcomes are available for ${year}, group ${treated}.`);
    return weighted ? cell.weightedSum / cell.weight : cell.sum / cell.count;
  }

  function contrast(year, weighted = false) {
    const expansionBefore = mean(2013, 1, weighted);
    const expansionAfter = mean(year, 1, weighted);
    const comparisonBefore = mean(2013, 0, weighted);
    const comparisonAfter = mean(year, 0, weighted);
    const expansionChange = expansionAfter - expansionBefore;
    const comparisonChange = comparisonAfter - comparisonBefore;
    return {
      expansionBefore, expansionAfter, comparisonBefore, comparisonAfter,
      expansionChange, comparisonChange, did: expansionChange - comparisonChange,
    };
  }

  return { mean, contrast, countyCount: counties.size, rowCount: seen.size };
}

/** The exact selected analysis sent to the Console from this exercise. */
export function medicaidDidDoFile(year, weighted) {
  if (!Number.isInteger(year) || year < 2014 || year > 2019)
    throw new RangeError('Choose a post year from 2014 through 2019.');
  const weight = weighted ? ' [pweight=population_weight_2013]' : '';
  return [
    '* Two-period contrast for the selected year and target population.',
    'import delimited using "medicaid-expansion-did-v1.csv", clear asdouble',
    `generate post_selected = year == ${year}`,
    `regress mortality_rate i.treatment_2014##i.post_selected${weight} if year == 2013 | year == ${year}, vce(cluster state_fips)`,
    '* Inspect the fitted sample, state clustering, and the interaction term in Models.',
    '* This classroom contrast does not reproduce the paper’s multi-period estimator.',
    '',
  ].join('\n');
}
