(() => {
  const mark = document.getElementById('nav-brand-mark');
  if (!mark) return;
  const brand = mark.closest('a');
  const parts = mark.querySelectorAll('.fold-part');
  const reduce = window.matchMedia('(prefers-reduced-motion:reduce)');
  const offsets = [[-10, -10], [10, -10], [-10, 10], [10, 10]];
  function stop() {
    parts.forEach(part => part.getAnimations().forEach(animation => animation.cancel()));
  }
  function play() {
    stop();
    if (reduce.matches) return;
    parts.forEach((part, index) => part.animate([
      { transform: `translate(${offsets[index][0]}px,${offsets[index][1]}px) rotate(${index % 2 ? 25 : -25}deg)`, opacity: 0 },
      { transform: 'translate(0,0) rotate(0)', opacity: 1 },
    ], { duration: 900, delay: index * 75, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
  }
  brand.addEventListener('mouseenter', play);
  brand.addEventListener('focus', play);
  const image = parts[0];
  if (image.complete) play();
  else image.addEventListener('load', play, { once: true });
  reduce.addEventListener('change', () => { if (reduce.matches) stop(); });
})();
