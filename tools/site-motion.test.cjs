const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const source = readFileSync(resolve(__dirname, '../assets/site-motion.js'), 'utf8');

function setup(reduced = false, library = true) {
  const events = {}, frames = new Map(), values = {}, classes = new Set(), instances = [], media = {};
  let rect = { top: 0, height: 1000 }, next = 0;
  const hero = { getBoundingClientRect: () => rect, style: { setProperty(name, value) { values[name] = value; } } };
  const document = {
    hidden: false,
    documentElement: { classList: { toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); } } },
    querySelector: () => hero,
    addEventListener(name, callback) { events[name] = callback; },
  };
  const window = { addEventListener(name, callback) { events[name] = callback; } };
  if (library) window.Lenis = class {
    constructor(options) { this.options = options; instances.push(this); }
    destroy() { this.destroyed = true; }
  };
  runInNewContext(source, {
    window, document,
    matchMedia(query) {
      const state = { matches: query.includes('reduced') ? reduced : false, addEventListener(name, callback) { this.change = callback; } };
      media[query] = state; return state;
    },
    requestAnimationFrame(callback) { frames.set(++next, callback); return next; },
    cancelAnimationFrame(id) { frames.delete(id); },
  });
  return {
    values, classes, instances, frames,
    flush() { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback()); },
    scroll(top) { rect = { ...rect, top }; events.scroll(); },
    reduce(value) { const m = media['(prefers-reduced-motion: reduce)']; m.matches = value; m.change(); },
    mobile(value) { const m = media['(max-width:800px)']; m.matches = value; m.change(); },
    hide(value) { document.hidden = value; events.visibilitychange(); },
  };
}

test('parallax uses one scheduled frame, clamps travel, and moves scenery slower than the page', () => {
  const page = setup();
  assert.equal(page.instances.length, 1);
  assert.equal(page.instances[0].options.autoRaf, true);
  assert.equal(page.instances[0].options.syncTouch, false);
  assert.equal(page.instances[0].options.anchors.offset, -88);
  page.scroll(-500); page.scroll(-600); page.scroll(-700);
  assert.equal(page.frames.size, 1);
  page.flush();
  assert.equal(page.values['--hero-image-y'], '112.00px');
  assert.equal(page.values['--hero-copy-y'], '31.50px');
  page.scroll(-4000); page.flush();
  assert.equal(page.values['--hero-image-y'], '160.00px');
  page.mobile(true); page.flush();
  assert.equal(page.values['--hero-image-y'], '80.00px');
});

test('reduced motion destroys smoothing, resets depth, and avoids animation work', () => {
  const page = setup();
  page.scroll(-400); page.flush();
  page.reduce(true);
  assert.equal(page.instances[0].destroyed, true);
  assert.equal(page.classes.has('cinematic-motion'), false);
  assert.equal(page.values['--hero-image-y'], '0px');
  page.scroll(-800);
  assert.equal(page.frames.size, 0);
  page.reduce(false);
  assert.equal(page.instances.length, 2);
  assert.equal(page.classes.has('cinematic-motion'), true);
  const still = setup(true);
  assert.equal(still.instances.length, 0);
  assert.equal(still.frames.size, 0);
});

test('native scrolling remains available without the CDN and hidden tabs stop scheduling depth work', () => {
  const page = setup(false, false);
  page.scroll(-200); page.flush();
  assert.equal(page.values['--hero-image-y'], '32.00px');
  page.scroll(-300); page.hide(true);
  assert.equal(page.frames.size, 0);
  page.scroll(-500);
  assert.equal(page.frames.size, 0);
  page.hide(false); page.flush();
  assert.equal(page.values['--hero-image-y'], '80.00px');
  assert.doesNotThrow(() => runInNewContext(source, { document: { querySelector: () => null } }));
});
