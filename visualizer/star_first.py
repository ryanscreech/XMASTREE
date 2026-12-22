"""Shared drawing for the Star First wake-up. Each stage is its own scene file.

A stage is a point on one scale from 1 to 5, so every stage shares the same drops, the
same lights and the same colours. That keeps the change from one to the next gentle.
"""
from functools import lru_cache

from helpers import bell, stagger, wave

SECONDS = 20
COLORS = ('ff6a10', 'ff9226', 'ffbe6a')  # deep amber, gold, candle

# star low, star high, drops, drop reach, drop peak, glow depth, glow level
STAGES = (
    (30, 66, 0, .30, 90, -.40, 40),
    (44, 88, 4, .42, 128, .02, 58),
    (66, 114, 7, .72, 155, .32, 72),
    (94, 154, 9, 1.05, 178, .72, 92),
    (140, 210, 8, 1.15, 205, 1.50, 126),
)
DROPS = 12
RISE, FADE = 1.3, 4.2  # seconds for one light to warm up and let go as a drop passes


def ease(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


def settings(stage):
    low = min(len(STAGES) - 2, max(0, int(stage) - 1))
    part = stage - 1 - low
    return [a + (b - a) * part for a, b in zip(STAGES[low], STAGES[low + 1])]


@lru_cache(maxsize=1)
def paths():
    """Which lights each drop runs past: (light, share), plus its start time and rank."""
    from layout import layout
    leds, seeds = layout(), stagger(724)
    found = []
    for k in range(DROPS):
        turn, drift, late = seeds[k]
        facing = k * .382 + .12 * turn
        lights = []
        for i, led in enumerate(leds):
            apart = (led['angle'] / 360 - facing - (.5 * drift - .25) * (1 - led['hn'])) % 1
            share = bell(min(apart, 1 - apart), .105)
            if share > .06:
                lights.append((i, 1 - led['hn'], share))
        found.append((lights, SECONDS * (k + .5 * late) / DROPS, k * 5 % DROPS))
    return found


def draw(stage, t, leds, seeds):
    star_low, star_high, drops, reach, peak, depth, level = settings(stage)
    now = t * SECONDS
    glow = []
    for led, (phase, tone, size) in zip(leds, seeds):
        # A ragged edge hides the strip's wraps as the glow works its way down.
        filled = ease((depth - (1 - led['hn']) + .34 * (size - .5)) / .22 + .5)
        breath = .80 + .20 * wave(phase + (1 + int(2 * size)) * t)
        glow.append(level * filled * (.62 + .38 * tone) * breath)
    trail = [0] * len(leds)
    for lights, start, rank in paths():
        strength = peak * min(1, max(0, drops - rank))
        if not strength:
            continue
        age = (now - start) % SECONDS
        fall = 3.5 + 7 * reach
        for i, down, share in lights:
            if down >= reach:
                continue
            since = age - fall * (down / reach) ** .8
            if not 0 < since < RISE + FADE:
                continue
            warm = ease(since / RISE) if since < RISE else ease(1 - (since - RISE) / FADE)
            trail[i] = max(trail[i], strength * share * warm * ease((reach - down) / .3))
    pixels = []
    for g, d, (_, _, size) in zip(glow, trail, seeds):
        colour = 0 if size < .34 else 1 if size < .84 else 2
        pixels.append((colour, min(255, (g * g + d * d) ** .5)))
    return pixels, star_low + (star_high - star_low) * (1 - wave(2 * t))
