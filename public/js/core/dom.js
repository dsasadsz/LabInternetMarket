// Базовые помощники для DOM: поиск, экранирование и создание элементов без innerHTML с пользовательскими данными
const $ = (s, root = document) => root.querySelector(s);
const all = (s, root = document) => root.querySelectorAll(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Создает элемент: строковые дети вставляются как текст, функции в on* назначаются обработчиками
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'hidden' || key === 'disabled') el[key] = Boolean(value);
    else el.setAttribute(key, value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

// Маска казахстанского номера +7 (xxx) xxx-xx-xx; чужие номера с плюсом оставляем как набирает пользователь
function formatPhoneInput(input) {
  const raw = input.value;
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('8')) digits = '7' + digits.slice(1);
  if (digits.startsWith('7')) {
    const rest = digits.slice(1, 11);
    let out = '+7';
    if (rest.length > 0) out += ' (' + rest.slice(0, 3);
    if (rest.length > 3) out += ') ' + rest.slice(3, 6);
    if (rest.length > 6) out += '-' + rest.slice(6, 8);
    if (rest.length > 8) out += '-' + rest.slice(8, 10);
    input.value = out;
    return;
  }
  if (raw.trim().startsWith('+')) input.value = '+' + digits.slice(0, 15);
}

function normalizePhone(value) {
  const raw = String(value || '').trim();
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('8')) digits = '7' + digits.slice(1);
  if (digits.startsWith('7') && digits.length === 11) return '+' + digits;
  if (raw.startsWith('+')) return '+' + digits;
  return digits;
}

// Собирает значения формы; числовые поля отправляются числами
const formData = (f) => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, f[k].type === 'number' && v !== '' ? Number(v) : v]));

export { $, all, esc, h, formData, formatPhoneInput, normalizePhone };
