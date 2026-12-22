from math import sin, tau

from helpers import bell, wave

NAME = 'Candy Cane Bright'
DESCRIPTION = 'Brighter peppermint red and cream bands spiral past the branches.'
SECONDS = 6
COLORS = ('ff1224', 'fff2db')


def pattern(t, leds, seeds):
    pixels = []
    for led in leds:
        h, turns = led['hn'], led['angle'] / 360
        stripe = (3.35 * h - t * 2 + .095 * sin(tau * (turns - t))) % 1
        red = bell(min(stripe, 1 - stripe), .089)
        white = bell(stripe - .32, .046)
        pixels.append((0, 245 * red) if red > white else (1, 150 * white))
    return pixels, 130 + 110 * wave(2 * t) ** 2
