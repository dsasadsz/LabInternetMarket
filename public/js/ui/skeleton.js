// Скелетоны загрузки списков вместо пустого экрана на медленной сети
function skeletonCards(count = 6) {
  return `<div class="grid" aria-hidden="true">${'<div class="sk sk-card"></div>'.repeat(count)}</div>`;
}

function skeletonRows(count = 4) {
  return `<div aria-hidden="true">${'<div class="sk sk-row"></div>'.repeat(count)}</div>`;
}

function skeletonText() {
  return `<div aria-hidden="true"><div class="sk sk-text mid"></div><div class="sk sk-text"></div><div class="sk sk-text short"></div></div>`;
}

export { skeletonCards, skeletonRows, skeletonText };
