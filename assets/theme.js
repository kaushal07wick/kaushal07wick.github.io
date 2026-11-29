(() => {
  const root = document.documentElement;
  let saved;
  try { saved = localStorage.getItem('theme'); } catch {}

  function apply(theme, persist = false) {
    const dark = theme === 'dark';
    root.dataset.theme = dark ? 'dark' : 'light';
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      button.setAttribute('aria-pressed', String(dark));
      button.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#000000' : '#faf9f5';
    if (persist) {
      try { localStorage.setItem('theme', root.dataset.theme); } catch {}
    }
  }

  apply(saved);
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      button.hidden = false;
      button.addEventListener('click', () => apply(root.dataset.theme === 'dark' ? 'light' : 'dark', true));
    });
    apply(root.dataset.theme);
  });
})();
