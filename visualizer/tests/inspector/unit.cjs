'use strict';
process.on('uncaughtException', e => { console.error(e); process.exitCode = 1; });
// Offline unit test for visualizer/inspector.js using the real layout.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');

const dir = path.resolve(__dirname, '..', '..');
const leds = JSON.parse(execFileSync('python3',
  ['-B', '-c', 'import json, layout; print(json.dumps(layout.layout()))'], {cwd: dir}).toString());
const source = fs.readFileSync(path.join(dir, 'inspector.js'), 'utf8');
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.equal(a, b, msg); };

function load(ratio = 1) {
  const win = {devicePixelRatio: ratio};
  vm.runInNewContext(source, {window: win, Math, Array, String, Uint8Array, Infinity});
  return win;
}

function fakeCtx() {
  const calls = [];
  return new Proxy({calls}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return s => ({width: String(s).length * 6});
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({addColorStop() {}});
      return () => {};
    },
    set() { return true; }
  });
}

function fakeCanvas(cw, ch, rect) {
  const handlers = {};
  const c = {
    clientWidth: cw, clientHeight: ch, width: 300, height: 150, style: {}, focused: 0,
    rect: rect || {left: 0, top: 0, width: cw, height: ch},
    getBoundingClientRect() { return this.rect; },
    focus() { this.focused++; },
    addEventListener(t, f) { handlers[t] = f; },
    getContext() { return fakeCtx(); },
    fire(t, e) { handlers[t](e); }
  };
  return c;
}

function setup(ratio, cw, ch, rect) {
  const win = load(ratio);
  const canvas = fakeCanvas(cw, ch, rect);
  const picked = [];
  const inspector = win.createInspector(canvas, leds, v => picked.push(v));
  return {win, canvas, picked, inspector};
}

const rgbZero = new Uint8Array(633);
const sizes = [[600, 260], [320, 480], [1200, 300], [390, 200]];

// Geometry
for (const mode of ['strip', 'map']) {
  for (const [w, h] of sizes) {
    const {win} = setup(1, w, h);
    const g = win.createInspector.geometry(leds, mode, w, h);
    const tag = `${mode} ${w}x${h}`;
    eq(g.cells.length, 210, tag + ' count');
    const seen = new Set(g.cells.map(c => c.i));
    eq(seen.size, 210, tag + ' unique');
    g.cells.forEach((c, k) => {
      eq(c.i, k, tag + ' order');
      ok(c.i >= 0 && c.i < 210, tag + ' range');
      const hw = (c.w || 2 * c.r) / 2, hh = (c.h || 2 * c.r) / 2;
      ok(c.x - hw >= -1e-6 && c.x + hw <= w + 1e-6 && c.y - hh >= -1e-6 && c.y + hh <= h + 1e-6,
        tag + ' inside ' + c.i);
      eq(g.hit(c.x, c.y), c.i, tag + ' hit centre ' + c.i);
    });
    for (const [x, y] of [[-5, -5], [w + 5, h / 2], [w / 2, h + 5], [-1, h / 2], [w, h]]) {
      eq(g.hit(x, y), -1, tag + ' outside');
    }
    const c = g.cells;
    if (mode === 'strip') {
      ok(c[0].x < w / 2 && c[0].y > h / 2, 'LED 1 bottom-left');
      ok(c[0].x === Math.min(...c.map(q => q.x)) && c[0].y === Math.max(...c.map(q => q.y)), 'LED 1 extreme');
      eq(c[209].y, Math.min(...c.map(q => q.y)), 'LED 210 top row');
      for (let i = 1; i < 210; i++) {
        const sameRow = c[i].y === c[i - 1].y;
        ok(sameRow ? c[i].x > c[i - 1].x : (c[i].y < c[i - 1].y && c[i].x < c[i - 1].x), 'strip order ' + i);
      }
      for (let a = 0; a < 210; a++) for (let b = a + 1; b < 210; b++) {
        ok(Math.abs(c[a].x - c[b].x) >= c[a].w - 1e-6 || Math.abs(c[a].y - c[b].y) >= c[a].h - 1e-6, 'disjoint');
      }
      ok([5, 6, 7, 10, 14, 15, 21, 30, 35, 42, 70].includes(g.cols), 'cols divisor');
    } else {
      const r = c[0].r;
      ok(r > 0 && r <= 9, 'radius sane');
      for (let a = 0; a < 210; a++) for (let b = a + 1; b < 210; b++) {
        ok(Math.hypot(c[a].x - c[b].x, c[a].y - c[b].y) >= 2 * r - 1e-9, 'no overlap');
      }
      ok(c[0].x <= c[5].x + 1e-9 && c[0].x < w * .2, 'LED 1 left edge');
      ok(c[209].x === c[0].x, 'LED 210 left edge');
      ok(c[0].y > c[209].y, 'LED 1 bottom, 210 top');
      ok(c[0].y === Math.max(...c.map(q => q.y)) && c[209].y === Math.min(...c.map(q => q.y)), 'map extremes');
      // seam
      ok(c[63].x > c[5].x && c[63].x > c[6].x, 'index 63 right of seam neighbours');
      for (let k = 0; k < 210; k++) {
        if (k !== 63 && Math.abs(c[k].y - c[63].y) < 12) ok(c[63].x >= c[k].x - 1e-9, 'index 63 rightmost near height');
      }
      ok(c[184].x < c[0].x + 0.03 * w, 'index 184 near left edge');
      eq(g.hit(c[5].x, c[5].y), 5, 'hit 5');
      eq(g.hit(c[6].x, c[6].y), 6, 'hit 6');
    }
    if (mode === 'strip') {
      eq(g.hit(c[5].x, c[5].y), 5, 'hit 5');
      eq(g.hit(c[6].x, c[6].y), 6, 'hit 6');
    }
  }
}

