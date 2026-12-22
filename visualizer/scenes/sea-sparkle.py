from helpers import stagger, wave

NAME = 'Sea Sparkle'
DESCRIPTION = 'Unseen swimmers stir patches of Christmas colour that glow and fade in dark water.'
SECONDS = 20
COLORS = ('ff1e2c', 'ff8c1a', '1eff5a', '14dcc0', '2f5cff', 'ff3f8a')
RED, GOLD, GREEN, TEAL, BLUE, ROSE = range(6)

# One wake per line. Each has its own colour pair, path, pace and texture.
# start s, from height, to height, swim s, afterglow s, facing turn, main, tint, tint share, peak, grain
WAKES = (
    (0.0, .03, .30, 4.2, 4.6, .80, RED, GOLD, .22, 205, .55),
    (3.1, .97, .71, 4.8, 4.0, .20, BLUE, TEAL, .30, 225, .70),
    (6.9, .37, .60, 3.4, 5.2, .84, GOLD, RED, .18, 185, .40),
    (10.2, .27, .02, 5.0, 4.2, .17, GREEN, TEAL, .28, 190, .65),
    (13.0, .70, .98, 3.8, 4.8, .82, ROSE, RED, .25, 200, .50),
    (16.6, .63, .39, 4.6, 4.4, .22, TEAL, BLUE, .35, 190, .75),
)
MOTES = [stagger(500 + k) for k in range(len(WAKES))]


def ease(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


def glow(age, life):
    """Bloom over the first quarter as the water is stirred, then a long fade."""
    rise = .26 * life
    if age < rise:
        return ease(age / rise)
    return ease(1 - (age - rise) / (life - rise)) ** 1.15 if age < life else 0


def pattern(t, leds, seeds):
    pixels = [(0, 0)] * len(leds)
    for wake, motes in zip(WAKES, MOTES):
        start, a, b, swim, life, facing, main, tint, share, peak, grain = wake
        for i, (led, (when, tone, size)) in enumerate(zip(leds, motes)):
            along = (led['hn'] - a) / (b - a)
            reach = ease((along + .22) / .4) * ease((1.22 - along) / .4)
            if not reach:
                continue
            side = wave(led['angle'] / 360 - facing)
            # The near side is stirred first. Scatter stops it reading as strip wraps.
            stirred = start + swim * along + .9 * (1 - side) + 1.3 * (when - .5)
            age = (t * SECONDS - stirred) % SECONDS
            own = life * (.75 + .5 * tone)
            shimmer = 1 - .14 * wave(when + age / 1.7) * ease(age / 2)
            level = peak * reach * (.08 + .92 * side ** 1.3) * (1 - grain * size ** 1.5) * glow(age, own) * shimmer
            if level > pixels[i][1]:
                pixels[i] = (tint if tone < share else main, level)
    return pixels, 48 + 44 * wave(2 * t - .1)
