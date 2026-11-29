const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const script = readFileSync(resolve(__dirname, '../assets/logo-brand.js'), 'utf8');

function setup(reduced = false, loaded = true) {
  const animations = [], events = {};
  const parts = Array.from({ length: 4 }, () => ({
    complete: loaded,
    addEventListener(name, callback) { events[name] = callback; },
    getAnimations() { return animations.filter(a => a.target === this && !a.cancelled); },
    animate(frames, options) {
      assert.equal(options.duration, 900);
      assert.equal(options.fill, 'backwards');
      animations.push({ target: this, frames, options, cancelled: false, cancel() { this.cancelled = true; } });
    },
  }));
  const brand = { addEventListener(name, callback) { events[name] = callback; } };
  const mark = { querySelectorAll: () => parts, closest: () => brand };
  const reduce = { matches: reduced, addEventListener(name, callback) { events.motion = callback; } };
  runInNewContext(script, { document: { getElementById: () => mark }, window: { matchMedia: () => reduce } });
  return { events, animations, active: () => animations.filter(a => !a.cancelled), reduce() { reduce.matches = true; events.motion(); } };
}

test('four original logo quarters assemble on load and replay without overlap', () => {
  const logo = setup(false, false);
  assert.equal(logo.animations.length, 0);
  logo.events.load();
  assert.equal(logo.active().length, 4);
  assert.deepEqual(logo.active().map(a => a.options.delay), [0, 75, 150, 225]);
  assert.equal(new Set(logo.active().map(a => a.frames[0].transform)).size, 4);
  logo.events.mouseenter();
  logo.events.focus();
  assert.equal(logo.active().length, 4);
  assert.equal(logo.animations.length, 12);
});

test('reduced motion suppresses and cancels the assembled logo animation', () => {
  const still = setup(true);
  still.events.focus();
  assert.equal(still.animations.length, 0);
  const moving = setup();
  moving.reduce();
  assert.equal(moving.active().length, 0);
  moving.events.mouseenter();
  assert.equal(moving.animations.length, 4);
});

test('pages without the logo initialize no listeners', () => {
  assert.doesNotThrow(() => runInNewContext(script, { document: { getElementById: () => null } }));
});
