const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync,existsSync} = require('node:fs');
const {resolve} = require('node:path');
const {runInNewContext} = require('node:vm');
const root=resolve(__dirname,'..');
const source=readFileSync(resolve(root,'assets/footer-scene.js'),'utf8');

function page({withFooter=true,observer=true,reduced=false}={}){
  const events={},frames=new Map(),values={},rect={left:100,top:50,width:1000,height:320};let next=0;
  const footer={dataset:{},style:{setProperty:(name,value)=>values[name]=value},getBoundingClientRect:()=>rect,addEventListener:(name,fn)=>events[name]=fn};
  const reduce={matches:reduced,addEventListener(_name,fn){events.motion=fn;}};
  const document={hidden:false,querySelector:()=>withFooter?footer:null,addEventListener(name,fn){events[name]=fn;}};
  let observe;
  const context={document,matchMedia:()=>reduce,requestAnimationFrame(fn){frames.set(++next,fn);return next;},cancelAnimationFrame(id){frames.delete(id);}};
  if(observer)context.IntersectionObserver=class{constructor(callback){observe=callback;}observe(target){assert.equal(target,footer);}};
  runInNewContext(source,context);
  return {footer,document,events,reduce,values,frames,rect,enter(visible){observe([{isIntersecting:visible}]);},step(count=1){for(let i=0;i<count;i++){const work=[...frames];frames.clear();work.forEach(([,fn])=>fn());}}};
}

test('footer motion runs only onscreen, in visible tabs and without reduced motion',()=>{
  const p=page();assert.equal(p.footer.dataset.sceneRunning,'false');
  p.enter(true);assert.equal(p.footer.dataset.sceneRunning,'true');
  p.document.hidden=true;p.events.visibilitychange();assert.equal(p.footer.dataset.sceneRunning,'false');
  p.document.hidden=false;p.events.visibilitychange();assert.equal(p.footer.dataset.sceneRunning,'true');
  p.reduce.matches=true;p.events.motion();assert.equal(p.footer.dataset.sceneRunning,'false');
  p.reduce.matches=false;p.enter(false);assert.equal(p.footer.dataset.sceneRunning,'false');
});

test('mouse movement glides the sand, clamps travel, and stops scheduling after settling',()=>{
  const p=page();p.enter(true);
  p.events.pointermove({clientX:1100,clientY:370,pointerType:'mouse'});
  p.events.pointermove({clientX:5000,clientY:5000,pointerType:'mouse'});
  assert.equal(p.frames.size,1);
  p.step();
  assert.ok(parseFloat(p.values['--sand-x'])<0&&parseFloat(p.values['--sand-x'])>-32);
  p.step(100);
  assert.equal(parseFloat(p.values['--sand-x']),-32);
  assert.equal(parseFloat(p.values['--sand-y']),-16);
  assert.equal(p.frames.size,0);
  p.events.pointerleave();p.step(100);
  assert.equal(parseFloat(p.values['--sand-x']),0);
  assert.equal(parseFloat(p.values['--sand-y']),0);
  assert.equal(p.frames.size,0);
});

test('touch and offscreen input stay still; background tabs and reduced motion cancel pending movement',()=>{
  const p=page();
  const move={clientX:1000,clientY:300,pointerType:'mouse'};
  p.events.pointermove(move);assert.equal(p.frames.size,0);
  p.enter(true);p.events.pointermove({...move,pointerType:'touch'});assert.equal(p.frames.size,0);
  p.events.pointermove(move);p.step();assert.ok(p.frames.size>0);
  p.document.hidden=true;p.events.visibilitychange();
  assert.equal(p.frames.size,0);assert.equal(p.values['--sand-x'],'0px');
  p.document.hidden=false;p.events.visibilitychange();
  p.events.pointermove(move);p.reduce.matches=true;p.events.motion();
  assert.equal(p.frames.size,0);assert.equal(p.values['--sand-y'],'0px');
  p.events.pointermove(move);assert.equal(p.frames.size,0);
});

test('no-footer pages do no work and older browsers retain the reduced-motion guard',()=>{
  assert.deepEqual(page({withFooter:false}).events,{});
  assert.equal(page({observer:false}).footer.dataset.sceneRunning,'true');
  assert.equal(page({observer:false,reduced:true}).footer.dataset.sceneRunning,'false');
});

test('footer includes both responsive scene plates and hides decorative layers from assistive tech',()=>{
  const html=readFileSync(resolve(root,'index.html'),'utf8');
  for(const theme of ['day','night'])for(const size of ['','-small'])assert.ok(existsSync(resolve(root,`assets/footer/terrain-${theme}${size}.webp`)));
  assert.match(html,/class="footer-atmosphere" aria-hidden="true"/);
  assert.match(html,/class="footer-sand" aria-hidden="true"/);
  assert.match(html,/data-footer-interactive/);
  assert.doesNotMatch(html,/footer-ripples|footer-fireflies/);
  assert.match(html,/class="footer-dither" aria-hidden="true"/);
  assert.match(html,/assets\/footer-scene.js\?v=/);
});
