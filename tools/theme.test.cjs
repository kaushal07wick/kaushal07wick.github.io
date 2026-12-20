const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const root = resolve(__dirname, '..');
const script = readFileSync(resolve(root, 'assets/theme.js'), 'utf8');

function page(saved, blocked = false) {
  const documentRoot = { dataset: {} }, meta = {}, events = {};
  let ready = false;
  const attributes = {};
  const button = {
    hidden: true,
    setAttribute(name, value) { attributes[name] = value; },
    getAttribute(name) { return attributes[name]; },
    addEventListener(name, callback) { events[name] = callback; },
  };
  const context = {
    document: {
      documentElement: documentRoot,
      querySelectorAll: () => ready ? [button] : [],
      querySelector: () => meta,
      addEventListener(name, callback) { events[name] = callback; },
    },
    localStorage: {
      getItem() { if (blocked) throw new Error('Storage unavailable'); return saved; },
      setItem(key, value) { if (blocked) throw new Error('Storage unavailable'); assert.equal(key, 'theme'); saved = value; },
    },
  };
  runInNewContext(script, context);
  return { root: documentRoot, button, meta, saved: () => saved, click: () => events.click(), load() { ready = true; events.DOMContentLoaded(); } };
}

test('theme switches accessibly, persists, and restores before page content loads', () => {
  const light = page(null);
  assert.equal(light.root.dataset.theme, 'light');
  light.load();
  assert.equal(light.button.hidden, false);
  assert.equal(light.button.getAttribute('aria-label'), 'Switch to dark theme');
  light.click();
  assert.equal(light.root.dataset.theme, 'dark');
  assert.equal(light.button.getAttribute('aria-pressed'), 'true');
  assert.equal(light.meta.content, '#000000');
  assert.equal(light.saved(), 'dark');
  const next = page(light.saved());
  assert.equal(next.root.dataset.theme, 'dark');
  next.load();
  assert.equal(next.button.getAttribute('aria-label'), 'Switch to light theme');
  next.click();
  assert.equal(next.root.dataset.theme, 'light');
  assert.equal(next.meta.content, '#faf9f5');
  assert.equal(next.saved(), 'light');
});

test('invalid or unavailable storage does not break the theme switch', () => {
  assert.equal(page('unexpected-value').root.dataset.theme, 'light');
  const blocked = page(null, true);
  blocked.load();
  assert.doesNotThrow(() => blocked.click());
  assert.equal(blocked.root.dataset.theme, 'dark');
});

test('current pages include the theme controls and both Fuji images', () => {
  for (const file of ['index.html', 'blog.html', 'blog-post.html', 'blog/cctv-face-recognition/index.html', 'blog/osmogrep/index.html', 'blog/image-scraping/index.html', 'blog/testing/index.html']) {
    const html = readFileSync(resolve(root, file), 'utf8');
    assert.ok(html.includes('/assets/theme.js?v=3'), file);
    assert.ok(html.includes('/assets/theme.css?v=5'), file);
    assert.equal([...html.matchAll(/data-theme-toggle/g)].length, 1, file);
  }
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /<img [^>]*src="[^"]*hero-options/);
  for (const variant of ['day', 'night', 'day-portrait', 'night-portrait']) {
    const file = `assets/hero-options/fuji-${variant}.webp`;
    assert.ok(html.includes(`url('/${file}')`), file);
    assert.ok(existsSync(resolve(root, file)), file);
  }
});
