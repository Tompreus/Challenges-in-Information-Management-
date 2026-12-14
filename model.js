export const defaultInputs = {
  fte: 10,
  automation: 50,
  localSalary: 70000,
  gbsSalary: 35000,
  localAiCost: 20000,
  gbsAiCost: 35000,
};

const limits = {
  fte: [0, 100000],
  automation: [0, 100],
  localSalary: [0, 1000000000],
  gbsSalary: [0, 1000000000],
  localAiCost: [0, 1000000000],
  gbsAiCost: [0, 1000000000],
};

export function validateInputs(inputs) {
  const errors = {};
  for (const [field, [min, max]] of Object.entries(limits)) {
    const value = inputs[field];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors[field] = 'Enter a number.';
    } else if (value < min || value > max) {
      errors[field] = `Enter a value between ${min.toLocaleString('en-GB')} and ${max.toLocaleString('en-GB')}.`;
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

  function option(key, name, fte, salary, aiCost) {
    const personnel = cents(fte * salary);
    const ai = cents(aiCost);
    const total = cents(personnel + ai);
    return { key, name, fte, personnel, ai, total, savings: cents(baseline - total) };
  }

  const scenarios = [
    option('baseline', 'Current process', inputs.fte, inputs.localSalary, 0),
    option('decentral', 'Decentral', remainingFte, inputs.localSalary, inputs.localAiCost),
    option('gbs', 'Central GBS', remainingFte, inputs.gbsSalary, inputs.gbsAiCost),
  ];
  const lowestCost = Math.min(...scenarios.map((scenario) => scenario.total));
  const cheapest = scenarios.filter((scenario) => scenario.total === lowestCost);

  return { freedFte, remainingFte, scenarios, cheapest, lowestCost };
}
