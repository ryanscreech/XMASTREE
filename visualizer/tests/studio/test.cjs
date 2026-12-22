// From repo root, run node visualizer/tests/studio/test.cjs with playwright-core
// and its WebKit browser installed. WEBKIT_PATH optionally selects pw_run.sh.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {pathToFileURL} = require('node:url');
const {webkit} = require('playwright-core');

async function check() {
  const dir = fs.mkdtempSync(path.join(tmpdir(),'studio-test-'));
  let browser;
  try {
    for (const name of ['studio.js','studio.html','shows.py','helpers.py','layout.py','build.py','simulator.js','wall.js']) {
      fs.copyFileSync(path.resolve(__dirname,'../..',name),path.join(dir,name));
    }
    const write = (name,body)=>fs.writeFileSync(path.join(dir,name),body);
    write('studio.css','canvas{max-width:220px} #wave{height:20px}');
    write('tree.js',`
      window.createTree = () => ({
        draw(rgb,id) {window.last = {rgb,id}; return {peak:1.234,mean:.0321};},
        showWallOnly(on) {window.wallOnlyShown = on;},
        showDarkRoom(on) {window.darkRoomShown = on;},
        reset() {window.didReset = true;}
      });
    `);
    write('inspector.js',`
      window.createInspector = (canvas, leds, callback) => {
        window.chooseLED = callback;
        return {draw(rgb,id,mode) {
          if (rgb!==last.rgb || id!==last.id) throw Error('Unsynchronised draws');
          window.currentMode = mode;
          window.paints = (window.paints||0)+1;
        }};
      };
    `);
    execFileSync('python3',['-B','build.py'],{cwd:dir,stdio:'inherit'});
    browser = await webkit.launch({executablePath:process.env.WEBKIT_PATH});
    const page = await browser.newPage({offline:true, reducedMotion:'reduce'});
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{ if (/^https?:/.test(r.url())) errors.push(r.url()); });
    await page.goto(pathToFileURL(path.join(dir,'XMASTREE.html')).href);
    await page.locator('#layout summary').click();
    const frame = ()=>page.locator('#seek').evaluate(el=>el.valueAsNumber);
    const click = id=>page.locator('#'+id).click();
    const manifest = JSON.parse(fs.readFileSync(path.join(dir,'exports/manifest.json')));
    assert.deepEqual(errors,[]);
    assert.equal(manifest.length,6);
    assert.equal(await page.locator('#shows button').count(),6);
    for (const [i,show] of manifest.entries()) {
      await page.locator('#shows button').nth(i).click();
      assert.equal(await frame(),0);
      await click('prev');
      assert.equal(await frame(),show.frames-1);
      await click('next');
      assert.equal(await frame(),0);
      const seek = ()=>page.locator('#seek').evaluate(el=>{
        el.value = '88';
        el.dispatchEvent(new Event('input'));
        return [...last.rgb];
      });
      const bytes = await seek();
      assert.equal(bytes.length,633);
      await click('next');
      assert.equal(await frame(),89);
      assert.deepEqual(await seek(),bytes);
      await page.evaluate(()=>chooseLED(209));
      assert.match(await page.textContent('#detail'),/LED 210/);
      await click('map');
      assert.equal(await page.evaluate(()=>currentMode),'map');
      await click('strip');
      assert.equal(await frame(),88);
      const [download] = await Promise.all([page.waitForEvent('download'),click('export')]);
      assert.equal(download.suggestedFilename(),show.id+'.gif');
      assert.deepEqual(fs.readFileSync(await download.path()),fs.readFileSync(path.join(dir,'exports',show.id+'.gif')));
    }
    assert.equal(await page.textContent('#luxPeak'),'1.2 lux');
    assert.equal(await page.textContent('#luxMean'),'0.03 lux');
    await click('wallOnly');
    assert.equal(await page.evaluate(()=>wallOnlyShown),true);
    assert.equal(await page.getAttribute('#withTree','aria-pressed'),'false');
    await click('withTree');
    assert.equal(await page.evaluate(()=>wallOnlyShown),false);
    for (const on of [true,false]) {
      await click('darkRoom');
      assert.equal(await page.evaluate(()=>darkRoomShown),on);
      assert.equal(await page.getAttribute('#darkRoom','aria-pressed'),String(on));
    }
    await click('reset');
    assert(await page.evaluate(()=>window.didReset));
    const before = await page.evaluate(()=>window.paints);
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>document.querySelector('#tree').style.width='100px');
    await page.waitForFunction(n=>window.paints>n,before);
    assert.equal(await frame(),88);
    await page.focus('#leds');
    await page.keyboard.press('ArrowRight');
    assert.equal(await frame(),88);
    await page.selectOption('#speed','2');
    await click('play');
    await page.waitForFunction(()=>document.querySelector('#seek').valueAsNumber>88);
    await click('play');
    assert.equal(await page.getAttribute('#play','aria-label'),'Play');
    await click('loop');
    await page.locator('#seek').evaluate(el=>{el.value=el.max-1;el.dispatchEvent(new Event('input'));});
    await click('play');
    await page.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label')==='Play');
    await click('next');
    assert.equal(await frame(),manifest.at(-1).frames-1);
    assert.deepEqual(errors,[]);
    // #slug selects a show on load and on hashchange; unknown slugs fall back to the first.
    const hashed = await browser.newPage({offline:true, reducedMotion:'reduce'});
    const pressed = ()=>hashed.$$eval('#shows button',bs=>bs.map(b=>b.getAttribute('aria-pressed')));
    const pick = slug=>manifest.findIndex(m=>m.id===slug);
    const url = pathToFileURL(path.join(dir,'XMASTREE.html')).href;
    await hashed.goto(url+'#candy-cane');
    assert.deepEqual(await pressed(), manifest.map((m,n)=>String(n===pick('candy-cane'))));
    await hashed.goto(url+'#no-such-show');
    assert.equal((await pressed())[0],'true');
    await hashed.goto(url);
    assert.equal((await pressed())[0],'true');
    await hashed.locator('#shows button').nth(pick('aurora')).click();
    assert.equal(await hashed.evaluate(()=>location.hash),'#aurora');
    await hashed.evaluate(()=>{location.hash='#calibration';});
    await hashed.waitForFunction(i=>document.querySelectorAll('#shows button')[i].getAttribute('aria-pressed')==='true',pick('calibration'));
    assert.deepEqual(await pressed(), manifest.map((m,n)=>String(n===pick('calibration'))));
    await hashed.close();
    console.log('WebKit',browser.version(),'passed 6 shows, shared draws, replay, focus, resize and GIF bytes.');
  } finally {
    if (browser) await browser.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
check().catch(e=>{console.error(e);process.exitCode=1;});