// Draw never calls onSelect, size zero ok, backing store
{
  const {canvas, picked, inspector} = setup(1, 600, 260);
  for (const mode of ['strip', 'map', 'bogus']) {
    for (const sel of [-1, 0, 209, 210, 500, -7]) inspector.draw(rgbZero, sel, mode);
    canvas.clientWidth = 321; canvas.clientHeight = 199;
    inspector.draw(rgbZero, 3, mode);
    canvas.clientWidth = 600; canvas.clientHeight = 260;
  }
  canvas.clientWidth = 0;
  inspector.draw(rgbZero, 1, 'strip');
  eq(picked.length, 0, 'draw never selects');
}
{
  const {canvas, inspector} = setup(1, 100, 100);
  canvas.clientWidth = 0; canvas.clientHeight = 0;
  inspector.draw(rgbZero, -1, 'strip');
  canvas.fire('click', {isPrimary: true, button: 0, clientX: 5, clientY: 5});
}

// Pointer
for (const mode of ['strip', 'map']) {
  for (const scale of [1, 1.5]) {
    const {win, canvas, picked, inspector} = setup(1, 600, 260, {left: 40, top: 30, width: 600 * scale, height: 260 * scale});
    canvas.fire('click', {isPrimary: true, button: 0, clientX: 100, clientY: 100});
    eq(picked.length, 0, 'ignored before first draw');
    inspector.draw(rgbZero, -1, mode);
    const g = win.createInspector.geometry(leds, mode, 600, 260);
    for (const c of g.cells) {
      canvas.focused = 0;
      picked.length = 0;
      canvas.fire('click', {isPrimary: true, button: 0, clientX: 40 + c.x * scale, clientY: 30 + c.y * scale});
      eq(picked[0], c.i, `${mode} pointer ${c.i}`);
      eq(picked.length, 1, 'one callback');
      eq(canvas.focused, 1, 'focused');
    }
    picked.length = 0;
    canvas.fire('click', {isPrimary: true, button: 0, clientX: 40 + 1 * scale, clientY: 30 + 1 * scale});
    eq(picked[0], -1, 'empty -> -1');
    canvas.fire('click', {isPrimary: true, button: 2, clientX: 40 + g.cells[3].x, clientY: 30 + g.cells[3].y});
    eq(picked.length, 1, 'secondary button ignored');
  }
}

