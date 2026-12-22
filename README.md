# XMASTREE

An offline studio for designing light shows for 210 tree LEDs and a separate star.

The portable page plays each scene in a shared tree preview and LED inspector, and downloads it as a GIF. It runs from disk with no server, network, device or household files.

**Finished, 22 December 2026.** The owner compared the viewer with the real tree and accepted it. The work now is adding scenes. Read [AGENTS.md](AGENTS.md) before changing anything.

## Add a scene

Put one file in `visualizer/scenes/`. The [scene notes](visualizer/scenes/README.md) have the format and an example. Then:

```sh
python3 visualizer/check_scene.py my-scene   # fails on anything the tree can't play, warns about likely flaws
python3 visualizer/build.py                  # rebuilds visualizer/XMASTREE.html and exports/
```

Open `visualizer/XMASTREE.html#my-scene` to go straight to it. Six scenes are built in: Rising Gold, Christmas Twinkle, Falling Snow, Aurora, Candy Cane and Calibration.

## Check a checkout

Use Python 3.11+ with the pinned Pillow dependency, FFmpeg on PATH and Node 20+.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r visualizer/requirements.txt
sh scripts/check.sh
```

## Build and verify the offline page

From the repository root, with Playwright for Node (`playwright` or `playwright-core`) and its Chromium build:

```sh
python3 visualizer/build.py                                   # writes visualizer/XMASTREE.html and exports/
node visualizer/tests/inspector/unit.cjs                      # LED inspector geometry and input
node visualizer/tests/inspector/browser.cjs                   # inspector in Chromium
node visualizer/tests/studio/clock.cjs                        # playback clock and downloads
node visualizer/tests/studio/test.cjs                         # studio in WebKit
node visualizer/tests/presentation/test.cjs --page visualizer/XMASTREE.html   # 1440×900 and 390×844
node visualizer/tests/browser/test.cjs --out /tmp/xmastree-d  # integrated page, offline, downloads vs manifest
```

Open `visualizer/XMASTREE.html` directly from disk. It needs no server or network. The generated page, GIFs and test output stay out of Git.

## What the preview assumes

- Each scene is a 211 × 1 GIF: 210 tree LEDs, then the star. WLED's Image effect plays it from a saved preset, with no companion computer.
- Frames have a 40 ms delay. WLED's speed slider can slow a scene from the previewed speed but can't make it faster.
- The layout estimates 33 wraps between heights of 0.30 and 1.70 m, taken from photos. Colour, brightness and timing are estimates too.
- The wall behind the tree is matte cream, 60 cm from the centre pole. `visualizer/wall.js` adds up direct light from each LED (120° beam) and the star, and shades it with the modelled branches. Other walls, the floor and bounced light are left out.
- The wall uses one fixed exposure so scenes can be compared. Its lux figures were fitted to RAW photos of the real tree and should be within about 1.5 times. They assume full brightness on the tree's controls.

Generated GIFs, HTML bundles and hardware data stay out of version control.
