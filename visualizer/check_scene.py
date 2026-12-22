"""Check scenes before they reach the tree: python3 check_scene.py [slug ...]

With no slugs, checks every file in scenes/. Exit 1 when anything fails, 0 when there
are only warnings. Works from any folder. Built-in slugs can be named too.
"""
from io import BytesIO
from math import isfinite
import sys

from PIL import Image, ImageSequence

import shows
from helpers import WIDTH, stagger
from layout import layout

GIF_LIMIT = 300_000  # bytes; larger GIFs load slowly from the controller's storage
BUDGET_MA = 1500  # WLED power limit in the tree setup
BASE_MA = 120 + 210  # controller plus strip standby, before colour draw
GAMMA = bytes(round(255 * (v / 255) ** 2.2) for v in range(256))  # WLED colour gamma
ROW = WIDTH * 3
STATIC_CHANGE = 50  # mean change per frame, summed over RGB bytes; Aurora (accepted) averages about 203


def load(slug, folder):
    """Return the show tuple, or raise ValueError with a reason that names the file."""
    path = folder / (slug + '.py')
    if path.is_file():
        return shows.load_scene(path)
    for show in shows.SHOWS:
        if show[0] == slug:
            return show
    raise ValueError(f'{path.name}: no scene file in {folder}')


def check(slug, folder=shows.SCENES):
    """Return (failures, warnings) as lists of one-line strings."""
    fails, warns = [], []
    try:
        _, _, _, seconds, pattern, colors = load(slug, folder)
    except ValueError as error:
        return [str(error)], warns

    leds = layout()
    seeds = stagger(211)
    count = seconds * shows.FPS
    for tick in range(count):
        try:
            pixels, star = pattern(tick / count, leds, seeds)
        except Exception as error:
            return [f'pattern raised {type(error).__name__} at frame {tick}: {error}'], warns
        if len(pixels) != len(leds):
            return [f'pattern returned {len(pixels)} LED values, expected {len(leds)}'], warns
        for index, pixel in enumerate(pixels):
            try:
                hue, peak = pixel
            except (TypeError, ValueError):
                return [f'LED {index + 1} must return (hue index, peak) at frame {tick}'], warns
            if type(hue) is not int or not 0 <= hue < len(colors):
                return [f'hue index {hue!r} at LED {index + 1} is outside 0-{len(colors) - 1}'], warns
            if not isinstance(peak, (int, float)) or not isfinite(peak):
                return [f'peak {peak!r} at LED {index + 1} is not finite'], warns
            if not 0 <= peak <= 255:
                return [f'peak {peak} at LED {index + 1} is outside 0-255'], warns
        if not isinstance(star, (int, float)) or not isfinite(star):
            return [f'star level {star!r} is not finite at frame {tick}'], warns
        if not 0 <= star <= 255:
            return [f'star level {star} at frame {tick} is outside 0-255'], warns

    try:
        palette, rows = shows.indexed_frames(pattern, seconds, colors, leds)
        gif, rgb = shows.export_gif(palette, rows)
    except ValueError as error:
        return [f'export failed: {error}'], warns

    with Image.open(BytesIO(gif)) as image:
        if image.size != (WIDTH, 1):
            fails.append(f'GIF is {image.size[0]} x {image.size[1]}, expected {WIDTH} x 1')
        if image.n_frames != count:
            fails.append(f'GIF has {image.n_frames} frames, expected {count}')
        delays = {frame.info.get('duration') for frame in ImageSequence.Iterator(image)}
        if delays != {shows.DELAY_MS}:
            fails.append(f'GIF delays are {sorted(delays)} ms, expected {shows.DELAY_MS}')
    frames = [rgb[i:i + ROW] for i in range(0, len(rgb), ROW)]
    if any(f[-3] != f[-2] or f[-2] != f[-1] for f in frames):
        fails.append('star is not grey in every frame')

    jumps = [sum(abs(a - b) for a, b in zip(frames[i - 1], frames[i])) for i in range(len(frames))]
    if len(frames) > 1:
        seam, steps = jumps[0], jumps[1:]
        if seam > 1.1 * max(steps):
            warns.append(f'seam: loop jump {seam} is bigger than any step ({max(steps)})')
        if sum(steps) / len(steps) < STATIC_CHANGE:
            warns.append(f'static: frames change by {sum(steps) / len(steps):.0f} in total, under {STATIC_CHANGE}')

    over = [sum(GAMMA[v] for v in f[:-3]) * 55 / 765 + BASE_MA for f in frames]
    limited = [d for d in over if d > BUDGET_MA]
    if limited:
        warns.append(f'power: {100 * len(limited) / len(frames):.0f}% of frames exceed {BUDGET_MA} mA '
                     f'(peak {max(over):.0f} mA before limiting)')

    if len(gif) > GIF_LIMIT:
        warns.append(f'GIF is {len(gif) // 1000} kB, over {GIF_LIMIT // 1000} kB')
    return fails, warns


def main(argv=None, folder=shows.SCENES):
    argv = sys.argv[1:] if argv is None else argv
    try:
        shows.all_shows(folder)
    except ValueError as error:
        print(f'FAIL {error}')
        return 1
    if not argv and folder.is_dir():
        argv = [path.stem for path in sorted(folder.glob('*.py'))]
    slugs = argv
    if not slugs:
        print(f'No custom scenes in {folder}')
        return 0
    status = 0
    for slug in slugs:
        fails, warns = check(slug, folder)
        label = 'FAIL' if fails else 'warn' if warns else 'ok'
        print(f'{slug}: {label}')
        for line in fails:
            print('  FAIL ' + line)
        for line in warns:
            print('  warn ' + line)
        status |= bool(fails)
    return status


if __name__ == '__main__':
    sys.exit(main())
