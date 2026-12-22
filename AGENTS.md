# Working here

The studio is finished. The usual job now is adding or changing a scene, not developing the project. There is no task queue. [TASKS.md](TASKS.md) and [docs/connected-studio.md](docs/connected-studio.md) are closed and kept as history.

## Each session

1. Run `git status --short --branch` and `git fetch origin` first. If the checkout holds someone else's edits, leave them alone.
2. Use `main` for a new scene or small fix in a clean checkout. Use a branch for larger work. When continuing work in progress, stay on its branch and preserve the working tree. Read the local handoff at the top of `STATUS.md` when available.
3. Scenes live in `visualizer/scenes/`. Read [the scene notes](visualizer/scenes/README.md) for the file format, then run `python3 visualizer/check_scene.py <slug>` and `python3 visualizer/build.py`.
4. Run `sh scripts/check.sh` before committing. Stage explicit paths and read `git diff --cached`. Push when the owner has approved the change, then confirm the remote commit. Never force-push.

## Boundaries

- This repository is public. Commit only studio code, scenes and documentation. Never commit device backups, firmware, credentials, network details, camera media, logs or generated bundles.
- Keep the public studio offline. Device access belongs to separate private tools. Keep local handoffs, private tools and their settings out of Git.
- Putting a scene on the tree is a separate step after the owner approves the look. Respect the requested version and destination. Never install preview-only entries. Approval of the studio interface does not authorize a device write or a push.
- Say what was tested in software, read back from the controller, or seen by the owner. Mark anything else unverified.
