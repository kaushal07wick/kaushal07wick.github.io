const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const source = readFileSync(resolve(__dirname, '../assets/site-motion.js'), 'utf8');

function setup(reduced = false, theme = 'light') {
  const events = {}, frames = new Map(), values = {}, classes = new Set(), media = {};
  let rect = { top: 0, height: 1000 }, next = 0;
  let clock = 0;
  const dialog = { open: false };
  const card = {
    getBoundingClientRect: () => ({ top: 1200 + rect.top, bottom: 1600 + rect.top, height: 400 }),
    style: { setProperty(name, value) { values[name] = value; } },
  };
  const loads = [];
  class Image {
    dataset = {};
    classList = new Set();
    set src(url) { loads.push(url); }
    get src() { return loads.at(-1); }
    getAttribute(name) { return this[name]; }
  }
  const scenery = { style: {}, append(image) { this.image = image; } };
  const toggle = { addEventListener(name, callback) { events[name] = callback; } };
  const hero = {
    querySelector: () => scenery,
    getBoundingClientRect: () => rect,
    style: { setProperty(name, value) { values[name] = value; } },
  };
  const document = {
    hidden: false,
    documentElement: { dataset: { theme }, scrollHeight: 3000, classList: { toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); } } },
    querySelector: selector => selector === '.cover' ? hero : toggle,
    querySelectorAll: () => [card],
    getElementById: () => dialog,
    addEventListener(name, callback) { events[name] = callback; },
  };
  const window = {
    innerHeight: 1000, scrollY: 0,
    scrollTo(x, y) { this.scrollY = y; },
    addEventListener(name, callback) { events[name] = callback; },
  };
  runInNewContext(source, {
    window, document, Image, performance: { now: () => clock },
    matchMedia(query) {
      const state = { matches: query.includes('reduced') ? reduced : false, addEventListener(name, callback) { this.change = callback; } };
      media[query] = state; return state;
    },
    requestAnimationFrame(callback) { frames.set(++next, callback); return next; },
    cancelAnimationFrame(id) { frames.delete(id); },
  });
  return {
    values, classes, frames, events, dialog, window, scenery, loads,
    portrait() { const m = media['(max-aspect-ratio:4/5)']; m.matches = true; m.change(); },
    flush(ms = 0) {
      clock += ms;
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach(callback => callback());
    },
    wheel(deltaY, options = {}) {
      let prevented = false;
      events.wheel({ deltaY, cancelable: true, preventDefault() { prevented = true; }, ...options });
      return prevented;
    },
    scroll(top) { rect = { ...rect, top }; events.scroll(); },
    reduce(value) { const m = media['(prefers-reduced-motion: reduce)']; m.matches = value; m.change(); },
    mobile(value) { const m = media['(max-width:800px)']; m.matches = value; m.change(); },
    hide(value) { document.hidden = value; events.visibilitychange(); },
  };
}

test('the hero keeps its first layer and requests the other only once before fading', () => {
  const page = setup();
  assert.equal(page.scenery.style.backgroundImage, 'var(--day)');
  assert.deepEqual(page.loads, []);
  page.events.pointerenter();
  page.events.focus();
  page.events.click();
  assert.deepEqual(page.loads, ['/assets/hero-options/fuji-night.webp']);
  assert.equal(page.scenery.image.classList.has('ready'), false);
  page.scenery.image.onload();
  assert.equal(page.scenery.image.classList.has('ready'), true);

  const dark = setup(false, 'dark');
  dark.portrait();
  assert.equal(dark.scenery.style.backgroundImage, 'var(--night)');
  assert.deepEqual(dark.loads, []);
  dark.events.click();
  assert.deepEqual(dark.loads, ['/assets/hero-options/fuji-day-portrait.webp']);
});

test('parallax uses one scheduled frame, clamps travel, and moves scenery slower than the page', () => {
  const page = setup();
  page.scroll(-500); page.scroll(-600); page.scroll(-700);
  assert.equal(page.frames.size, 1);
  page.flush();
  assert.equal(page.frames.size, 0);
  assert.equal(page.values['--hero-image-y'], '112.00px');
  assert.equal(page.values['--hero-copy-y'], '31.50px');
  assert.equal(page.values['--art-y'], '-1.43%');
  page.scroll(-1100); page.flush();
  assert.equal(page.values['--art-y'], '1.43%');
  page.scroll(-4000); page.flush();
  assert.equal(page.values['--hero-image-y'], '160.00px');
  page.mobile(true); page.flush();
  assert.equal(page.values['--hero-image-y'], '80.00px');
});

test('reduced motion resets depth and avoids animation work', () => {
  const page = setup();
  page.scroll(-400); page.flush();
  page.reduce(true);
  assert.equal(page.classes.has('cinematic-motion'), false);
  assert.equal(page.values['--hero-image-y'], '0px');
  page.scroll(-800);
  assert.equal(page.frames.size, 0);
  page.reduce(false);
  assert.equal(page.classes.has('cinematic-motion'), true);
  const still = setup(true);
  assert.equal(still.frames.size, 0);
});

test('wheel bursts glide to the combined target within 100 ms without idle frames', () => {
  const page = setup();
  page.flush();
  assert.equal(page.wheel(240), true);
  page.wheel(240);
  assert.equal(page.frames.size, 1);
  page.flush(16);
  assert.ok(page.window.scrollY > 0 && page.window.scrollY < 480);
  page.wheel(12);
  page.flush(80);
  assert.equal(page.window.scrollY, 492);
  assert.equal(page.frames.size, 0);
  page.wheel(120);
  page.wheel(-120);
  page.flush(80);
  assert.equal(page.window.scrollY, 372);
  page.wheel(3000); page.flush(80);
  assert.equal(page.window.scrollY, 2000);
});

test('fine input, zoom, dialogs and reduced motion remain native and interrupt gliding', () => {
  const page = setup();
  page.flush();
  assert.equal(page.wheel(12), false);
  for (const options of [{ ctrlKey: true }, { deltaX: 20 }, { cancelable: false }, { deltaMode: 1 }]) {
    assert.equal(page.wheel(120, options), false);
  }
  page.wheel(120);
  page.dialog.open = true;
  page.flush(16);
  assert.equal(page.wheel(120), false);
  page.dialog.open = false;
  page.wheel(120);
  page.events.pointerdown();
  page.flush(50);
  assert.equal(page.window.scrollY, 0);
  page.wheel(120);
  page.reduce(true);
  assert.equal(page.wheel(120), false);
  assert.equal(page.frames.size, 0);
});

test('hidden tabs stop scheduling depth work', () => {
  const page = setup();
  assert.doesNotMatch(readFileSync(resolve(__dirname, '../index.html'), 'utf8'), /lenis|fonts\.googleapis/i);
  page.scroll(-200); page.flush();
  assert.equal(page.values['--hero-image-y'], '32.00px');
  page.scroll(-300); page.wheel(240); page.hide(true);
  assert.equal(page.frames.size, 0);
  page.scroll(-500);
  assert.equal(page.frames.size, 0);
  page.hide(false); page.flush();
  assert.equal(page.values['--hero-image-y'], '80.00px');
  assert.doesNotThrow(() => runInNewContext(source, { document: { querySelector: () => null } }));
});
