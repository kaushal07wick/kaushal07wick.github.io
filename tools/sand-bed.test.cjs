const test=require('node:test');
const assert=require('node:assert/strict');
let createSandBed;
test.before(async()=>({createSandBed}=await import('../assets/footer-sand.mjs')));
const volume=bed=>bed.levels.reduce((sum,value)=>sum+value,0);
test('raking cuts a groove and deposits the same sand in the two banks',()=>{
  const width=100,height=60,bed=createSandBed(width,height,new Uint8Array(width*height).fill(1));
  for(let x=20;x<80;x+=2)assert.equal(bed.carve(x,30,6,.16,1,0),true);
  assert.ok(bed.levels[30*width+50]<-.2);
  assert.ok(bed.levels[22*width+50]>0);
  assert.ok(bed.levels[38*width+50]>0);
  assert.ok(Math.abs(volume(bed))<.001);
});
test('steep piles settle conservatively and stop changing at their resting slope',()=>{
  const bed=createSandBed(100,60,new Uint8Array(6000).fill(1));
  for(let x=20;x<80;x+=2)bed.carve(x,30,6,.3,1,0);
  let passes=0;while(passes<300&&bed.settle())passes++;
  assert.ok(passes>0&&passes<300);assert.ok(Math.abs(volume(bed))<.001);
  assert.ok(Math.min(...bed.levels)>=-.751);
  for(let y=0;y<60;y++)for(let x=0;x<99;x++)assert.ok(Math.abs(bed.levels[y*100+x]-bed.levels[y*100+x+1])<.121);
});
test('protected ground and boundaries never lose sand or acquire holes without somewhere to put the displaced material',()=>{
  const mask=new Uint8Array(1600);mask[20*40+20]=1;
  const isolated=createSandBed(40,40,mask);assert.equal(isolated.carve(20,20,5),false);assert.equal(volume(isolated),0);
  const all=new Uint8Array(1600).fill(1);for(let y=0;y<40;y++)all[y*40+20]=0;
  const bed=createSandBed(40,40,all);bed.carve(0,0,5);bed.carve(20,20,5);
  for(let i=0;i<20;i++)bed.settle();
  for(let y=0;y<40;y++)assert.equal(bed.levels[y*40+20],0);
  assert.ok(Math.abs(volume(bed))<.001);
});
test('height textures preserve neutral terrain and encode dug and raised areas',()=>{
  const bed=createSandBed(40,40,new Uint8Array(1600).fill(1));
  assert.equal(bed.pack()[0],128);bed.carve(20,20,5,.5);
  const bytes=bed.pack();assert.ok(bytes[(20*40+20)*4]<128);assert.ok(bytes[(13*40+20)*4]>128);
  assert.equal(bytes[1],255);assert.equal(bytes[3],255);
});
