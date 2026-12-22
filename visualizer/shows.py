"""Generate offline WLED Image candidates. Index 210 carries the monochrome star."""

from base64 import b64encode
from io import BytesIO
from functools import partial
from math import sin, tau, isfinite
from pathlib import Path
import importlib.util
import re

from PIL import GifImagePlugin, Image, ImageSequence

from helpers import WIDTH, bell, stagger, wave
from layout import layout

HERE = Path(__file__).resolve().parent
EXPORTS = HERE / 'exports'
SCENES = HERE / 'scenes'
FPS = 42  # Nominal WLED scheduler rate, unverified on the physical controller
DELAY_MS = 40  # 25 fps GIF delay; 20 ms was expected to leave the WLED speed slider nothing to slow (unverified on the controller)
STAR_STEPS = 64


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


def validate_level(value, where):
    if type(value) not in (int, float) or (type(value) is float and not isfinite(value)):
        raise ValueError(f'{where} must be finite, got {value!r}')
    if not 0 <= value <= 255:
        raise ValueError(f'{where} outside 0-255: {value!r}')


def indexed_frames(pattern, seconds, colors, leds):
    # A fixed palette leaves room for 64 star levels and multiple colour ramps.
    if not 1 <= len(colors) <= (256 - STAR_STEPS) // 2:
        raise ValueError("COLORS needs 1 to 96 colours for usable ramps")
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
        try:
            pixels, star = pattern(tick / count, leds, seeds)
            if len(pixels) != WIDTH - 1:
                raise ValueError(f'expected {WIDTH - 1} LED values, got {len(pixels)}')
        except Exception as error:
            raise ValueError(f'pattern at frame {tick}: {error}') from error
        row = bytearray()
        for index, pixel in enumerate(pixels, 1):
            where = f'frame {tick}, LED {index}'
            try:
                hue, peak = pixel
            except (TypeError, ValueError) as error:
                raise ValueError(f'{where}: expected (hue index, peak)') from error
            if type(hue) is not int or not 0 <= hue < len(colors):
                raise ValueError(f'{where}: invalid hue index {hue!r}')
            validate_level(peak, f'{where}: peak')
            level = round(peak * (steps - 1) / 255)
            row.append(hue * steps + level if level else 0)
        validate_level(star, f'frame {tick}: star')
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


REQUIRED = ('NAME', 'DESCRIPTION', 'SECONDS', 'COLORS', 'pattern')


def load_scene(path):
    """Load one scene file into the same tuple as SHOWS. Every error names the file."""
    path = Path(path)
    if not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', path.stem):
        raise ValueError(f'{path.name}: file name must be a lowercase slug such as my-scene')
    spec = importlib.util.spec_from_file_location('scene_' + path.stem.replace('-', '_'), path)
    module = importlib.util.module_from_spec(spec)
    try:
        spec.loader.exec_module(module)
    except Exception as error:
        raise ValueError(f'{path.name}: {type(error).__name__}: {error}') from error
    missing = [name for name in REQUIRED if not hasattr(module, name)]
    if missing:
        raise ValueError(f'{path.name}: missing {", ".join(missing)}')
    name, description, seconds, colors, pattern = (getattr(module, key) for key in REQUIRED)
    if not isinstance(name, str) or not name.strip():
        raise ValueError(f'{path.name}: NAME must be non-empty text')
    if not isinstance(description, str):
        raise ValueError(f'{path.name}: DESCRIPTION must be text')
    if type(seconds) is not int or not 1 <= seconds <= 30:
        raise ValueError(f'{path.name}: SECONDS must be a whole number from 1 to 30')
    if not isinstance(colors, (tuple, list)) or not colors or not all(
            isinstance(c, str) and re.fullmatch(r'[0-9a-fA-F]{6}', c) for c in colors):
        raise ValueError(f'{path.name}: COLORS must be one or more 6-digit hex colours without #')
    if len(colors) > (256 - STAR_STEPS) // 2:
        raise ValueError(f'{path.name}: COLORS cannot exceed 96 colours')
    sequence = getattr(module, 'SEQUENCE', None)
    stage = getattr(module, 'STAGE', None)
    if sequence is not None and (not isinstance(sequence, str) or not sequence.strip()):
        raise ValueError(f'{path.name}: SEQUENCE must be non-empty text')
    if stage is not None and (not sequence or type(stage) is not int or stage < 1):
        raise ValueError(f'{path.name}: STAGE needs a positive integer and SEQUENCE')
    once = getattr(module, 'ONE_SHOT', False)
    preview = getattr(module, 'PREVIEW_ONLY', False)
    if type(once) is not bool or type(preview) is not bool:
        raise ValueError(f'{path.name}: ONE_SHOT and PREVIEW_ONLY must be booleans')
    if not callable(pattern):
        raise ValueError(f'{path.name}: pattern must be a function')
    # Keep the six-field contract and isolate metadata even on imported functions.
    pattern = partial(pattern)
    pattern.metadata = dict(sequence=sequence, stage=stage, once=once, previewOnly=preview)
    return path.stem, name, description, seconds, pattern, tuple(colors)


def all_shows(folder=SCENES):
    """Built-in shows first, then custom scenes in file-name order."""
    found = [(show, 'built-in') for show in SHOWS]
    if folder.is_dir():
        found += [(load_scene(path), path.name) for path in sorted(folder.glob('*.py'))]
    slugs, names, stages = {}, {}, {}
    for show, source in found:
        slug, name = show[0], show[1]
        if slug in slugs:
            raise ValueError(f'{source}: slug {slug!r} is already used by {slugs[slug]}')
        if name.casefold() in names:
            raise ValueError(f'{source}: name {name!r} is already used by {names[name.casefold()]}')
        meta = getattr(show[4], 'metadata', {})
        if meta.get('stage'):
            key = meta['sequence'], meta['stage']
            if key in stages:
                raise ValueError(f'{source}: duplicate stage {key} in {stages[key]}')
            stages[key] = source
        slugs[slug] = source
        names[name.casefold()] = source
    return [show for show, _ in found]


def generate(scenes=SHOWS, destination=None):
    leds = layout()
    if len(leds) != WIDTH - 1:
        raise ValueError('Expected 210 tree LEDs')
    destination = destination or EXPORTS
    destination.mkdir(exist_ok=True)
    shows = []
    for slug, name, description, seconds, pattern, colors in scenes:
        try:
            frames_and_palette = indexed_frames(pattern, seconds, colors, leds)
            gif, frames = export_gif(*frames_and_palette)
        except Exception as error:
            raise ValueError(f'scene {slug!r} failed: {error}') from error
        (destination / (slug + '.gif')).write_bytes(gif)
        shows.append(dict(id=slug, name=name, description=description,
                          colors=colors, fps=FPS, frames=encode(frames), gif=encode(gif), **getattr(pattern, 'metadata', {})))
    return shows


if __name__ == '__main__':
    generate()
