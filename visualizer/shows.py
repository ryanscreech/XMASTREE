"""Generate offline WLED Image candidates. Index 210 carries the monochrome star."""

from base64 import b64encode
from io import BytesIO
from math import cos, exp, sin, tau
from pathlib import Path
from random import Random

from PIL import GifImagePlugin, Image, ImageSequence

from layout import layout

EXPORTS = Path(__file__).resolve().parent / 'exports'
FPS = 42  # Nominal WLED scheduler rate, unverified on the physical controller
DELAY_MS = 20  # A GIF delay below the expected scheduler interval
WIDTH = 211
STAR_STEPS = 64


def wave(turns):
    return .5 + .5 * cos(tau * turns)


def bell(distance, width):
    return exp(-.5 * (distance / width) ** 2)


def stagger(seed):
    rng = Random(seed)
    return [(rng.random(), rng.random(), rng.random()) for _ in range(WIDTH - 1)]


# Each pattern returns [(hue index, channel peak), ...] in wire order plus a
# separate star level. Use periodic phases so scrubbing needs no previous state.
def rising_gold(t, leds, seeds):
    front = 1.6 * ((t + .43) % 1) - .15
    pixels = []
    for led, (phase, strength, scatter) in zip(leds, seeds):
        behind = front - led['hn']
        plume = bell(behind, .115 if behind > 0 else .025)
        ember = (29 + 54 * wave(phase + t * 2)) if scatter < .23 else 0
        glint = wave(phase + t * 3) ** 17 * (106 + 110 * plume) if strength > .77 else 0
        body = plume * (80 + 76 * strength)
        if glint > max(ember, body * .7):
            pixels.append((2, min(243, glint + .36 * body)))
        else:
            pixels.append((0 if behind > .085 else 1, max(body, ember)))
    return pixels, 104 + 126 * bell(front - 1.10, .115)


def christmas_twinkle(t, leds, seeds):
    pixels = []
    for led, (phase, tone, density) in zip(leds, seeds):
        sparkle = wave(phase + (2 + int(3 * density)) * t)
        peak = 24 + 174 * sparkle ** 6 * (.6 + .4 * wave(t - led['hn']))
        pixels.append((int(tone * 5), peak if density < .58 else 0))
    return pixels, 118 + 75 * wave(2 * t) ** 3


def falling_snow(t, leds, seeds):
    # Each flake follows the helix downwards with a bright core and icy tail.
    pixels = [(0, 23 * wave(t - led['hn']) + 12 * strength) for led, (_, strength, _) in zip(leds, seeds)]
    for phase, speed, mass in seeds[:9]:
        position = 1.12 - 1.26 * ((t * (1 + int(2 * speed)) + phase) % 1)
        for i, led in enumerate(leds):
            offset = led['hn'] - position
            if -.02 < offset < .14:
                glow = (84 + 55 * mass) * bell(offset, .013 if offset > 0 else .005)
                if glow > pixels[i][1]:
                    pixels[i] = (2 if abs(offset) < .005 else 1, glow)
    return pixels, 115 + 72 * wave(3 * t) ** 4


def aurora(t, leds, seeds):
    pixels = []
    for led in leds:
        h, turns = led['hn'], led['angle'] / 360
        fold = .08 * sin(tau * (turns + t * 2))
        ribbon = wave(1.45 * h + fold - t)
        tone = wave(.89 * h + .10 * sin(tau * (h - t)) + t)
        pixels.append((round(5 * tone), 15 + 69 * ribbon ** 2))
    return pixels, 126 + 60 * wave(t)


def candy_cane(t, leds, seeds):
    pixels = []
    for led in leds:
        h, turns = led['hn'], led['angle'] / 360
        stripe = (3.35 * h - t * 2 + .095 * sin(tau * (turns - t))) % 1
        red = bell(min(stripe, 1 - stripe), .089)
        white = bell(stripe - .32, .046)
        pixels.append((0, 108 * red) if red > white else (1, 87 * white))
    return pixels, 110 + 88 * wave(2 * t) ** 2


