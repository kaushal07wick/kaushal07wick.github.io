(() => {
  const hero = document.querySelector('.cover');
  if (!hero) return;
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width:800px)');
  let lenis = null, frame = 0, previous = -1;
  function draw() {
    frame = 0;
    if (reduce.matches || document.hidden) return;
    const rect = hero.getBoundingClientRect();
    const distance = Math.min(rect.height, Math.max(0, -rect.top));
    if (distance === previous) return;
    previous = distance;
    const speed = mobile.matches ? .08 : .16;
    hero.style.setProperty('--hero-image-y', `${(distance * speed).toFixed(2)}px`);
    hero.style.setProperty('--hero-copy-y', `${(distance * .045).toFixed(2)}px`);
  }
  function schedule() {
    if (!frame && !reduce.matches && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function configure() {
    if (lenis) { lenis.destroy(); lenis = null; }
    cancelAnimationFrame(frame); frame = 0; previous = -1;
    root.classList.toggle('cinematic-motion', !reduce.matches);
    hero.style.setProperty('--hero-image-y', '0px');
    hero.style.setProperty('--hero-copy-y', '0px');
    if (!reduce.matches && typeof window.Lenis === 'function') lenis = new window.Lenis({ autoRaf: true, lerp: .09, smoothWheel: true, syncTouch: false, anchors: { offset: -88 } });
    schedule();
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', () => { previous = -1; schedule(); }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else schedule();
  });
  reduce.addEventListener('change', configure);
  mobile.addEventListener('change', () => { previous = -1; schedule(); });
  configure();
})();
