// Direct light from the strand and star on a flat wall behind the tree, with the
// modelled branches in the way. Geometry is in metres. LED output, needle cover and
// the star were fitted to RAW photos of the real tree in December 2026. Expect lux
// values within about 1.5x. Light bounced off needles or the room is left out.
(() => {
  'use strict';
  const {sin, cos, min, max, floor, ceil, PI} = Math;
  const CELL = 1 / 24, COLS = 96, ROWS = 63;  // 4 m wide, 2.6 m up from the floor
  const BLOCK = 3;                            // 12.5 cm patches for the peak reading
  // WS2812B V6 typical red, green and blue, times the share the photos showed.
  const CANDELA = [.310, .780, .215].map(v => .8 * v);
  const WHITE = CANDELA[0] + CANDELA[1] + CANDELA[2];
  const COVER = .20;                          // light stopped at the heart of one twig
  const STAR_CANDELA = .8;                    // the star at full, much the same in every direction
  const STAR_TINT = [1, .6, .1];              // beside LED white
  const STAR = STAR_TINT.map(v => v * STAR_CANDELA /
    STAR_TINT.reduce((sum, tint, c) => sum + tint * CANDELA[c], 0));
  const NEAR = .03;                           // twigs closer than this to an LED are cut short

  // Multiply one twig's soft shadow into `clear`, as seen from the LED at (lx, ly, lz).
  function shade(clear, lx, ly, lz, reach, twig) {
    let {ax, ay, az, bx, by, bz} = twig;
    let da = lz - az, db = lz - bz;
    if (da < NEAR && db < NEAR) return;
    if (da < NEAR || db < NEAR) {
      const t = (NEAR - da) / (db - da);
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      if (da < NEAR) { ax = x; ay = y; da = NEAR; } else { bx = x; by = y; db = NEAR; }
    }
    // Cast both ends on the wall, in cell units with cell centres on integers.
    const ka = reach / da, kb = reach / db;
    const x1 = (lx + (ax - lx) * ka) / CELL + COLS / 2 - .5, y1 = (ly + (ay - ly) * ka) / CELL - .5;
    const x2 = (lx + (bx - lx) * kb) / CELL + COLS / 2 - .5, y2 = (ly + (by - ly) * kb) / CELL - .5;
    const r1 = twig.radius * ka / CELL, r2 = twig.radius * kb / CELL, r = max(r1, r2);
    const left = max(0, ceil(min(x1, x2) - r)), right = min(COLS - 1, floor(max(x1, x2) + r));
    const low = max(0, ceil(min(y1, y2) - r)), high = min(ROWS - 1, floor(max(y1, y2) + r));
    const dx = x2 - x1, dy = y2 - y1, scale = 1 / (dx * dx + dy * dy || 1);
    for (let j = low; j <= high; ++j) {
      for (let i = left; i <= right; ++i) {
        const u = min(1, max(0, ((i - x1) * dx + (j - y1) * dy) * scale));
        const ex = i - x1 - u * dx, ey = j - y1 - u * dy, w = r1 + (r2 - r1) * u;
        const d = (ex * ex + ey * ey) / (w * w);
        if (d < 1) clear[j * COLS + i] *= 1 - COVER * (1 - d);
      }
    }
  }

  function add(plane, {gain, from, to}, level) {
    for (let row = 0; row < plane.length; row += COLS) {
      for (let k = row + from, end = row + to; k < end; ++k) plane[k] += level * gain[k];
    }
  }

  globalThis.createWall = function createWall(leds, twigs, distance, star = null) {
    // Work out how much of each LED reaches each cell with the tree turned by
    // `yaw`. It yields after every LED so the page can stay responsive.
    function* cast(yaw) {
      const c = cos(yaw), s = sin(yaw);
      const turned = twigs.map(({a, b, size}) => ({
        ax: a.x * c + a.z * s, ay: a.y, az: a.z * c - a.x * s,
        bx: b.x * c + b.z * s, by: b.y, bz: b.z * c - b.x * s, radius: size / 2
      }));
      const sources = [];
      for (const led of leds) {
        const lx = led.x * c + led.z * s, lz = led.z * c - led.x * s;
        const angle = yaw + led.angle * PI / 180, nx = sin(angle), nz = cos(angle);
        const reach = lz + distance;
        const gain = new Float32Array(COLS * ROWS);
        // An LED lights every column on its own side of the pole, so note where they start and end.
        let from = COLS, to = 0;
        for (let j = 0, k = 0; j < ROWS; ++j) {
          const y = (j + .5) * CELL - led.y;
          for (let i = 0; i < COLS; ++i, ++k) {
            const x = (i + .5 - COLS / 2) * CELL - lx;
            const forward = x * nx - reach * nz;
            if (forward <= 0) continue;
            // Lambertian LED (120° beam) and wall: cos × cos / r², in lux per candela.
            const r2 = x * x + y * y + reach * reach;
            gain[k] = forward * reach / (r2 * r2);
            from = min(from, i);
            to = max(to, i + 1);
          }
        }
        if (from < to) {
          const clear = new Float32Array(COLS * ROWS).fill(1);
          for (const twig of turned) shade(clear, lx, led.y, lz, reach, twig);
          for (let k = 0; k < gain.length; ++k) gain[k] *= clear[k];
          sources.push({i: led.i, gain, from, to});
        }
        yield;
      }
      if (star) {
        const lx = star.x * c + star.z * s, lz = star.z * c - star.x * s, reach = lz + distance;
        const gain = new Float32Array(COLS * ROWS).fill(1);
        for (const twig of turned) shade(gain, lx, star.y, lz, reach, twig);
        for (let k = 0; k < gain.length; ++k) {
          const x = (k % COLS + .5 - COLS / 2) * CELL - lx, y = (floor(k / COLS) + .5) * CELL - star.y;
          gain[k] *= reach / (x * x + y * y + reach * reach) ** 1.5;
        }
        sources.push({i: leds.length, gain, from: 0, to: COLS, tint: STAR});
      }
      return sources;
    }

    // Add up one frame of simulated output. The three planes use 1 = one full channel
    // at one candela, so equal planes are LED white and WHITE converts them to lux.
    const planes = [0, 1, 2].map(() => new Float32Array(COLS * ROWS));
    function light(sources, rgb) {
      const [r, g, b] = planes;
      for (const plane of planes) plane.fill(0);
      for (const source of sources) {
        for (let c = 0; c < 3; ++c) {
          const level = rgb[3 * source.i + c];
          if (level) add(planes[c], source, level / 255 * (source.tint ? source.tint[c] : 1));
        }
      }
      let peak = 0, total = 0;
      for (let y = 0; y < ROWS; y += BLOCK) {
        for (let x = 0; x < COLS; x += BLOCK) {
          let sum = 0;
          for (let j = y; j < y + BLOCK; ++j) {
            for (let k = j * COLS + x, end = k + BLOCK; k < end; ++k) {
              sum += r[k] * CANDELA[0] + g[k] * CANDELA[1] + b[k] * CANDELA[2];
            }
          }
          total += sum;
          peak = max(peak, sum);
        }
      }
      return {planes, peak: peak / BLOCK ** 2, mean: total / (COLS * ROWS)};
    }
    return {cast, light};
  };
  Object.assign(globalThis.createWall, {CELL, COLS, ROWS, WHITE, CANDELA, STAR_CANDELA});
})();
