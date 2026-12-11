import { h } from '../core/dom.js';

// Общая диаграмма для аналитики продавца и панели администратора: столбцы с подсказками и подписями осей
function createChart({ data = [], label = '', formatValue = (v) => String(v) } = {}) {
  const box = h('div', { class: 'chart-box' });
  const values = data.map((d) => Number(d.value) || 0);
  const max = Math.max(1, ...values);
  const width = 560;
  const height = 150;
  const baseY = 118;
  const slot = data.length ? width / data.length : width;
  const points = data.map((d, i) => {
    const x = Math.round(i * slot + slot / 2);
    const y = Math.round(baseY - (Number(d.value) / max) * 90);
    return x + ',' + y;
  }).join(' ');

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  svg.setAttribute('class', 'admin-chart-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  const axis = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  axis.setAttribute('x1', '0');
  axis.setAttribute('y1', String(baseY));
  axis.setAttribute('x2', String(width));
  axis.setAttribute('y2', String(baseY));
  axis.setAttribute('class', 'chart-axis');
  svg.append(axis);

  const maxLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  maxLabel.setAttribute('x', '4');
  maxLabel.setAttribute('y', '12');
  maxLabel.setAttribute('class', 'chart-label');
  maxLabel.textContent = formatValue(max);
  svg.append(maxLabel);

  data.forEach((d, i) => {
    const value = Number(d.value) || 0;
    const barHeight = value ? Math.round((value / max) * 90) : 0;
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('class', 'chart-bar');
    rect.setAttribute('x', String(Math.round(i * slot + 6)));
    rect.setAttribute('y', String(baseY - barHeight));
    rect.setAttribute('width', String(Math.max(4, Math.round(slot - 12))));
    rect.setAttribute('height', String(barHeight));
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    title.textContent = d.label + ': ' + formatValue(value);
    rect.append(title);
    svg.append(rect);

    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('class', 'chart-label');
    text.setAttribute('x', String(Math.round(i * slot + slot / 2)));
    text.setAttribute('y', '134');
    text.setAttribute('text-anchor', 'middle');
    text.textContent = String(d.label).slice(5);
    svg.append(text);
  });

  if (data.length > 1) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    line.setAttribute('class', 'chart-line');
    line.setAttribute('points', points);
    svg.append(line);
  }
  box.append(svg);
  return box;
}

export { createChart };
