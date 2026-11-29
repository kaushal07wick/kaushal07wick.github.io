const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const source = readFileSync(resolve(__dirname, '../assets/site-fx.js'), 'utf8');
const script = source.match(/\(function \(\) \{\n    const nav = document\.querySelector\("nav"\)[\s\S]*?\n  \}\)\(\);/)[0];

function page(withHero) {
  let bottom = 800, opacity, solid;
  const events = {};
  const nav = { offsetHeight: 56, style: { setProperty(_name, value) { opacity = Number(value); } }, classList: { toggle(_name, value) { solid = value; } } };
  const cover = { getBoundingClientRect: () => ({ bottom }) };
  const context = { scrollY: 0, document: { querySelector: selector => selector === 'nav' ? nav : withHero ? cover : null }, addEventListener(name, callback) { events[name] = callback; } };
  runInNewContext(script, context);
  return { context, opacity: () => opacity, solid: () => solid, move(value) { bottom = value; events.scroll(); }, resize(value) { bottom = value; events.resize(); }, events };
}

test('navbar stays seamless over the hero and fades gradually at its bottom', () => {
  const hero = page(true);
  assert.equal(hero.opacity(), 0);
  hero.move(400); assert.equal(hero.opacity(), 0);
  hero.move(296); assert.equal(hero.opacity(), 0);
  hero.move(236); assert.equal(hero.opacity(), .25);
  hero.move(176); assert.equal(hero.opacity(), .5);
  hero.move(116); assert.equal(hero.opacity(), .75);
  hero.move(56); assert.equal(hero.opacity(), 1);
  hero.move(-200); assert.equal(hero.opacity(), 1);
  hero.move(800); assert.equal(hero.opacity(), 0);
  hero.resize(176); assert.equal(hero.opacity(), .5);
});

test('article pages retain their existing solid-navbar behavior', () => {
  const article = page(false);
  assert.equal(article.solid(), false);
  article.context.scrollY = 50; article.events.scroll();
  assert.equal(article.solid(), true);
  assert.equal(article.opacity(), undefined);
});
