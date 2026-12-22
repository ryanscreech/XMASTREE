'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
require('./wall.js');
const {createWall} = globalThis;
const {CELL, COLS, ROWS, CANDELA, STAR_CANDELA} = createWall;

const DISTANCE = .8;
const led = (angle, extra = {}) => ({i: 0, x: 0, y: 1, z: 0, angle, ...extra});
const finish = job => { let step; do step = job.next(); while (!step.done); return step.value; };
const gains = (leds, twigs = [], yaw = 0) => finish(createWall(leds, twigs, DISTANCE).cast(yaw));
const at = (gain, x, y) => gain[Math.floor(y / CELL) * COLS + Math.floor(x / CELL + COLS / 2)];
const near = (a, b, tolerance = .01) => assert.ok(Math.abs(a - b) <= tolerance * Math.abs(b), `${a} vs ${b}`);

test('one LED facing the wall follows the inverse square and cosine laws', () => {
  const [{gain}] = gains([led(180)]);
  near(at(gain, 0, 1), 1 / DISTANCE ** 2);
  // One distance to the side: r² doubles and both cosines are 1/√2.
  near(at(gain, DISTANCE, 1), 1 / (4 * DISTANCE ** 2), .06);
});

test('an LED facing the room sends nothing until the tree turns', () => {
  assert.equal(gains([led(0)]).length, 0);
  const [{gain}] = gains([led(0)], [], Math.PI);
  near(at(gain, 0, 1), 1 / DISTANCE ** 2);
});

test('a sideways LED lights only its own side of the wall', () => {
  const [{gain}] = gains([led(90)]);
  assert.ok(at(gain, 1, 1) > 0);
  assert.equal(at(gain, -1, 1), 0);
});

test('a twig shades the wall behind it, magnified, and nowhere else', () => {
  const twig = {a: {x: -.05, y: 1, z: -.4}, b: {x: .05, y: 1, z: -.4}, size: .06};
  const [{gain: open}] = gains([led(180)]);
  const [{gain}] = gains([led(180)], [twig]);
  const ratio = (x, y) => at(gain, x, y) / at(open, x, y);
  assert.ok(ratio(0, 1) < .85);
  assert.ok(ratio(.09, 1) < .85, 'the shadow is twice the twig length');
  assert.equal(ratio(.3, 1), 1);
  assert.equal(ratio(0, 1.2), 1);
  const front = {...twig, a: {...twig.a, z: .4}, b: {...twig.b, z: .4}};
  assert.deepEqual(gains([led(180)], [front])[0].gain, open);
});

test('a twig running through the pole casts finite shadows', () => {
  const twig = {a: {x: 0, y: 1, z: .1}, b: {x: 0, y: 1, z: -.5}, size: .05};
  const [{gain}] = gains([led(180)], [twig]);
  assert.ok(gain.every(v => Number.isFinite(v) && v >= 0));
  assert.ok(at(gain, 0, 1) < 1 / DISTANCE ** 2);
});

test('lux adds up by channel and scales with output', () => {
  const wall = createWall([led(180)], [], DISTANCE);
  const sources = finish(wall.cast(0));
  const read = (...rgb) => { const {peak, mean} = wall.light(sources, Uint8Array.from(rgb)); return {peak, mean}; };
  assert.deepEqual(read(0, 0, 0), {peak: 0, mean: 0});
  // The peak is a 12.5 cm patch average, so it sits a little under the on-axis point.
  near(read(0, 255, 0).peak, CANDELA[1] / DISTANCE ** 2, .04);
  near(read(0, 51, 0).peak, read(0, 255, 0).peak / 5, 1e-6);
  near(read(255, 255, 255).mean, read(255, 0, 0).mean + read(0, 255, 0).mean + read(0, 0, 255).mean, 1e-6);
});

test('the star shines evenly around, through the twigs, on its own channel', () => {
  const twig = {a: {x: -.05, y: 1, z: -.4}, b: {x: .05, y: 1, z: -.4}, size: .06};
  const lux = twigs => {
    const wall = createWall([led(0)], twigs, DISTANCE, {x: 0, y: 1, z: 0});
    return wall.light(finish(wall.cast(0)), Uint8Array.from([255, 255, 255, 255, 255, 255])).peak;
  };
  near(lux([]), STAR_CANDELA / DISTANCE ** 2, .04);
  assert.ok(lux([twig]) < lux([]));
});

test('the average matches a direct sum over the wall', () => {
  const wall = createWall([led(180)], [], DISTANCE);
  const sources = finish(wall.cast(0));
  const {mean} = wall.light(sources, Uint8Array.from([0, 255, 0]));
  near(mean, sources[0].gain.reduce((a, b) => a + b) * CANDELA[1] / (COLS * ROWS), 1e-5);
});
