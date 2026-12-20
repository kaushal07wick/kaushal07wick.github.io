(() => {
  const hero = document.querySelector('.cover');
  if (!hero) return;
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width:800px)');
  const cards = [...document.querySelectorAll('.project-card')];
  const dialog = document.getElementById('projectDialog');
  let frame = 0, previous = -1;
  let glide = 0, target = 0, lastFrame = 0, deadline = 0;

  // Keep the first landscape visible until the other one is ready to fade in.
  const scenery = hero.querySelector('.hero-scenery');
  if (scenery) {
    const dark = root.dataset.theme === 'dark';
    scenery.style.backgroundImage = dark ? 'var(--night)' : 'var(--day)';
    const alternate = new Image();
    alternate.alt = '';
    alternate.dataset.theme = dark ? 'light' : 'dark';
    scenery.append(alternate);
    const portrait = matchMedia('(max-aspect-ratio:4/5)');
    function loadAlternate() {
      const name = dark ? 'day' : 'night';
      const url = `/assets/hero-options/fuji-${name}${portrait.matches ? '-portrait' : ''}.webp`;
      if (alternate.getAttribute('src') !== url) alternate.src = url;
    }
    alternate.onload = () => alternate.classList.add('ready');
    alternate.onerror = () => {
      alternate.classList.remove('ready');
      alternate.removeAttribute('src');
    };
    const toggle = document.querySelector('[data-theme-toggle]');
    toggle.addEventListener('pointerenter', loadAlternate, { once: true });
    toggle.addEventListener('focus', loadAlternate, { once: true });
    toggle.addEventListener('click', loadAlternate);
    portrait.addEventListener('change', () => { if (alternate.src) loadAlternate(); });
  }

  function stopGlide() {
    cancelAnimationFrame(glide);
    glide = 0;
  }

  function step() {
    if (dialog?.open) return stopGlide();
    const now = performance.now();
    const t = Math.min(1, (now - lastFrame) / (deadline - lastFrame));
    window.scrollTo(0, target - (target - window.scrollY) * (1 - t) ** 3);
    lastFrame = now;
    glide = t < 1 ? requestAnimationFrame(step) : 0;
  }

  // Ease large wheel steps. Leave fine scrolling, gestures and dialog input native.
  function wheel(event) {
    const delta = event.deltaY;
    if (reduce.matches || document.hidden || dialog?.open || event.defaultPrevented || !event.cancelable ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.deltaX || event.deltaMode ||
        !delta || (!glide && Math.abs(delta) < 48)) return stopGlide();

    event.preventDefault();
    const now = performance.now();
    if (!glide || (target - window.scrollY) * delta < 0) target = window.scrollY;
    target = Math.max(0, Math.min(root.scrollHeight - window.innerHeight, target + delta));
    deadline = now + 68;
    if (!glide) {
      lastFrame = now;
      glide = requestAnimationFrame(step);
    }
  }

  function draw() {
    frame = 0;
    if (reduce.matches || document.hidden) return;
    const rect = hero.getBoundingClientRect();
    const distance = Math.min(rect.height, Math.max(0, -rect.top));
    const viewport = window.innerHeight;
    const bounds = cards.map(card => card.getBoundingClientRect());
    bounds.forEach(({ top, bottom, height }, index) => {
      if (bottom <= 0 || top >= viewport) return;
      const progress = (viewport - top) / (height + viewport);
      cards[index].style.setProperty('--art-y', `${((progress - .5) * 10).toFixed(2)}%`);
    });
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
    stopGlide();
    cancelAnimationFrame(frame); frame = 0; previous = -1;
    root.classList.toggle('cinematic-motion', !reduce.matches);
    hero.style.setProperty('--hero-image-y', '0px');
    hero.style.setProperty('--hero-copy-y', '0px');
    schedule();
  }
  window.addEventListener('wheel', wheel, { passive: false });
  window.addEventListener('pointerdown', stopGlide, { passive: true });
  window.addEventListener('keydown', stopGlide);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', () => { previous = -1; schedule(); }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopGlide(); cancelAnimationFrame(frame); frame = 0; }
    else schedule();
  });
  reduce.addEventListener('change', configure);
  mobile.addEventListener('change', () => { previous = -1; schedule(); });
  configure();
})();
