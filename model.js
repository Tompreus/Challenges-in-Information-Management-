export const defaultInputs = {
  fte: 10,
  automation: 50,
  localSalary: 70000,
  gbsSalary: 35000,
  localAiCost: 20000,
  gbsAiCost: 35000,
  localInvestment: 150000,
  gbsInvestment: 300000,
  horizon: 5,
  discountRate: 8,
};

const limits = {
  fte: [0, 100000],
  automation: [0, 100],
  localSalary: [0, 1000000000],
  gbsSalary: [0, 1000000000],
  localAiCost: [0, 1000000000],
  gbsAiCost: [0, 1000000000],
  localInvestment: [0, 1000000000],
  gbsInvestment: [0, 1000000000],
  horizon: [1, 15],
  discountRate: [0, 100],
};

export function validateInputs(inputs) {
  const errors = {};
  for (const [field, [min, max]] of Object.entries(limits)) {
    const value = inputs[field];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors[field] = 'Enter a number.';
    } else if (value < min || value > max) {
      errors[field] = `Enter a value between ${min.toLocaleString('en-GB')} and ${max.toLocaleString('en-GB')}.`;
    } else if (field === 'horizon' && !Number.isInteger(value)) {
      errors[field] = 'Enter a whole number of years.';
    }
  }
  return errors;
}

const cents = (value) => Math.round(value * 100) / 100;

export function calculate(inputs) {
  if (Object.keys(validateInputs(inputs)).length) {
    throw new Error('Some inputs are missing or outside their allowed range.');
  }

  const freedFte = inputs.fte * inputs.automation / 100;
  const remainingFte = inputs.fte - freedFte;
  const baseline = cents(inputs.fte * inputs.localSalary);

  function option(key, name, fte, salary, aiCost, upfront) {
    const personnel = cents(fte * salary);
    const ai = cents(aiCost);
    const total = cents(personnel + ai);
    const savings = cents(baseline - total);
    const investment = cents(upfront);
    // Incremental cash flows: invest now, then save at each year-end. No terminal value.
    let cumulativePresentValue = -investment;
    const cashFlows = [{ year: 0, cashFlow: -investment, presentValue: -investment, cumulativePresentValue }];
    for (let year = 1; year <= inputs.horizon; year++) {
      const presentValue = savings / (1 + inputs.discountRate / 100) ** year;
      cumulativePresentValue += presentValue;
      cashFlows.push({ year, cashFlow: savings, presentValue, cumulativePresentValue });
    }
    return { key, name, fte, personnel, ai, total, savings, investment, npv: cents(cumulativePresentValue), cashFlows };
  }

  const scenarios = [
    option('baseline', 'Current process', inputs.fte, inputs.localSalary, 0, 0),
    option('decentral', 'Decentral', remainingFte, inputs.localSalary, inputs.localAiCost, inputs.localInvestment),
    option('gbs', 'Central GBS', remainingFte, inputs.gbsSalary, inputs.gbsAiCost, inputs.gbsInvestment),
  ];
  const lowestCost = Math.min(...scenarios.map((scenario) => scenario.total));
  const cheapest = scenarios.filter((scenario) => scenario.total === lowestCost);
  const highestNpv = Math.max(...scenarios.map((scenario) => scenario.npv));
  const bestNpv = scenarios.filter((scenario) => scenario.npv === highestNpv);

  return { freedFte, remainingFte, scenarios, cheapest, lowestCost, bestNpv, highestNpv };
}
