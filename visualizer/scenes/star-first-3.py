from star_first import COLORS, SECONDS, draw

NAME = 'Star First 3 - Trickle'
DESCRIPTION = 'Wake-up stage 3 of 5. Gold trickles further down and the top starts to hold its glow.'
SEQUENCE = 'Star First'
STAGE = 3


def pattern(t, leds, seeds):
    return draw(3, t, leds, seeds)
