from helpers import wave

NAME = 'Campfire Sparks New'
DESCRIPTION = 'Small orbs of faint, warm light swell and fade here and there in the dark.'
SECONDS = 20
COLORS = ('ff8026', 'ffb868')  # amber edge, warm starlight centre

# Drawn bright so it still shows with the tree turned down to about 10%.
ORBS = 19
SPREAD = ((0, 1, 1), (-1, .55, 0), (1, .55, 0))  # offset, share, colour


def swell(age, length):
    """Ease in over the first 42% and out over the rest. Age in seconds, result 0 to 1."""
    rise = .42 * length
    if age < rise:
        return 1 - wave(.5 * age / rise)
    if age < length:
        return wave(.5 * (age - rise) / (length - rise))
    return 0


def pattern(t, leds, seeds):
    pixels = [(0, 0)] * len(leds)
    for k, (where, when, size) in enumerate(seeds[:ORBS]):
        age = (t - (k + 1.8 * when) / ORBS) % 1 * SECONDS
        # Each light keeps one colour for the whole swell. Dimming alone warms it.
        glow = (142 + 113 * size ** 2) * swell(age, 3.2 + 1.4 * size)
        for offset, share, colour in SPREAD:
            i = int(where * len(leds)) + offset
            peak = glow * (share if offset == 0 else share * (.7 + .3 * size))
            if 0 <= i < len(leds) and peak > pixels[i][1]:
                pixels[i] = (colour, peak)
    return pixels, 105 + 150 * wave(3 * t)
