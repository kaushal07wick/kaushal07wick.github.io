(() => {
  const footer = document.querySelector('[data-footer-interactive]');
  if (!footer) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = typeof IntersectionObserver !== 'function';
  let running = false, frame = 0, x = 0, y = 0, targetX = 0, targetY = 0;
  function draw() {
    frame = 0;
    if (!running) return;
    x += (targetX - x) * .14;
    y += (targetY - y) * .14;
    if (Math.abs(targetX - x) < .03) x = targetX;
    if (Math.abs(targetY - y) < .03) y = targetY;
    footer.style.setProperty('--sand-x', x.toFixed(2) + 'px');
    footer.style.setProperty('--sand-y', y.toFixed(2) + 'px');
    if (x !== targetX || y !== targetY) frame = requestAnimationFrame(draw);
  }
  function schedule() {
    if (running && !frame) frame = requestAnimationFrame(draw);
  }
  function sync() {
    running = visible && !document.hidden && !reduce.matches;
    footer.dataset.sceneRunning = String(running);
    if (!running) {
      cancelAnimationFrame(frame); frame = 0;
      x = y = targetX = targetY = 0;
      footer.style.setProperty('--sand-x', '0px');
      footer.style.setProperty('--sand-y', '0px');
    }
  }
  footer.addEventListener('pointermove', event => {
    if (!running || event.pointerType === 'touch') return;
    const rect = footer.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    targetX = Math.max(-.5, Math.min(.5, (event.clientX - rect.left) / rect.width - .5)) * -64;
    targetY = Math.max(-.5, Math.min(.5, (event.clientY - rect.top) / rect.height - .5)) * -32;
    schedule();
  }, { passive: true });
  footer.addEventListener('pointerleave', () => { targetX = targetY = 0; schedule(); });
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
