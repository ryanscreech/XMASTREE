from star_first import COLORS, SECONDS, draw

NAME = 'Star First 2 - First Drops'
DESCRIPTION = 'Wake-up stage 2 of 5. A few warm drops slip from the star and fade near the top.'
SEQUENCE = 'Star First'
STAGE = 2


def pattern(t, leds, seeds):
    return draw(2, t, leds, seeds)
