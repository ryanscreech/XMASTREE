'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const test = require('node:test');
require('./simulator.js');
const { simulate } = globalThis;

function frame(tree = 0, star = 0) {
  return new Uint8Array(633).fill(tree, 0, 630).fill(star, 630);
}

test('black retains standby and controller current, even with star on', () => {
  for (const [input, code, ticks] of [[0, 0, 0], [15, 1, 16], [128, 56, 899], [255, 255, 4096]]) {
    assert.deepEqual(simulate(frame(0, input)), {
      rgb: frame(0, code), demand: 330, current: 330, scale: 1, pwm: ticks / 4096,
    });
  }
});

test('all 256 gamma entries agree with the float32 powf reference', () => {
  // Digest of colors.cpp calcGammaTable(2.2f) using host libm powf, in byte order.
  const codes = Buffer.alloc(256);
  const source = frame();
  for (let i = 0; i < codes.length; i++) {
    source[0] = i;
    codes[i] = simulate(source).rgb[0];
  }
  assert.equal(createHash('sha256').update(codes).digest('hex'),
    'd073be5d31eb13a6f10cb6eadd4e48d015b9df9cb416335d7a478f32f953638b');
});

test('sparse RGB at both strip endpoints, repeated seek and input preservation', () => {
  const source = frame();
  source.set([255, 128, 64]);
  source.set([0, 14, 255], 627);
  const original = source.slice();
  const expected = frame();
  expected.set([255, 56, 12]);
  expected.set([0, 0, 255], 627);
  const result = simulate(source);
  assert.deepEqual(result, { rgb: expected, demand: 371, current: 371, scale: 1, pwm: 0 });
  simulate(frame(255, 255));
  assert.deepEqual(simulate(source), result);
  result.rgb.fill(0);
  assert.deepEqual(source, original);
  assert.deepEqual(simulate(source).rgb, expected);
});

test('uniform white matches plan fixtures with the controller added and star unaffected', () => {
  // Encoded values map to 7, 8, 13 and 255 after gamma, before the limiter.
  for (const [input, demand, amount, output] of [
    [50, 647, 255, 7], [52, 692, 250, 9], [66, 918, 179, 9], [255, 11880, 13, 13],
  ]) {
    assert.deepEqual(simulate(frame(input, 128)), {
      rgb: frame(output, 56), demand, current: Math.min(demand, 680),
      scale: amount / 255, pwm: 899 / 4096,
    });
  }
});

test('WLED caps its estimate even when the limiter rounds back to 255', () => {
  const source = frame().fill(255, 0, 18); // six white LEDs
  for (const [blue, demand, amount] of [[64, 680, 255], [91, 681, 255], [125, 683, 254]]) {
    source.set([255, 64, blue], 18);
    const result = simulate(source);
    assert.equal(result.demand, demand);
    assert.equal(result.current, 680);
    assert.equal(result.scale, amount / 255);
  }
});

test('only channels strictly above the hue threshold get the low bit set', () => {
  const source = frame();
  const expected = frame();
  for (let i = 0; i < 630; i += 3) {
    source.set([255, 136, 137], i); // gamma gives [255, 64, 65], threshold 64
    expected.set([25, 6, 7], i);
  }
  assert.deepEqual(simulate(source), {
    rgb: expected, demand: 6127, current: 680, scale: 24 / 255, pwm: 0,
  });
});

test('reject malformed frames and coloured star data', () => {
  assert.throws(() => simulate(new Uint8Array(630)), TypeError);
  assert.throws(() => simulate(new Array(633)), TypeError);
  const source = frame();
  source[632] = 1;
  assert.throws(() => simulate(source), RangeError);
});
