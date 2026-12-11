// Плавное появление элементов при прокрутке; при reduced motion или без IntersectionObserver элементы видны сразу
let observer = null;

function getObserver() {
  if (observer || typeof IntersectionObserver === 'undefined') return observer;
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.08 });
  return observer;
}

function observeReveals(rootElement) {
  if (!rootElement) return;
  const targets = [...rootElement.querySelectorAll('.reveal:not(.in)')];
  const obs = getObserver();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!obs || reduce) {
    targets.forEach((el) => el.classList.add('in'));
    return;
  }
  targets.forEach((el) => obs.observe(el));
}

export { observeReveals };
