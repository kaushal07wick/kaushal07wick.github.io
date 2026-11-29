(() => {
  const board = document.getElementById('profile-board');
  if (!board) return;
  const grid = board.querySelector('.board-grid');
  const heading = board.querySelector('[data-board-heading]');
  const detail = board.querySelector('[data-board-detail]');
  const reduce = window.matchMedia('(prefers-reduced-motion:reduce)');
  const frames = [
  {
    "heading": "2 GB → 190 MB.",
    "detail": "Optimized production inference. Still running at 70 FPS.",
    "rows": [
      "aaaaaaaaaaaa",
      "aaaaaaaaaaaa",
      "aaaaaaaaaaaa",
      "aaaaaaaafaaa",
      "bbbbbbbfffbb",
      "bbbbbbdddddb",
      "ccccdddddddd",
      "eeeeeeeeeeee"
    ]
  },
  {
    "heading": "24+ streams. 6 edge nodes.",
    "detail": "Distributed inference for concurrent live video streams.",
    "rows": [
      "ffffffffffff",
      "bbbbbbbbbbbb",
      "ffbbbbbbbbff",
      "fffbffffbfff",
      "ffbbbbbbbbff",
      "fffbffffbfff",
      "fffbffffbfff",
      "dddddddddddd"
    ]
  },
  {
    "heading": "Native apps for everyday use.",
    "detail": "Antimatter, Vibe Notch, and Folio. Native desktop tools.",
    "rows": [
      "ddiccichfijgggjigciiciid",
      "dcccccjhjjggggfjjhcccccd",
      "ckgckggjgggggggggjggckgc",
      "ddgccgghgggfggggghggccgd",
      "ddiccichgijgggjigciiciid",
      "dcccccjhjjbbbbbjjhcccccd",
      "ckgckggjgggbcbgggjggckgc",
      "ddicciihiiiblbiiihiiccid",
      "ddiccichiijbfbjiiciiciid",
      "dcccccjhjjlfllljjhcccccd",
      "ckickiijiiflllffijiickic",
      "ddicciihiflllfllihiiccid",
      "ddicciihflllflllfhiiccid",
      "ddicciihlflflllflhiiccid",
      "kkikkiikllflllfllkiikkik",
      "ddiccilhlflllflllhliccid"
    ],
    "motion": "bamboo"
  },
  {
    "heading": "A coding agent, in Rust.",
    "detail": "OsmoGrep: real edits, shell commands, tests, and reviewable diffs.",
    "rows": [
      "cccccccccccccccccccccccc",
      "ccccccccccccccccfffccccc",
      "bbbbbbbbbbbbbbbfffffbbbb",
      "bbbbbbbbbbbbbbbfffffbbbb",
      "aaaaaaaaaaaaaaagggggaaaa",
      "aaaeaaaaaaaaaaagggggaaaa",
      "aaeeeeaaaaaaaaaagggaaaaa",
      "heeeeeehiiiiiiiiiiiiiiii",
      "ddeeeedciiiiiiiiikkiiiii",
      "ddeeeedchhhhiiiiggiiiiii",
      "ddddddcjjjjjjfjjkjkjkkkk",
      "ddddddcjjjjjffjgjggjjjjj",
      "dddddckkkjjeeeejkkjkjjjj",
      "dddddcdddddddddggdggdddd",
      "ddddcdddddkkkkkkdkkdkkkk",
      "ddddcddddddddddddddddddd"
    ],
    "motion": "tide"
  },
  {
    "heading": "From idea to production.",
    "detail": "Customer-facing ML systems, from deployment to daily operation.",
    "rows": [
      "eeeeeeeeleeeeeeeeeeeeeee",
      "eeleeeeeeeeeeeeeefeeeeee",
      "eeeeeeeeeeeeeeeeefeeeeee",
      "eeeeeeeeeeeeleeeeffeeeee",
      "eeeeeeeeeeeeeeeeeefffddd",
      "ddddeeedddeeeeedddeedddd",
      "dddddjjjdjjjgjjjdddddiii",
      "ccccdddbgbjjkjjbgbdddigi",
      "cgcddddbabjkkgjbabccciii",
      "cccciiiidjjkgkjjdcgcgiii",
      "ccccigigdjkgkkgjdcccciai",
      "cacaiiiidjgkkgkjdcccciii",
      "cccciiiidgkkgkkgdcacaiii",
      "cccciaiadkkgkkgkdccccigi",
      "cgcgiiiidkgkkgkkdcccciii",
      "cccciiiidgkkgkkgdcccciii"
    ],
    "motion": "lanterns"
  }
];
  let frame = 0, visible = false, started = false, hovered = false, focused = false, timer;

  function paint(animate) {
    grid.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    const scene = frames[frame];
    const cols = scene.rows[0].length, rows = scene.rows.length;
    const colors = scene.rows.join('');
    grid.style.setProperty('--mosaic-cols', cols);
    grid.style.setProperty('--mosaic-rows', rows);
    grid.dataset.detailed = String(cols > 12);
    if (grid.children.length !== colors.length) grid.replaceChildren(...Array.from({ length: colors.length }, () => {
      const tile = document.createElement('span');
      tile.className = 'board-cell';
      return tile;
    }));
    [...grid.children].forEach((tile, index) => {
      const col = index % cols, row = Math.floor(index / cols), ink = colors[index];
      tile.dataset.ink = ink;
      tile.dataset.glow = String((scene.motion === 'tide' && row >= 8 && 'fgk'.includes(ink)) || (scene.motion === 'lanterns' && row > 5 && 'ag'.includes(ink)));
      tile.style.setProperty('--glow-delay', `${((col + row) % 5) * -.4}s`);
      let from = 'rotateY(-90deg) scale(.85)', delay = col * 22 + row * 24;
      if (scene.motion === 'bamboo') { from = 'rotateX(-80deg) translateY(8px)'; delay = col * 13 + (rows - row - 1) * 8; }
      if (scene.motion === 'tide') { from = 'rotateX(-65deg) translateY(6px)'; delay = Math.abs(col - (cols - 1) / 2) * 18 + row * 12; }
      if (scene.motion === 'lanterns') { from = 'translateY(10px) scale(.7)'; delay = (col + rows - row - 1) * 11; }
      if (animate && !reduce.matches) tile.animate([
        { transform: from, opacity: 0 },
        { transform: 'rotateX(0) rotateY(0) translateY(0) scale(1)', opacity: 1 },
      ], {
        duration: 520, delay,
        easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards',
      });
    });
    heading.textContent = scene.heading;
    detail.textContent = scene.detail;
  }

  function schedule() {
    clearTimeout(timer);
    const running = visible && !document.hidden && !hovered && !focused && !reduce.matches;
    grid.dataset.running = String(running);
    if (running) timer = setTimeout(() => {
      frame = (frame + 1) % frames.length;
      paint(true);
      schedule();
    }, 2000);
  }

  board.addEventListener('mouseenter', () => { hovered = true; schedule(); });
  board.addEventListener('mouseleave', () => { hovered = false; schedule(); });
  board.addEventListener('focus', () => { focused = true; schedule(); });
  board.addEventListener('blur', () => { focused = false; schedule(); });
  reduce.addEventListener('change', () => { if (reduce.matches) paint(false); schedule(); });
  document.addEventListener('visibilitychange', schedule);
  const observer = new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting);
    if (visible && !started) { paint(true); started = true; }
    schedule();
  }, { threshold: .2 });
  observer.observe(board);
  schedule();
})();
