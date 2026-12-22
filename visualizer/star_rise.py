"""Shared drawing for the Star Rise wake-up. Each stage is its own scene file.

A warm glow climbs from the base towards a low star, with tiny Christmas-coloured
flashes. The gold keeps backing off to near dark in patches, then eases back. Every stage uses the same lights and colours, so the changes stay gentle.
"""
from collections import namedtuple
from math import sin, tau

from helpers import bell, stagger, wave

SECONDS = 20
COLORS = ('ff6410', 'ff942a', 'ff1424', '14ff46', '2a5cff')  # amber, gold, red, green, blue
FLASH_COLORS = (2, 3, 2, 3, 4, 1)  # mostly red and green, some blue and gold

# front: height the glow has reached. rate: share of the 1050 possible flashes that fire.
# surge: height of a rushing crest. lift: 0 to 1, everything swelling together.
# hold: 0 lets the gold back right off between swells, 1 keeps it steady.
# rest: higher means longer dips and shorter swells. spark: flash strength. linger: flash length.
State = namedtuple('State', 'low high front level rate hold rest spark linger surge lift', defaults=(-9, 0))
STAGES = (
    State(30, 66, -.40, 36, 0, 0, 3.5, 44, 1),
    State(38, 78, .12, 44, .016, 0, 3.5, 56, 1),
    State(52, 98, .42, 54, .028, 0, 3.5, 56, 1.8),
    State(70, 122, .76, 64, .055, 0, 3.5, 61, 1.8),
    State(140, 205, 1.50, 104, .05, .35, 1.3, 104, 1),
)


def ease(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


def between(stage):
    """State at any point from 0 (star alone) to 4 (full morning glow)."""
    low = min(len(STAGES) - 2, max(0, int(stage)))
    part = stage - low
    return State(*(a + (b - a) * part for a, b in zip(STAGES[low], STAGES[low + 1])))


def flashes(state, leds):
    """Pick this scene's flashes once: (light, colour, start s, length s, peak)."""
    found = []
    for a, b in ((811 + 2 * n, 812 + 2 * n) for n in range(5)):
        for (when, where, keep), (tone, dash, pace) in zip(stagger(a), stagger(b)):
            now = state(when)
            if keep >= now.rate:
                continue
            top = min(1, max(now.front, now.surge) + .08)  # a few run just ahead of the glow
            height = top * where ** .8
            first = min(range(len(leds)), key=lambda i: abs(leds[i]['hn'] - height))
            colour = FLASH_COLORS[int(tone * len(FLASH_COLORS))]
            # Faint at first, stronger as the tree fills. Green looks brightest, so it gets less.
            peak = now.spark * (1.7 + .4 * pace) + (45 if now.surge > -1 else 0)
            peak = min(255, peak * (.8 if colour == 3 else 1))
            for step in range(1 if dash < .6 else 2 if dash < .82 else 3):
                light = first + step
                start = when * SECONDS + .09 * now.linger * step
                length = (.55 + .5 * pace) * now.linger
                # In the soft stages a light finishes one flash before it starts another.
                busy = now.linger > 1.5 and any(
                    light == other and ((start - begun) % SECONDS < lasts or (begun - start) % SECONDS < length)
                    for other, _, begun, lasts, _ in found)
                if light < len(leds) and not busy:
                    found.append((light, colour, start, length, peak))
    return found


def lag(led, scatter):
    """How far a light runs ahead of or behind the main swell, in patches around the tree."""
    height, turn = led['hn'], led['angle'] / 360
    return .15 * sin(tau * (1.3 * height + .1)) + .12 * sin(tau * (turn + .8 * height)) + .10 * (scatter - .5)


def scene(state, swells=1):
    """Turn state(t) into a pattern function. The gold swells and backs off `swells` times a loop."""
    chosen = []

    def pattern(t, leds, seeds):
        if not chosen:
            chosen.append(flashes(state, leds))
        now = state(t)
        pixels = []
        for led, (phase, tone, size) in zip(leds, seeds):
            # A ragged edge hides the strip's wraps as the glow climbs.
            filled = ease((now.front - led['hn'] + .34 * (size - .5)) / .22 + .5)
            breath = .80 + .20 * wave(phase + (1 + int(2 * size)) * t)
            ebb = wave(swells * t + .5 + lag(led, tone)) ** now.rest  # quietest where the loop joins
            keep = now.hold + (1 - now.hold) * ebb
            behind = now.surge - led['hn']
            crest = 78 * bell(behind, .22 if behind > 0 else .05)
            glow = now.level * filled * breath * keep + crest + 26 * now.lift
            pixels.append((0 if size < .45 else 1, min(255, glow * (.62 + .38 * tone))))
        for i, colour, start, length, peak in chosen[0]:
            age = (t * SECONDS - start) % SECONDS
            if age < length:
                level = peak * ease(age / (.3 * length)) * ease((length - age) / (.7 * length))
                if level > pixels[i][1]:
                    pixels[i] = (colour, level)
        star = now.low + (now.high - now.low) * (1 - wave(2 * t))
        return pixels, star + (255 - star) * now.lift

    return pattern


def steady(stage):
    return scene(lambda t: STAGES[stage])


def rush(u, start):
    """The crescendo, u from 0 to 1: a crest speeds up the tree, meets the star, and settles."""
    climb = min(1, max(0, u / .66))
    lift = ease((u - .56) / .12) * ease((1 - u) / .30)
    end = STAGES[4]
    grown = ease((u - .35) / .33)
    values = [a + (b - a) * grown for a, b in zip(start[:4], end[:4])]
    if u < .70:
        rate = start.rate + (1 - start.rate) * climb ** 2.2
    else:
        rate = end.rate + (1 - end.rate) * ease((.88 - u) / .18)
    surge = -.35 + 1.75 * climb ** 1.7 if 0 < u < .66 else -9
    hold = max(start.hold + (end.hold - start.hold) * grown, .9 * lift)
    rest, spark, linger = (a + (b - a) * grown for a, b in zip(start[6:9], end[6:9]))
    return State(*values, rate, hold, rest, spark, linger, surge, lift)
