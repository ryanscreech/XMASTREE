// Responsive presentation checks for studio.css.
//   node visualizer/tests/presentation/test.cjs                 # fixture: template + studio.css, no app scripts
//   node visualizer/tests/presentation/test.cjs --page FILE     # the same checks against a built page
// Needs Node 20+ and Playwright (playwright or playwright-core) with a Chromium build.
// BROWSER=webkit|firefox selects another engine. Screenshots go to PRESENTATION_OUT or a temp dir.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {pathToFileURL} = require('node:url');

let playwright;
try { playwright = require('playwright'); } catch { playwright = require('playwright-core'); }

const ROOT = path.resolve(__dirname, '../..');
const VIEWPORTS = [{name: 'desktop', width: 1440, height: 900}, {name: 'phone', width: 390, height: 844}];
const pageArg = process.argv.indexOf('--page');
const pageFile = pageArg > 0 ? path.resolve(process.argv[pageArg + 1]) : null;
const out = process.env.PRESENTATION_OUT || fs.mkdtempSync(path.join(tmpdir(), 'presentation-'));
fs.mkdirSync(out, {recursive: true});

const css = fs.readFileSync(path.join(ROOT, 'studio.css'), 'utf8');

// Stand-ins that follow the shared contract: one button per show under #shows,
// each holding an artwork canvas and a name with a <small> duration.
const FIXTURE = `
const icon = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 4h16v16H4z"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon);
const names = ['Calibration', 'Candle glow', 'Spiral comet', 'Northern aurora', 'Snowfall with a deliberately long name', 'Starburst'];
names.forEach((name, i) => {
  const b = document.createElement('button');
  const art = document.createElement('canvas');
  art.width = art.height = 120;
  art.style.cssText = 'width:var(--art-size,48px);height:var(--art-size,48px);border-radius:8px;flex:none';
  const label = document.createElement('span');
  label.textContent = name;
  const small = document.createElement('small');
  small.textContent = '0:' + String(20 + i * 7);
  label.append(small);
  b.append(art, label);
  b.setAttribute('aria-pressed', String(i === 0));
  document.getElementById('shows').append(b);
});
const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
set('detail', 'LED 210 · 1.70 m · RGB 255, 180, 40 → 255, 120, 12');
set('current', '1500'); set('scale', '86%'); set('pwm', '100%');
set('elapsed', '0:12'); set('duration', '1:04');
set('desc', 'Fixture description long enough to wrap across a narrow phone screen without pushing the page sideways.');
set('meta', 'Frame 504 / 2688 · 42 fps nominal');
document.getElementById('play').innerHTML = icon;
document.getElementById('seek').max = 2687;
document.getElementById('seek').value = 504;
document.querySelectorAll('.meter b').forEach((b, i) => b.style.width = ['100%', '86%', '40%'][i]);
`;

function fixtureHtml() {
  let html = fs.readFileSync(path.join(ROOT, 'studio.html'), 'utf8');
  html = html.replace('/* studio.css */', () => css);
  html = html.replace(/<script>[\s\S]*?<\/script>/g, '');
  return html.replace('</body>', () => '<script>' + FIXTURE + '</script>\n</body>');
}

function staticChecks() {
  for (const banned of [/url\s*\(/i, /@import/i, /@font-face/i, /https?:/i]) {
    assert.ok(!banned.test(css), 'studio.css must not reference external assets: ' + banned);
  }
}

// Runs in the page: collects layout facts for one viewport.
function measure() {
  const vw = innerWidth;
  const visible = el => el.checkVisibility ? el.checkVisibility() : el.offsetParent !== null;
  const rect = el => el.getBoundingClientRect().toJSON();
  const problems = [];
  const controls = [...document.querySelectorAll('button, select, input, [tabindex]')]
    .filter(el => !el.closest('dialog') && visible(el));
  for (const el of controls) {
    const label = el.id ? '#' + el.id : el.tagName.toLowerCase() + ':' + (el.textContent || '').trim().slice(0, 24);
    el.scrollIntoView({block: 'center', inline: 'nearest'});
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) { problems.push(label + ' has no size'); continue; }
    if (r.left < -0.5 || r.right > vw + 0.5) problems.push(label + ' extends past the viewport');
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const c = p.getBoundingClientRect();
      if (r.left < c.left - 0.5 || r.right > c.right + 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) {
        problems.push(label + ' is clipped by ' + (p.id || p.className || p.tagName));
      }
    }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !(el === hit || el.contains(hit) || hit.contains(el) && el.tagName === 'INPUT')) {
      problems.push(label + ' is covered by ' + (hit ? hit.id || hit.className || hit.tagName : 'nothing'));
    }
  }
  scrollTo(0, 0);
  const canvases = {};
  for (const id of ['tree', 'leds', 'wave']) {
    const el = document.getElementById(id);
    const before = [el.clientWidth, el.clientHeight];
    el.width = Math.round(before[0] * 2) + 7; el.height = Math.round(before[1] * 3) + 5;
    canvases[id] = {before, after: [el.clientWidth, el.clientHeight]};
  }
  return {
    vw, scrollWidth: document.documentElement.scrollWidth, problems, canvases,
    seek: document.getElementById('seek').getBoundingClientRect().width,
    count: controls.length, shows: document.querySelectorAll('#shows > button').length,
    scene: rect(document.querySelector('.scene')), mixer: rect(document.querySelector('.mixer')),
  };
}

