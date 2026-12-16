import test from 'node:test';
import assert from 'node:assert/strict';
import { breakEvenAutomation, calculate, defaultInputs, validateInputs } from '../model.js';

// One unit with 10 FTE, no buffer and no minimum team: at 50% automation whole people are freed, so rounding does not change these cases.
const base = { ...defaultInputs, units: 1, fte: 10, buffer: 0, minLocalTeam: 0, minGbsTeam: 0 };

test('one unit with 10 FTE at 50% automation leaves 5 FTE in both options', () => {
  const result = calculate(base);
  assert.equal(result.remainingFte, 5);
  assert.equal(result.freedFte, 5);
  assert.deepEqual(result.scenarios.map((s) => s.total), [700000, 370000, 210000]);
  assert.deepEqual(result.scenarios.map((s) => s.savings), [0, 330000, 490000]);
  assert.equal(result.cheapest[0].key, 'gbs');
});

test('expensive AI can make keeping the current process cheaper', () => {
  const result = calculate({ ...base, localAiCost: 1000000, gbsAiCost: 1000000 });
  assert.equal(result.cheapest[0].key, 'baseline');
  assert.ok(result.scenarios[1].savings < 0);
  assert.ok(result.scenarios[2].savings < 0);
});

test('equal salaries and AI costs give equal decentral and GBS costs', () => {
  const result = calculate({ ...base, gbsSalary: 70000, gbsAiCost: 20000 });
  assert.deepEqual(result.cheapest.map((s) => s.key), ['decentral', 'gbs']);
});

test('zero automation retains all FTE; GBS can still have a location-cost advantage', () => {
  const result = calculate({ ...base, automation: 0 });
  assert.equal(result.remainingFte, 10);
  assert.equal(result.freedFte, 0);
  assert.deepEqual(result.scenarios.map((s) => s.total), [700000, 720000, 385000]);
});

test('full automation leaves AI cost and no personnel cost', () => {
  const result = calculate({ ...base, automation: 100 });
  assert.equal(result.remainingFte, 0);
  assert.deepEqual(result.scenarios.map((s) => s.total), [700000, 20000, 35000]);
  assert.equal(result.cheapest[0].key, 'decentral');
});

test('zero staffing has no baseline savings to spend on AI', () => {
  const result = calculate({ ...base, fte: 0 });
  assert.equal(result.cheapest[0].key, 'baseline');
  assert.deepEqual(result.scenarios.map((s) => s.savings), [0, -20000, -35000]);
});

test('all-zero costs are a tie, not a recommendation for an AI option', () => {
  const result = calculate({ ...base, localSalary: 0, gbsSalary: 0, localAiCost: 0, gbsAiCost: 0 });
  assert.equal(result.cheapest.length, 3);
});

test('fractional staffing input works and displayed costs reconcile to cents', () => {
  const result = calculate({ ...base, fte: 2.5, automation: 33.3, localSalary: 12345.67 });
  assert.ok(Math.abs(result.remainingFte - 1.6675) < 1e-10);
  for (const scenario of result.scenarios) {
    assert.ok(Math.abs(scenario.total - scenario.personnel - scenario.ai) < 0.00001);
    assert.ok(Math.abs(result.scenarios[0].total - scenario.total - scenario.savings) < 0.00001);
  }
});

test('rejects missing values, negative costs, non-finite numbers and rates above 100%', () => {
  for (const [field, value] of [['fte', NaN], ['localSalary', -1], ['automation', 101], ['automation', -1], ['gbsAiCost', Infinity], ['gbsSalary', '35000'], ['fte', 100001], ['units', 0], ['units', 1.5], ['units', 1001], ['buffer', -1], ['buffer', 101], ['minLocalTeam', -1], ['minGbsTeam', -1]]) {
    const inputs = { ...base, [field]: value };
    assert.ok(validateInputs(inputs)[field]);
    assert.throws(() => calculate(inputs));
  }
  assert.equal(Object.keys(validateInputs({})).length, 14);
});

