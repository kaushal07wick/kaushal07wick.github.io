const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const root = resolve(__dirname, '..');
const source = readFileSync(resolve(root, 'assets/site-fx.js'), 'utf8');
const script = source.slice(source.indexOf('  (function () {', source.indexOf('// ---------- link hover preview')), source.indexOf('  // ---------- easter eggs'));

function page({ imagesReady = true, popover = false, fine = true, width = 1100 } = {}) {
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
  const links = [link('https://github.com/kaushal07wick/OsmoGrep', project), link('https://www.wiredleap.ai'), link('https://unknown.example'), link('javascript:alert(1)'), link('#work'), link('https://smallest.ai'), link('https://lancedb.com'), link('https://github.com/kaushal07wick/'), link('https://twitter.com/ofcboogeyman'), link('https://linkedin.com/in/11kaushalkumar'), link('https://medium.com/@kaushalc64'), link('https://github.com/kaushal07wick'),link('/blog/osmogrep/'),link('mailto:kaushalc64@gmail.com'),link('/assets/projects/osmogrep-cli.mp4')];
  links[3].setAttribute('data-preview', '');
  links[11].setAttribute('data-preview-skip', '');
  const card = element(), document = { getElementById: () => card, createElement: element, querySelectorAll: () => links, documentElement: { clientWidth: width } };
  if(popover){card.nativeOpen=false;card.showPopover=()=>card.nativeOpen=true;card.hidePopover=()=>card.nativeOpen=false;card.matches=()=>card.nativeOpen;}
  const context = {
    fine: { matches: fine }, window: {}, document, URL, location: new URL('http://localhost:4321/'), innerHeight: 800,
    addEventListener: (k, f) => { events[k] = f; },
    setTimeout(f) { timers.set(++next, f); return next; }, clearTimeout: id => timers.delete(id),
  };
  runInNewContext(script, context);
  return { card, links, context, events, timers,
    hover(i) { links[i].emit('mouseenter'); for (const [id, f] of timers) { timers.delete(id); f(); } },
    image() { return card.children.find(x => x.className === 'lc-img'); },
  };
}

test('touch and small screens retain direct links without invisible preview popovers or image loads', () => {
  for (const options of [{ fine: false }, { width: 390 }]) {
    const p = page({ ...options, popover: true });
    p.hover(0); p.links[0].emit('focus');
    assert.equal(p.card.children.length, 0);
    assert.equal(p.card.nativeOpen, false);
    assert.equal(p.links[0].getAttribute('href'), 'https://github.com/kaushal07wick/OsmoGrep');
  }
});

test('project previews show the actual linked website, ignoring adjacent artwork', () => {
  const p = page();
  assert.equal(p.card.children.length, 0);
  p.hover(0);
  assert.equal(p.image().src, '/assets/link-previews/pages/osmogrep-repo.webp');
  assert.equal(p.card.children.at(-1).textContent, 'github.com');
  assert.equal(p.card.classList.contains('show'), true);
  assert.equal(p.card.style.left, '682px');
  assert.ok(Number.parseFloat(p.card.style.top) >= 80);
  assert.doesNotMatch(script, /project\.dataset|dataset\.previewImage|repo-previews|favicon/);
});

test('previews follow the hovered pointer, avoid navigation, and stop moving after dismissal', () => {
  const p=page();p.hover(0);
  p.links[0].emit('mousemove',{clientX:1000,clientY:100});
  assert.equal(p.card.style.left,'702px');
  assert.equal(p.card.style.top,'118px');
  p.links[0].emit('mousemove',{clientX:100,clientY:790});
  assert.equal(p.card.style.left,'118px');
  assert.equal(p.card.style.top,'562px');
  p.events.scroll();
  p.links[0].emit('mousemove',{clientX:500,clientY:300});
  assert.equal(p.card.style.left,'118px');
  p.links[0].emit('focus');
  assert.equal(p.card.style.left,'682px');
  assert.ok(Number.parseFloat(p.card.style.top)>=80);
});

