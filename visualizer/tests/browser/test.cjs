// Integration checks for the built offline studio (task D).
//   python3 visualizer/build.py
//   node visualizer/tests/browser/test.cjs [--out DIR]
// Needs Node 20+, Python 3 with Pillow, and Playwright (playwright or playwright-core) with Chromium.
// Downloads, decoded-frame reports and screenshots go to --out (default: a temp dir), never into Git.
'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {pathToFileURL} = require('node:url');

let playwright;
try { playwright = require('playwright'); } catch { playwright = require('playwright-core'); }

const DIR = path.resolve(__dirname, '../..');
const PAGE = path.join(DIR, 'XMASTREE.html');
const MANIFEST = path.join(DIR, 'exports', 'manifest.json');
const outArg = process.argv.indexOf('--out');
const OUT = outArg > 0 ? path.resolve(process.argv[outArg + 1]) : fs.mkdtempSync(path.join(tmpdir(), 'xmastree-d-'));
fs.mkdirSync(path.join(OUT, 'downloads'), {recursive: true});

let checks = 0;
const eq = (a, b, m) => { checks++; assert.deepEqual(a, b, m); };
const ok = (c, m) => { checks++; assert.ok(c, m); };
const sha = buf => createHash('sha256').update(buf).digest('hex');

// Wrap both renderer factories before the page scripts run, so every draw is recorded.
const SPY = `
(() => {
  window.__draws = [];
  const wrap = (name, tag) => {
    let real;
    Object.defineProperty(window, name, {
      configurable: true,
      get: () => real,
      set: f => {
        real = Object.assign((...args) => {
          const api = f(...args);
          const draw = api.draw;
          api.draw = (rgb, ...rest) => { window.__draws.push({tag, rgb, rest}); return draw(rgb, ...rest); };
          return api;
        }, f);
      },
    });
  };
  wrap('createTree', 'tree');
  wrap('createInspector', 'inspector');
})();`;

