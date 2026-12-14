import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, defaultInputs, validateInputs } from '../model.js';

test('example: 10 FTE at 50% automation leaves 5 FTE in both options', () => {
  const result = calculate(defaultInputs);
  assert.equal(result.remainingFte, 5);
  assert.equal(result.freedFte, 5);
  assert.deepEqual(result.scenarios.map((s) => s.total), [700000, 370000, 210000]);
  assert.deepEqual(result.scenarios.map((s) => s.savings), [0, 330000, 490000]);
  assert.equal(result.cheapest[0].key, 'gbs');
});

test('expensive AI can make keeping the current process cheaper', () => {
  const result = calculate({ ...defaultInputs, localAiCost: 1000000, gbsAiCost: 1000000 });
  assert.equal(result.cheapest[0].key, 'baseline');
  assert.ok(result.scenarios[1].savings < 0);
  assert.ok(result.scenarios[2].savings < 0);
});

test('equal salaries and AI costs give equal decentral and GBS costs', () => {
  const result = calculate({ ...defaultInputs, gbsSalary: 70000, gbsAiCost: 20000 });
  assert.deepEqual(result.cheapest.map((s) => s.key), ['decentral', 'gbs']);
});

test('zero automation retains all FTE; GBS can still have a location-cost advantage', () => {
  const result = calculate({ ...defaultInputs, automation: 0 });
  assert.equal(result.remainingFte, 10);
  assert.equal(result.freedFte, 0);
  assert.deepEqual(result.scenarios.map((s) => s.total), [700000, 720000, 385000]);
});

test('full automation leaves AI cost and no personnel cost', () => {
  const result = calculate({ ...defaultInputs, automation: 100 });
  assert.equal(result.remainingFte, 0);
  assert.deepEqual(result.scenarios.map((s) => s.total), [700000, 20000, 35000]);
  assert.equal(result.cheapest[0].key, 'decentral');
});

test('zero staffing has no baseline savings to spend on AI', () => {
  const result = calculate({ ...defaultInputs, fte: 0 });
  assert.equal(result.cheapest[0].key, 'baseline');
  assert.deepEqual(result.scenarios.map((s) => s.savings), [0, -20000, -35000]);
});

test('all-zero costs are a tie, not a recommendation for an AI option', () => {
  const result = calculate({ ...defaultInputs, localSalary: 0, gbsSalary: 0, localAiCost: 0, gbsAiCost: 0 });
  assert.equal(result.cheapest.length, 3);
});

test('fractional staffing is allowed and displayed costs reconcile to cents', () => {
  const result = calculate({ ...defaultInputs, fte: 2.5, automation: 33.3, localSalary: 12345.67 });
  assert.ok(Math.abs(result.remainingFte - 1.6675) < 1e-10);
  for (const scenario of result.scenarios) {
    assert.ok(Math.abs(scenario.total - scenario.personnel - scenario.ai) < 0.00001);
    assert.ok(Math.abs(result.scenarios[0].total - scenario.total - scenario.savings) < 0.00001);
  }
});

test('rejects missing values, negative costs, non-finite numbers and rates above 100%', () => {
  for (const [field, value] of [['fte', NaN], ['localSalary', -1], ['automation', 101], ['automation', -1], ['gbsAiCost', Infinity], ['gbsSalary', '35000'], ['fte', 100001]]) {
    const inputs = { ...defaultInputs, [field]: value };
    assert.ok(validateInputs(inputs)[field]);
    assert.throws(() => calculate(inputs));
  }
  assert.equal(Object.keys(validateInputs({})).length, 6);
});
