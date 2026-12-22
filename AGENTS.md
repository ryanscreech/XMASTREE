# Working here

The studio is finished. The usual job now is adding or changing a scene, not developing the project. There is no task queue. [TASKS.md](TASKS.md) and [docs/connected-studio.md](docs/connected-studio.md) are closed and kept as history.

## Each session

1. Run `git status --short --branch` and `git fetch origin` first. If the checkout holds someone else's edits, leave them alone.
2. Work on `main` in this checkout. Use a branch for anything larger than a scene or a small fix.
3. Scenes live in `visualizer/scenes/`. Read [the scene notes](visualizer/scenes/README.md) for the file format, then run `python3 visualizer/check_scene.py <slug>` and `python3 visualizer/build.py`.
4. Run `sh scripts/check.sh` before committing. Stage explicit paths and read `git diff --cached`. Push when the owner has approved the change, then confirm the remote commit. Never force-push.

## Boundaries

- This repository is public. Commit only studio code, scenes and documentation. Never commit device backups, firmware, credentials, network details, camera media, logs or generated bundles.
- Nothing here talks to a device. Putting a scene on the tree is a separate private step, taken only after the owner approves how it looks.
- Say what was tested in software, read back from the controller, or seen by the owner. Mark anything else unverified.
