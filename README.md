# XMASTREE

An offline studio for designing light shows for 210 tree LEDs and a separate star.

**Paused prototype.** This checkpoint preserves the work completed before the pause. The show generator, estimated layout and output model have component tests. The studio page is incomplete. No device, live service or household files are needed.

## Start here

The reviewed offline viewer is on the integration branch. Claude Code owns the first assignment to close its baseline. The [connected studio task briefs](docs/connected-studio.md) cover release, device acceptance, audition and preset installation.

Read [AGENTS.md](AGENTS.md) for the shared Claude and Codex workflow and [TASKS.md](TASKS.md) for interfaces, dependencies and acceptance checks. The backlog doesn't start tasks. Wait for an assignment before implementing one.

## Check a checkout

Use Python 3.11+ with the pinned Pillow dependency, FFmpeg on PATH and Node 20+.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r visualizer/requirements.txt
sh scripts/check.sh
```

## Target

The intended browser preview and LED inspector share a playhead. A portable HTML file should work without a server. Shows should eventually play from saved WLED presets without a companion computer. Exported GIFs are candidates for that future test. Hardware playback, Home Assistant behaviour, timing and appearance have not been verified.

The layout estimates 33 wraps between heights of 0.30 and 1.70 m. These assumptions can be replaced after physical calibration. All generated GIFs, HTML bundles and hardware data stay out of version control.
