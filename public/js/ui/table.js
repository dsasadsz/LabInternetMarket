import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';

// Таблица со липкой шапкой и зеброй: столбцы задаются ключами, значения могут быть строками или элементами
function dataTable({ columns = [], rows = [], compact = false, emptyText = '', rowAttributes = null } = {}) {
  const wrap = h('div', { class: 'table-scroll' });
  if (!rows.length) {
    wrap.append(h('p', { class: 'empty' }, emptyText || t('empty.defaultText')));
    return wrap;
  }
  const table = document.createElement('table');
  table.className = 'sales-table data-table' + (compact ? ' data-table-compact' : '');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const column of columns) {
    const th = document.createElement('th');
    th.textContent = column.label;
    if (column.align) th.style.textAlign = column.align;
    headRow.append(th);
  }
  thead.append(headRow);
  table.append(thead);

  const tbody = document.createElement('tbody');
  for (const row of rows) {
    const tr = document.createElement('tr');
    if (rowAttributes) {
      for (const [name, value] of Object.entries(rowAttributes(row) || {})) tr.setAttribute(name, value);
    }
    for (const column of columns) {
      const td = document.createElement('td');
      const value = typeof column.render === 'function' ? column.render(row) : row[column.key];
      if (value instanceof Node) td.append(value);
      else td.textContent = value ?? '';
      if (column.align) td.style.textAlign = column.align;
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(tbody);
  wrap.append(table);
  return wrap;
}

export { dataTable };
