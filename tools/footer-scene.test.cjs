const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync,existsSync} = require('node:fs');
const {resolve} = require('node:path');
const {runInNewContext} = require('node:vm');
const root=resolve(__dirname,'..');
const source=readFileSync(resolve(root,'assets/footer-scene.js'),'utf8');

function page({withFooter=true,observer=true,reduced=false}={}){
  const footer={dataset:{}},events={},reduce={matches:reduced,addEventListener(_name,fn){events.motion=fn;}};
  const document={hidden:false,querySelector:()=>withFooter?footer:null,addEventListener(name,fn){events[name]=fn;}};
  let observe;
  const context={document,matchMedia:()=>reduce};
  if(observer)context.IntersectionObserver=class{constructor(callback){observe=callback;}observe(target){assert.equal(target,footer);}};
  runInNewContext(source,context);
  return {footer,document,events,reduce,enter(visible){observe([{isIntersecting:visible}]);}};
}

test('footer motion runs only onscreen, in visible tabs and without reduced motion',()=>{
  const p=page();assert.equal(p.footer.dataset.sceneRunning,'false');
  p.enter(true);assert.equal(p.footer.dataset.sceneRunning,'true');
  p.document.hidden=true;p.events.visibilitychange();assert.equal(p.footer.dataset.sceneRunning,'false');
  p.document.hidden=false;p.events.visibilitychange();assert.equal(p.footer.dataset.sceneRunning,'true');
  p.reduce.matches=true;p.events.motion();assert.equal(p.footer.dataset.sceneRunning,'false');
  p.reduce.matches=false;p.enter(false);assert.equal(p.footer.dataset.sceneRunning,'false');
});

test('no-footer pages do no work and older browsers retain the reduced-motion guard',()=>{
  assert.deepEqual(page({withFooter:false}).events,{});
  assert.equal(page({observer:false}).footer.dataset.sceneRunning,'true');
  assert.equal(page({observer:false,reduced:true}).footer.dataset.sceneRunning,'false');
});

test('footer includes both responsive scene plates and hides decorative layers from assistive tech',()=>{
  const html=readFileSync(resolve(root,'index.html'),'utf8');
  for(const theme of ['day','night'])for(const size of ['','-small'])assert.ok(existsSync(resolve(root,`assets/footer/riverside-${theme}${size}.webp`)));
  assert.match(html,/class="footer-river-motion" aria-hidden="true"/);
  assert.match(html,/class="footer-dither" aria-hidden="true"/);
  assert.match(html,/assets\/footer-scene.js\?v=/);
});