// Keyboard
function keys(mode) {
  const {win, canvas, picked, inspector} = setup(1, 600, 260);
  const cols = win.createInspector.geometry(leds, 'strip', 600, 260).cols;
  let prevented = 0;
  const press = (key, extra = {}) => {
    picked.length = 0; prevented = 0;
    canvas.fire('keydown', {key, preventDefault() { prevented++; }, ...extra});
    return picked.length ? picked[0] : undefined;
  };
  const at = i => inspector.draw(rgbZero, i, mode);
  at(-1);
  eq(press('ArrowLeft'), 0, 'no selection arrow -> 0'); eq(prevented, 1, 'prevented');
  eq(press('ArrowDown'), 0, 'no sel down'); eq(press('ArrowUp'), 0, 'no sel up');
  at(10);
  eq(press('ArrowRight'), 11, 'right'); eq(press('ArrowLeft'), 9, 'left');
  at(209);
  eq(press('ArrowRight'), undefined, 'clamp end'); eq(prevented, 1, 'clamp still handled');
  at(0);
  eq(press('ArrowLeft'), undefined, 'clamp start');
  at(100);
  eq(press('Home'), 0, 'home'); eq(press('End'), 209, 'end');
  eq(press('Escape'), -1, 'escape'); eq(prevented, 1, 'escape prevented');
  at(-1);
  eq(press('Escape'), undefined, 'escape without selection'); eq(prevented, 1, 'escape still prevented');
  at(50);
  for (const m of [{altKey: true}, {ctrlKey: true}, {metaKey: true}]) {
    eq(press('ArrowRight', m), undefined, 'modifier ignored'); eq(prevented, 0, 'no prevent');
  }
  eq(press(' '), undefined, 'space'); eq(prevented, 0, 'space not prevented');
  eq(press('a'), undefined, 'other'); eq(prevented, 0, 'other not prevented');
  if (mode === 'strip') {
    at(50);
    eq(press('ArrowUp'), 50 + cols, 'strip up'); eq(press('ArrowDown'), 50 - cols, 'strip down');
    at(209); eq(press('ArrowUp'), undefined, 'strip up out');
    at(3); eq(press('ArrowDown'), undefined, 'strip down out');
  } else {
    for (const i of [20, 63, 100, 184]) {
      at(i);
      const up = press('ArrowUp'), down = press('ArrowDown');
      for (const [r, dir] of [[up, 1], [down, -1]]) {
        ok(r !== undefined, 'map neighbour exists ' + i);
        eq(leds[r].row, leds[i].row + dir, 'map row');
        const circ = j => { const d = Math.abs(leds[j].angle - leds[i].angle); return Math.min(d, 360 - d); };
        for (const o of leds) if (o.row === leds[i].row + dir) ok(circ(r) <= circ(o.i) + 1e-9, 'closest angle');
      }
    }
    const top = leds.filter(l => l.row === 32)[0].i, bottom = 0;
    at(top); eq(press('ArrowUp'), undefined, 'map top none');
    at(bottom); eq(press('ArrowDown'), undefined, 'map bottom none');
  }
  // pointer-then-keyboard consistency
  const g = win.createInspector.geometry(leds, mode, 600, 260);
  canvas.fire('click', {isPrimary: true, button: 0, clientX: g.cells[77].x, clientY: g.cells[77].y});
  eq(picked[picked.length - 1], 77, 'pointer 77');
  inspector.draw(rgbZero, picked[picked.length - 1], mode);
  eq(press('ArrowRight'), 78, 'pointer then right');
}
keys('strip'); keys('map');

// DPR
for (const [ratio, expected] of [[2, 2], [3, 2], [1, 1], [1.5, 1.5]]) {
  const {win, canvas, picked, inspector} = setup(ratio, 600, 260);
  inspector.draw(rgbZero, -1, 'strip');
  eq(canvas.width, Math.round(600 * expected)); eq(canvas.height, Math.round(260 * expected));
  canvas.clientWidth = 333;
  inspector.draw(rgbZero, -1, 'strip');
  eq(canvas.width, Math.round(333 * expected), 'backing updates');
  const g = win.createInspector.geometry(leds, 'strip', 333, 260);
  canvas.rect = {left: 0, top: 0, width: 333, height: 260};
  canvas.fire('click', {isPrimary: true, button: 0, clientX: g.cells[150].x, clientY: g.cells[150].y});
  eq(picked.pop(), 150, 'hit mapping updates');
}

if (!process.exitCode) console.log(`inspector unit: ${checks} checks passed`);
