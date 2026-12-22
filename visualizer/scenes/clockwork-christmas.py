"""Counter-rotating brass wheels with a ruby escapement."""
from helpers import bell, wave

NAME = 'Clockwork Christmas'
DESCRIPTION = 'Brass gears turn in opposite directions. A ruby pendulum swings below and the star chimes on twelve.'
SECONDS = 12
COLORS = ('ff9b25', 'ffe8ae', 'ff1435', '16cf86')


def pattern(t, leds, seeds):
    beat = 12 * t
    # Ease into each detent, then hold until the next second.
    part = min(1, (beat % 1) * 2.8)
    step = (int(beat) + part * part * (3 - 2 * part)) / 12
    pixels = []
    for led in leds:
        h, angle = led['hn'], led['angle'] / 360
        wheel = int(h * 3)
        direction = 1 if wheel % 2 else -1
        rim = wave(3 * h - .5) ** 2
        teeth = wave(4 * (angle + direction * step)) ** 4
        brass = (38 + 153 * teeth) * rim
        hand = wave(angle - step) ** 36 * (70 + 135 * rim)
        swing = bell(h - .13, .065) * wave(angle - .42 * (wave(6*t) - .5)) ** 16
        pixels.append(max(((0, brass), (1, hand), (2, 215 * swing),
                           (3, 47 * (1 - rim))), key=lambda pair: pair[1]))
    return pixels, 100 + 45 * wave(beat) ** 6 + 100 * wave(t) ** 50
