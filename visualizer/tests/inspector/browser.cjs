'use strict';
// Real-Chromium check of visualizer/inspector.js. Run with
// NODE_PATH=/usr/lib/node_modules/openclaw/node_modules node browser.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');

const dir = path.resolve(__dirname, '..', '..');
const leds = JSON.parse(execFileSync('python3',
  ['-B', '-c', 'import json, layout; print(json.dumps(layout.layout()))'], {cwd: dir}).toString());
const url = pathToFileURL(path.join(__dirname, 'fixture.html')).href;
const encode = v => Math.round(255 * (v / 255) ** (1 / 2.2));
let checks = 0;
const eq = (a, b, m) => { checks++; assert.deepEqual(a, b, m); };
const ok = (c, m) => { checks++; assert.ok(c, m); };
const near = (got, want, m) => {
  checks++;
  assert.ok(want.every((v, k) => Math.abs(got[k] - v) <= 3), `${m}: got ${got} want ${want}`);
};
const colour = i => [20 + i, 255 - i, (i * 37) % 200 + 20];
const frame = f => {
  const a = new Array(633).fill(0);
  for (let i = 0; i < 210; i++) a.splice(3 * i, 3, ...f(i));
  return a;
};

async function session(browser, scale, problems) {
  const context = await browser.newContext({offline: true, deviceScaleFactor: scale,
    viewport: {width: 800, height: 400}});
  const page = await context.newPage();
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('request', r => { if (/^https?:/.test(r.url())) problems.push('request: ' + r.url()); });
  await page.goto(url);
  await page.evaluate(l => window.setup(l), leds);
  return {context, page};
}

async function clickAt(page, cell) {
  const box = await page.locator('#leds').boundingBox();
  await page.mouse.click(box.x + cell.x, box.y + cell.y);
  return page.evaluate(() => window.selected);
}

async function checkMode(page, mode, scale) {
  const ratio = Math.min(2, scale);
  const [bw, bh, cw, ch] = await page.evaluate(() => window.backing());
  eq([bw, bh], [Math.round(cw * ratio), Math.round(ch * ratio)], 'backing store');
  const cells = await page.evaluate(m => window.geom(m), mode);
  eq(cells.length, 210, 'cell count');
  const read = async (x, y) => page.evaluate(([a, b]) => window.pixel(a, b),
    [Math.floor(x * ratio), Math.floor(y * ratio)]);
  // sample point: strip cells carry a number at the centre, so use the upper edge
  const sample = c => mode === 'strip' ? [c.x, c.y - c.h / 2 + 4] : [c.x, c.y];

  const full = frame(colour); full[630] = full[631] = full[632] = 255;
  await page.evaluate(([f, m]) => window.render(f, m), [full, mode]);
  for (const c of cells) {
    const [x, y] = sample(c);
    near(await read(x, y), colour(c.i).map(encode), `${mode} colour LED ${c.i + 1}`);
  }
  // star only and all dark
  for (const star of [255, 0]) {
    const f = new Array(633).fill(0);
    f[630] = f[631] = f[632] = star;
    await page.evaluate(([a, m]) => window.render(a, m), [f, mode]);
    eq((await page.evaluate(m => window.geom(m), mode)).length, 210, 'cells still 210');
    for (const c of cells) {
      const px = await read(...sample(c));
      ok(px[0] < 60 && px[1] < 60 && px[2] < 60, `${mode} dark LED ${c.i + 1} star ${star}: ${px}`);
    }
  }
  await page.evaluate(([a, m]) => window.render(a, m), [full, mode]);

  // real clicks
  const pick = [0, 209, 5, 6, 63, 184, 1, 31, 100, 150, 208];
  for (const i of pick) {
    eq(await clickAt(page, cells[i]), i, `${mode} click ${i}`);
    eq(await page.evaluate(() => document.activeElement.id), 'leds', 'canvas focused');
  }
  await clickAt(page, cells[100]);
  await page.keyboard.press('ArrowRight');
  eq(await page.evaluate(() => window.selected), 101, 'right');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  eq(await page.evaluate(() => window.selected), 99, 'left');
  await page.keyboard.press('Home');
  eq(await page.evaluate(() => window.selected), 0, 'home');
  await page.keyboard.press('End');
  eq(await page.evaluate(() => window.selected), 209, 'end');
  await page.keyboard.press('ArrowRight');
  eq(await page.evaluate(() => window.selected), 209, 'clamp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowDown');
  ok(await page.evaluate(() => window.selected) !== 210, 'never 210');
  await page.keyboard.press('Escape');
  eq(await page.evaluate(() => window.selected), -1, 'escape');
  // empty margin
  await clickAt(page, {x: 1, y: 1});
  eq(await page.evaluate(() => window.selected), -1, 'margin click');
  await clickAt(page, cells[40]);
  await clickAt(page, {x: 1, y: 1});
  eq(await page.evaluate(() => window.selected), -1, 'margin clears');
  const log = await page.evaluate(() => window.selectedLog);
  ok(log.every(v => v >= -1 && v <= 209), 'selection range');
}

(async () => {
  const browser = await chromium.launch({headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined});
  const problems = [];
  try {
    for (const scale of [1, 2]) {
      const {context, page} = await session(browser, scale, problems);
      for (const mode of ['strip', 'map']) {
        await page.evaluate(m => window.render(null, m), mode);
        await checkMode(page, mode, scale);
        if (scale === 2) {
          // resize: new CSS width, redraw, clicks still land
          await page.evaluate(() => { document.getElementById('wrap').style.width = '480px'; });
          await page.evaluate(m => window.render(null, m), mode);
          const [bw, , cw] = await page.evaluate(() => window.backing());
          eq([cw, bw], [480, 960], 'resized backing');
          const cells = await page.evaluate(m => window.geom(m), mode);
          for (const i of [0, 5, 6, 63, 100, 184, 209]) {
            eq(await clickAt(page, cells[i]), i, `${mode} resized click ${i}`);
          }
          await page.evaluate(() => { document.getElementById('wrap').style.width = '640px'; });
        }
      }
      await context.close();
    }
    eq(problems, [], 'page errors, console errors or network requests');
    console.log(`Chromium ${browser.version()} passed ${checks} checks (strip+map, dpr 1 and 2, resize, mouse+keyboard, offline)`);
  } catch (e) {
    console.error(e);
    if (problems.length) console.error(problems);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