def calibration(t, leds, seeds):
    """One second of endpoint markers, a five-second scan and an isolated star."""
    tick = round(t * 8 * FPS)
    pixels = [(0, 0)] * len(leds)
    star = 0
    if tick < FPS:
        pixels[0], pixels[-1] = (0, 108), (1, 108)
    elif tick < 6 * FPS:
        pixels[tick - FPS] = (2, 115)
    elif tick < 7 * FPS:
        star = 136
    return pixels, star


SHOWS = [
    ('rising-gold', 'Rising Gold', 'An amber trail climbs through ivory sparks to light the star.',
     7, rising_gold, ('ff660e', 'ffae36', 'ffe7b8')),
    ('christmas-twinkle', 'Christmas Twinkle', 'Ruby, evergreen and sapphire lights shimmer independently.',
     8, christmas_twinkle, ('ff1e33', '18ff77', 'ffb62f', '357aff', 'ff477e')),
    ('falling-snow', 'Falling Snow', 'Ice-white flakes drift down over a wash of midnight blue.',
     8, falling_snow, ('254aff', '58afff', 'daf3ff')),
    ('aurora', 'Aurora', 'Ribbons of mint and violet fold around the tree.',
     10, aurora, ('33ff99', '22ffd6', '15caff', '5182ff', '8543ff', 'd13bff')),
    ('candy-cane', 'Candy Cane', 'Peppermint red and cream bands spiral past the branches.',
     6, candy_cane, ('ff1224', 'fff2db')),
    ('calibration', 'Calibration', 'Red base, blue tip, one white LED per tick, star only, then dark.',
     8, calibration, ('ff0000', '0000ff', 'ffffff')),
]


def indexed_frames(pattern, seconds, colors, leds):
    # A fixed palette leaves room for 64 star levels and multiple colour ramps.
    steps = (256 - STAR_STEPS) // len(colors)
    palette = bytearray()
    for hue in colors:
        for level in range(steps):
            palette.extend(round(channel * level / (steps - 1)) for channel in bytes.fromhex(hue))
    palette.extend(bytes(3 * (256 - STAR_STEPS) - len(palette)))
    for level in range(STAR_STEPS):
        palette.extend([round(level * 255 / (STAR_STEPS - 1))] * 3)

    seeds = stagger(211)
    frames = []
    count = seconds * FPS
    for tick in range(count):
        pixels, star = pattern(tick / count, leds, seeds)
        row = bytearray()
        for hue, peak in pixels:
            level = round(peak * (steps - 1) / 255)
            row.append(hue * steps + level if level else 0)
        row.append(256 - STAR_STEPS + round(star * (STAR_STEPS - 1) / 255))
        frames.append(bytes(row))
    return bytes(palette), frames


def export_gif(palette, rows):
    # Write full frames explicitly. Pillow's save_all can merge identical holds
    # or emit local palettes on every frame. Either changes the target profile.
    data = BytesIO()
    for tick, row in enumerate(rows):
        image = Image.frombytes('P', (WIDTH, 1), row)
        image.putpalette(palette)
        if tick == 0:
            header, _ = GifImagePlugin.getheader(image.copy(), info={'loop': 0, 'duration': DELAY_MS})
            data.writelines(header)
        data.writelines(GifImagePlugin.getdata(image, duration=DELAY_MS))
    data.write(b';')
    data.seek(0)
    with Image.open(data) as stream:
        rgb = b''.join(frame.convert('RGB').tobytes() for frame in ImageSequence.Iterator(stream))
    if len(rgb) != len(rows) * WIDTH * 3:
        raise ValueError('Encoded show lost frames')
    return data.getvalue(), rgb


def encode(raw):
    return b64encode(raw).decode('ascii')


def generate():
    leds = layout()
    if len(leds) != WIDTH - 1:
        raise ValueError('Expected 210 tree LEDs')
    EXPORTS.mkdir(exist_ok=True)
    shows = []
    for slug, name, description, seconds, pattern, colors in SHOWS:
        gif, frames = export_gif(*indexed_frames(pattern, seconds, colors, leds))
        (EXPORTS / (slug + '.gif')).write_bytes(gif)
        shows.append(dict(id=slug, name=name, description=description,
                          fps=FPS, frames=encode(frames), gif=encode(gif)))
    return shows


if __name__ == '__main__':
    generate()
