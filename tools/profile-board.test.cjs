const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const root = resolve(__dirname, '..');
const script = readFileSync(resolve(root, 'assets/profile-board.js'), 'utf8');

function setup(reduced = false) {
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const timers = new Map(), events = {}, animations = [];
  let timerId = 0, intersection;
  const makeTile = ink => ({
    dataset: { ink },
    style: { setProperty() {} },
    animate(frames, options) {
      assert.ok(options.duration + options.delay < 1100);
      const animation = { cancelled: false, cancel() { this.cancelled = true; } };
      animations.push(animation);
    },
  });
  const tiles = [...html.matchAll(/class="board-cell" data-ink="([a-f])"/g)].map(match => makeTile(match[1]));
  const grid = {
    children: tiles, dataset: {}, style: { setProperty() {} },
    getAnimations: () => animations.filter(animation => !animation.cancelled),
    replaceChildren(...children) { this.children = children; },
  };
  const heading = {}, detail = {};
  const board = {
    querySelector: selector => ({ '.board-grid': grid, '[data-board-heading]': heading, '[data-board-detail]': detail })[selector],
    addEventListener(name, callback) { events[name] = callback; },
  };
  const reduce = { matches: reduced, addEventListener(name, callback) { events.motion = callback; } };
  const document = {
    hidden: false,
    getElementById: () => board,
    createElement: () => makeTile(''),
    addEventListener(name, callback) { events[name] = callback; },
  };
  runInNewContext(script, {
    document, window: { matchMedia: () => reduce },
    setTimeout(callback, delay) { assert.equal(delay, 2000); timers.set(++timerId, callback); return timerId; },
    clearTimeout(id) { timers.delete(id); },
    IntersectionObserver: class {
      constructor(callback) { intersection = callback; }
      observe(target) { assert.equal(target, board); }
    },
  });
  return {
    get tiles() { return grid.children; }, heading, detail,
    enter: visible => intersection([{ isIntersecting: visible }]),
    tick() { assert.equal(timers.size, 1); const [id, callback] = timers.entries().next().value; timers.delete(id); callback(); },
    event: name => events[name](),
    reduce(value) { reduce.matches = value; events.motion(); },
    hide(value) { document.hidden = value; events.visibilitychange(); },
    scheduled: () => timers.size,
    animations: () => animations.length,
    active: () => grid.getAnimations().length,
    colors: () => grid.children.map(tile => tile.dataset.ink).join(''),
    running: () => grid.dataset.running,
  };
}

test('five distinct mosaics and work highlights cycle automatically with one timer', () => {
  const board = setup();
  assert.equal(board.tiles.length, 96);
  assert.equal(board.scheduled(), 0);
  board.enter(true);
  assert.equal(board.animations(), 96);
  assert.equal(board.colors(), [
    'aaaaaaaaaaaa', 'aaaaaaaaaaaa', 'aaaaaaaaaaaa', 'aaaaaaaafaaa',
    'bbbbbbbfffbb', 'bbbbbbdddddb', 'ccccdddddddd', 'eeeeeeeeeeee',
  ].join(''));
  const scenes = new Set(), headings = new Set();
  for (let index = 1; index <= 5; index++) {
    assert.equal(board.tiles.length, index <= 2 ? 96 : 384);
    assert.match(board.colors(), /^[a-l]+$/);
    if (index >= 3) assert.ok(new Set(board.colors()).size >= 8);
    assert.ok(board.detail.textContent.length > 20);
    if (index === 2) assert.equal(board.colors(), ['ffffffffffff', 'bbbbbbbbbbbb', 'ffbbbbbbbbff', 'fffbffffbfff', 'ffbbbbbbbbff', 'fffbffffbfff', 'fffbffffbfff', 'dddddddddddd'].join(''));
    scenes.add(board.colors()); headings.add(board.heading.textContent);
    board.tick();
  }
  assert.equal(scenes.size, 5);
  assert.equal(headings.size, 5);
  assert.equal(board.heading.textContent, '2 GB → 190 MB.');
  board.enter(true);
  board.enter(true);
  assert.equal(board.scheduled(), 1);
});

test('autoplay waits offscreen, in hidden tabs, and while hovered or keyboard focused', () => {
  const board = setup();
  board.enter(true);
  board.event('mouseenter');
  assert.equal(board.scheduled(), 0);
  assert.equal(board.running(), 'false');
  board.event('focus');
  board.event('mouseleave');
  assert.equal(board.scheduled(), 0);
  board.event('blur');
  assert.equal(board.scheduled(), 1);
  assert.equal(board.running(), 'true');
  board.hide(true);
  assert.equal(board.scheduled(), 0);
  board.hide(false);
  assert.equal(board.scheduled(), 1);
  board.enter(false);
  assert.equal(board.scheduled(), 0);
  board.enter(true);
  assert.equal(board.scheduled(), 1);
});

test('reduced motion disables autoplay and cancels active tile animations', () => {
  const staticBoard = setup(true);
  staticBoard.enter(true);
  assert.equal(staticBoard.animations(), 0);
  assert.equal(staticBoard.scheduled(), 0);
  assert.equal(staticBoard.heading.textContent, '2 GB → 190 MB.');
  const board = setup();
  board.enter(true);
  assert.equal(board.active(), 96);
  board.reduce(true);
  assert.equal(board.active(), 0);
  assert.equal(board.scheduled(), 0);
  board.reduce(false);
  assert.equal(board.scheduled(), 1);
});

test('pages without a board do not initialize the effect', () => {
  assert.doesNotThrow(() => runInNewContext(script, { document: { getElementById: () => null } }));
});
