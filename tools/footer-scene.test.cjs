const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const {resolve}=require('node:path');
const {runInNewContext}=require('node:vm');
const root=resolve(__dirname,'..');
const moduleSource=readFileSync(resolve(root,'assets/footer-scene.js'),'utf8');
const source=moduleSource.replace(/^import[^\n]+\n/,'');
let createSandBed;
test.before(async()=>({createSandBed}=await import('../assets/footer-sand.mjs')));
function page({withFooter=true,observer=true,reduced=false,webgl=true,loaded=true,compile=true,vertexTextures=4}={}){
  let uploads=0;const geometry=[],events={},frames=new Map(),uniforms={},draws=[],deleted=[],rect={left:100,top:50,width:1000,height:320};
  let next=0,clock=0,bed;
  const gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,ARRAY_BUFFER:5,STATIC_DRAW:6,FLOAT:7,COLOR_BUFFER_BIT:8,TRIANGLE_STRIP:9,TEXTURE0:10,TEXTURE_2D:11,ELEMENT_ARRAY_BUFFER:12,DEPTH_BUFFER_BIT:16,UNSIGNED_SHORT:17,TRIANGLES:18,POINTS:19,MAX_VERTEX_TEXTURE_IMAGE_UNITS:20,DEPTH_TEST:21,
    getParameter:()=>vertexTextures,enable(){},
    createShader:()=>({}),shaderSource(){},compileShader(){},getShaderParameter:()=>compile,getShaderInfoLog:()=> 'Shader error',deleteShader(){},
    createProgram:()=>({}),attachShader(){},linkProgram(){},getProgramParameter:()=>true,getProgramInfoLog:()=>'',useProgram(){},
    createBuffer:()=>({}),bindBuffer(){},bufferData(_target,data){if(ArrayBuffer.isView(data))geometry.push(data);},bufferSubData(){},getAttribLocation:()=>0,enableVertexAttribArray(){},vertexAttribPointer(){},
    createTexture:()=>({}),activeTexture(){},bindTexture(){},texParameteri(){},pixelStorei(){},texImage2D(){},texSubImage2D(){uploads++;},uniform1i(){},
    getUniformLocation:(_program,name)=>name,clearColor(){},clear(){},viewport(){},
    uniform2f:(name,...value)=>uniforms[name]=value,uniform1f:(name,value)=>uniforms[name]=value,
    drawArrays(){draws.push(JSON.parse(JSON.stringify(uniforms)));},drawElements(){draws.push(JSON.parse(JSON.stringify(uniforms)));},deleteBuffer(){deleted.push('buffer');},deleteProgram(){deleted.push('program');},deleteTexture(){deleted.push('texture');}};
  const canvas={width:0,height:0,style:{},getContext:()=>webgl?gl:null,addEventListener:(name,fn)=>events[name]=fn};
  const image=()=>({complete:loaded,naturalWidth:1920,naturalHeight:640,addEventListener(name,fn){this[name]=fn;}});
  const day=image(),night=image();night.opacity='0';
  const context2d={drawImage(){},getImageData(_x,_y,w,h){
    const data=new Uint8ClampedArray(w*h*4);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(x>w*.45&&y>h*.40?[190,80,40,255]:[20,15,10,255],(y*w+x)*4);
    return{data};}};
  const footer={dataset:{},querySelector:selector=>selector.includes('canvas')?canvas:selector.includes('hero-night')?night:day,getBoundingClientRect:()=>rect,addEventListener:(name,fn)=>events[name]=fn};
  const reduce={matches:reduced,addEventListener(_name,fn){events.motion=fn;}};
  const document={hidden:false,querySelector:()=>withFooter?footer:null,createElement:()=>({getContext:()=>context2d}),addEventListener:(name,fn)=>events[name]=fn};
  const context={document,createSandBed:(...args)=>(bed=createSandBed(...args)),performance:{now:()=>clock},matchMedia:()=>reduce,getComputedStyle:image=>({opacity:image.opacity||'0'}),console:{warn(){}},
    requestAnimationFrame(fn){frames.set(++next,fn);return next;},cancelAnimationFrame:id=>frames.delete(id)};
  context.window={devicePixelRatio:3,addEventListener:(name,fn)=>events[name]=fn};
  let observe;if(observer)context.IntersectionObserver=class{constructor(fn){observe=fn;}observe(target){assert.equal(target,footer);}};
  runInNewContext(source,context);
  return{footer,canvas,events,frames,document,reduce,day,night,draws,uniforms,deleted,bed:()=>bed,uploads:()=>uploads,
    enter(visible){observe([{isIntersecting:visible}]);},step(n=1){for(let i=0;i<n;i++){clock+=16;const work=[...frames];frames.clear();work.forEach(([,fn])=>fn(clock));}},rect,geometry};
}
test('sand initializes only onscreen and pauses in background tabs and reduced-motion mode',()=>{
  const p=page();assert.equal(p.footer.dataset.sceneRunning,'false');assert.equal(p.bed(),undefined);
  p.enter(true);p.step();assert.equal(p.footer.dataset.sandEffect,'ready');
  p.events.pointermove({clientX:900,clientY:280,pointerType:'mouse'});assert.equal(p.frames.size,1);
  p.document.hidden=true;p.events.visibilitychange();assert.equal(p.frames.size,0);
  p.document.hidden=false;p.events.visibilitychange();p.reduce.matches=true;p.events.motion();assert.equal(p.footer.dataset.sceneRunning,'false');
  p.events.pointermove({clientX:900,clientY:280,pointerType:'mouse'});assert.equal(p.frames.size,0);
});
test('cursor strokes excavate a continuous groove and leave persistent volume-conserving piles after settling',()=>{
  const p=page();p.enter(true);p.step();
  p.events.pointermove({clientX:700,clientY:280,pointerType:'mouse'});
  p.events.pointermove({clientX:950,clientY:280,pointerType:'mouse'});
  assert.equal(p.frames.size,1);p.events.pointerleave();p.step(180);
  const bed=p.bed();assert.ok(Math.min(...bed.levels)<-.1);assert.ok(Math.max(...bed.levels)>.05);
  assert.ok(Math.abs(bed.levels.reduce((sum,value)=>sum+value,0))<.001);
  const settled=Array.from(bed.levels),uploads=p.uploads(),time=p.uniforms.u_time;assert.equal(p.frames.size,1);
  p.step(20);assert.deepEqual(Array.from(bed.levels),settled);assert.equal(p.uploads(),uploads);assert.ok(p.uniforms.u_time>time);
});
test('touch scrolling stays native and DPR is capped without clearing the raked surface on resize',()=>{
  const p=page();p.enter(true);p.step();
  const clean=Array.from(p.bed().levels);
  p.events.pointerdown({clientX:900,clientY:300,pointerType:'touch',target:{closest:()=>({})}});p.step();assert.deepEqual(Array.from(p.bed().levels),clean);
  p.events.pointerdown({clientX:900,clientY:300,pointerType:'touch'});
  p.events.pointermove({clientX:950,clientY:300,pointerType:'touch'});p.step();assert.notDeepEqual(Array.from(p.bed().levels),clean);
  p.events.pointercancel();p.events.pointerup();
  p.events.pointermove({clientX:900,clientY:300,pointerType:'mouse'});p.step(100);
  assert.equal(p.canvas.width,1500);assert.equal(p.canvas.height,480);
  const previous=Array.from(p.bed().levels);p.events.resize();p.step();assert.deepEqual(Array.from(p.bed().levels),previous);
});
test('the raked surface follows the actual day/night crossfade and releases GPU resources on exit',()=>{
  const p=page();p.enter(true);p.step();p.night.opacity='.65';p.night.transitionrun({propertyName:'opacity'});p.step();
  assert.equal(p.uniforms.u_nightMix,.65);p.step(100);assert.equal(p.frames.size,1);
  p.events.pagehide();assert.deepEqual(p.deleted,['texture','texture','texture','buffer','buffer','buffer','program']);
});
test('context recovery restores the persistent sand bed, and missing images or unsupported GPUs retain the poster',()=>{
  assert.deepEqual(page({withFooter:false}).events,{});
  const p=page({loaded:false});p.enter(true);assert.equal(p.bed(),undefined);p.day.complete=p.night.complete=true;p.night.load();p.step();
  p.events.pointermove({clientX:900,clientY:280,pointerType:'mouse'});p.step(150);const bed=p.bed();
  p.events.webglcontextlost({preventDefault(){}});assert.equal(p.frames.size,0);p.events.webglcontextrestored();p.step();assert.equal(p.bed(),bed);
  assert.equal(page({observer:false,webgl:false}).footer.dataset.sandEffect,'static');
  assert.equal(page({observer:false,compile:false}).footer.dataset.sandEffect,'static');
  assert.equal(page({observer:false,vertexTextures:0}).footer.dataset.sandEffect,'static');
});
test('the sand is displaced geometry with opaque dithered grains, while the landscape stays still',()=>{
  const html=readFileSync(resolve(root,'index.html'),'utf8'),css=readFileSync(resolve(root,'assets/footer.css'),'utf8');
  assert.match(html,/<script type="module" src="\/assets\/footer-scene.js/);assert.match(html,/class="footer-sand-canvas" aria-hidden="true"/);
  assert.doesNotMatch(css,/--sand-x|--sand-y/);assert.doesNotMatch(css.match(/\.footer-art img\{([^}]+)\}/)[1],/transform:|animation:/);
  const p=page();p.enter(true);p.step();
  const [uv,faces]=p.geometry;assert.equal(uv.length,320*192*2);assert.equal(faces.length,319*191*6);
  assert.ok(Math.max(...faces.subarray(faces.length-6))<uv.length/2);assert.equal(p.uniforms.u_grains,0);
  assert.match(source,/surface\(uv\)/);assert.match(source,/gl.drawElements\(gl.TRIANGLES/);
  assert.match(source,/if\(distanceFade<dither\)/);assert.match(source,/gl_FragColor=vec4\(pigment,1\.0\)/);
  assert.match(source,/vec3 halftone/);assert.match(source,/backdrop\(screenUV\)/);
  for(const theme of ['day','night'])for(const size of ['','-small'])assert.ok(existsSync(resolve(root,`assets/footer/terrain-${theme}${size}.webp`)));
});

test('sand covers tall viewports and pointer picking stays aligned with the ground',()=>{
  const p=page();p.rect.width=390;p.rect.height=340;p.enter(true);p.step();
  assert.ok(Math.abs(p.uniforms.u_depth-3*340/390)<.0001);
  p.events.pointermove({clientX:300,clientY:350,pointerType:'mouse'});p.step();
  assert.ok(p.bed().levels.some(h=>h<0));
  assert.ok(p.draws.some(draw=>draw.u_grains===1));
  p.events.pointerleave();p.step(160);assert.equal(p.frames.size,1);
});

test('ambient ink is limited to 30 fps, freezes offscreen, and restarts safely after page restoration',()=>{
  const p=page();p.enter(true);p.step();const before=p.draws.length;p.step(60);
  assert.ok(p.draws.length-before<=30);assert.ok(p.draws.length-before>=15);
  const time=p.uniforms.u_time;p.enter(false);p.step(120);assert.equal(p.uniforms.u_time,time);assert.equal(p.frames.size,0);
  p.enter(true);p.step();assert.ok(p.uniforms.u_time<time+.05);
  p.events.pagehide();assert.equal(p.frames.size,0);p.step(100);p.events.pageshow();p.step();assert.equal(p.footer.dataset.sandEffect,'ready');assert.equal(p.frames.size,1);
});