async function focusRing(page) {
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); scrollTo(0, 0); });
  const seen = new Map();
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const key = el.id ? '#' + el.id : el.closest('#shows') ? 'show' : el.tagName.toLowerCase();
      return {key, ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1};
    });
    if (f && !seen.has(f.key)) seen.set(f.key, f.ring);
  }
  return seen;
}

async function run() {
  staticChecks();
  let url, cleanup = () => {};
  if (pageFile) {
    url = pathToFileURL(pageFile).href;
  } else {
    const dir = fs.mkdtempSync(path.join(tmpdir(), 'presentation-fixture-'));
    fs.writeFileSync(path.join(dir, 'index.html'), fixtureHtml());
    url = pathToFileURL(path.join(dir, 'index.html')).href;
    cleanup = () => fs.rmSync(dir, {recursive: true, force: true});
  }
  const engine = playwright[process.env.BROWSER || 'chromium'];
  const browser = await engine.launch();
  const report = [];
  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({viewport: {width: vp.width, height: vp.height}, reducedMotion: 'reduce'});
      const page = await context.newPage();
      const external = [], errors = [];
      await page.route('**/*', route => {
        const u = route.request().url();
        if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
        external.push(u); return route.abort();
      });
      page.on('pageerror', e => errors.push(String(e)));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(url);
      await page.waitForTimeout(300);
      await page.screenshot({path: path.join(out, vp.name + '.png'), fullPage: true});

      assert.equal(await page.locator('#leds').isVisible(),false);
      for (const id of ['treeTune','starTune','hueTune','seek']) {
        assert.ok(await page.locator('#'+id).isVisible());
      }
      await page.locator('#layout summary').click();
      await page.locator('#leds').waitFor({state:'visible'});
      const m = await page.evaluate(measure);
      const where = vp.name + ' ' + vp.width + '×' + vp.height;
      assert.deepEqual(external, [], where + ': external requests');
      assert.deepEqual(errors, [], where + ': console errors');
      assert.ok(m.scrollWidth <= m.vw, where + ': horizontal scroll ' + m.scrollWidth + ' > ' + m.vw);
      assert.deepEqual(m.problems, [], where + ': unreachable controls');
      assert.ok(m.seek >= m.mixer.width - 34, where + ': seek bar squeezed to ' + Math.round(m.seek) + ' px');
      assert.ok(m.shows >= 6, where + ': expected at least six show buttons, found ' + m.shows);
      for (const [id, c] of Object.entries(m.canvases)) {
        assert.ok(c.before[0] > 0 && c.before[1] > 0, where + ': #' + id + ' has no size');
        assert.deepEqual(c.after, c.before, where + ': #' + id + ' box follows its bitmap size');
      }
      if (vp.name === 'desktop') {
        assert.ok(Math.abs(m.scene.top - m.mixer.top) < 2 && m.mixer.left >= m.scene.right - 1,
          where + ': panels should sit side by side');
      } else {
        assert.ok(m.mixer.top >= m.scene.bottom - 1, where + ': panels should stack');
      }

      const rings = await focusRing(page);
      for (const key of ['#export', 'show', '#leds', '#play', '#seek', '#speed', '#loop', '#strip', '#map']) {
        assert.ok(rings.has(key), where + ': ' + key + ' never received keyboard focus');
      }
      const missing = [...rings].filter(([, ring]) => !ring).map(([k]) => k);
      assert.deepEqual(missing, [], where + ': focus without a visible outline');

      await page.evaluate(() => document.getElementById('about').showModal());
      const d = await page.evaluate(() => {
        const r = document.getElementById('about').getBoundingClientRect();
        return {left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, vh: innerHeight};
      });
      assert.ok(d.left >= 0 && d.right <= d.vw && d.top >= 0 && d.bottom <= d.vh, where + ': dialog exceeds viewport');
      await page.screenshot({path: path.join(out, vp.name + '-about.png')});

      report.push(where + ': ' + m.count + ' controls reachable, ' + rings.size + ' focus stops with rings, no external requests');
      await context.close();
    }
  } finally {
    await browser.close();
    cleanup();
  }
  console.log('Presentation (' + (pageFile ? 'page ' + pageFile : 'fixture') + ', ' + (process.env.BROWSER || 'chromium') + ' ' + browser.version() + ')');
  report.forEach(line => console.log('  ok ' + line));
  console.log('  screenshots: ' + out);
}

run().catch(e => { console.error(e.message || e); process.exit(1); });
