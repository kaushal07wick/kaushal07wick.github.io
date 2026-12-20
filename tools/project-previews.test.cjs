const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const test = require('node:test');
const root = resolve(__dirname, '..');
const script = readFileSync(resolve(root, 'assets/project-grid.js'), 'utf8');

function page(reduce = false, hasRecording = false, writeText = async () => {}, touch = false) {
  function element() {
    const handlers = {}, classes = new Set();
    return {
      dataset: {}, children: [], handlers,
      style: { values: {}, setProperty(k, v) { this.values[k] = v; } },
      setAttribute(k, v) { this[k] = v; },
      classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
      addEventListener: (k, f) => { handlers[k] = f; }, emit: (k, e = {}) => handlers[k]?.(e),
      replaceChildren(...nodes) { this.children = nodes; }, focus() { this.focused = true; },
      append(node) { if (node.parent) node.parent.children = node.parent.children.filter(child => child !== node); node.parent = this; this.children.push(node); },
      getBoundingClientRect: () => ({ left: 100, top: 150, right: 700, bottom: 750, width: 600, height: 600 }),
    };
  }
  const artwork = element(), copy = element(), close = element(), dialog = element(), demo = element();
  const visual = element(), content = element(), stack = element();
  const video = { dataset: { poster: 'preview.webp' }, pauses: 0, pause() { this.pauses++; } };
  demo.querySelector = () => demo.children.length ? video : null;
  demo.querySelectorAll = () => demo.children.length ? [video] : [];
  dialog.open = false; dialog.querySelector = s => ({ '.stamp-dialog-art': artwork, '.stamp-dialog-copy': copy, '.stamp-dialog-close': close, '.stamp-dialog-demo': demo, '.stamp-dialog-visual': visual, '.stamp-dialog-content': content, '.stamp-dialog-stack': stack })[s];
  dialog.showModal = () => { dialog.open = true; }; dialog.close = () => { dialog.open = false; dialog.emit('close'); };
  artwork.animations = []; artwork.animate = (frames, options) => { const animation = { frames, options, cancel() { this.cancelled = true; } }; artwork.animations.push(animation); return animation; };
  const button = element(), card = element(), face = { cloneNode: () => ({ originalArtwork: true }) }, title = { id: 'original-project' };
  const info = { cloneNode: () => ({ querySelector: () => ({ ...title }), source: 'retained-project-description-and-links' }) };
  // Keep the cloned title inspectable separately from the original.
  info.cloneNode = () => { const cloned = { ...title }; return { querySelector: () => cloned, title: cloned, source: 'retained-project-description-and-links' }; };
  card.dataset.stamp = 'starfield';
  card.hasRecording = hasRecording;
  const recording = { content: { cloneNode: () => ({ clonedRecording: true }) } };
  const stackTemplate = { content: { cloneNode: () => ({ clonedStack: true }) } };
  const image = {};
  card.querySelector = s => ({ '.stamp-face': face, '.project-info': info, '.prow-media': card, '.stamp-open': button, '.stamp-art': image, '.project-demo-template': card.hasRecording ? recording : null, '.project-stack-template': stackTemplate })[s];
  const previewCalls=[];let previewHides=0;const fxPreview=target=>previewCalls.push(target);fxPreview.hide=()=>previewHides++;
  const motion = element(); motion.matches = reduce;
  runInNewContext(script, { fxPreview, document: { getElementById: () => dialog, querySelectorAll: () => [card] }, matchMedia: query => query.includes('hover') ? { matches: touch } : motion, navigator: { clipboard: writeText === null ? undefined : { writeText } } });
  return { previewCalls,previewHides:()=>previewHides,dialog, card, button, close, copy, artwork, title, motion, image, demo, video, visual, content, stack, open() { button.emit('click', { currentTarget: button }); } };
}

