// Кнопки HTML-страниц ошибок: назад в истории и повтор текущей страницы
document.querySelectorAll('[data-back]').forEach((el) => el.addEventListener('click', () => window.history.back()));
document.querySelectorAll('[data-retry]').forEach((el) => el.addEventListener('click', () => window.location.reload()));
