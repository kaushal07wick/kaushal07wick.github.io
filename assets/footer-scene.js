import { createSandBed } from './footer-sand.mjs';

(() => {
  const footer = document.querySelector('[data-footer-interactive]');
  if (!footer) return;
  const canvas = footer.querySelector('.footer-sand-canvas');
  const day = footer.querySelector('.footer-art .hero-day') || footer.querySelector('.footer-art img');
  const night = footer.querySelector('.footer-art .hero-night') || day;
  if (!canvas || !day) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = typeof IntersectionObserver !== 'function', running = false;
  let gl, program, buffer, indices, grainBuffer, indexCount, uniforms, bed, ready = false, failed = false, frame = 0;
  let dirty = true, lastStroke = null, lastTime = 0, lastPaint = -Infinity, sceneTime = 0, settling = false;
  const grains = [], grainData = new Float32Array(1200 * 4);
  const textures = [];
  const vertexSource = `
    #ifdef GL_ES
    precision highp float;
    varying mediump vec2 v_uv;
    varying mediump vec3 v_world;
    varying mediump float v_life;
    #else
    varying vec2 v_uv;
    varying vec3 v_world;
    varying float v_life;
    #endif
    attribute vec2 a_position;
    attribute vec4 a_grain;
    uniform float u_grains,u_dpr;
    uniform sampler2D u_bed;
    uniform float u_viewH,u_depth;
    float surface(vec2 uv) {
      float x=(uv.x-.5)*2.0,z=(.70-uv.y*.82)*u_depth;
      return .012*sin(x*5.0+z*4.0)+.007*sin(z*22.0-x*3.0)+(texture2D(u_bed,uv).r*255.0-128.0)/64.0*.025;
    }
    void main() {
      vec2 uv=u_grains>.5?a_grain.xy:a_position;
      vec3 p=vec3((uv.x-.5)*2.0,surface(uv),(.70-uv.y*.82)*u_depth);
      if(u_grains>.5)p.y+=a_grain.z;
      v_life=a_grain.w;
      gl_PointSize=1.5*u_dpr;
      gl_Position=vec4(p.x,(p.y*.76-p.z*.65)*2.0/u_viewH,-(p.y*.65+p.z*.76)*.7/max(1.0,u_depth),1.0);
      v_uv=uv;v_world=p;
    }
  `;
  const fragmentSource = `
    #ifdef GL_ES
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying mediump vec2 v_uv;
    varying mediump vec3 v_world;
    varying mediump float v_life;
    #else
    varying vec2 v_uv;
    varying vec3 v_world;
    varying float v_life;
    #endif
    uniform sampler2D u_bed;
    uniform vec2 u_cell,u_cover,u_resolution;
    uniform sampler2D u_day,u_night;
    uniform float u_time;
    uniform float u_nightMix,u_grains,u_depth,u_dpr;
    float surface(vec2 uv) {
      float x=(uv.x-.5)*2.0,z=(.70-uv.y*.82)*u_depth;
      return .012*sin(x*5.0+z*4.0)+.007*sin(z*22.0-x*3.0)+(texture2D(u_bed,uv).r*255.0-128.0)/64.0*.025;
    }
    float bayer2(vec2 p){p=mod(floor(p),2.0);return mod(p.x*2.0+p.y*3.0,4.0);}
    float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    vec3 ink(float band){
      vec3 dark=mix(vec3(.10,.075,.065),vec3(.035,.065,.09),u_nightMix);
      vec3 clay=mix(vec3(.56,.22,.13),vec3(.17,.29,.33),u_nightMix);
      vec3 coral=mix(vec3(.88,.49,.31),vec3(.45,.57,.58),u_nightMix);
      vec3 paper=mix(vec3(.96,.88,.72),vec3(.82,.85,.79),u_nightMix);
      return band<1.0?dark:band<2.0?clay:band<3.0?coral:paper;
    }
    vec3 halftone(vec3 pigment,vec2 pixel,float tide){
      float tone=clamp(dot(pigment,vec3(.25,.60,.15))*1.65+tide-.08,0.0,.999)*3.0;
      float band=floor(tone),coverage=1.0-fract(tone);
      vec2 screen=mat2(.966,-.259,.259,.966)*(pixel/u_dpr)/3.4;
      float radius=sqrt(coverage)*.70;
      float dots=1.0-smoothstep(radius-.13,radius+.13,length(fract(screen)-.5));
      dots=mix(dots,1.0,smoothstep(.94,1.0,coverage));
      return mix(ink(band+1.0),ink(band),dots);
    }
    vec3 backdrop(vec2 uv){
      vec2 p=(uv-.5)*u_cover+.5;
      return mix(texture2D(u_day,p).rgb,texture2D(u_night,p).rgb,u_nightMix);
    }
    void main(){
      float dither=(bayer2(gl_FragCoord.xy)*4.0+bayer2(gl_FragCoord.xy/2.0)+.5)/16.0;
      if(u_grains>.5){
        if(length(gl_PointCoord-.5)>.5||v_life<dither)discard;
        gl_FragColor=vec4(mix(vec3(.85,.55,.29),vec3(.53,.59,.70),u_nightMix),1.0);return;
      }
      float distanceFade=smoothstep(-.12,.015,v_world.z/u_depth);
      vec2 screenUV=gl_FragCoord.xy/u_resolution;
      float wind=sin(screenUV.x*8.0+sin(screenUV.y*6.0-u_time*.12))*sin(screenUV.y*5.0+u_time*.10);
      if(distanceFade<dither){
        gl_FragColor=vec4(halftone(backdrop(screenUV),gl_FragCoord.xy,wind*.035),1.0);return;
      }
      float left=surface(v_uv-vec2(u_cell.x,0.0)),right=surface(v_uv+vec2(u_cell.x,0.0));
      float down=surface(v_uv-vec2(0.0,u_cell.y)),up=surface(v_uv+vec2(0.0,u_cell.y));
      vec3 normal=normalize(vec3((left-right)/(4.0*u_cell.x),1.0,(up-down)/(1.64*u_cell.y*u_depth)));
      float speck=grain(floor(v_world.xz*650.0));
      normal=normalize(normal+vec3((speck-.5)*.045,0.0,(grain(floor(v_world.zx*830.0))-.5)*.045));
      float ripple=sin(v_world.z*300.0+sin(v_world.x*13.0)*2.0+sin(v_world.z*31.0+v_world.x*5.0));
      normal=normalize(normal+vec3(.025*cos(v_world.x*13.0)*ripple,0.0,ripple*.09));
      float diffuse=.40+.60*max(0.0,dot(normal,normalize(vec3(.7,1.0,-.6))));
      float depression=(texture2D(u_bed,v_uv).r*255.0-128.0)/64.0;
      float occlusion=1.0+min(0.0,depression)*.22;
      vec3 warm=mix(vec3(.61,.31,.17),vec3(.79,.45,.25),.5+speck*.12);
      vec3 cool=mix(vec3(.24,.34,.37),vec3(.46,.55,.54),.4+speck*.12);
      vec3 pigment=mix(warm,cool,u_nightMix)*diffuse*occlusion;
      float z=v_world.z/u_depth,center=.76+.13*sin(z*10.0+.8),width=.014+.018*smoothstep(-.12,.5,z);
      float road=1.0-smoothstep(width,width+.004,abs(v_uv.x-center));
      pigment=mix(pigment,mix(vec3(.91,.76,.51),vec3(.77,.72,.58),u_nightMix)*diffuse,road);
      float copyShade=smoothstep(.27,.54,v_uv.x);
      pigment=mix(pigment*.16,pigment,copyShade);
      pigment=halftone(pigment,gl_FragCoord.xy,wind*.12*copyShade*(1.0-road));
      gl_FragColor=vec4(pigment,1.0);
    }
  `;
  function release() {
    if (!gl) return;
    textures.forEach(texture=>gl.deleteTexture(texture)); textures.length=0;
    if(buffer) gl.deleteBuffer(buffer);
    if(indices) gl.deleteBuffer(indices);
    if(grainBuffer) gl.deleteBuffer(grainBuffer);
    if(program) gl.deleteProgram(program);
    program=buffer=indices=grainBuffer=null;ready=false;
  }
  function compile(type,source) {
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw new Error(message);}
    return shader;
  }
  function makeBed(){
    const width=512,height=224,mask=new Uint8Array(width*height);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const u=x/(width-1),z=.70-y/(height-1)*.82,center=.76+.13*Math.sin(z*10+.8),road=.014+.018*Math.max(0,Math.min(1,(z+.12)/.62));
      mask[y*width+x]=u>.40&&Math.abs(u-center)>road*1.2?1:0;
    }
    return createSandBed(width,height,mask);
  }
  function mesh(){
    const width=320,height=192,uv=new Float32Array(width*height*2),faces=new Uint16Array((width-1)*(height-1)*6);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*2;uv[i]=x/(width-1);const v=y/(height-1);uv[i+1]=v<.9?v/.9:1.0+(v-.9)*13.0;}
    let n=0;for(let y=0;y<height-1;y++)for(let x=0;x<width-1;x++){const a=y*width+x,b=a+1,c=a+width,d=c+1;faces.set([a,c,b,b,c,d],n);n+=6;}
    return {uv,faces};
  }
  function surface(u,v,depth){
    const x=(u-.5)*2,z=(.70-v*.82)*depth;
    const gx=Math.max(0,Math.min(bed.width-1,u*(bed.width-1))),gy=Math.max(0,Math.min(bed.height-1,v*(bed.height-1)));
    const ix=Math.floor(gx),iy=Math.floor(gy),fx=gx-ix,fy=gy-iy;
    const at=(xx,yy)=>bed.levels[Math.min(bed.height-1,yy)*bed.width+Math.min(bed.width-1,xx)];
    const h=(at(ix,iy)*(1-fx)+at(ix+1,iy)*fx)*(1-fy)+(at(ix,iy+1)*(1-fx)+at(ix+1,iy+1)*fx)*fy;
    return .012*Math.sin(x*5+z*4)+.007*Math.sin(z*22-x*3)+h*.025;
  }
  function initialize() {
    if(ready)return true;
    if(!running||failed||!day.complete||!night.complete||!day.naturalWidth||!night.naturalWidth)return false;
    try{
      gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true,antialias:false,depth:true,stencil:false});
      if(!gl||gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)<1){failed=true;footer.dataset.sandEffect='static';return false;}
      const vertex=compile(gl.VERTEX_SHADER,vertexSource);let fragment;
      try{fragment=compile(gl.FRAGMENT_SHADER,fragmentSource);}catch(error){gl.deleteShader(vertex);throw error;}
      program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);gl.deleteShader(vertex);gl.deleteShader(fragment);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      const geometry=mesh();indexCount=geometry.faces.length;
      gl.bufferData(gl.ARRAY_BUFFER,geometry.uv,gl.STATIC_DRAW);
      indices=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,geometry.faces,gl.STATIC_DRAW);
      const position=gl.getAttribLocation(program,'a_position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
      grainBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,grainBuffer);gl.bufferData(gl.ARRAY_BUFFER,Math.max(grainData.byteLength,320*192*16),gl.DYNAMIC_DRAW);
      const grain=gl.getAttribLocation(program,'a_grain');gl.enableVertexAttribArray(grain);gl.vertexAttribPointer(grain,4,gl.FLOAT,false,0,0);
      if(!bed)bed=makeBed();
      const texture=gl.createTexture();textures.push(texture);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,bed.width,bed.height,0,gl.RGBA,gl.UNSIGNED_BYTE,bed.pack());gl.uniform1i(gl.getUniformLocation(program,'u_bed'),0);gl.enable(gl.DEPTH_TEST);
      // The sky stays registered to screen coordinates; only the foreground mesh is displaced.
      [day,night].forEach((image,i)=>{
        const plateCanvas=document.createElement('canvas');plateCanvas.width=480;plateCanvas.height=Math.round(480*image.naturalHeight/image.naturalWidth);
        const context=plateCanvas.getContext('2d');context.imageSmoothingQuality='high';context.drawImage(image,0,0,plateCanvas.width,plateCanvas.height);
        const plate=gl.createTexture();textures.push(plate);gl.activeTexture(gl.TEXTURE0+i+1);gl.bindTexture(gl.TEXTURE_2D,plate);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,plateCanvas);
        gl.uniform1i(gl.getUniformLocation(program,i?'u_night':'u_day'),i+1);
      });
      uniforms={};['u_viewH','u_cell','u_nightMix','u_grains','u_dpr','u_depth','u_cover','u_resolution','u_time'].forEach(name=>uniforms[name]=gl.getUniformLocation(program,name));
      gl.clearColor(0,0,0,0);ready=true;dirty=true;footer.dataset.sandEffect='ready';canvas.style.visibility='';return true;
    }catch(error){release();failed=true;canvas.style.visibility='hidden';footer.dataset.sandEffect='static';console.warn('Footer sand effect unavailable:',error.message);return false;}
  }
  function stop(){cancelAnimationFrame(frame);frame=0;lastStroke=null;lastTime=0;lastPaint=-Infinity;}
  function schedule(){if(running&&!frame)frame=requestAnimationFrame(draw);}
  function draw(){
    frame=0;if(!running||!initialize())return;
    const now=performance.now(),dt=lastTime?Math.min((now-lastTime)/1000,.035):.016;
    lastTime=now;
    sceneTime+=dt;
    const upload=dirty||settling,hadGrains=grains.length>0;
    if(upload)settling=bed.settle();
    for(let i=grains.length-1;i>=0;i--){
      const g=grains[i];g.life-=dt*2.4;g.u+=g.du*dt;g.v+=g.dv*dt;g.height+=g.rise*dt;g.rise-=.35*dt;
      if(g.height<0){g.height=0;g.du*=.6;g.dv*=.6;g.rise=Math.max(0,-g.rise*.2);g.life-=dt*4;}
      if(g.life<=0||g.u<0||g.u>1||g.v<0||g.v>1)grains.splice(i,1);
    }
    const rect=footer.getBoundingClientRect(),ratio=Math.min(window.devicePixelRatio||1,1.5);
    const width=Math.max(1,Math.round(rect.width*ratio)),height=Math.max(1,Math.round(rect.height*ratio));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;dirty=true;}
    if(upload||hadGrains||now-lastPaint>=1000/30){
      lastPaint=now-(Number.isFinite(lastPaint)?(now-lastPaint)%(1000/30):0);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,textures[0]);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      if(upload)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,bed.width,bed.height,gl.RGBA,gl.UNSIGNED_BYTE,bed.pack());
      gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const aspect=rect.width/Math.max(rect.height,1);
      gl.uniform1f(uniforms.u_viewH,2/aspect);gl.uniform1f(uniforms.u_depth,3/aspect);gl.uniform2f(uniforms.u_cell,1/bed.width,1/bed.height);
      const imageAspect=day.naturalWidth/day.naturalHeight;
      gl.uniform2f(uniforms.u_cover,Math.min(1,aspect/imageAspect),Math.min(1,imageAspect/aspect));
      gl.uniform2f(uniforms.u_resolution,width,height);gl.uniform1f(uniforms.u_time,sceneTime);
      gl.uniform1f(uniforms.u_nightMix,night===day?0:parseFloat(getComputedStyle(night).opacity)||0);
      gl.uniform1f(uniforms.u_grains,0);gl.uniform1f(uniforms.u_dpr,ratio);
      gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_SHORT,0);
      if(grains.length){
        grains.forEach((g,i)=>grainData.set([g.u,g.v,g.height,g.life],i*4));
        gl.bindBuffer(gl.ARRAY_BUFFER,grainBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,grainData.subarray(0,grains.length*4));
        gl.uniform1f(uniforms.u_grains,1);gl.drawArrays(gl.POINTS,0,grains.length);
      }
      dirty=false;
    }
    schedule();
  }
  function sync(){running=visible&&!document.hidden&&!reduce.matches;footer.dataset.sceneRunning=String(running);if(!running)stop();else if(initialize()){dirty=true;schedule();}}
  function rake(event){
    if(!running||event.target?.closest('a,button')||!initialize())return;
    const rect=footer.getBoundingClientRect();if(!rect.width||!rect.height)return;
    const u=(event.clientX-rect.left)/rect.width,screenY=(.5-(event.clientY-rect.top)/rect.height)*2*rect.height/rect.width;
    const depth=3*rect.height/rect.width;
    let z=-screenY/.65,v=(.70-z/depth)/.82;
    for(let i=0;i<4;i++){z=(surface(u,v,depth)*.76-screenY)/.65;v=(.70-z/depth)/.82;}
    if(v<0||v>1){lastStroke=null;return;}
    const x=u*bed.width,y=v*bed.height;
    const radius=Math.max(2,Math.min(10,12*bed.width/rect.width));
    const previous=lastStroke||[x,y],dx=x-previous[0],dy=y-previous[1],distance=Math.hypot(dx,dy);
    if(lastStroke&&distance<.3)return;
    const steps=Math.min(64,Math.max(1,Math.ceil(distance/(radius*.4))));let changed=false;
    for(let i=1;i<=steps;i++){
      const cx=previous[0]+dx*i/steps,cy=previous[1]+dy*i/steps;
      if(!bed.carve(cx,cy,radius,.11,dx,dy))continue;
      changed=true;
      if(bed.levels[Math.min(bed.height-1,Math.floor(cy))*bed.width+Math.min(bed.width-1,Math.floor(cx))]>=0)continue;
      for(let n=0;n<5&&grains.length<1200;n++){
        const angle=Math.atan2(dy,dx)+Math.PI/2+(Math.random()-.5)*.8+(n%2?Math.PI:0),sx=Math.cos(angle),sy=Math.sin(angle);
        grains.push({u:(cx+sx*radius)/bed.width,v:(cy+sy*radius)/bed.height,height:.001,du:sx*(.025+Math.random()*.035),dv:sy*(.055+Math.random()*.05),rise:.035+Math.random()*.045,life:.6+Math.random()*.4});
      }
    }
    lastStroke=[x,y];if(changed){dirty=true;schedule();}
  }
  footer.addEventListener('pointermove',rake,{passive:true});
  footer.addEventListener('pointerdown',rake,{passive:true});
  footer.addEventListener('pointerup',()=>lastStroke=null);
  footer.addEventListener('pointercancel',()=>lastStroke=null);
  footer.addEventListener('pointerleave',()=>lastStroke=null);
  new Set([day,night]).forEach(image=>image.addEventListener('load',()=>{if(ready){stop();release();}sync();}));
  night.addEventListener('transitionrun',event=>{if(event.propertyName==='opacity'){dirty=true;schedule();}});
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();ready=false;stop();program=buffer=indices=grainBuffer=null;textures.length=0;canvas.style.visibility='hidden';});
  canvas.addEventListener('webglcontextrestored',()=>{failed=false;sync();});
  if(typeof IntersectionObserver==='function')new IntersectionObserver(entries=>{visible=entries.some(entry=>entry.isIntersecting);sync();},{threshold:0}).observe(footer);
  window.addEventListener('resize',()=>{dirty=true;lastStroke=null;schedule();},{passive:true});
  window.addEventListener('pagehide',()=>{running=false;stop();release();});
  window.addEventListener('pageshow',sync);
  document.addEventListener('visibilitychange',sync);reduce.addEventListener('change',sync);sync();
})();