test('a single touch click opens details, nested actions stay native, and scrolling does not open a card', () => {
  for (const coarse of [false, true]) {
    const p = page(false, false, undefined, coarse);
    const blank = { closest: () => null };
    p.card.emit('pointermove', { pointerType: 'touch', target: blank });
    p.card.emit('pointercancel');
    assert.equal(p.dialog.open, false);
    p.card.emit('click', { pointerType: 'touch', target: { closest: () => ({}) } });
    assert.equal(p.dialog.open, false);
    p.card.emit('click', { pointerType: coarse ? undefined : 'touch', target: blank });
    assert.equal(p.dialog.open, true);
    p.dialog.close(); assert.equal(p.card.focused, true);
  }
  const desktop = page();
  desktop.card.emit('click', { pointerType: 'mouse', target: { closest: () => null } });
  assert.equal(desktop.dialog.open, false);
});

test('technology badges sit below the art, move to Antimatter’s right column, and reset for the next project', () => {
  const p = page(); p.open();
  assert.equal(p.stack.parent, p.visual);
  assert.equal(p.stack.children[0].clonedStack, true);
  p.dialog.close();
  p.card.dataset.stamp = 'edition'; p.open();
  assert.equal(p.stack.parent, p.content);
  assert.equal(p.visual.children.length, 0);
  p.dialog.close();
  p.card.dataset.stamp = 'noir'; p.open();
  assert.equal(p.stack.parent, p.visual);
  assert.equal(p.content.children.length, 0);
  assert.equal(p.stack.children.length, 1);
});

function installControl() {
  const label = { textContent: 'Copy' }, status = { textContent: '' };
  const terminal = { querySelector: s => s === '[data-copy-status]' ? status : { textContent: 'npm install -g osmogrep' } };
  const button = { disabled: false, querySelector: () => label, closest: () => terminal };
  return { button, label, status, event: { target: { closest: () => button } } };
}

test('install copy writes only the command, prevents duplicate writes, and reports success accessibly', async () => {
  const values = []; let finish;
  const p = page(false, false, value => { values.push(value); return new Promise(resolve => { finish = resolve; }); });
  const control = installControl();
  const pending = p.copy.emit('click', control.event);
  assert.equal(control.button.disabled, true);
  await p.copy.emit('click', control.event);
  assert.deepEqual(values, ['npm install -g osmogrep']);
  finish(); await pending;
  assert.equal(control.button.disabled, false);
  assert.equal(control.label.textContent, 'Copied');
  assert.equal(control.status.textContent, 'Install command copied.');
  await p.copy.emit('click', { target: { closest: () => null } });
  assert.equal(values.length, 1);
});

test('denied or unavailable clipboard access leaves a retryable button and manual-copy guidance', async () => {
  for (const writeText of [null, async () => { throw new Error('Permission denied'); }]) {
    const p = page(false, false, writeText);
    const control = installControl();
    await p.copy.emit('click', control.event);
    assert.equal(control.button.disabled, false);
    assert.equal(control.label.textContent, 'Copy failed');
    assert.match(control.status.textContent, /copy it manually/);
  }
});

test('the recording is mounted only on open, paused on close, and absent for projects without a demo', () => {
  const p = page(false, true);
  assert.equal(p.demo.children.length, 0);
  assert.equal(p.video.poster, undefined);
  p.dialog.scrollTop = 250;
  p.open();
  assert.equal(p.dialog.dataset.stamp, 'starfield');
  assert.equal(p.dialog.scrollTop, 0);
  assert.equal(p.demo.children[0].clonedRecording, true);
  assert.equal(p.video.poster, 'preview.webp');
  p.dialog.close();
  assert.equal(p.video.pauses, 1);
  assert.equal(p.demo.children.length, 0);
  p.card.hasRecording = false;
  p.card.dataset.stamp = 'river';
  p.open();
  assert.equal(p.dialog.dataset.stamp, 'river');
  assert.equal(p.demo.children.length, 0);
  p.dialog.close();
  assert.equal(p.video.pauses, 1);

  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const demos = [...html.matchAll(/<template class="project-demo-template">([\s\S]*?)<\/template>/g)];
  assert.equal(demos.length, 4);
  for (const [, template] of demos) {
    assert.match(template, /<video controls playsinline preload="none"/);
    assert.doesNotMatch(template, /autoplay/);
    const poster = template.match(/data-poster="([^"]+)"/)[1];
    const clip = template.match(/<source src="([^"]+\.mp4)"/)[1];
    for (const file of [poster, clip]) assert.ok(existsSync(resolve(root, file)), file);
  }
  assert.match(html, /<source src="assets\/projects\/osmogrep-cli\.mp4"/);
  assert.match(html, /<source src="assets\/projects\/pinpoint-scan\.mp4"/);
  assert.equal((html.match(/<video\b/g) || []).length, demos.length);
  assert.match(html, /<dialog [^>]*id="projectDialog"/);
});

