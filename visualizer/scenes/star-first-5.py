from star_first import COLORS, SECONDS, draw

NAME = 'Star First 5 - Full Glow'
DESCRIPTION = 'Wake-up stage 5 of 5. The whole tree is warm gold, breathing softly under a bright star.'
SEQUENCE = 'Star First'
STAGE = 5


def pattern(t, leds, seeds):
    return draw(5, t, leds, seeds)
