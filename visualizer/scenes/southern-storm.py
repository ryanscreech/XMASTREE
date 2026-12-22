"""A bank of rain rolls over the tree from the south."""
from math import sin, tau
from helpers import bell, wave

NAME = 'Southern Storm'
DESCRIPTION = 'Sea-green rain sweeps under indigo clouds. Two forks of lightning leave a violet afterglow.'
SECONDS = 14
COLORS = ('414bff', '09efce', 'b7edff', '9751ff')


def pattern(t, leds, seeds):
    pixels = []
    flash = sum(bell(t - moment, width) for moment, width in
                ((.32, .005), (.343, .009), (.715, .008)))
    for led, (phase, speed, _) in zip(leds, seeds):
        h, a = led['hn'], led['angle'] / 360
        cloud = wave(a - t + .28 * h)
        fog = 22 + 59 * cloud ** 2 * h
        rain = wave(h + (3 + int(speed * 3)) * t + .16 * sin(tau*a) + .04*phase)
        drops = 168 * rain ** 22 * (.23 + .77 * cloud)
        fork = wave(a - .14 * sin(18*h) - (.5 if t > .55 else 0)) ** 9
        bolt = flash * (34 + 154 * fork)
        echo = 115 * wave(2*t - .77) ** 11 * (1 - cloud)
        pixels.append(max(enumerate((fog, drops, bolt, echo)), key=lambda pair: pair[1]))
    return pixels, 58 + 25 * wave(t) + 165 * flash
