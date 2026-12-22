// XMASTREE's offline WLED 16.0.1 Image profile (docs/visualizer-plan.md).
// One opaque 211 × 1 frame, normal blend, no blur, segment and master at 255.
(() => {
  'use strict';

  const LEDS = 210;
  const STAR = LEDS * 3;
  const CONTROLLER_MA = 120;
  const STRIP_BUDGET_MA = 1500 - CONTROLLER_MA;
  const LED_MA = 55;
  const PWM_PERIOD = 4096; // ESP32 at 80 MHz, 19,531 Hz, 12-bit LEDC

  // FX_fcn.cpp WS2812FX::show and colors.cpp calcGammaTable. Full opacity
  // over black leaves decoded RGB unchanged before this single lookup.
  const gamma = Uint8Array.from({ length: 256 }, (_, i) =>
    Math.round(255 * (i / 255) ** 2.2));

  // colors.cpp color_fade(..., true). WLED sets the low bit for channels
  // above a per-pixel threshold, even if the rounded value is already nonzero.
  function fade(rgb, amount) {
    for (let i = 0; i < STAR; i += 3) {
      const threshold = (Math.max(rgb[i], rgb[i + 1], rgb[i + 2]) >> 2) + 1;
      for (let j = i; j < i + 3; j++) {
        const value = rgb[j];
        rgb[j] = ((value * amount + 127) >> 8) | (value > threshold ? 1 : 0);
      }
    }
  }

  // Input is a single decoded GIF frame in logical RGB order. The output is
  // owned by the caller so repeated seeks never mutate the source or a cache.
  globalThis.simulate = function simulate(frame) {
    if (!(frame instanceof Uint8Array) || frame.length !== STAR + 3) {
      throw new TypeError('Expected one 211 × 1 RGB frame (633 bytes)');
    }
    if (frame[STAR] !== frame[STAR + 1] || frame[STAR] !== frame[STAR + 2]) {
      throw new RangeError('The star must be encoded as equal RGB channels');
    }

    const rgb = new Uint8Array(frame.length);
    let sum = 0;
    for (let i = 0; i < STAR; i++) {
      rgb[i] = gamma[frame[i]];
      sum += rgb[i];
    }

    // bus_manager.cpp BusDigital::estimateCurrent and BusManager::applyABL.
    // Include 1 mA standby per LED in the divisor. WLED reports the capped
    // estimate without a second pass over the integer-rounded output.
    const strip = LEDS + Math.floor(sum * LED_MA / (3 * 255));
    const amount = strip > STRIP_BUDGET_MA
      ? Math.floor(STRIP_BUDGET_MA * 255 / strip) + 1
      : 255;
    if (amount < 255) fade(rgb, amount);

    // BusPwm::show runs separately from digital ABL. Max auto-white on a
    // gray pixel takes any channel. Master 255 maps to the full CIE period.
    const white = gamma[frame[STAR]];
    rgb.fill(white, STAR);
    return {
      rgb,
      demand: CONTROLLER_MA + strip,
      current: CONTROLLER_MA + Math.min(strip, STRIP_BUDGET_MA),
      scale: amount / 255,
      pwm: Math.floor(white * PWM_PERIOD / 255) / PWM_PERIOD,
    };
  };
})();
