export const defaultInputs = {
  units: 4,
  fte: 2.5,
  automation: 50,
  buffer: 15,
  minLocalTeam: 1,
  minGbsTeam: 2,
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
  units: [1, 1000],
  fte: [0, 100000],
  automation: [0, 100],
  buffer: [0, 100],
  minLocalTeam: [0, 100000],
  minGbsTeam: [0, 100000],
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
    } else if (field === 'units' && !Number.isInteger(value)) {
      errors[field] = 'Enter a whole number of units.';
    }
  }
  return errors;
}

const cents = (value) => Math.round(value * 100) / 100;
// Only whole people can leave. The small tolerance stops 2.9999999 from becoming 2.
const wholePeople = (fte) => Math.floor(fte + 1e-9);

export function calculate(inputs) {
  if (Object.keys(validateInputs(inputs)).length) {
    throw new Error('Some inputs are missing or outside their allowed range.');
  }

  const totalFte = inputs.units * inputs.fte;
  const freedFte = totalFte * inputs.automation / 100;
  const remainingFte = totalFte - freedFte;
  // The remaining team needs extra capacity to cover vacation and sickness (substitution buffer).
  const withBuffer = (fte) => fte * (1 + inputs.buffer / 100);
  // Each local unit and the GBS pool also keep a minimum team for exceptions and HITL.
  const neededPerUnit = Math.max(withBuffer(inputs.fte - inputs.fte * inputs.automation / 100), inputs.minLocalTeam);
  const neededFte = Math.max(withBuffer(remainingFte), inputs.minGbsTeam);
  // Decentral: each unit can only release whole people beyond its own buffered team.
  // GBS: the work of all units is pooled, so fractions add up before rounding down once.
  const releasedDecentral = inputs.units * wholePeople(Math.max(0, inputs.fte - neededPerUnit));
  const releasedGbs = wholePeople(Math.max(0, totalFte - neededFte));
  const baseline = cents(totalFte * inputs.localSalary);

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
    return { key, name, fte, released: totalFte - fte, personnel, ai, total, savings, investment, npv: cents(cumulativePresentValue), cashFlows };
  }

  const scenarios = [
    option('baseline', 'Current process', totalFte, inputs.localSalary, 0, 0),
    option('decentral', 'Decentral', totalFte - releasedDecentral, inputs.localSalary, inputs.localAiCost, inputs.localInvestment),
    option('gbs', 'Central GBS', totalFte - releasedGbs, inputs.gbsSalary, inputs.gbsAiCost, inputs.gbsInvestment),
  ];
  const lowestCost = Math.min(...scenarios.map((scenario) => scenario.total));
  const cheapest = scenarios.filter((scenario) => scenario.total === lowestCost);
  const highestNpv = Math.max(...scenarios.map((scenario) => scenario.npv));
  const bestNpv = scenarios.filter((scenario) => scenario.npv === highestNpv);

  return { totalFte, freedFte, remainingFte, neededFte, scenarios, cheapest, lowestCost, bestNpv, highestNpv };
}

// Lowest automation rate (to 0.1%) at which an option's NPV is above zero, or null if 100% is not enough.
// NPV only grows with automation, so a binary search is enough.
export function breakEvenAutomation(inputs, key) {
  const npvAt = (automation) => calculate({ ...inputs, automation }).scenarios.find((s) => s.key === key).npv;
  if (npvAt(0) > 0) return 0;
  if (npvAt(100) <= 0) return null;
  let low = 0, high = 100;
  while (high - low > 1e-6) {
    const mid = (low + high) / 2;
    if (npvAt(mid) > 0) high = mid; else low = mid;
  }
  const rate = Math.floor(high * 10) / 10;
  return npvAt(rate) > 0 ? rate : Math.min(100, Math.round(rate * 10 + 1) / 10);
}
