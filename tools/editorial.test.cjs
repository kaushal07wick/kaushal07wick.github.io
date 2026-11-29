const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = resolve(__dirname, '..');
const read = name => readFileSync(resolve(root, name), 'utf8');
const marked = require('../assets/vendor/marked-15.0.12.min.js');
const tick = () => new Promise(resolve => setImmediate(resolve));
function element() {
  const events = {}, classes = new Set();
  return { events, value:'', textContent:'', innerHTML:'', checked:false, hidden:false, style:{}, dataset:{}, children:[],
    classList:{ add:x=>classes.add(x), remove:x=>classes.delete(x), contains:x=>classes.has(x), toggle:x=>classes.has(x)?classes.delete(x):classes.add(x) },
    addEventListener(name, fn){ events[name]=fn; }, querySelectorAll(){return[];}, querySelector(){return null;},
    appendChild(child){this.children.push(child);}, focus(){}, remove(){}, showModal(){this.open=true;}, close(){this.open=false;},
    getAttribute(name){return this[name]||null;}, setAttribute(name,value){this[name]=value;}, firstElementChild:{textContent:''} };
}
function article({search='',path='/blog/osmogrep/',fetch,storageBlocked=false,framed=false}={}) {
  const ids = new Map(), events = {};
  const document = { documentElement:{dataset:{theme:'light'}},getElementById(id){if(!ids.has(id))ids.set(id,element());return ids.get(id);},createElement:element };
  const context = { document, marked, URLSearchParams, location:{search,pathname:path,origin:'https://folio.test',hash:''},
    sessionStorage:{getItem(){if(storageBlocked)throw Error('Blocked');return ''; }}, navigator:{clipboard:{writeText:async()=>{}}},
    fetch:fetch|| (async()=>({ok:true,text:async()=> 'title: OsmoGrep\nauthor: Kaushal\n# OsmoGrep\n\nA small introduction.\n\n- one\n- two'})),
    addEventListener(name,fn){events[name]=fn;},scrollY:120,scrollTo(...args){context.scrolled=args;},setTimeout(){},requestAnimationFrame:fn=>fn() };
  context.window=context;context.parent=framed?{}:context;
  runInNewContext(read('assets/blog-post.js'), context);
  return {context,events,ids};
}
function studio({storageBlocked=false,fetch}={}) {
  const ids = new Map(), events = {}, messages = [], snapshots = [];
  const get = id => {if(!ids.has(id))ids.set(id,element());return ids.get(id);};
  get('pv').contentWindow={postMessage:(...args)=>messages.push(args)};
  const context={document:{getElementById:get,documentElement:{dataset:{theme:'light'}},querySelector:()=>get('theme'),querySelectorAll:()=>[],addEventListener(name,fn){events[name]=fn;},createElement:element},
    location:{hostname:'localhost',origin:'http://localhost:4321'},
    localStorage:{getItem:()=>null,setItem:(...args)=>snapshots.push(args),removeItem(){}},
    sessionStorage:{setItem(){if(storageBlocked)throw Error('Blocked');}},
    fetch:fetch||(async()=>({ok:true,json:async()=>[]})),
    addEventListener(){},setTimeout(){},clearTimeout(){},queueMicrotask:fn=>fn(),URL,Blob,console };
  context.window=context;
  runInNewContext(read('assets/studio.js'),context);
  return {context,ids,get,messages,snapshots,events};
}

test('real Markdown renders from the shared local library without a CDN', async()=>{
  const page=article();await tick();
  assert.match(page.ids.get('posthead').innerHTML,/<h1[^>]*>OsmoGrep<\/h1>/);
  assert.match(page.ids.get('content').innerHTML,/<ul>\s*<li>one<\/li>\s*<li>two<\/li>/);
  const html=read('blog-post.html');
  assert.doesNotMatch(html,/https:\/\/.*(?:marked|highlight)/);
  assert.ok(html.includes('/assets/vendor/marked-15.0.12.min.js'));
});

