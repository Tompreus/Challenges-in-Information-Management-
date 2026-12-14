import { calculate, defaultInputs, validateInputs } from './model.js';

const form = document.querySelector('#inputs');
const number = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
const cells = document.querySelectorAll('tbody td');

function render() {
  const inputs = {};
  for (const name of Object.keys(defaultInputs)) {
    inputs[name] = form.elements[name].valueAsNumber;
  }

  const errors = validateInputs(inputs);
  for (const name of Object.keys(defaultInputs)) {
    form.elements[name].setAttribute('aria-invalid', errors[name] ? 'true' : 'false');
    document.getElementById(`${name}-error`).textContent = errors[name] || '';
  }

  cells.forEach((cell) => cell.classList.remove('best', 'negative'));
  if (Object.keys(errors).length) {
    document.querySelector('#result-title').textContent = 'Check your inputs';
    document.querySelector('#result-description').textContent = 'Complete the highlighted fields to compare costs.';
    document.querySelector('#remaining-fte').textContent = '—';
    document.querySelector('#freed-fte').textContent = '—';
    cells.forEach((cell) => { cell.textContent = '—'; });
    return;
  }

  const result = calculate(inputs);
  document.querySelector('#remaining-fte').textContent = `${number.format(result.remainingFte)} FTE`;
  document.querySelector('#freed-fte').textContent = `${number.format(result.freedFte)} FTE`;

  for (const row of document.querySelectorAll('tbody tr')) {
    const field = row.dataset.row;
    row.querySelectorAll('td').forEach((cell, index) => {
      const scenario = result.scenarios[index];
      cell.textContent = number.format(scenario[field]);
      cell.classList.toggle('negative', field === 'savings' && scenario.savings < 0);
      cell.classList.toggle('best', field === 'total' && result.cheapest.includes(scenario));
    });
  }

  const title = document.querySelector('#result-title');
  const description = document.querySelector('#result-description');
  if (result.cheapest.length > 1) {
    title.textContent = 'No single lowest-cost option';
    description.textContent = `${result.cheapest.map((s) => s.name).join(' and ')} tie at ${money.format(result.lowestCost)} per year.`;
  } else {
    const best = result.cheapest[0];
    title.textContent = best.name;
    description.textContent = best.key === 'baseline'
      ? 'Both AI options cost more per year than the current process under these assumptions.'
      : `${money.format(best.total)} per year · ${money.format(best.savings)} below the current process.`;
  }
}

form.addEventListener('input', render);
form.addEventListener('submit', (event) => event.preventDefault());
document.querySelector('#reset').addEventListener('click', () => {
  for (const [name, value] of Object.entries(defaultInputs)) form.elements[name].value = value;
  render();
});

render();
