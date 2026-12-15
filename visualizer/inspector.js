// LED inspector canvas: a numbered strip grid and an unrolled angle/height map
// of the 210 LEDs. Angles and heights are estimated geometry, not measurements.
(() => {
  'use strict';
  const {min, max, round, sqrt, hypot, floor, abs, PI} = Math;
  const DIVISORS = [5, 6, 7, 10, 14, 15, 21, 30, 35, 42, 70];
  const BACKGROUND = '#0b1513', UNLIT = '#15201e', EDGE = '#2b3a36';
  const FONT = 'system-ui, sans-serif';

  function stripGeometry(leds, width, height) {
    const n = leds.length, pad = 6;
    const aw = max(1, width - 2 * pad), ah = max(1, height - 2 * pad);
    const ideal = sqrt(n * aw / ah);
    let cols = DIVISORS[0];
    for (const d of DIVISORS) {
      if (n % d === 0 && abs(Math.log(d / ideal)) < abs(Math.log(cols / ideal))) cols = d;
    }
    const rows = n / cols, cw = aw / cols, ch = ah / rows;
    const cells = leds.map((_, i) => ({
      i, w: cw, h: ch,
      x: pad + (i % cols + .5) * cw,
      y: pad + ah - (floor(i / cols) + .5) * ch
    }));
    const hit = (x, y) => {
      if (!(x >= pad && x < pad + aw && y >= pad && y < pad + ah)) return -1;
      const col = min(cols - 1, floor((x - pad) / cw));
      const down = min(rows - 1, floor((y - pad) / ch));
      return (rows - 1 - down) * cols + col;
    };
    return {mode: 'strip', width, height, cols, rows, cells, hit};
  }

  function mapGeometry(leds, width, height) {
    const left = 46, right = 16, top = 16, bottom = 26;
    const pw = max(1, width - left - right), ph = max(1, height - top - bottom);
    const cells = leds.map((led, i) => ({
      i, x: left + led.angle / 360 * pw, y: top + ph * (1 - led.hn)
    }));
    let nearest = Infinity;
    for (let a = 0; a < cells.length; ++a) {
      for (let b = a + 1; b < cells.length; ++b) {
        nearest = min(nearest, hypot(cells[a].x - cells[b].x, cells[a].y - cells[b].y));
      }
    }
    const r = min(9, .45 * nearest);
    for (const cell of cells) cell.r = r;
    const reach = max(r * 1.6, 8);
    const hit = (x, y) => {
      let best = -1, bestDistance = Infinity;
      for (const c of cells) {
        const d = hypot(c.x - x, c.y - y);
        if (d < bestDistance) { best = c.i; bestDistance = d; }
      }
      return bestDistance <= reach ? best : -1;
    };
    return {mode: 'map', width, height, left, top, pw, ph, r, cells, hit};
  }

  const geometry = (leds, mode, width, height) =>
    (mode === 'map' ? mapGeometry : stripGeometry)(leds, width, height);

  function pathRound(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  const encode = v => round(255 * (v / 255) ** (1 / 2.2));

  window.createInspector = function createInspector(canvas, leds, onSelect) {
    const ctx = canvas.getContext('2d', {alpha: false});
    const count = leds.length;
    let geo = null, state = null;

    function drawStrip(rgb, selected) {
      const {cells, cols} = geo;
      const {w, h} = cells[0];
      const gap = max(1, min(w, h) * .08), radius = min(4, min(w, h) * .2);
      const roomy = w >= 20 && h >= 14;
      const size = max(7, min(11, h * .42, (w - 4) / 1.8));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = size + 'px ' + FONT;
      for (const {i, x, y} of cells) {
        const j = 3 * i;
        const c = [rgb[j] || 0, rgb[j + 1] || 0, rgb[j + 2] || 0].map(encode);
        const lit = c[0] || c[1] || c[2];
        pathRound(ctx, x - w / 2 + gap / 2, y - h / 2 + gap / 2, w - gap, h - gap, radius);
        ctx.fillStyle = lit ? 'rgb(' + c + ')' : UNLIT;
        ctx.fill();
        ctx.strokeStyle = lit ? 'rgba(0,0,0,.35)' : EDGE;
        ctx.lineWidth = 1;
        ctx.stroke();
        const n = i + 1;
        if (roomy || n === 1 || n === count || n % 10 === 0) {
          ctx.fillStyle = !lit ? '#6f8a84' :
            (.3 * c[0] + .59 * c[1] + .11 * c[2] > 130 ? '#081513' : '#e8fff9');
          ctx.fillText(String(n), x, y + .5);
        }
      }
      if (cells[selected]) {
        const {x, y} = cells[selected];
        pathRound(ctx, x - w / 2 + gap / 2, y - h / 2 + gap / 2, w - gap, h - gap, radius);
        ring(ctx);
      }
    }

    function ring(ctx) {
      ctx.strokeStyle = '#081513';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = '#befff0';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    function drawMap(rgb, selected) {
      const {cells, r, left, top, pw, ph, height} = geo;
      ctx.font = '10px ' + FONT;
      ctx.textBaseline = 'alphabetic';
      for (let a = 0; a <= 360; a += 90) {
        const x = left + a / 360 * pw;
        ctx.beginPath();
        ctx.moveTo(x, top - 6);
        ctx.lineTo(x, top + ph + 6);
        ctx.strokeStyle = 'rgba(190,255,240,.13)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#6f8a84';
        ctx.textAlign = 'center';
        ctx.fillText(a + '°', x, height - 6);
      }
      ctx.textAlign = 'right';
      ctx.fillText(leds[count - 1].y.toFixed(2) + ' m', left - 12, top + 3);
      ctx.fillText(leds[0].y.toFixed(2) + ' m', left - 12, top + ph + 3);
      for (const {i, x, y} of cells) {
        const j = 3 * i;
        const c = [rgb[j] || 0, rgb[j + 1] || 0, rgb[j + 2] || 0].map(encode);
        const lit = c[0] || c[1] || c[2];
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 2 * PI);
        ctx.fillStyle = lit ? 'rgb(' + c + ')' : UNLIT;
        ctx.fill();
        ctx.strokeStyle = lit ? 'rgba(0,0,0,.35)' : EDGE;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      if (cells[selected]) {
        ctx.beginPath();
        ctx.arc(cells[selected].x, cells[selected].y, r + 3, 0, 2 * PI);
        ring(ctx);
      }
    }

    function draw(rgb, selectedIndex = -1, mode = 'strip') {
      const view = mode === 'map' ? 'map' : 'strip';
      state = {rgb, selected: selectedIndex, mode: view};
      const ratio = min(2, window.devicePixelRatio || 1);
      const width = canvas.clientWidth, height = canvas.clientHeight;
      const bw = round(width * ratio), bh = round(height * ratio);
      if (!bw || !bh) return;
      if (canvas.width !== bw) canvas.width = bw;
      if (canvas.height !== bh) canvas.height = bh;
      if (!geo || geo.mode !== view || geo.width !== width || geo.height !== height) {
        geo = geometry(leds, view, width, height);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = BACKGROUND;
      ctx.fillRect(0, 0, width, height);
      const selected = selectedIndex >= 0 && selectedIndex < count ? selectedIndex : -1;
      (view === 'map' ? drawMap : drawStrip)(rgb || new Uint8Array(3 * count), selected);
    }

    // Click rather than pointerdown, so a touch scroll across the canvas never
    // changes the selection. Chromium reports isPrimary false on mouse clicks.
    canvas.addEventListener('click', e => {
      if (e.button !== 0 || !geo) return;
      canvas.focus({preventScroll: true});
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = (e.clientX - rect.left) * canvas.clientWidth / rect.width;
      const y = (e.clientY - rect.top) * canvas.clientHeight / rect.height;
      onSelect(geo.hit(x, y));
    });

    function neighbour(from, delta) {
      const row = leds[from].row + delta;
      let best = -1, bestDistance = Infinity;
      leds.forEach((led, i) => {
        if (led.row !== row) return;
        const d = abs(led.angle - leds[from].angle);
        const around = min(d, 360 - d);
        if (around < bestDistance) { best = i; bestDistance = around; }
      });
      return best;
    }

    canvas.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || !state || !geo) return;
      const current = state.selected >= 0 && state.selected < count ? state.selected : -1;
      const arrows = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'];
      let next = null;
      if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = count - 1;
      else if (e.key === 'Escape') next = -1;
      else if (arrows.includes(e.key)) {
        if (current < 0) next = 0;
        else if (e.key === 'ArrowRight') next = current + 1;
        else if (e.key === 'ArrowLeft') next = current - 1;
        else {
          const up = e.key === 'ArrowUp' ? 1 : -1;
          next = state.mode === 'map' ? neighbour(current, up) : current + up * geo.cols;
        }
      } else return;
      e.preventDefault();
      if (next < -1 || next >= count || (next === -1 && e.key !== 'Escape')) return;
      if (next !== current) onSelect(next);
    });

    return {draw};
  };
  window.createInspector.geometry = geometry;
})();
