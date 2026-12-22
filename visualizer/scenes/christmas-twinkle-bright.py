from helpers import wave

NAME = 'Christmas Twinkle Bright'
DESCRIPTION = 'Brighter ruby, evergreen and sapphire lights shimmer independently.'
SECONDS = 8
COLORS = ('ff1e33', '18ff77', 'ffb62f', '357aff', 'ff477e')


def pattern(t, leds, seeds):
    pixels = []
    for led, (phase, tone, density) in zip(leds, seeds):
        sparkle = wave(phase + (2 + int(3 * density)) * t)
        peak = 26 + 229 * sparkle ** 6 * (.75 + .25 * wave(t - led['hn']))
        pixels.append((int(tone * 5), peak if density < .58 else 0))
    return pixels, 140 + 100 * wave(2 * t) ** 3