test('missing posts and invalid slugs show an error instead of rendering an error document', async()=>{
  const missing=article({fetch:async()=>({ok:false,status:404})});await tick();
  assert.equal(missing.ids.get('content').firstElementChild.textContent,'Article not found.');
  const invalid=article({search:'?file=../../secret',fetch:()=>{throw Error('Must not fetch');}});await tick();
  assert.equal(invalid.ids.get('content').firstElementChild.textContent,'Article not found.');
});

test('draft messages require the same-origin Studio parent and preserve scroll and theme', async()=>{
  const page=article({search:'?file=__draft&studio=1',framed:true,storageBlocked:true});await tick();
  const send=overrides=>page.events.message({source:page.context.parent,origin:'https://folio.test',data:{type:'studio:draft',markdown:'title: New article\n# New article\n\nLive body',theme:'dark'},...overrides});
  const before=page.ids.get('content').innerHTML;
  send({origin:'https://wrong.test'});send({source:{}});send({data:{type:'studio:draft',markdown:42}});
  assert.equal(page.ids.get('content').innerHTML,before);
  send();await tick();
  assert.match(page.ids.get('content').innerHTML,/Live body/);
  assert.equal(page.context.document.documentElement.dataset.theme,'dark');
  assert.deepEqual(Array.from(page.context.scrolled),[0,120]);
  const publicPage=article();await tick();
  publicPage.events.message({source:publicPage.context.parent,origin:'https://folio.test',data:{type:'studio:draft',markdown:'wrong'}});
  assert.doesNotMatch(publicPage.ids.get('content').innerHTML,/wrong/);
});

test('code copy reports denied permission honestly and copies only code on success',async()=>{
  const page=article();await tick();
  const code={className:'language-rust',textContent:'cargo run'};
  const pre=element();pre.querySelector=()=>code;
  page.context.enhanceContent({querySelectorAll:selector=>selector==='pre'?[pre]:[]});
  const button=pre.children[0];
  page.context.navigator.clipboard.writeText=async()=>{throw Error('Denied');};
  await button.onclick();assert.equal(button.textContent,'Select to copy');
  let copied;page.context.navigator.clipboard.writeText=async text=>{copied=text;};
  await button.onclick();assert.equal(copied,'cargo run');assert.equal(button.textContent,'Copied');
});

test('Studio opens one preview frame and updates the newest draft without reloads or session storage',async()=>{
  const page=studio({storageBlocked:true});await tick();
  const pv=page.get('pv');assert.equal(pv.src,'/blog-post.html?file=__draft&studio=1');
  page.get('title').value='Current title';page.get('body').value='Current body';
  assert.doesNotThrow(()=>page.context.saveDraft());
  assert.ok(page.snapshots.length>=2);
  assert.equal(page.messages.length,0);
  pv.onload();
  assert.match(page.messages[0][0].markdown,/Current body/);
  assert.equal(page.messages[0][1],'http://localhost:4321');
  page.get('body').value='Updated body';page.context.saveDraft();
  assert.match(page.messages.at(-1)[0].markdown,/Updated body/);
  assert.equal(pv.src,'/blog-post.html?file=__draft&studio=1');
});

test('Studio keeps editor fields intact when a post cannot load',async()=>{
  const page=studio();await tick();page.get('body').value='Keep this draft';page.get('title').value='In progress';
  page.context.fetch=async()=>({ok:false,status:404});
  await page.context.chooseLoad('missing-post');
  assert.equal(page.get('body').value,'Keep this draft');assert.equal(page.get('title').value,'In progress');
  assert.match(page.get('status').textContent,/draft has been kept/);
});