async function main() {
  ok(fs.existsSync(PAGE), 'Build first: python3 visualizer/build.py');
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const html = fs.readFileSync(PAGE, 'utf8');
  for (const name of ['studio.css', 'wall.js', 'tree.js', 'simulator.js', 'inspector.js', 'studio.js', 'DATA']) {
    ok(!html.includes('/* ' + name + ' */'), 'bundle still has placeholder for ' + name);
  }
  ok(!/<(script|link|img)[^>]+(src|href)=/i.test(html), 'bundle references an external file');

  const browser = await playwright.chromium.launch();
  const context = await browser.newContext({viewport: {width: 1440, height: 900}, offline: true,
    acceptDownloads: true, reducedMotion: 'reduce'});
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const external = [], errors = [];
  await page.route('**/*', route => {
    const u = route.request().url();
    if (/^(file|data|blob):/.test(u)) return route.continue();
    external.push(u); return route.abort();
  });
  page.on('pageerror', e => errors.push(String(e)));
  // The test's own getImageData readbacks trigger Chromium's willReadFrequently hint; nothing else is tolerated.
  page.on('console', m => {
    if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('willReadFrequently')) errors.push(m.type() + ': ' + m.text());
  });
  await page.addInitScript(SPY);
  await page.goto(pathToFileURL(PAGE).href);
  await page.waitForFunction(() => window.__draws.length >= 2);
  // Wall shadows are worked out in the background. Wait, so later images are repeatable.
  const shadowsReady = () => page.waitForFunction(() =>
    document.getElementById('luxPeak').textContent.endsWith('lux'), null, {timeout: 30000});
  await shadowsReady();

  // ---- Step 1: scripts present and wired
  eq(await page.evaluate(() => [typeof simulate, typeof createTree, typeof createInspector, typeof model]),
    ['function', 'function', 'function', 'object'], 'scripts missing');
  eq(await page.locator('#shows > button').count(), manifest.length, 'one button per show in the manifest');
  eq(await page.evaluate(() => model.shows.map(s => s.id)), manifest.map(m => m.id), 'show order');

  const $ = id => page.locator('#' + id);
  const frame = () => $('seek').evaluate(el => el.valueAsNumber);
  const label = () => $('play').getAttribute('aria-label');
  const pause = async () => { if (await label() === 'Pause') await $('play').click(); };
  const seekTo = n => $('seek').evaluate((el, n) => { el.value = String(n); el.dispatchEvent(new Event('input')); }, n);
  const detail = () => $('detail').textContent();
  const pairedDraws = () => page.evaluate(() => {
    const d = window.__draws;
    let bad = 0, pairs = 0;
    for (let i = 0; i + 1 < d.length; i++) {
      if (d[i].tag === 'tree') {
        pairs++;
        if (d[i + 1].tag !== 'inspector' || d[i + 1].rgb !== d[i].rgb || d[i + 1].rest[0] !== d[i].rest[0]) bad++;
      }
    }
    return {pairs, bad, len: d.length};
  });
  // Inspector pixel at the centre of each strip cell, in bitmap coordinates.
  const stripPixels = () => page.evaluate(() => {
    const c = document.getElementById('leds');
    const g = createInspector.geometry(model.leds, 'strip', c.clientWidth, c.clientHeight);
    const r = c.width / c.clientWidth;
    const ctx = c.getContext('2d');
    return {cells: g.cells.length, px: g.cells.map(cell => [...ctx.getImageData(Math.floor(cell.x * r), Math.floor((cell.y + cell.h * .3) * r), 1, 1).data].slice(0, 3))};
  });
  const UNLIT = [0x15, 0x20, 0x1e];
  const lit = p => p.some((v, k) => Math.abs(v - UNLIT[k]) > 6);

  await pause();
  await page.screenshot({path: path.join(OUT, 'desktop-initial.png')});

  // ---- Step 2: every show, transport, seek and boundaries
  for (const [i, show] of manifest.entries()) {
    await page.locator('#shows > button').nth(i).click();
    await pause();
    eq(await page.locator('#shows > button').evaluateAll(b => b.map(x => x.getAttribute('aria-pressed'))),
      manifest.map((_, n) => String(n === i)), show.id + ' aria-pressed');
    eq(await frame(), 0, show.id + ' starts at frame 0');
    eq(await $('seek').evaluate(el => Number(el.max)), show.frames - 1, show.id + ' seek range');
    await $('prev').click(); eq(await frame(), show.once ? 0 : show.frames - 1, show.id + ' previous boundary');
    await $('next').click(); eq(await frame(), show.once ? 1 : 0, show.id + ' next boundary');
    await seekTo(100); eq(await frame(), 100, show.id + ' seek');
    await $('next').click(); eq(await frame(), 101, show.id + ' next');
    await $('prev').click(); eq(await frame(), 100, show.id + ' prev');
    const meta = await $('meta').textContent();
    ok(meta.startsWith('Frame 101 / ' + show.frames), show.id + ' meta ' + meta);
    // Same frame twice gives the same simulated output.
    const a = await page.evaluate(() => Array.from(window.__draws.at(-1).rgb));
    await seekTo(5); await seekTo(100);
    eq(await page.evaluate(() => Array.from(window.__draws.at(-1).rgb)), a, show.id + ' repeatable seek');
    eq(a.length, 633, show.id + ' 633-byte output');
  }

  // Play, pause, speed and loop on the first show.
  await page.locator('#shows > button').nth(0).click();
  await pause(); await seekTo(0);
  const rate = async speed => {
    await pause(); await seekTo(0);
    await $('speed').selectOption(speed);
    await $('play').click();
    const t0 = Date.now();
    await page.waitForTimeout(1500);
    await $('play').click();
    const f = await frame();
    return f / ((Date.now() - t0) / 1000);
  };
  const r1 = await rate('1'), r2 = await rate('2'), rq = await rate('.25');
  ok(r1 > 25 && r1 < 50, '1× plays near 42 fps, got ' + r1.toFixed(1));
  ok(r2 > 1.6 * r1, '2× is faster, got ' + r2.toFixed(1));
  ok(rq < 0.4 * r1 && rq > 3, '0.25× is slower, got ' + rq.toFixed(1));
  await $('speed').selectOption('1');
  const held = await frame(); await page.waitForTimeout(300);
  eq(await frame(), held, 'paused frame holds');
  eq(await label(), 'Play', 'paused label');

  await $('loop').click();
  eq(await $('loop').getAttribute('aria-pressed'), 'false', 'loop off');
  await seekTo(manifest[0].frames - 5);
  await $('play').click();
  await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-label') === 'Play');
  eq(await frame(), manifest[0].frames - 1, 'stops on the last frame without loop');
  await $('next').click(); eq(await frame(), manifest[0].frames - 1, 'next clamps at the end');
  await seekTo(0); await $('prev').click(); eq(await frame(), 0, 'prev clamps at the start');
  await $('loop').click();
  eq(await $('loop').getAttribute('aria-pressed'), 'true', 'loop back on');

  // Page keyboard: Space toggles, arrows step (focus on body).
  await page.evaluate(() => document.activeElement.blur());
  await seekTo(10);
  await page.keyboard.press('ArrowRight'); eq(await frame(), 11, 'ArrowRight steps');
  await page.keyboard.press('ArrowLeft'); eq(await frame(), 10, 'ArrowLeft steps');
  await page.keyboard.press('Space'); eq(await label(), 'Pause', 'Space plays');
  await page.keyboard.press('Space'); eq(await label(), 'Play', 'Space pauses');

  eq(await $('leds').isVisible(),false,'LED layout starts collapsed');
  await page.locator('#layout summary').click();
  await $('leds').scrollIntoViewIfNeeded();
  // Inspector keyboard selection, isolated from the page shortcuts.
  await seekTo(10);
  await $('leds').focus();
  await page.keyboard.press('ArrowRight');
  ok((await detail()).startsWith('LED 1 ·'), 'first arrow selects LED 1');
  await page.keyboard.press('ArrowRight');
  ok((await detail()).startsWith('LED 2 ·'), 'ArrowRight selects LED 2');
  await page.keyboard.press('End');
  ok((await detail()).startsWith('LED 210 ·'), 'End selects LED 210');
  await page.keyboard.press('Home');
  ok((await detail()).startsWith('LED 1 ·'), 'Home selects LED 1');
  eq(await frame(), 10, 'inspector keys leave the playhead');
  await page.keyboard.press('Escape');
  ok((await detail()).includes('Select a light'), 'Escape clears');
  eq(await page.evaluate(() => document.activeElement.id), 'leds', 'focus stays on inspector');

  // Pointer selection in both modes, then mode rendering.
  for (const mode of ['strip', 'map']) {
    await $(mode).click();
    await $('leds').scrollIntoViewIfNeeded();
    eq(await $(mode).getAttribute('aria-pressed'), 'true', mode + ' pressed');
    for (const target of [0, 209]) {
      const pt = await page.evaluate(([mode, i]) => {
        const c = document.getElementById('leds'), r = c.getBoundingClientRect();
        const g = createInspector.geometry(model.leds, mode, c.clientWidth, c.clientHeight);
        return {x: r.left + g.cells[i].x, y: r.top + g.cells[i].y};
      }, [mode, target]);
      await page.mouse.click(pt.x, pt.y);
      ok((await detail()).startsWith('LED ' + (target + 1) + ' ·'), mode + ' click selects LED ' + (target + 1));
    }
    eq(await frame(), 10, mode + ' clicks leave the playhead');
    eq(await page.evaluate(() => window.__draws.at(-1).rest[1]), mode, 'inspector drawn in ' + mode);
  }
  await $('strip').click();

  // Orbit and reset change only the camera.
  const treeImage = () => $('tree').evaluate(c => c.toDataURL());
  const before = await treeImage();
  const box = await $('tree').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2, {steps: 6});
  await page.mouse.up();
  ok(await treeImage() !== before, 'drag orbits the tree');
  eq(await frame(), 10, 'orbit leaves the playhead');
  eq(await $('luxPeak').textContent(), '…', 'no wall reading while shadows are out of date');
  const stale = await treeImage();
  await shadowsReady();
  ok(await treeImage() !== stale, 'letting go updates the shadows');
  await $('reset').click();
  eq(await treeImage(), before, 'reset restores the view');
  ok((await $('luxPeak').textContent()).endsWith('lux'), 'reset has its reading straight away');

  // Wall-only view hides the tree and leaves the reading alone.
  const reading = await $('luxPeak').textContent();
  await $('wallOnly').click();
  eq(await $('wallOnly').getAttribute('aria-pressed'), 'true', 'wall-only pressed');
  ok(await treeImage() !== before, 'wall-only view differs');
  eq(await $('luxPeak').textContent(), reading, 'wall-only keeps the reading');
  await page.screenshot({path: path.join(OUT, 'wall-only.png')});
  await $('withTree').click();
  eq(await treeImage(), before, 'tree and wall view returns');

  // Dark room blackens the branches, keeps the lux reading and undoes cleanly.
  await $('darkRoom').click();
  eq(await $('darkRoom').getAttribute('aria-pressed'), 'true', 'dark room pressed');
  ok(await treeImage() !== before, 'dark room changes the picture');
  eq(await $('luxPeak').textContent(), reading, 'dark room keeps the reading');
  await $('darkRoom').click();
  eq(await treeImage(), before, 'normal branches return');

  // Resize while paused repaints the same frame.
  const draws = (await pairedDraws()).len;
  await page.setViewportSize({width: 1100, height: 800});
  await page.waitForFunction(n => window.__draws.length > n, draws);
  eq(await frame(), 10, 'resize keeps the frame');
  await page.setViewportSize({width: 1440, height: 900});

  // ---- Calibration: endpoints, scan, star alone, darkness
  const cal = manifest.findIndex(m => m.id === 'calibration');
  await page.locator('#shows > button').nth(cal).click();
  await pause();
  const at = async n => { await seekTo(n); return stripPixels(); };
  const sel = async i => {
    await page.evaluate(i => { const c = document.getElementById('leds'); c.focus(); }, i);
    await page.keyboard.press('Home');
    for (let k = 0; k < i; k++) await page.keyboard.press('ArrowRight');
    return detail();
  };
  let p = await at(0);
  eq(p.cells, 210, 'strip has exactly 210 cells, no star cell');
  eq(p.px.map(lit).map((v, i) => v ? i : -1).filter(i => i >= 0), [0, 209], 'frame 0 lights only LED 1 and LED 210');
  ok(p.px[0][0] > 60 && Math.max(p.px[0][1], p.px[0][2]) < 20, 'LED 1 is red ' + p.px[0]);
  ok(p.px[209][2] > 60 && Math.max(p.px[209][0], p.px[209][1]) < 20, 'LED 210 is blue ' + p.px[209]);
  eq(await $('pwm').textContent(), '0%', 'no star during endpoints');
  p = await at(41); eq(p.px.map(lit).filter(Boolean).length, 2, 'endpoints hold to frame 41');
  for (const [f, led] of [[42, 0], [100, 58], [251, 209]]) {
    p = await at(f);
    eq(p.px.map(lit).map((v, i) => v ? i : -1).filter(i => i >= 0), [led], 'scan frame ' + f + ' lights only LED ' + (led + 1));
    ok(Math.min(...p.px[led]) > 60 && Math.max(...p.px[led]) - Math.min(...p.px[led]) < 12, 'scan LED is white ' + p.px[led]);
  }
  p = await at(252);
  eq(p.px.filter(lit).length, 0, 'star-only frame leaves the strip dark');
  const starOnly = {pwm: await $('pwm').textContent(), current: await $('current').textContent(),
    rgb: await page.evaluate(() => Array.from(window.__draws.at(-1).rgb.slice(627)))};
  ok(starOnly.pwm !== '0%', 'star lit in star-only frame: ' + starOnly.pwm);
  ok(starOnly.rgb.slice(0, 3).every(v => v === 0) && starOnly.rgb.slice(3).some(v => v > 0), 'only the star triple is set ' + starOnly.rgb);
  await page.screenshot({path: path.join(OUT, 'calibration-star-only.png')});
  for (const f of [294, 335]) {
    p = await at(f);
    eq(p.px.filter(lit).length, 0, 'dark frame ' + f);
    eq(await $('pwm').textContent(), '0%', 'star off at frame ' + f);
    eq(await $('luxPeak').textContent(), '0 lux', 'no wall light at frame ' + f);
    // With every light off, dark-room branches are near black and darker than the green ones.
    const crown = () => $('tree').evaluate(c => {
      const d = c.getContext('2d').getImageData(c.width * .45, c.height * .55, c.width * .1, c.height * .2).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      return sum / (d.length / 4 * 3);
    });
    const green = await crown();
    await $('darkRoom').click();
    const black = await crown();
    await $('darkRoom').click();
    ok(black < 8 && green > 2 * black, 'dark branches ' + black.toFixed(1) + ' against ' + green.toFixed(1));
  }
  const dark = {current: await $('current').textContent(), scale: await $('scale').textContent()};
  ok(await sel(0) && (await detail()).includes('RGB 0, 0, 0 → 0, 0, 0'), 'dark LED 1 detail ' + await detail());
  await page.keyboard.press('Escape');

  // Identical rgb object to both renderers on every render.
  const pd = await pairedDraws();
  ok(pd.pairs > 100, 'enough renders recorded: ' + pd.pairs);
  eq(pd.bad, 0, 'tree and inspector received different output');

  // ---- Step 3: downloads match the manifest regardless of camera, selection and speed
  const downloads = {};
  const grab = async (i, tag) => {
    await page.locator('#shows > button').nth(i).click();
    await pause();
    const [dl] = await Promise.all([page.waitForEvent('download'), $('export').click()]);
    const file = path.join(OUT, 'downloads', tag + '-' + dl.suggestedFilename());
    await dl.saveAs(file);
    eq(dl.suggestedFilename(), manifest[i].id + '.gif', 'download name');
    return fs.readFileSync(file);
  };
  for (const [i, show] of manifest.entries()) {
    if (show.previewOnly) {
      await page.locator('#shows button').nth(i).click();
      ok(await $('export').isDisabled(), 'preview-only scene');
      continue;
    }
    const buf = await grab(i, 'plain');
    eq(buf.length, show.bytes, show.id + ' byte length');
    eq(sha(buf), show.sha256, show.id + ' SHA-256 matches manifest');
    eq(sha(buf), sha(fs.readFileSync(path.join(DIR, 'exports', show.id + '.gif'))), show.id + ' matches exports file');
    downloads[show.id] = path.join(OUT, 'downloads', 'plain-' + show.id + '.gif');
  }
  // Perturb camera, selection and preview speed, then export again.
  await page.mouse.move(box.x + 300, box.y + 300); await page.mouse.down();
  await page.mouse.move(box.x + 420, box.y + 300, {steps: 4}); await page.mouse.up();
  await $('leds').focus(); await page.keyboard.press('End');
  await $('speed').selectOption('2'); await $('map').click();
  for (const [i, show] of manifest.entries()) {
    if (show.previewOnly) continue;
    const buf = await grab(i, 'perturbed');
    eq(sha(buf), show.sha256, show.id + ' unchanged after orbit, selection, speed and mode');
  }

  // Decoder check in Python: frame count, size, delays, loop, decoded pixels against the model frames.
  const modelFrames = path.join(OUT, 'model-frames.json');
  fs.writeFileSync(modelFrames, JSON.stringify(await page.evaluate(() => model.shows.filter(s=>!s.previewOnly).map(s => ({id: s.id, frames: s.frames})))));
  const decoded = JSON.parse(execFileSync('python3', ['-B', '-c', `
import json, sys, base64
from PIL import Image, ImageSequence
files, frames = json.loads(sys.argv[1]), json.load(open(sys.argv[2]))
out = {}
for s in frames:
    with Image.open(files[s['id']]) as im:
        size, loop = im.size, im.info.get('loop')
        delays, rgb = [], b''
        for f in ImageSequence.Iterator(im):
            delays.append(f.info.get('duration'))
            rgb += f.convert('RGB').tobytes()
    out[s['id']] = dict(size=size, loop=loop, n=len(delays), delays=sorted(set(delays)),
                        pixels_match=rgb == base64.b64decode(s['frames']))
print(json.dumps(out))
`, JSON.stringify(downloads), modelFrames]).toString());
  for (const show of manifest) {
    if (show.previewOnly) continue;
    const d = decoded[show.id];
    eq(d.size, [211, 1], show.id + ' is 211 × 1');
    eq(d.n, show.frames, show.id + ' frame count');
    eq(d.delays, [40], show.id + ' 40 ms delays');
    eq(d.loop, 0, show.id + ' loops forever');
    eq(d.pixels_match, true, show.id + ' decoded pixels equal the preview frames');
  }
  fs.writeFileSync(path.join(OUT, 'decoded.json'), JSON.stringify(decoded, null, 2));

  await page.locator('#layout summary').click();
  eq(await $('leds').isVisible(),false,'layout closes');
  ok(await $('treeTune').isVisible(),'palette stays visible');
  // Tuning must leave the unadjusted download and compressed image data alone.
  await page.locator('#shows button').first().click();
  const tune = (key,value)=>$(key+'Tune').evaluate((el,v)=>{
    el.value = v;
    el.dispatchEvent(new Event('input'));
  },value);
  const rgb = ()=>page.evaluate(()=>Array.from(window.__draws.at(-1).rgb));
  const original = await rgb();
  const swatches = ()=>$('swatches').evaluate(el=>el.style.background);
  const colours = await swatches();
  ok(colours.includes('gradient'),'palette swatches');
  await tune('star',0);
  eq(await swatches(),colours,'star leaves tree colours alone');
  eq((await rgb()).slice(0,630),original.slice(0,630),'star independent');
  eq((await rgb()).slice(630),[0,0,0],'star off');
  await tune('tree',50);
  await tune('hue',120);
  ok(await swatches()!==colours,'palette updates');
  ok((await rgb()).some((v,i)=>i<630 && v!==original[i]),'tree changes');
  const [adjusted] = await Promise.all([page.waitForEvent('download'),$('adjusted').click()]);
  eq(adjusted.suggestedFilename(),'rising-gold-adjusted.gif','adjusted name');
  const edited = fs.readFileSync(await adjusted.path());
  const source = await grab(0,'tuned');
  eq(sha(source),manifest[0].sha256,'tuning preserves original');
  eq(edited.subarray(781),source.subarray(781),'unchanged compressed stream');
  for(let i=13;i<781;i+=3) {
    const [r,g,b] = source.subarray(i,i+3);
    eq([...edited.subarray(i,i+3)],i<589?[b,r,g].map(v=>Math.round(v/2)):[0,0,0],'palette entry '+i);
  }
  await $('restore').click();
  eq(await rgb(),original,'reset restores original frame');

  for (const slug of ['clockwork-christmas','southern-storm']) {
    await page.locator('#shows button').nth(manifest.findIndex(m=>m.id===slug)).click();
    await seekTo(slug==='southern-storm'?188:76);
    console.log(slug,await $('summary').textContent());
    for (const mode of ['normal','darkRoom','wallOnly']) {
      if (mode!=='normal') await $(mode).click();
      await $('tree').screenshot({path:path.join(OUT,slug+'-'+mode+'.png')});
      if (mode==='darkRoom') await $('darkRoom').click();
    }
    await $('withTree').click();
  }

  await page.setViewportSize({width:390,height:844});
  await $('favourite').click();
  await $('group').selectOption('*');
  eq(await page.locator('#shows button:visible').count(),1,'favourites filter');
  await $('group').selectOption('Star Rise');
  await $('search').fill('Morning');
  await $('forward').click();
  eq(await page.evaluate(()=>location.hash),'#star-rise-6','filtered navigation');
  await $('sequence').click();
  for (let stage=1;stage<=6;stage++) {
    await page.waitForFunction(n=>location.hash==='#star-rise-'+n,stage);
    await seekTo(837);
    await $('play').click();
  }
  await page.waitForFunction(()=>document.querySelector('#play').title.startsWith('Play'));
  eq(await frame(),839,'sequence holds final frame');

  eq(external, [], 'external requests');
  eq(errors, [], 'console errors');
  const version = browser.version();
  await browser.close();
  console.log(`Integration: Chromium ${version} passed ${checks} checks offline ` +
    `(${manifest.length} shows, transport, keyboard, pointer, orbit, calibration, ${Object.keys(downloads).length * 2 + 2} downloads, decoder).`);
  console.log('  star-only ' + JSON.stringify(starOnly) + ' · dark ' + JSON.stringify(dark));
  console.log('  artifacts: ' + OUT);
}

main().catch(e => { console.error(e); process.exit(1); });
