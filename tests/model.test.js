import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, defaultInputs, validateInputs } from '../model.js';

// One unit with 10 FTE: at 50% automation whole people are freed, so rounding does not change these cases.
const base = { ...defaultInputs, units: 1, fte: 10 };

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
  for (const [field, value] of [['fte', NaN], ['localSalary', -1], ['automation', 101], ['automation', -1], ['gbsAiCost', Infinity], ['gbsSalary', '35000'], ['fte', 100001], ['units', 0], ['units', 1.5], ['units', 1001]]) {
    const inputs = { ...base, [field]: value };
    assert.ok(validateInputs(inputs)[field]);
    assert.throws(() => calculate(inputs));
  }
  assert.equal(Object.keys(validateInputs({})).length, 11);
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

test('example: GBS pools fractions across units, decentral rounds down in each unit', () => {
  const result = calculate(defaultInputs); // 4 units × 2.5 FTE, 50% automation → 1.25 FTE freed per unit
  assert.equal(result.freedFte, 5);
  const [baseline, decentral, gbs] = result.scenarios;
  assert.equal(baseline.fte, 10);
  assert.equal(decentral.released, 4);
  assert.equal(gbs.released, 5);
  assert.deepEqual(result.scenarios.map((s) => s.total), [700000, 440000, 210000]);
});

test('four units freeing 0.3 FTE each release nobody locally but one person in the GBS', () => {
  const result = calculate({ ...defaultInputs, units: 4, fte: 1, automation: 30 });
  assert.equal(result.scenarios[1].released, 0);
  assert.equal(result.scenarios[2].released, 1);
});

test('1.7 FTE at 80% automation releases one whole person, not 1.36', () => {
  const result = calculate({ ...defaultInputs, units: 1, fte: 1.7, automation: 80 });
  assert.ok(Math.abs(result.scenarios[1].released - 1) < 1e-9);
  assert.ok(Math.abs(result.scenarios[2].released - 1) < 1e-9);
});

test('pooled fractions that add up to a whole number are not lost to floating-point error', () => {
  const result = calculate({ ...defaultInputs, units: 10, fte: 1, automation: 30 });
  assert.equal(result.scenarios[2].released, 3);
});