test('blocked persistent storage never reports a saved draft, and restored work remains protected',async()=>{
  const page=studio();await tick();
  page.context.localStorage.setItem=()=>{throw Error('Storage full');};
  page.get('body').value='Important draft';
  assert.equal(page.context.saveDraft(),false);
  assert.match(page.get('status').textContent,/Export .md/);
  page.context.localStorage.getItem=()=>JSON.stringify({title:'Restored',body:'Unpublished work'});
  page.context.restoreAutosave();
  const switching=page.context.chooseLoad('other-post');
  assert.equal(page.get('modal').open,true);
  page.context.closeModal(false);await switching;
  assert.equal(page.get('body').value,'Unpublished work');
});

test('Studio API failures are actionable, and media errors do not look like an empty library',async()=>{
  const page=studio();await tick();
  page.context.fetch=async()=>({ok:false,headers:{get:()=> 'text/html'}});
  await assert.rejects(page.context.api('/cms/images'),/python3 tools\/cms.py/);
  await page.context.openPicker('body');
  assert.match(page.get('pickGrid').textContent,/python3 tools\/cms.py/);
  assert.equal(page.get('picker').open,true);
  page.context.fetch=async()=>({ok:false,headers:{get:()=> 'application/json'},json:async()=>({error:'Sign in again'})});
  await assert.rejects(page.context.api('/cms/images'),/Sign in again/);
});

test('native confirmation cancels without approving a destructive action',async()=>{
  const page=studio();await tick();
  const promise=page.context.openModal({message:'Delete?',danger:true});
  assert.equal(page.get('modal').open,true);
  page.get('modal').events.cancel({preventDefault(){}});
  assert.equal(await promise,false);assert.equal(page.get('modal').open,false);
});

test('blog index excludes drafts and failed posts and escapes frontmatter',async()=>{
  const ids=new Map(),get=id=>{if(!ids.has(id))ids.set(id,element());return ids.get(id);};
  const document={getElementById:get,createElement:element,querySelectorAll:()=>[],addEventListener(){}};
  const context={document,fetch:async url=>url==='/posts/index.json'?{ok:true,json:async()=>['ready.md','hidden.md','missing.md']}:{ok:!url.includes('missing'),text:async()=>url.includes('hidden')?'draft: true\n# Hidden':'title: <script>bad()</script>\nsubtitle: A & B\n# Post\n\nHello'}};
  runInNewContext(read('assets/blog-index.js'),context);await tick();
  assert.equal(get('post-list').children.length,1);
  assert.match(get('post-list').children[0].innerHTML,/&lt;script&gt;/);
  assert.doesNotMatch(get('post-list').children[0].innerHTML,/<script>/);
  assert.equal(get('dt-count').textContent,1);
});

test('generated articles use the updated template, and every local script/style/font exists',()=>{
  const template=read('blog-post.html');
  for(const name of ['blog-post.html','blog.html','studio/index.html',...JSON.parse(read('posts/index.json')).map(name=>'blog/'+name.replace(/\.md$/,'')+'/index.html')]){
    const html=read(name);
    assert.doesNotMatch(html,/Instrument.Serif|Italic line under the title/);
    for(const match of html.matchAll(/(?:src|href)="(\/assets\/[^"?#]+)[^"\s]*"/g))assert.ok(existsSync(resolve(root,match[1].slice(1))),name+': '+match[1]);
    if(name.startsWith('blog/'))assert.equal(html.slice(html.indexOf('<body')),template.slice(template.indexOf('<body')));
  }
});

test('CMS server keeps the homepage at root and Studio at its own route',()=>{
  execFileSync('python3',['-c',`
import importlib.util
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('cms','tools/cms.py')
cms=importlib.util.module_from_spec(spec);spec.loader.exec_module(cms)
handler=object.__new__(cms.Handler)
with patch('http.server.SimpleHTTPRequestHandler.do_GET') as get:
    handler.path='/'
    handler.do_GET()
    assert handler.path=='/'
    handler.path='/studio/'
    handler.do_GET()
    assert handler.path=='/studio/index.html'
    assert get.call_count==2
`],{cwd:root,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
});
