// Проверяет, что словари kk, ru и en в public/js/core/i18n.js имеют одинаковые ключи
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'public', 'js', 'core', 'i18n.js');
const src = fs.readFileSync(file, 'utf8');
const startMarker = 'const I18N = {';
const endMarker = '\n};\n\nconst LANGS';
const start = src.indexOf(startMarker);
const end = src.indexOf(endMarker);
if (start < 0 || end < 0) {
  console.error('FAIL cannot locate I18N dictionary in', file);
  process.exit(1);
}
const literal = src.slice(start + 'const I18N = '.length, end + 2);
const I18N = new Function(`return (${literal});`)();

const langs = ['kk', 'ru', 'en'];
for (const lang of langs) {
  if (!I18N[lang] || typeof I18N[lang] !== 'object') {
    console.error(`FAIL dictionary missing for ${lang}`);
    process.exit(1);
  }
}
const keySets = Object.fromEntries(langs.map((lang) => [lang, new Set(Object.keys(I18N[lang]))]));
const allKeys = new Set(langs.flatMap((lang) => [...keySets[lang]]));
let failed = false;
for (const lang of langs) {
  const missing = [...allKeys].filter((k) => !keySets[lang].has(k)).sort();
  if (missing.length) {
    failed = true;
    console.error(`FAIL ${lang} missing keys: ${missing.join(', ')}`);
  }
}
if (failed) process.exit(1);
console.log(`OK i18n dictionaries match: ${allKeys.size} keys in kk, ru, en`);
