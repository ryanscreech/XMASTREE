from helpers import bell, wave

NAME = 'Rising Gold Bright'
DESCRIPTION = 'A brighter amber trail climbs through ivory sparks to light the star.'
SECONDS = 7
COLORS = ('ff660e', 'ffae36', 'ffe7b8')  # orange tail, amber front, ivory sparks


def pattern(t, leds, seeds):
    front = 1.6 * ((t + .43) % 1) - .15
    pixels = []
    for led, (phase, strength, scatter) in zip(leds, seeds):
        behind = front - led['hn']
        plume = bell(behind, .17 if behind > 0 else .03)
        ember = (46 + 84 * wave(phase + t * 2)) if scatter < .23 else 0
        glint = wave(phase + t * 3) ** 17 * (175 + 80 * plume) if strength > .77 else 0
        body = plume * (185 + 70 * strength)
        if glint > max(ember, body * .7):
            pixels.append((2, min(255, glint + .36 * body)))
        else:
            pixels.append((0 if behind > .085 else 1, max(body, ember)))
    return pixels, 104 + 151 * bell(front - 1.10, .115)
