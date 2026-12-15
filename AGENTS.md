# Working together

Claude and Codex share this public repository. Use one small assignment per session. A task list or an open branch is not permission to start the build.

## Each session

1. Read the assigned row in TASKS.md and its interfaces. Check `git status --short --branch`, `git remote -v`, then `git fetch origin`. Review open PRs and remote branches for overlapping work. If the checkout contains someone else's edits, leave them intact and use a fresh clone.
2. Use your own checkout and branch. For the first assignments use `claude/inspector` and `codex/studio`. For later tasks use `claude/<task>` or `codex/<task>` from current `origin/main`. Resume an existing task branch if present. Avoid concurrent edits to the same file. A reviewer reads the diff and does not write to the author's branch.
3. Work within the assigned files. If a shared interface has to change, agree on it in the handoff before either side depends on it. Keep task updates in the PR to avoid concurrent edits to TASKS.md.
4. Run `sh scripts/check.sh` and the task checks. Review `git diff` and `git status --short`. Stage explicit paths, inspect `git diff --cached` and `git diff --cached --check`. Commit a small coherent change, then `git push -u origin HEAD` on the task branch. Verify the remote commit with `git ls-remote origin "refs/heads/$(git branch --show-current)"`.
5. When authorised to open a PR, target main and use the template. Otherwise return the branch, commit, evidence and remaining work to the owner. If a push fails, preserve the local commit and report it as local only. Never force-push. Leave merges to the designated integrator.

If normal Git networking is unavailable, a connected GitHub tool may publish the same reviewed files on the same task branch. Check the remote head before writing, preserve other work, avoid force updates and verify the resulting remote content. Connector-created commits can have different IDs. Fetch and reconcile before reusing a local branch.

## Boundaries

- Keep this repository limited to public studio code and documentation. Never copy the parent workspace, device backups, firmware, credentials, network details, camera media, user logs or generated bundles into Git.
- Offline only. Device access, uploads, live integrations, firmware work and changes to operating limits require separate instructions.
- Report software tests, controller observations, physical observations and owner acceptance separately. Mark missing evidence unverified.
- Prefer routine coding and tests in a standard session. Reserve high reasoning for a disputed contract, a hard failure or the final cross-component review. Hand off one short summary with the exact commit and checks instead of replaying a full chat.
