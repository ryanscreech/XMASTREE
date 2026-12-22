from helpers import bell, wave

NAME = 'Falling Snow Bright'
DESCRIPTION = 'Bright ice-white flakes drift down over a wash of midnight blue.'
SECONDS = 8
COLORS = ('254aff', '58afff', 'daf3ff')  # wash, icy tail, flake

FLAKES = 9


def pattern(t, leds, seeds):
    # Each flake follows the helix downwards with a bright core and icy tail.
    pixels = [(0, 18 + 40 * wave(t - led['hn']) + 20 * strength) for led, (_, strength, _) in zip(leds, seeds)]
    for phase, speed, mass in seeds[:FLAKES]:
        position = 1.12 - 1.26 * ((t * (1 + int(2 * speed)) + phase) % 1)
        for i, led in enumerate(leds):
            offset = led['hn'] - position
            if -.02 < offset < .14:
                glow = (175 + 80 * mass) * bell(offset, .015 if offset > 0 else .006)
                if glow > pixels[i][1]:
                    pixels[i] = (2 if abs(offset) < .006 else 1, glow)
    return pixels, 140 + 90 * wave(3 * t) ** 4
