// Deterministic playback test. No browser, network or installed JS packages required.
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const dir = path.resolve(__dirname,'../..');
const read = name => fs.readFileSync(path.join(dir,name),'utf8');

const frames = JSON.parse(execFileSync('python3',['-B','-c',`
import json, tempfile
from pathlib import Path
import shows
with tempfile.TemporaryDirectory() as tmp:
    shows.EXPORTS = Path(tmp)
    print(json.dumps(dict(leds=shows.layout(), shows=shows.generate())))
`],{cwd:dir,maxBuffer:8*1024*1024,stdio:['ignore','pipe','inherit']}));
const noop = ()=>{};
const context = {
  fillRect:noop, createRadialGradient:()=>({addColorStop:noop}),
  beginPath:noop, arc:noop, fill:noop
};
let downloaded;
function element() {
  return {
    value:"",add:noop,querySelector(){return this.children[1].children[0];},
    children:[],dataset:{},style:{setProperty:noop},getContext:()=>context,
    append(...els){this.children.push(...els);},
    addEventListener(type,fn){this['on'+type]=fn;},
    setAttribute(key,value){this[key]=value;},
    removeAttribute(key){delete this[key];},
    click(){if (this.download) downloaded=this;else this.onclick();},
    remove:noop
  };
}
const controls = Object.fromEntries([...read('studio.html').matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],element()]));
const doc = Object.assign(element(),{
  getElementById:id=>controls[id],querySelectorAll:()=>[],
  createElement:element,body:element()
});
let draw, select, resize, tick, now=0;
const scope = {
  Option:class {},document:doc, Uint8Array, Blob, URL, atob, setTimeout:noop, model:frames,
  matchMedia:()=>({matches:true}), performance:{now:()=>now},
  requestAnimationFrame:fn=>{tick=fn;return 1;},
  cancelAnimationFrame:()=>{tick=null;},
  ResizeObserver:class {constructor(fn){resize=fn;} observe(){}},
  createTree:()=>({draw(rgb,id){draw={rgb,id};},reset:noop}),
  createInspector(canvas,leds,callback){
    select=callback;
    return {draw(rgb,id,mode){
      assert.equal(rgb,draw.rgb);
      assert.equal(id,draw.id);
      draw.mode=mode;
    }};
  }
};
vm.createContext(scope);
for (const script of ['simulator.js','studio.js']) vm.runInContext(read(script),scope,{filename:script});
async function verify() {
  const c=controls;
  assert.equal(c.shows.children.length,6);
  for (const [i,show] of frames.shows.entries()) {
    c.shows.children[i].click();
    const data=Buffer.from(show.frames,'base64');
    assert.equal(c.seek.value,0);
    c.prev.click();
    assert.equal(c.seek.value,data.length/633-1);
    c.next.click();
    assert.equal(c.seek.value,0);
    for (const index of [0,1,42,88,251,c.seek.max,88]) {
      c.seek.valueAsNumber=index;
      c.seek.oninput();
      assert.equal(c.seek.value,index);
      assert.deepEqual(draw.rgb,scope.simulate(data.subarray(index*633,(index+1)*633)).rgb);
    }
    select(209);
    c.map.click();
    resize();
    assert.equal(draw.id,209);
    assert.equal(draw.mode,'map');
    assert.equal(c.seek.value,88);
    assert.match(c.detail.textContent,/LED 210/);
    c.strip.click();
    select(-1);
    c.speed.onchange({target:{value:'2'}});
    c.play.click();
    tick(now+=500);
    assert.equal(c.seek.value,130);
    c.play.click();
    assert.equal(tick,null);
    c.export.click();
    assert.equal(downloaded.download,show.id+'.gif');
    const blob=require('node:buffer').resolveObjectURL(downloaded.href);
    assert.deepEqual(Buffer.from(await blob.arrayBuffer()),Buffer.from(show.gif,'base64'));
    URL.revokeObjectURL(downloaded.href);
  }
  c.loop.click();
  c.play.click();
  tick(now+=10000);
  assert.equal(c.seek.value,c.seek.max);
  assert.equal(tick,null);
  doc.onkeydown({key:'ArrowLeft',target:{matches:()=>true}});
  assert.equal(c.seek.value,c.seek.max);
  // File order differs from stage order. Skip the preview and stop after stage two.
  Object.assign(frames.shows[0],{sequence:'Test',stage:2});
  Object.assign(frames.shows[1],{sequence:'Test',previewOnly:true});
  Object.assign(frames.shows[2],{sequence:'Test',stage:1,once:true});
  c.shows.children[1].click();
  assert.equal(c.export.disabled,true);
  c.sequence.click();
  assert.equal(c.title.textContent,frames.shows[2].name);
  assert.equal(c.loop['aria-pressed'],'false');
  tick(now+=4100);
  assert.equal(c.title.textContent,frames.shows[0].name);
  tick(now+=4100);
  assert.equal(c.seek.value,c.seek.max);
  assert.equal(tick,null);
  console.log('6 shows passed deterministic playback, seeks, selection, redraw and download checks.');
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
