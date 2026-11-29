(() => {
  const footer = document.querySelector('.site-footer');
  if (!footer) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = typeof IntersectionObserver !== 'function';
  function sync() {
    footer.dataset.sceneRunning = String(visible && !document.hidden && !reduce.matches);
  }
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      sync();
    }, { threshold: 0 }).observe(footer);
  }
  document.addEventListener('visibilitychange', sync);
  reduce.addEventListener('change', sync);
  sync();
})();
