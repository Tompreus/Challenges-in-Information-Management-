const ns = 'http://www.w3.org/2000/svg';
const compact = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });
const number = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

function svgElement(tag, attributes, text) {
  const element = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

export function renderCostBars(result) {
  const maxCost = Math.max(1, ...result.scenarios.map((scenario) => scenario.total));
  document.querySelectorAll('.cost-bar-row').forEach((row, i) => {
    const scenario = result.scenarios[i];
    row.querySelector('.personnel-bar').style.width = `${100 * scenario.personnel / maxCost}%`;
    row.querySelector('.ai-bar').style.width = `${100 * scenario.ai / maxCost}%`;
    row.querySelector('strong').textContent = number.format(scenario.total);
    row.querySelector('.cost-track').setAttribute('aria-hidden', 'true');
  });
}

export function renderNpvChart(result) {
  const svg = document.querySelector('#cashflow-chart');
  const group = document.querySelector('#chart-content');
  group.replaceChildren();
  const width = Math.max(280, svg.clientWidth);
  const height = 250;
  const left = 57, right = width - 18, top = 14, bottom = 213;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const options = result.scenarios.slice(1);
  const horizon = options[0].cashFlows.length - 1;
  const values = [0, ...options.flatMap((scenario) => scenario.cashFlows.map((row) => row.cumulativePresentValue))];
  const min = Math.min(...values), max = Math.max(...values);
  const roughStep = (max - min || 1) / 4;
  const power = 10 ** Math.floor(Math.log10(roughStep));
  const fraction = roughStep / power;
  const step = (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power;
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step || (low === 0 ? step : 0);
  const x = (year) => left + year / horizon * (right - left);
  const y = (value) => bottom - (value - low) / (high - low) * (bottom - top);

  for (let i = 0; i <= Math.round((high - low) / step); i++) {
    const value = low + i * step;
    const zero = Math.abs(value) < step / 1000;
    group.append(svgElement('line', { x1: left, x2: right, y1: y(value), y2: y(value), stroke: zero ? '#85858f' : '#e5e5e9', 'stroke-width': 1 }));
    group.append(svgElement('text', { x: left - 10, y: y(value) + 3, 'text-anchor': 'end', fill: '#70707b', 'font-size': 10 }, compact.format(zero ? 0 : value)));
  }
  const labelStep = Math.max(1, Math.ceil(horizon / (width < 500 ? 5 : 10)));
  for (let year = 0; year <= horizon; year++) {
    if (year % labelStep !== 0 && year !== horizon) continue;
    group.append(svgElement('text', { x: x(year), y: bottom + 24, 'text-anchor': 'middle', fill: '#70707b', 'font-size': 10 }, year));
  }
  for (const scenario of options) {
    const central = scenario.key === 'gbs';
    const points = scenario.cashFlows.map((row) => `${x(row.year)},${y(row.cumulativePresentValue)}`).join(' ');
    group.append(svgElement('polyline', { points, fill: 'none', stroke: central ? '#2e2e38' : '#71717b', 'stroke-width': 2, 'stroke-dasharray': central ? 'none' : '6 5' }));
    for (const row of scenario.cashFlows) {
      group.append(svgElement('circle', { cx: x(row.year), cy: y(row.cumulativePresentValue), r: row.year === horizon ? 4.5 : 3, fill: central ? '#ffe600' : '#fff', stroke: central ? '#2e2e38' : '#71717b', 'stroke-width': 1.5 }));
    }
  }
  document.querySelector('#chart-desc').textContent = `Cumulative present value of investment and savings through year ${horizon}. Decentral ends at ${number.format(options[0].npv)} EUR; GBS ends at ${number.format(options[1].npv)} EUR. The zero line represents keeping the current process. The table below contains the annual cash flows.`;
}
