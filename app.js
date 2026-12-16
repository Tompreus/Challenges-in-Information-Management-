import { breakEvenAutomation, calculate, defaultInputs, validateInputs } from './model.js';
import { renderCostBars, renderNpvChart } from './charts.js';

const form = document.querySelector('#inputs');
const number = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const cells = document.querySelectorAll('.comparison tbody td');
let currentResult = null;

function text(selector, value) { document.querySelector(selector).textContent = value; }

function renderCashFlows(result) {
  const body = document.querySelector('#cashflow-rows');
  body.replaceChildren();
  const [decentral, gbs] = result.scenarios.slice(1);
  for (let year = 0; year < decentral.cashFlows.length; year++) {
    const d = decentral.cashFlows[year], c = gbs.cashFlows[year];
    const row = document.createElement('tr');
    for (const [i, value] of [year, d.cashFlow, d.presentValue, c.cashFlow, c.presentValue].entries()) {
      const cell = document.createElement(i === 0 ? 'th' : 'td');
      if (i === 0) cell.scope = 'row';
      cell.textContent = number.format(value === 0 ? 0 : value);
      row.append(cell);
    }
    body.append(row);
  }
}

function render() {
  const inputs = {};
  for (const name of Object.keys(defaultInputs)) inputs[name] = form.elements[name].valueAsNumber;
  const errors = validateInputs(inputs);
  const valid = Object.keys(errors).length === 0;
  for (const name of Object.keys(defaultInputs)) {
    form.elements[name].setAttribute('aria-invalid', errors[name] ? 'true' : 'false');
    document.getElementById(`${name}-error`).textContent = errors[name] || '';
  }
  document.querySelector('#cashflow-chart').hidden = !valid;
  document.querySelector('#chart-message').hidden = valid;
  document.querySelector('.chart-footer').hidden = !valid;
  document.querySelector('.cost-figure').hidden = !valid;
  document.querySelector('.cashflow-details').hidden = !valid;
  cells.forEach((cell) => cell.classList.remove('best', 'negative'));

  if (!valid) {
    currentResult = null;
    text('#result-title', 'Check your inputs');
    text('#result-description', 'Complete the highlighted fields to compare costs and NPV.');
    for (const selector of ['#result-npv', '#freed-fte', '#released-fte', '#break-even', '#annual-choice']) text(selector, '—');
    for (const selector of ['#result-period', '#npv-period']) text(selector, '');
    cells.forEach((cell) => { cell.textContent = '—'; });
    document.querySelector('#cashflow-rows').replaceChildren();
    return;
  }

  const result = calculate(inputs);
  currentResult = result;
  text('#freed-fte', `${number.format(result.freedFte)} FTE`);
  const [, decentral, gbs] = result.scenarios;
  text('#released-fte', `Decentral ${number.format(decentral.released)}, GBS ${number.format(gbs.released)}`);
  const breakEven = (key) => {
    const rate = breakEvenAutomation(inputs, key);
    return rate === null ? 'not reached' : `${number.format(rate)}%`;
  };
  text('#break-even', `Decentral ${breakEven('decentral')}, GBS ${breakEven('gbs')}`);
  text('#annual-choice', result.cheapest.map((s) => s.name).join(' / '));
  text('#result-npv', money.format(result.highestNpv));
  const duration = `${inputs.horizon} ${inputs.horizon === 1 ? 'year' : 'years'}`;
  text('#result-period', `NPV over ${duration}, discounted at ${number.format(inputs.discountRate)}%`);
  text('#npv-period', `${duration}, ${number.format(inputs.discountRate)}%`);
  text('#cashflow-timing', `${inputs.horizon === 1 ? 'Year 1' : `Years 1–${inputs.horizon}`}: savings received at year-end`);

  for (const row of document.querySelectorAll('.comparison tbody tr')) {
    const field = row.dataset.row;
    row.querySelectorAll('td').forEach((cell, index) => {
      const scenario = result.scenarios[index];
      cell.textContent = number.format(scenario[field]);
      cell.classList.toggle('negative', scenario[field] < 0);
      cell.classList.toggle('best', field === 'npv' && result.bestNpv.includes(scenario));
    });
  }

  if (result.bestNpv.length > 1) {
    text('#result-title', 'Equal NPV');
    text('#result-description', `${result.bestNpv.map((s) => s.name).join(' and ')} have the same highest NPV. There is no single preferred option on this measure.`);
  } else {
    const best = result.bestNpv[0];
    text('#result-title', best.name);
    text('#result-description', best.key === 'baseline'
      ? 'Both AI options have negative NPVs. Their savings do not cover the investment at the selected discount rate.'
      : `${money.format(best.savings)} annual savings versus current, after AI operating costs. Initial investment: ${money.format(best.investment)}.`);
  }
  renderCostBars(result);
  renderNpvChart(result);
  renderCashFlows(result);
}

form.addEventListener('input', render);
form.addEventListener('submit', (event) => event.preventDefault());
document.querySelector('#reset').addEventListener('click', () => {
  for (const [name, value] of Object.entries(defaultInputs)) form.elements[name].value = value;
  render();
});
// Redraw the chart once resizing pauses, not on every resize event.
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (currentResult) renderNpvChart(currentResult); }, 100);
});
render();
