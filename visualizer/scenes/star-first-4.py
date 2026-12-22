from star_first import COLORS, SECONDS, draw

NAME = 'Star First 4 - Filling Up'
DESCRIPTION = 'Wake-up stage 4 of 5. The drops reach the bottom as the glow works its way down.'
SEQUENCE = 'Star First'
STAGE = 4


def pattern(t, leds, seeds):
    return draw(4, t, leds, seeds)
