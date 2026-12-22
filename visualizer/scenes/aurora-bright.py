from math import sin, tau

from helpers import wave

NAME = 'Aurora Bright'
DESCRIPTION = 'Brighter ribbons of mint and violet fold around the tree.'
SECONDS = 10
COLORS = ('33ff99', '22ffd6', '15caff', '5182ff', '8543ff', 'd13bff')

GAMMA = 2.2
FOCUS = 2       # higher gives narrower, brighter ribbons
LIGHT = 15000   # RGB total per frame after gamma, about 1410 mA; 1500 mA allows 16273
COST = [sum((int(c[i:i + 2], 16) / 255) ** GAMMA for i in (0, 2, 4)) * 255 for c in COLORS]


def pattern(t, leds, seeds):
    shape = []
    for led in leds:
        h, turns = led['hn'], led['angle'] / 360
        fold = .08 * sin(tau * (turns + t * 2))
        ribbon = wave(1.45 * h + fold - t)
        tone = wave(.89 * h + .10 * sin(tau * (h - t)) + t)
        shape.append((round(5 * tone), .10 + .90 * ribbon ** FOCUS))
    # Share the same total light across every frame, so the ribbons stay as bright
    # as the power limit allows without WLED having to dim them.
    total = sum(COST[hue] * level ** GAMMA for hue, level in shape)
    peak = min(255, 255 * (LIGHT / total) ** (1 / GAMMA))
    return [(hue, peak * level) for hue, level in shape], 150 + 70 * wave(t)