test('one-year NPV discounts the year-end saving but not the initial investment', () => {
  const result = calculate({ ...base, horizon: 1, discountRate: 10, localInvestment: 100000 });
  assert.equal(result.scenarios[1].npv, 200000); // -100,000 + 330,000 / 1.10
  assert.equal(result.scenarios[1].cashFlows[0].cashFlow, -100000);
  assert.equal(result.scenarios[1].cashFlows[1].cashFlow, 330000);
});

test('zero discount gives NPV equal to all savings minus investment', () => {
  const result = calculate({ ...base, horizon: 3, discountRate: 0 });
  assert.equal(result.scenarios[1].npv, 840000); // 3 × 330,000 - 150,000
  assert.equal(result.scenarios[2].npv, 1170000); // 3 × 490,000 - 300,000
});

test('discounted cash-flow series reconciles to NPV for every scenario', () => {
  const result = calculate(base);
  assert.equal(result.scenarios[0].npv, 0);
  for (const scenario of result.scenarios) {
    assert.equal(scenario.cashFlows.length, defaultInputs.horizon + 1);
    const total = scenario.cashFlows.reduce((sum, year) => sum + year.presentValue, 0);
    assert.equal(Math.round(total * 100) / 100, scenario.npv);
    assert.equal(scenario.cashFlows.at(-1).cumulativePresentValue, total);
  }
});

test('the cheapest annual option need not have the highest NPV', () => {
  const result = calculate({ ...base, gbsInvestment: 3000000 });
  assert.equal(result.cheapest[0].key, 'gbs');
  assert.equal(result.bestNpv[0].key, 'decentral');
});

test('negative NPVs leave the current process as the highest-NPV option', () => {
  const result = calculate({ ...base, localInvestment: 5000000, gbsInvestment: 5000000 });
  assert.ok(result.scenarios[1].npv < 0 && result.scenarios[2].npv < 0);
  assert.equal(result.bestNpv[0].key, 'baseline');
});

test('equal annual savings and investments give an NPV tie', () => {
  const result = calculate({ ...base, gbsSalary: 70000, gbsAiCost: 20000, gbsInvestment: 150000 });
  assert.deepEqual(result.bestNpv.map((s) => s.key), ['decentral', 'gbs']);
});

test('higher discount rates reduce the value of positive future savings', () => {
  const low = calculate({ ...base, discountRate: 0 });
  const high = calculate({ ...base, discountRate: 15 });
  assert.ok(high.scenarios[1].npv < low.scenarios[1].npv);
});

test('rejects invalid horizons, discount rates and investments', () => {
  for (const [field, value] of [['horizon', 0], ['horizon', 16], ['horizon', 2.5], ['discountRate', -1], ['discountRate', 101], ['localInvestment', -1]]) {
    const inputs = { ...base, [field]: value };
    assert.ok(validateInputs(inputs)[field]);
    assert.throws(() => calculate(inputs));
  }
});

test('without buffer, GBS pools fractions across units and decentral rounds down in each unit', () => {
  const result = calculate({ ...defaultInputs, buffer: 0 }); // 4 units × 2.5 FTE, 50% automation → 1.25 FTE freed per unit
  assert.equal(result.freedFte, 5);
  const [baseline, decentral, gbs] = result.scenarios;
  assert.equal(baseline.fte, 10);
  assert.equal(decentral.released, 4);
  assert.equal(gbs.released, 5);
  assert.deepEqual(result.scenarios.map((s) => s.total), [700000, 440000, 210000]);
});

test('four units freeing 0.3 FTE each release nobody locally but one person in the GBS', () => {
  const result = calculate({ ...defaultInputs, units: 4, fte: 1, automation: 30, buffer: 0 });
  assert.equal(result.scenarios[1].released, 0);
  assert.equal(result.scenarios[2].released, 1);
});

