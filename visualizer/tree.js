// A synthetic view. Only emitter positions and channel values come from the
// show. The foliage, exposure, reflections and shadows are estimates.
// wall.js works out the light on the wall behind the tree.
(() => {
  'use strict';
  const {sin, cos, PI, hypot, min, max, round, sqrt} = Math;

  const WALL = .60;      // metres from the centre pole to the wall
  const FULL_LUX = 14;   // white light shown at full brightness. Fixed, and just fits a 1500 mA scene
  const AMBIENT = .006;  // just enough to see the wall when the tree is dark
  const PAINT = [1, .93, .80]; // matte cream

  // Linear light to sRGB bytes.
  const encoded = Uint8ClampedArray.from({length: 4097}, (_, i) => {
    const v = i / 4096;
    return 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
  });

  function surface(w, h) {
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    return el.getContext('2d');
  }

  function generator(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function wash(ctx, x, y, rx, ry, stops) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [offset, color] of stops) g.addColorStop(offset, color);
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function line(ctx, a, b, width, colour) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // Paint a small atlas once. Each twig has a dark heart, splayed needles,
  // occasional pale tips and a lighter upper side.
  function makeTwigs() {
    const random = generator(9513);
    return Array.from({length: 16}, (_, index) => {
      const ctx = surface(144, 72);
      const light = [.36, .64, .9, 1.21][index >> 2];
      const blue = random() * .25;
      line(ctx, {x: 3, y: 36}, {x: 119, y: 36}, 4, '#25291c');
      for (let i = 0; i < 440; ++i) {
        const t = random();
        const side = random() < .5 ? 1 : -1;
        const x = 3 + 112 * t;
        const y = 36 + side * random() * 3;
        const length = (12 + random() * 18) * (.77 + .23 * sin(t * PI));
        const angle = (.45 + random() * 1.17) * (1 - .59 * t ** 6);
        const value = light * (22 + 61 * random() ** 2 + 12 * t +
          (side < 0 ? 15 : 0) + (random() < .04 ? 55 : 0));
        const hue = random();
        ctx.fillStyle = 'rgb(' + round(value * (.29 + .38 * hue)) + ',' +
          round(value) + ',' + round(value * (.75 + blue - .27 * hue)) + ')';
        ctx.beginPath();
        ctx.moveTo(x - 1.6, y);
        ctx.lineTo(x + 1.6, y + side);
        ctx.lineTo(x + cos(angle) * length, y + sin(angle) * length * side);
        ctx.fill();
      }
      return ctx.canvas;
    });
  }

  // Build whorls in metres around +Y. Keep world-space geometry stable while
  // the camera orbits, including the small shoots along each main bough.
  function growTree() {
    const random = generator(238);
    const twigs = [];
    const add = (a, b, size) => twigs.push({a, b, size, variation: random()});
    for (let k = 0; k < 16; ++k) {
      const h = .31 + k * .093;
      const radius = .50 * (1 - k / 16) ** .85 + .019;
      const count = round(4 + radius * 14);
      const offset = random() * PI;
      for (let i = 0; i < count; ++i) {
        const angle = offset + (i + .3 * random()) * 2 * PI / count;
        const dx = sin(angle), dz = cos(angle);
        const length = radius * (.8 + random() * .24);
        const start = h + .052 * (random() - .5);
        const slope = length * (random() * .20 - .32);
        const arc = .033 + .05 * random();
        const point = (t, lateral = 0, up = 0) => ({
          x: dx * length * t + dz * lateral,
          z: dz * length * t - dx * lateral,
          y: start + slope * t + arc * t ** 3 + up
        });
        const segments = Math.ceil(length / .10);
        for (let j = 0; j < segments; ++j) {
          add(point(j / segments), point((j + 1) / segments), .052);
        }
        const pairs = Math.ceil(length / .065);
        for (let j = 0; j < pairs; ++j) {
          for (const side of [-1, 1]) {
            const t = (j + random() * .7) / pairs * .86;
            const size = min(.144, length * (.97 - t)) * (.7 + .32 * random());
            const rise = (random() - .34) * size * .75 + .014;
            const end = t + size * (.37 + .56 * random()) / length;
            const spread = size * (.47 + random() * .49) * side;
            add(point(t), point(end, spread, rise), .042 + .025 * random());
            if (random() < .72) {
              add(point((t + end) / 2, spread / 2, rise / 2),
                point(end, spread * .57, rise + .04 + .025 * random()), .038);
            }
          }
        }
      }
    }
    add({x: 0, y: 1.66, z: 0}, {x: 0, y: 1.79, z: 0}, .048);
    return twigs;
  }

  // The floor meets the wall at `skirting`. The wall itself is painted every frame.
  function backdrop(ctx, w, h, s, floor, skirting) {
    ctx.fillStyle = '#0b0a09';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, skirting, w, h - skirting);
    ctx.clip();
    wash(ctx, w / 2, floor, s * 1.12, s * .2,
      [[0, '#24221e'], [.58, '#1a181588'], [1, '#1a181500']]);
    wash(ctx, w / 2, floor - s * .022, s * .65, s * .083,
      [[0, '#050403'], [.52, '#050403ca'], [1, '#04030200']]);
    ctx.restore();
  }

  function stand(ctx, project, s) {
    const origin = project({x: 0, y: 0, z: 0});
    const top = project({x: 0, y: 1.84, z: 0});
    ctx.lineCap = 'round';
    line(ctx, origin, top, .036 * s, '#070f0d');
    line(ctx, origin, top, .023 * s, '#292d20');
    line(ctx, origin, top, .009 * s, '#12180f');
    for (let i = 0; i < 4; ++i) {
      const a = i * PI / 2 + .82;
      const tip = project({x: .205 * sin(a), y: .005, z: .205 * cos(a)});
      const joint = project({x: 0, y: .066, z: 0});
      line(ctx, joint, tip, .024 * s, '#060d0b');
      line(ctx, joint, tip, .013 * s, '#19261f');
    }
  }

  function star(ctx, x, y, size, level, yaw, darkRoom) {
    ctx.save();
    ctx.translate(x, y);
    const power = sqrt(level / 255);
    if (level) {
      ctx.globalAlpha = power;
      ctx.globalCompositeOperation = 'lighter';
      wash(ctx, 0, 0, 3.1 * size, 3.1 * size, [
        [0, '#ffbd59'], [.26, '#f39732a3'], [.55, '#f88a211d'], [1, '#f88a2100']
      ]);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    ctx.scale(.26 + .74 * Math.abs(cos(yaw)), 1);
    const tips = Array.from({length: 10}, (_, i) => {
      const r = size * (i % 2 ? .425 : 1);
      return [sin(i * PI / 5) * r, -cos(i * PI / 5) * r];
    });
    for (let i = 0; i < 10; ++i) {
      const t = (i + 1) % 10;
      const highlight = [1, .65, .94, .42, .78, .52, 1, .62, .98, .5][i];
      const f = highlight * ((darkRoom ? .03 : .27) + power);
      const g = ctx.createLinearGradient(0, 0, ...tips[i % 2 ? t : i]);
      g.addColorStop(0, 'rgb(' + 450*f + ',' + 336*f + ',' + 190*f + ')');
      g.addColorStop(1, 'rgb(' + 370*f + ',' + 222*f + ',' + 60*f + ')');
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(...tips[i]);
      ctx.lineTo(...tips[t]);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = power > 0 ? '#ffe5a5' : '#886639';
      ctx.lineWidth = size * .018;
      ctx.globalAlpha = darkRoom ? min(1, .06 + power) : 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (level) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = power;
      wash(ctx, 0, 0, size, size, [[0, '#fff4b6'], [.38, '#ffe7877a'], [1, '#ffb93f00']]);
    }
    ctx.restore();
  }

  window.createTree = function createTree(canvas, leds, onShadows) {
    const ctx = canvas.getContext('2d', {alpha: false});
    const atlas = makeTwigs();
    const tree = growTree();
    const rows = Array.from({length: 33}, () => []);
    for (const led of leds) rows[led.row].push(led);
    let yaw = 0, drag, view, last, selection = -1, wallOnly = false, darkRoom = false;

    // Shadows depend on how the tree is turned, not on the canvas size. The front
    // view is kept so that a reset is instant.
    const wall = createWall(leds, tree, WALL, {x: 0, y: 1.86, z: 0});
    const {COLS, ROWS, CELL, WHITE} = createWall;
    const patch = surface(COLS, ROWS);
    const pixels = patch.createImageData(COLS, ROWS);
    let shadows = null, front = null, job = null;

    function castShadows() {
      const turned = yaw;
      if (shadows && shadows.yaw === turned) { job = null; return; }
      if (turned === 0 && front) { shadows = front; job = null; return; }
      const mine = job = wall.cast(turned);
      const work = () => {
        if (job !== mine) return;
        const stop = performance.now() + 8;
        let step;
        do step = mine.next(); while (!step.done && performance.now() < stop);
        if (!step.done) { setTimeout(work); return; }
        job = null;
        shadows = {yaw: turned, sources: step.value};
        if (turned === 0) front = shadows;
        if (onShadows) onShadows();
      };
      setTimeout(work);
    }

    // Paint the wall and return its light. Until new shadows are ready the old ones
    // stay up and there is no reading.
    function paintWall(rgb) {
      const lit = wall.light(shadows ? shadows.sources : [], rgb);
      const {data} = pixels, gain = WHITE / FULL_LUX;
      for (let j = 0; j < ROWS; ++j) {
        let at = (ROWS - 1 - j) * COLS * 4;
        for (let k = j * COLS, end = k + COLS; k < end; ++k) {
          for (let c = 0; c < 3; ++c) {
            data[at++] = encoded[min(4096, round(4096 * PAINT[c] * (AMBIENT + gain * lit.planes[c][k])))];
          }
          data[at++] = 255;
        }
      }
      patch.putImageData(pixels, 0, 0);
      const {w, s, floor} = view, scale = s * 4.7 / (4.7 + WALL);
      ctx.drawImage(patch.canvas, w / 2 - scale * COLS * CELL / 2, floor - s + scale * (1 - ROWS * CELL),
        scale * COLS * CELL, scale * ROWS * CELL);
      return shadows && shadows.yaw === yaw ? {peak: lit.peak, mean: lit.mean} : null;
    }

    function build(w, h) {
      canvas.width = w;
      canvas.height = h;
      const s = min(w / 1.22, h / 2.15);
      const floor = h / 2 + .998 * s;
      const project = ({x, y, z}) => {
        const depth = z * cos(yaw) - x * sin(yaw);
        const scale = s * 4.7 / (4.7 - depth);
        return {x: w / 2 + (x * cos(yaw) + z * sin(yaw)) * scale,
          y: floor - s + scale * (1 - y), depth};
      };
      const room = surface(w, h);
      backdrop(room, w, h, s, floor, floor - s + s * 4.7 / (4.7 + WALL));
      const base = surface(w, h);
      stand(base, project, s);
      const leaves = surface(w, h);
      const branches = tree.map(({a, b, size, variation}) => ({
        a: project(a), b: project(b), size, variation
      })).sort((u, v) => u.b.depth - v.b.depth);
      for (const {a, b, size, variation} of branches) {
        const dx = b.x - a.x, dy = b.y - a.y;
        const angle = Math.atan2(dy, dx);
        const d = hypot(dx, dy);
        const light = min(3, max(0, Math.floor(.68 + 2.5 * b.depth +
          1.75 * variation - .48 * (b.x - w / 2) / s - 3 * dy / s)));
        const sprite = atlas[4 * light + Math.floor(4 * variation)];
        const breadth = size * s;
        leaves.setTransform(cos(angle), sin(angle), -sin(angle), cos(angle), a.x, a.y);
        leaves.drawImage(sprite, -breadth * .12, -breadth / 2, d + breadth * .46, breadth);
      }
      leaves.resetTransform();
      base.drawImage(leaves.canvas, 0, 0);
      if (darkRoom) {
        // Leave a near-black silhouette. Needles then show only the light added later.
        base.globalCompositeOperation = 'source-atop';
        base.fillStyle = 'rgba(3,4,4,.96)';
        base.fillRect(0, 0, w, h);
      }

      // Cache needle reflectance separately. Black pixels outside the crown
      // prevent the reflected colour from filling the surrounding room.
      const mask = surface(w, h);
      mask.fillStyle = 'black';
      mask.fillRect(0, 0, w, h);
      mask.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; ++i) mask.drawImage(leaves.canvas, 0, 0);
      mask.globalCompositeOperation = 'color';
      mask.fillRect(0, 0, w, h);
      const sources = leds.map(led => {
        const p = project(led);
        const angle = yaw + led.angle * PI / 180;
        const seed = generator(51337 * (led.i + 1));
        return {...p, facing: cos(angle), side: sin(angle),
          visibility: .18 + .82 * seed() ** 1.6};
      });
      return {room, base, mask, sources, s, w, h, floor, spill: surface(w, h)};
    }

    function illuminate(rgb) {
      const {spill, mask, w, h, s, sources} = view;
      spill.globalCompositeOperation = 'source-over';
      spill.fillStyle = 'black';
      spill.fillRect(0, 0, w, h);
      spill.globalCompositeOperation = 'lighter';
      for (const row of rows) {
        let r = 0, g = 0, b = 0, x = 0, energy = 0;
        for (const {i} of row) {
          const j = i * 3;
          const source = sources[i];
          const weight = .72 + .28 * source.facing;
          const value = weight * max(rgb[j], rgb[j+1], rgb[j+2]);
          energy += value;
          r += weight * rgb[j];
          g += weight * rgb[j+1];
          b += weight * rgb[j+2];
          x += value * source.side;
        }
        if (!energy) continue;
        const y = sources[row[row.length >> 1].i].y;
        const scale = 100 / sqrt(energy * 45);
        const c = [r, g, b].map(v => round(scale * sqrt(v * energy))).join(',');
        wash(spill, w / 2 + s * .115 * x / energy, y, s * .54, s * .163,
          [[0, 'rgb(' + c + ')'], [.5, 'rgba(' + c + ',.33)'], [1, 'rgba(' + c + ',0)']]);
      }
      spill.globalCompositeOperation = 'multiply';
      spill.drawImage(mask.canvas, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(spill.canvas, 0, 0);
      for (const {i} of leds) {
        const j = 3 * i;
        const peak = max(rgb[j], rgb[j + 1], rgb[j + 2]);
        if (!peak) continue;
        const {x, y, facing, visibility} = sources[i];
        if (facing < -.18) continue;
        const power = min(1, sqrt(peak / 30));
        const c = [rgb[j], rgb[j+1], rgb[j+2]].map(v => round(255 * sqrt(v / peak))).join(',');
        ctx.globalAlpha = power * visibility * (.6 + .4 * facing);
        const radius = s * (.039 + .046 * power);
        wash(ctx, x, y, radius, radius, [[0, 'rgb(' + c + ')'],
          [.13, 'rgba(' + c + ',.83)'], [.43, 'rgba(' + c + ',.2)'], [1, 'rgba(' + c + ',0)']]);
        ctx.fillStyle = '#fff8dc';
        ctx.beginPath();
        ctx.arc(x, y, s * (.004 + .005 * power), 0, 2 * PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    function draw(rgb, selectedIndex = -1) {
      last = rgb;
      selection = selectedIndex;
      const ratio = min(2, window.devicePixelRatio || 1);
      const w = round(canvas.clientWidth * ratio), h = round(canvas.clientHeight * ratio);
      if (!w || !h) return null;
      if (!view || view.w !== w || view.h !== h) view = build(w, h);
      const {room, base, s, floor, sources} = view;
      ctx.drawImage(room.canvas, 0, 0);
      const reading = paintWall(rgb);
      if (wallOnly) return reading;
      ctx.drawImage(base.canvas, 0, 0);
      illuminate(rgb);
      const top = {x: w / 2, y: floor - 1.89 * s};
      star(ctx, top.x, top.y, .116 * s, rgb[630], yaw, darkRoom);
      const chosen = selectedIndex === 210 ? top : sources[selectedIndex];
      if (chosen) {
        ctx.beginPath();
        ctx.arc(chosen.x, chosen.y, chosen === top ? .135 * s : 8 * ratio, 0, 2 * PI);
        ctx.strokeStyle = '#081513';
        ctx.lineWidth = ratio * 3.5;
        ctx.stroke();
        ctx.strokeStyle = '#befff0';
        ctx.lineWidth = ratio * 1.6;
        ctx.stroke();
      }
      return reading;
    }

    function orbit(angle) {
      yaw = angle;
      view = null;
      if (last) draw(last, selection);
    }
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      drag = {id: e.pointerId, start: e.clientX, yaw};
    });
    canvas.addEventListener('pointermove', e => {
      if (drag && e.pointerId === drag.id) {
        orbit(drag.yaw + (e.clientX - drag.start) * 2 * PI / canvas.clientWidth);
      }
    });
    canvas.addEventListener('lostpointercapture', () => {
      drag = null;
      castShadows();
      if (onShadows) onShadows();
    });
    castShadows();
    return {
      draw,
      reset() {
        orbit(0);
        castShadows();
        if (onShadows) onShadows();
      },
      showWallOnly(on) { wallOnly = on; },
      showDarkRoom(on) { darkRoom = on; view = null; }
    };
  };
})();