test('unavailable images and unknown hosts never display an empty preview card', () => {
  const p = page(); p.hover(1);
  assert.equal(p.image().src, '/assets/link-previews/wiredleap.webp');
  assert.ok(existsSync(resolve(root, p.image().src.slice(1))));
  const oldImage = p.image(); p.hover(2);
  assert.equal(p.image().src, 'https://kaushalchoudhary.com/api/shot?url=https%3A%2F%2Funknown.example%2F');
  p.image().emit('error');assert.equal(p.card.classList.contains('show'), false);
  oldImage.emit('error');
  assert.equal(p.card.classList.contains('show'), false);
  p.hover(1); const broken = p.image(); broken.emit('error'); assert.equal(broken.removed, true);
  assert.equal(p.card.classList.contains('show'), false);
});

test('all social profiles have local previews and explicit opt-outs remain respected', () => {
  const p = page();
  for (const [index, image, title] of [[7, 'social/github.webp', 'Kaushal on GitHub'], [8, 'social/x.webp', 'Kaushal on X'], [9, 'pages/linkedin.webp', 'LinkedIn profile'], [10, 'pages/medium.webp', 'Medium writing']]) {
    p.hover(index);
    assert.equal(p.image().src, '/assets/link-previews/' + image);
    assert.ok(existsSync(resolve(root, p.image().src.slice(1))));
    assert.equal(p.card.children.find(x => x.className === 'lc-title').textContent, title);
    assert.equal(p.card.classList.contains('show'), true);
  }
  p.events.scroll(); p.hover(11);
  assert.equal(p.card.classList.contains('show'), false);
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const footer=html.slice(html.indexOf('<footer class="site-footer"'),html.indexOf('</footer>'));
  assert.doesNotMatch(footer,/data-preview-skip|title="(?:LinkedIn|Medium)/);
  for(const platform of ['GitHub','LinkedIn','X','Medium'])assert.ok(footer.includes('aria-label="'+platform+'"'));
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

test('internal articles use public page captures and non-web destinations stay native',()=>{
  const p=page();p.hover(12);assert.equal(p.image().src,'/assets/link-previews/pages/article-osmogrep.webp');
  p.events.scroll();p.hover(13);assert.equal(p.card.classList.contains('show'),false);p.hover(14);assert.equal(p.card.classList.contains('show'),false);
  p.hover(9);assert.equal(p.card.children.find(x=>x.className==='lc-state').textContent,'Sign-in required');
  p.hover(10);assert.equal(p.card.children.find(x=>x.className==='lc-state').textContent,'Verification required');
});

test('preview popovers appear above native project dialogs and close with the trigger',()=>{
  const p=page({imagesReady:false,popover:true});p.hover(0);assert.equal(p.card.nativeOpen,false);
  p.image().emit('load');assert.equal(p.card.nativeOpen,true);
  p.links[0].emit('mouseleave');assert.equal(p.card.nativeOpen,false);
  p.hover(1);p.image().emit('load');assert.equal(p.card.nativeOpen,true);
  p.context.window.fxPreview.hide();assert.equal(p.card.nativeOpen,false);
});

test('every current webpage link has a real local capture and no project-art override',()=>{
  const html=readFileSync(resolve(root,'index.html'),'utf8');
  const captures=JSON.parse(script.match(/const captures = ([\s\S]*?);\n/)[1]);
  const companies=JSON.parse(script.match(/const snapshots = ([\s\S]*?);\n/)[1]);
  for(const [,href] of html.matchAll(/<a\b[^>]*href="([^"]+)"/g)){
    if(href.startsWith('#'))continue;
    const target=new URL(href,'https://kaushalchoudhary.com');
    if(!/^https?:$/.test(target.protocol)||/\.(?:mp4|webm|zip|dmg|exe)$/i.test(target.pathname))continue;
    const host=target.hostname.replace(/^www\./,''),key=host+target.pathname.replace(/\/$/,'')+target.search;
    const capture=captures[key];
    const image=capture?.image||((target.pathname==='/'&&companies[host])?'/assets/link-previews/'+companies[host]+'.webp':null);
    assert.ok(image,'Missing cached webpage preview: '+href);assert.ok(existsSync(resolve(root,image.slice(1))),image);
    assert.match(image,/\.webp$/);
  }
  assert.doesNotMatch(html,/data-preview-image=/);
});