test('1.7 FTE at 80% automation and 15% buffer releases one whole person without a minimum team', () => {
  const result = calculate({ ...defaultInputs, units: 1, fte: 1.7, automation: 80, minLocalTeam: 0, minGbsTeam: 0 }); // needs 0.391 FTE
  assert.ok(Math.abs(result.scenarios[1].released - 1) < 1e-9);
  assert.ok(Math.abs(result.scenarios[2].released - 1) < 1e-9);
});

test('EY example: 1.7 FTE at 80% automation releases nobody once the minimum team applies', () => {
  const result = calculate({ ...defaultInputs, units: 1, fte: 1.7, automation: 80 });
  assert.equal(result.scenarios[1].released, 0);
  assert.equal(result.scenarios[2].released, 0);
});

test('pooled fractions that add up to a whole number are not lost to floating-point error', () => {
  const result = calculate({ ...defaultInputs, units: 10, fte: 1, automation: 30, buffer: 0 });
  assert.equal(result.scenarios[2].released, 3);
});

test('example: the 15% buffer keeps one more person in the GBS pool', () => {
  const result = calculate(defaultInputs); // needed: 5 × 1.15 = 5.75 FTE in total, 1.4375 FTE per unit
  assert.ok(Math.abs(result.neededFte - 5.75) < 1e-9);
  const [, decentral, gbs] = result.scenarios;
  assert.equal(decentral.released, 4);
  assert.equal(gbs.released, 4);
  assert.deepEqual(result.scenarios.map((s) => s.total), [700000, 440000, 245000]);
});

test('the buffer can stop a release that automation alone would allow', () => {
  const result = calculate({ ...defaultInputs, units: 1, fte: 10, automation: 10, buffer: 15 }); // needs 10.35 FTE
  assert.equal(result.scenarios[1].released, 0);
  assert.equal(result.scenarios[2].released, 0);
});

test('minimum teams cap releases at full automation', () => {
  const result = calculate({ ...defaultInputs, automation: 100 }); // 4 units × 2.5 FTE
  assert.equal(result.scenarios[1].released, 4); // each unit keeps 1 of 2.5 FTE, rounds down 1.5 to 1
  assert.equal(result.scenarios[2].released, 8); // GBS keeps 2 of 10 FTE
});

test('a unit smaller than the minimum team releases nobody and is not paid for extra staff', () => {
  const result = calculate({ ...defaultInputs, units: 2, fte: 0.5, automation: 100, minGbsTeam: 0 });
  assert.equal(result.scenarios[1].released, 0);
  assert.equal(result.scenarios[1].fte, 1);
  assert.equal(result.scenarios[2].released, 1);
});

test('break-even: decentral needs one whole person per unit, GBS pays off through lower salaries alone', () => {
  // Each unit releases one person once 2.5 × (1 − a) × 1.15 <= 1.5, so a >= 47.83%.
  assert.equal(breakEvenAutomation(defaultInputs, 'decentral'), 47.9);
  assert.equal(breakEvenAutomation(defaultInputs, 'gbs'), 0);
});

test('break-even rate gives a positive NPV and 0.1% less does not', () => {
  const inputs = { ...base, gbsSalary: 70000 };
  for (const key of ['decentral', 'gbs']) {
    const rate = breakEvenAutomation(inputs, key);
    const npv = (automation) => calculate({ ...inputs, automation }).scenarios.find((s) => s.key === key).npv;
    assert.ok(npv(rate) > 0);
    assert.ok(npv(rate - 0.1) <= 0);
  }
});

test('break-even is not reached when even full automation does not pay off', () => {
  const inputs = { ...defaultInputs, localInvestment: 1e9, gbsInvestment: 1e9 };
  assert.equal(breakEvenAutomation(inputs, 'decentral'), null);
  assert.equal(breakEvenAutomation(inputs, 'gbs'), null);
});
