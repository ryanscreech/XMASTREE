# XMASTREE

An offline studio for designing light shows for 210 tree LEDs and a separate star.

**Offline viewer baseline · 16 December 2026.** The portable page plays six example shows with a shared tree preview and LED inspector, and downloads each show as a GIF. It runs from disk with no server, network, device or household files. Feature development is paused while the connected studio is planned.

## Status

- **Software checks.** The show generator, estimated layout, output model, inspector, playback clock, presentation and integrated offline page have automated tests (see below).
- **Owner acceptance.** The owner compared the viewer and the example scenes from in front of the tree and accepted it as a usable visualizer.
- **Timing caveat (open).** Speed looked slightly different on some scenes. Strand position and playback timing are both open explanations. Task 2 times five Calibration loops in the viewer and on the tree to separate them.
- **Six examples.** Rising Gold, Christmas Twinkle, Falling Snow, Aurora, Candy Cane and Calibration. Earlier device checks matched the installed file hashes and saw changing controller frames for all six. Those receipts stay in the private workspace.
- **Still open on the device.** Selecting a show from Home Assistant with the studio computer offline, the star override and master brightness, behaviour over ten minutes or more, and recovery after a restart. These are unverified until Task 2 reports.

## Start here

This baseline contains the reviewed offline viewer. The [connected studio task briefs](docs/connected-studio.md) cover its release, device acceptance, audition and preset installation.

Read [AGENTS.md](AGENTS.md) for the shared Claude and Codex workflow and [TASKS.md](TASKS.md) for interfaces, dependencies and acceptance checks. The backlog doesn't start tasks. Wait for an assignment before implementing one.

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

## Target

The intended browser preview and LED inspector share a playhead. A portable HTML file should work without a server. Shows should eventually play from saved WLED presets without a companion computer. The six exported GIFs are the first candidates. Appearance is owner-accepted; timing and the open device checks above are not yet verified.

The layout estimates 33 wraps between heights of 0.30 and 1.70 m. These assumptions can be replaced after physical calibration. All generated GIFs, HTML bundles and hardware data stay out of version control.
