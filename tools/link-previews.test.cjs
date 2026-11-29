const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const root = resolve(__dirname, '..');
const source = readFileSync(resolve(root, 'assets/site-fx.js'), 'utf8');
const script = source.slice(source.indexOf('  (function () {', source.indexOf('// ---------- link hover preview')), source.indexOf('  // ---------- easter eggs'));

function page({ imagesReady = true } = {}) {
  const events = {}, timers = new Map();
  let next = 0;
  function element() {
    const classes = new Set(), handlers = {}, attributes = {};
    return {
      children: [], dataset: {}, style: {}, complete: imagesReady, naturalWidth: imagesReady ? 640 : 0,
      classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
      setAttribute: (k, v) => { attributes[k] = v; }, getAttribute: k => attributes[k], hasAttribute: k => k in attributes,
      addEventListener: (k, f) => { handlers[k] = f; }, emit: (k, e) => handlers[k]?.(e),
      replaceChildren() { this.children = []; }, append(...nodes) { this.children.push(...nodes); }, prepend(node) { this.children.unshift(node); },
      remove() { this.removed = true; }, closest() { return this.project || null; },
      getBoundingClientRect: () => ({ left: 980, top: 500, bottom: 530 }),
    };
  }
  function link(url, project) { const a = element(); a.setAttribute('href', url); a.project = project; return a; }
  const project = { dataset: { poster: '/assets/projects/osmogrep-cli-poster.jpg', img: '/wrong.gif' } };
  const links = [link('https://github.com/kaushal07wick/OsmoGrep', project), link('https://www.wiredleap.ai'), link('https://unknown.example'), link('javascript:alert(1)'), link('#work'), link('https://smallest.ai'), link('https://lancedb.com'), link('https://github.com/kaushal07wick/'), link('https://twitter.com/ofcboogeyman'), link('https://linkedin.com/in/11kaushalkumar')];
  links[3].setAttribute('data-preview', '');
  links[9].setAttribute('data-preview-skip', '');
  const card = element(), document = { getElementById: () => card, createElement: element, querySelectorAll: () => links, documentElement: { clientWidth: 1100 } };
  const context = {
    window: {}, document, URL, location: new URL('http://localhost:4321/'), innerHeight: 800,
    addEventListener: (k, f) => { events[k] = f; },
    setTimeout(f) { timers.set(++next, f); return next; }, clearTimeout: id => timers.delete(id),
  };
  runInNewContext(script, context);
  return { card, links, context, events, timers,
    hover(i) { links[i].emit('mouseenter'); for (const [id, f] of timers) { timers.delete(id); f(); } },
    image() { return card.children.find(x => x.className === 'lc-img'); },
  };
}

test('project previews use their already-local poster, without screenshot or favicon requests', () => {
  const p = page();
  assert.equal(p.card.children.length, 0);
  p.hover(0);
  assert.equal(p.image().src, '/assets/projects/osmogrep-cli-poster.jpg');
  assert.equal(p.card.children.at(-1).textContent, 'github.com');
  assert.equal(p.card.classList.contains('show'), true);
  assert.equal(p.card.style.left, '788px');
  assert.ok(Number.parseFloat(p.card.style.top) >= 12);
  assert.doesNotMatch(script, /\/api\/shot|\/cms\/shot|google\.com|new Image|fetch\(/);
});

test('unavailable images and unknown hosts never display an empty preview card', () => {
  const p = page(); p.hover(1);
  assert.equal(p.image().src, '/assets/link-previews/wiredleap.webp');
  assert.ok(existsSync(resolve(root, p.image().src.slice(1))));
  const oldImage = p.image(); p.hover(2);
  assert.equal(p.card.classList.contains('show'), false);
  oldImage.emit('error');
  assert.equal(p.card.classList.contains('show'), false);
  p.hover(1); const broken = p.image(); broken.emit('error'); assert.equal(broken.removed, true);
  assert.equal(p.card.classList.contains('show'), false);
});

test('profile links use real local captures and login-gated destinations opt out', () => {
  const p = page();
  for (const [index, image, title] of [[7, 'github.webp', 'Kaushal on GitHub'], [8, 'x.webp', 'Kaushal on X']]) {
    p.hover(index);
    assert.equal(p.image().src, '/assets/link-previews/social/' + image);
    assert.ok(existsSync(resolve(root, p.image().src.slice(1))));
    assert.equal(p.card.children.find(x => x.className === 'lc-title').textContent, title);
    assert.equal(p.card.classList.contains('show'), true);
  }
  p.events.scroll(); p.hover(9);
  assert.equal(p.card.classList.contains('show'), false);
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  assert.match(html, /href="https:\/\/linkedin.com\/in\/11kaushalkumar" data-preview-skip/);
  assert.match(html, /href="https:\/\/medium.com\/@kaushalc64" data-preview-skip/);
});

test('a preview opens only when its image loads, and late loads cannot reopen dismissed cards', () => {
  const p = page({ imagesReady: false });
  p.hover(1); const first = p.image();
  assert.equal(p.card.classList.contains('show'), false);
  first.emit('load'); assert.equal(p.card.classList.contains('show'), true);
  p.hover(5); const second = p.image();
  first.emit('load'); assert.equal(p.card.classList.contains('show'), false);
  p.events.scroll(); second.emit('load'); assert.equal(p.card.classList.contains('show'), false);
});

test('company previews show a cached image, recognizable name, and local logo without hiding the domain', () => {
  const p = page();
  for (const [index, name, host, logo] of [[5, 'smallest.ai', 'smallest.ai', 'smallest.webp'], [6, 'LanceDB', 'lancedb.com', 'lancedb.webp']]) {
    p.hover(index);
    assert.equal(p.card.dataset.site, host);
    assert.equal(p.card.children.find(x => x.className === 'lc-title').textContent, name);
    const mark = p.card.children.find(x => x.className === 'lc-logo');
    assert.equal(mark.src, '/assets/companies/' + logo);
    assert.ok(existsSync(resolve(root, mark.src.slice(1))));
    assert.ok(existsSync(resolve(root, p.image().src.slice(1))));
    assert.equal(p.card.children.at(-1).textContent, host);
    mark.emit('error'); assert.equal(mark.removed, true);
    assert.equal(p.card.children.find(x => x.className === 'lc-title').textContent, name);
  }
  p.links[1].dataset.previewTitle = 'WiredLeap — company'; p.hover(1);
  assert.equal(p.card.children.find(x => x.className === 'lc-title').textContent, 'WiredLeap — company');
});

test('keyboard, Escape, scroll, and leaving before the hover delay close the card safely', () => {
  const p = page(); p.links[0].emit('focus'); assert.equal(p.card.classList.contains('show'), true);
  p.events.keydown({ key: 'Escape' }); assert.equal(p.card.classList.contains('show'), false);
  p.hover(1); p.events.scroll(); assert.equal(p.card.classList.contains('show'), false);
  p.links[0].emit('mouseenter'); p.links[0].emit('mouseleave'); assert.equal(p.timers.size, 0);
  p.links[3].emit('focus'); assert.equal(p.card.classList.contains('show'), false);
  p.links[4].emit('focus'); assert.equal(p.card.classList.contains('show'), false);
  p.context.window.fxPreview(); p.links[0].emit('focus'); p.links[0].emit('blur');
  assert.equal(p.card.classList.contains('show'), false);
});
