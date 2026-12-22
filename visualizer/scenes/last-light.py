from math import sin, tau

from helpers import bell, stagger, wave

NAME = 'Last Light'
DESCRIPTION = 'Comets spiral up and pull a sunset into the star. Embers fall, three last chases, then gold and dark. Plays once.'
ONE_SHOT = True
SECONDS = 27
COLORS = ('ff9a30', 'ff6410', 'ff2a0c', 'ff2470', '8636ff', '2a48ff', 'ffcb80', '14ff46')
CANDLE, AMBER, EMBER, ROSE, VIOLET, NIGHT, GLOW, GREEN = range(8)

# Seconds: gold wakes 0-1.6, comets spin up from 3.2 to 12.5 as the sunset climbs and the
# dark follows it, embers fall 12.6-17.9. On the empty tree a blue, a red and a
# green chase run out of the star and back, then the star alone glows full and fades by 26.3.
# Chases: start s, length s, lights travelled, colour.
CHASES = ((18, 1.15, 26, NIGHT), (19.4, 1.6, 40, EMBER), (21.25, .8, 16, GREEN))
FALLS = 8
TAIL = 8  # lights, a little over one turn of the trunk
SPARKS = stagger(1224)
GRAIN = stagger(2512)


def ease(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


def ramp(x, points):
    """Smooth path through (x, value) points."""
    for (a, low), (b, high) in zip(points, points[1:]):
        if x < b:
            return low + (high - low) * ease((x - a) / (b - a))
    return points[-1][1]


STAR = ((0, 0), (1.6, 66), (3.6, 80), (8, 130), (12.2, 255), (12.6, 255), (15.6, 58), (17.6, 58),
        (18, 150), (18.55, 75), (19.15, 175), (19.4, 150), (20.2, 75), (21, 195),  # a pulse out and back per chase
        (21.25, 165), (21.65, 90), (22.15, 255), (23.1, 255), (26.3, 0))
DUSK = ((-1.1, 0), (0, 118), (.7, 116), (1.4, 108), (2.4, 96), (4.5, 70))


def emptied(height):
    """When the dark, rising from the floor, reaches this height."""
    return 7.4 + 4.5 * height ** .8


def plan():
    """Bursts as (start s, first light, lights per second, warmth). They crowd together and speed up."""
    found, start, k = [], 3.2, 0
    while start < 11.1:
        part = (start - 3.2) / 8.5
        floor = max(0, (start - 7.4) / 4.5) ** 1.25
        first = 209 * min(.6, floor + (0, .3)[k % 2] * (1 - floor))
        # A turn of the trunk is about 6.4 lights. Much faster, or with a much longer tail, the spin blurs.
        # Warmth is how many sunset colours a comet's tail runs ahead of the light it crosses.
        found.append((start, first, 32 + 23 * part, 1 if part < .3 else 2 if part < .72 else 3))
        start += .66 - .28 * part ** .8
        k += 1
    return found


BURSTS = plan()


def spin(now, count):
    """Per light: burst brightness, how much warmer it is, and how much light is left around it."""
    streak, warmer, left = [0] * count, [(0, False)] * count, [1] * count
    for start, first, speed, warmth in BURSTS:
        head = first + speed * (now - start)
        if now < start or head - speed * 1.2 > count:
            continue
        for i in range(max(int(first), int(head - speed * 1.2)), min(count, int(head) + 9)):
            behind = head - i
            grown = ease((i - first + 2) / 12)
            glow = ease(behind + 1) if behind < 0 else ease(1 - behind / TAIL) ** 1.7
            if glow * grown > streak[i]:
                streak[i] = glow * grown
                warmer[i] = warmth + (behind < 2.6), behind < 1.6
            if behind < 0:  # the light gives way just before a comet arrives
                left[i] = min(left[i], 1 - .88 * grown * ease(1 + behind / 9))
            else:
                left[i] = min(left[i], 1 - .88 * grown * ease((1.2 - behind / speed) / 1.0))
    return streak, warmer, left


def arrivals(now):
    """The star jumps a little as each burst reaches it."""
    ages = (now - start - (210 - first) / speed for start, first, speed, _ in BURSTS)
    return max((ease(age / .08) * ease(1 - age / .5) for age in ages if 0 < age < .5), default=0)


def sunset(now, led, scatter, tone):
    """Gold ribbons until the sunset passes this light, then its colours cool until the dark arrives."""
    height, turn = led['hn'], led['angle'] / 360
    passed = 3.7 + 5 * height ** .9 + .3 * sin(tau * (turn + height)) + .6 * (scatter - .5)
    age = now - passed
    ribbon = wave(turn + 1.3 * height - .20 * now - .030 * now * now)
    day = (26 + 120 * ribbon ** 2.6) * (.72 + .28 * tone) * ease((now - .9 * scatter) / 1.2)
    day *= 1 - .35 * ease((now - 2.8) / 1.6)  # settle, so the comets stand out
    gone = ease((emptied(height) + .5 * (scatter - .5) - now) / .9 + .5)
    if age < 0:
        crest = ramp(age, DUSK)
        return (CANDLE if ribbon > .45 + .4 * tone or crest > 85 else AMBER), max(day, crest) * gone
    shade = age + .6 * (tone - .5)
    colour = AMBER if shade < .4 else EMBER if shade < 1 else ROSE if shade < 1.8 else VIOLET if shade < 2.7 else NIGHT
    return colour, ramp(age, DUSK) * (.62 + .38 * tone) * gone


def embers(now, i, led):
    """Light the star lets go of: streams that fall, cool and flicker out softly."""
    best, colour = 0, CANDLE
    down, turn = 1 - led['hn'], led['angle'] / 360
    grain, late, tone = GRAIN[i]
    for k in range(FALLS):
        lean, start, reach = SPARKS[k]
        apart = (turn - k * .382 - .25 * (lean - .5) * down) % 1
        near = bell(min(apart, 1 - apart), .075)
        far = .55 + .5 * reach
        if near < .08 or down > far or tone < .22:
            continue
        since = now - (12.35 + 1.8 * (k * 5 % FALLS + start) / FALLS + 2.2 * (down / far) ** .75 + .25 * (late - .5))
        life = .9 + 1.5 * grain ** 1.5
        if 0 < since < life:
            level = 215 * near * ease(since / .35) * ease((life - since) / (life - .35)) * ease((far - down) / .25 + .25)
            level *= .35 + .65 * tone
            if level > best:
                best = level
                colour = CANDLE if since < .30 * life else AMBER if since < .62 * life else EMBER
    return colour, best


def chase(now, i, count):
    """Four lights run down the wire from the star, slow, turn and run back in."""
    for start, length, reach, hue in CHASES:
        u = (now - start) / length
        if 0 < u < 1:
            near = count - 1 + 4 - (reach + 4) * sin(tau * u / 2)  # the end of the four nearest the star
            return hue, 235 * ease(near - i + 1) * ease(i - near + 4)
    return EMBER, 0


def pattern(t, leds, seeds):
    now = t * SECONDS
    pixels = []
    streak, warmer, left = spin(now, len(leds))
    for i, (led, (scatter, tone, _)) in enumerate(zip(leds, seeds)):
        pixel = sunset(now, led, scatter, tone)
        pixel = pixel[0], pixel[1] * left[i]
        if streak[i] and 250 * streak[i] > pixel[1]:
            # Gold has nothing warmer, so there the head is a pale gold tip.
            steps, tip = warmer[i]
            hue = pixel[0] - steps
            pixel = hue if hue >= 0 else GLOW if tip else CANDLE, 250 * streak[i]
        if now > 12.5:
            fall = embers(now, i, led)
            pixel = fall if fall[1] > pixel[1] else pixel
        if now > 18:
            pixel = max(pixel, chase(now, i, len(leds)), key=lambda p: p[1])
        pixels.append((pixel[0], min(255, pixel[1])))
    level = ramp(now, STAR)
    return pixels, level + min(45, 255 - level) * arrivals(now)