test('opening a stamp clones its art and details, names the native dialog, and detaches its source', () => {
  const p = page(); p.open();
  assert.equal(p.dialog.open, true);
  assert.equal(p.previewCalls[0],p.dialog);
  assert.equal(p.artwork.dataset.stamp, 'starfield');
  assert.equal(p.artwork.children[0].originalArtwork, true);
  assert.ok(p.artwork.animations[0].options.duration < 100);
  assert.equal(p.copy.children[0].title.id, 'projectDialogTitle');
  assert.equal(p.title.id, 'original-project');
  assert.equal(p.copy.children[0].source, 'retained-project-description-and-links');
  assert.equal(p.card.classList.contains('is-detached'), true);
  assert.equal(p.close.focused, true);
  assert.equal(p.artwork.animations.length, 1);
  p.open(); assert.equal(p.artwork.animations.length, 1);
  p.close.emit('click');
  assert.equal(p.dialog.open, false);
  assert.equal(p.card.classList.contains('is-detached'), false);
  assert.equal(p.button.focused, true);
  assert.equal(p.previewHides(),1);
  assert.equal(p.artwork.animations[0].cancelled, true);
});

test('double-click tears out a stamp but preserves ordinary links and button actions', () => {
  const p = page(); let prevented = false;
  p.card.emit('dblclick', { target: { closest: () => ({}) } }); assert.equal(p.dialog.open, false);
  p.card.emit('dblclick', { target: { closest: () => null }, preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true); assert.equal(p.dialog.open, true);
  p.dialog.close(); assert.equal(p.card.focused, true);
});

test('only the backdrop dismisses on click; reduced motion prevents or cancels flight', () => {
  const p = page(true); p.open(); assert.equal(p.artwork.animations.length, 0);
  p.dialog.emit('click', { target: p.dialog, clientX: 400, clientY: 400 }); assert.equal(p.dialog.open, true);
  p.dialog.emit('click', { target: p.dialog, clientX: 10, clientY: 10 }); assert.equal(p.dialog.open, false);
  const live = page(); live.open(); live.motion.emit('change', { matches: true });
  assert.equal(live.artwork.animations[0].cancelled, true);
  // Escape is owned by the native dialog; its close event must restore the original stamp.
  live.dialog.close(); assert.equal(live.card.classList.contains('is-detached'), false);
  assert.doesNotThrow(() => runInNewContext(script, { document: { getElementById: () => null } }));
});

test('all seven project cards have labeled detail buttons, real local art, and unique headings', () => {
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const cards = html.match(/<article class="prow project-card"[\s\S]*?<\/article>/g);
  assert.equal(cards.length, 7);
  const ids = new Set();
  for (const card of cards) {
    const id = card.match(/aria-labelledby="([^"]+)"/)[1];
    assert.match(card, new RegExp('<h3 id="' + id + '"')); assert.equal(ids.has(id), false); ids.add(id);
    assert.match(card, /class="stamp-open" type="button" aria-label="Open [^"]+ details"/);
    for (const match of card.matchAll(/(?:src|href|poster|data-img)="(\/?assets\/[^"]+)"/g)) {
      assert.ok(existsSync(resolve(root, match[1].replace(/^\//, '').split(/[?#]/)[0])), match[1]);
    }
    assert.match(card, /<template class="project-stack-template">/);
    assert.doesNotMatch(card, /class="ptag"/);
  }
  for (const name of ['osmogrep-heron', 'pinpoint-kingfisher', 'streamssn-stamp', 'litellm-stamp']) assert.ok(html.includes('assets/projects/' + name + '.webp'));
  const pinpoint = cards[4];
  assert.match(pinpoint, /aria-label="Open Pinpoint details"/);
  assert.match(pinpoint, /href="https:\/\/pinpoint\.frommybalcony\.com\/"/);
  assert.match(pinpoint, /data-install-command>npx addfmb pinpoint</);
  const projects = JSON.parse(readFileSync(resolve(root, 'projects/index.json'), 'utf8'));
  assert.equal(projects.find(p => p.name === 'Pinpoint').live, 'https://pinpoint.frommybalcony.com/');
  assert.doesNotMatch(cards.join(''), /Captions/);
  assert.doesNotMatch(html, /id="projectMotion"|data-project-video|data-animation=|data-shape=/);
  assert.doesNotMatch(html, /data-art-choice=|stamp-art-picker/);
  assert.ok(!html.includes('aria-label="Antimatter artwork options"'));
  assert.ok(!html.includes('https://github.com/kaushal07wick/tabmate'));
  assert.match(html, /class="postal-number">01<\/span><h2>Projects<\/h2>/);
  assert.doesNotMatch(html, /Portfolio post|Selected works|postal-heading-dot/);
  assert.doesNotMatch(html, /class="(?:stamp-dialog-masthead|project-edition|project-eyebrow|project-capabilities)"/);
  for (const asset of ['osmogrep-mark.svg', 'antimatter-icon.png', 'vibe-notch-icon.png', 'folio-icon.png', 'pinpoint.svg']) assert.ok(html.includes('assets/projects/' + asset));
});


test('Enter and Space open a focused stamp without hijacking keys on nested links', () => {
  const p = page(); let prevented = 0;
  for (const key of ['Enter', ' ']) {
    p.card.emit('keydown', { target: p.card, key, preventDefault() { prevented++; } });
    assert.equal(p.dialog.open, true); p.dialog.close();
  }
  assert.equal(prevented, 2);
  p.card.emit('keydown', { target: p.button, key: 'Enter' });
  assert.equal(p.dialog.open, false);
});

test('Folio joins the main stamps with its own art, real mark, public link and complete detail template',()=>{
  const html=readFileSync(resolve(root,'index.html'),'utf8');
  const cards=html.match(/<article class="prow project-card"[\s\S]*?<\/article>/g);
  assert.match(cards[0],/>OsmoGrep</);const folio=cards.find(card=>card.includes('id="project-folio"'));assert.ok(folio);
  assert.match(folio,/assets\/projects\/folio-paper-stamp.webp/);
  assert.match(folio,/assets\/projects\/folio-icon.png/);
  assert.match(folio,/HTML slides and import PowerPoint decks/);
  assert.match(folio,/href="https:\/\/folio\.frommybalcony\.com\/"/);
  assert.doesNotMatch(folio,/github.com\/kaushal07wick\/folio["/]/);
  for(const tech of ['Rust','Tauri','Svelte'])assert.match(folio,new RegExp('<span>'+tech+'<'));
});

test('desktop app details include the matching demo, install help and platform downloads', () => {
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const projects = JSON.parse(readFileSync(resolve(root, 'projects/index.json'), 'utf8'));
  const cards = html.match(/<article class="prow project-card"[\s\S]*?<\/article>/g);
  for (const [name, host, anchor, clip, installers] of [
    ['Folio', 'folio', '#download', 'folio-showcase', ['darwin-aarch64.dmg', 'darwin-x86_64.dmg', 'windows-x86_64.exe']],
    ['Vibe Notch', 'vibenotch', '#install', 'vibe-notch-approval', ['UNSIGNED-BETA.dmg']]
  ]) {
    const card = cards.find(card => card.includes(`Open ${name} details`));
    const url = `https://${host}.frommybalcony.com/`;
    assert.equal(projects.find(p => p.name === name).live, url);
    assert.ok(card.includes(`href="${url}"`));
    assert.ok(card.includes(`href="${url}${anchor}"`));
    assert.ok(card.includes(`<source src="assets/projects/${clip}.mp4"`));
    const links = [...card.matchAll(/href="([^"]+)" download aria-label="Download /g)].map(m => m[1]);
    assert.equal(links.length, installers.length);
    for (const file of installers) {
      assert.ok(links.some(link => link.startsWith(url + 'downloads/') && link.endsWith(file)), file);
    }
    assert.match(card, /project-detail project-release"><strong>Live<\/strong>/);
    if (name === 'Vibe Notch') assert.match(card, /Unsigned beta/);
  }
});
