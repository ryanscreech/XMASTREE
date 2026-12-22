from star_first import COLORS, SECONDS, draw

NAME = 'Star First 1 - Star Alone'
DESCRIPTION = 'Wake-up stage 1 of 5. Only the star, very low, breathing slowly over a dark tree.'
SEQUENCE = 'Star First'
STAGE = 1


def pattern(t, leds, seeds):
    return draw(1, t, leds, seeds)
