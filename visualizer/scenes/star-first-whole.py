from star_first import COLORS, SECONDS, draw, ease

NAME = 'Star First - Whole Wake-Up'
DESCRIPTION = 'All five stages squeezed into 20 seconds, to preview the order. Not for the tree.'
SEQUENCE = 'Star First'
PREVIEW_ONLY = True


def pattern(t, leds, seeds):
    stage = 1 + 4 * min(1, max(0, (t - .08) / .72))
    pixels, star = draw(stage, t, leds, seeds)
    out = ease((1 - t) / .1)  # settle back to dark so the loop joins
    return [(colour, level * out) for colour, level in pixels], 30 + (star - 30) * out
