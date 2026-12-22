# Studio assignments

> **Closed, 22 December 2026.** The offline viewer was finished and accepted. Nothing below is waiting to be done. It is kept as a record of how the studio was built. See [AGENTS.md](AGENTS.md) for how to work here now.

**First assignment: Claude Code, Task 1 — close the offline viewer baseline.** Read the [current task briefs](docs/connected-studio.md) for the candidate commit, verification, handoffs and dependencies. Codex reviews the candidate. The owner joins the device checks in Task 2.

## Earlier offline MVP assignments (historical)

**Paused · 16 December 2026.** These are planned assignments. No worker has been dispatched. Start only after the owner resumes the offline build. This plan supersedes the original device-first sequence for the prototype.

## Deliverable

One portable `visualizer/XMASTREE.html` that opens from disk with no server. Choose any of five shows or the calibration sequence, watch the tree and LED inspector together, pause, inspect and download the selected 211 × 1 GIF. Use the estimated geometry. Finishing the offline prototype requires no site visit, footage, user feedback or live service.

The baseline at `2ce9044` contains the generator, layout, simulator, component tests, tree renderer, template and bundler. The three missing modules are assigned below. Preserve the existing generator and output model unless a failing check demonstrates a defect. The template is a draft. Defer colour and brightness editing, remove the unused controls and correct the help text for this milestone. That keeps downloaded bytes identical to the file being previewed.

## Schedule and usage

| Session | Owner and suggested effort | Branch | Start when | Output | Context target |
|---|---|---|---|---|---|
| A | Claude Code · Sonnet medium | `claude/inspector` | Offline start approved | Interactive LED canvas | 12–18k |
| B | Codex · Sol medium | `codex/studio` | Same start, parallel with A | Playback, page and export | 18–25k |
| C | Claude Code · Sonnet medium | `claude/presentation` | A handed off, may overlap B | Responsive styling | 10–16k |
| D | Claude Code · Sonnet medium, fresh session | `claude/integration` | A, B and C have tested commits | Combined candidate and browser evidence | 18–25k |
| E | Codex · Sol medium, fresh session | Read-only at D's exact commit | D passes | Independent findings and release verdict | 10–15k |

Use the equivalent standard coding model if a named model is unavailable. These are suggested total context budgets per session, including reads, tools, edits, tests and handoff. Keep one worker per platform active at a time. No supervising session needs to sit idle waiting for the other platform. No automatic dispatch is configured.

Read [AGENTS.md](AGENTS.md), your assignment, the shared contract and relevant files only. At about 75% of the target, narrow to one remaining check or leave a restart note. After two failed attempts at the same defect, isolate a reproducer. Reserve Opus or Astra High for that specific unresolved problem. Avoid rerunning the entire plan at high effort.

## Shared contract

- Freeze the template's existing canvas, panel, transport, navigation and inspector IDs and classes for A–C. B may remove the tuning controls. B renders one button per show under `#shows`, with `aria-pressed` for selection. C styles these selectors. Flag a required interface change before editing the other side.
- A exposes `window.createInspector(canvas, leds, onSelect)`, returning `{draw(rgb, selectedIndex, mode)}`. Modes are `"strip"` and `"map"`. Callback values are 0–209 or −1 to clear. Drawing never calls the callback. B owns the selected index and playhead. The focused inspector handles its own navigation keys.
- `layout.py` supplies 210 positions in wire order. Index 0 is LED 1 at the bottom. Height `y` is in metres, `hn` is normalised and `angle` is in degrees. The final grayscale triple of a 633-byte frame drives the separate star.
- `shows.generate()` supplies base64 GIFs and decoded pre-gamma frames. B calls `simulate(frame)` once for a new frame. Pass the same returned `rgb` to both draws, including `createTree(canvas, leds).draw(rgb, selectedIndex)`. Tree reset uses `reset()`. Resize and selection must repaint while paused without advancing time.
- Display requested and simulated RGB separately. The controller and strip estimate `current` is capped at 680 mA and excludes the star. `demand` is before limiting. `scale` and star `pwm` are fractions. Assume 42 nominal ticks per second and a 20 ms GIF delay. Label physical appearance and cadence as estimates. Preview speed never alters the export.

## Work and verification

All paths below are relative to `visualizer/` unless stated otherwise. Each writer runs `sh scripts/check.sh` from the repository root plus the assigned checks. Component tests alone cannot establish browser readiness.

### A · Claude Code owns LED inspection

Write `inspector.js` and `tests/inspector/` only. Draw a numbered strip and an unrolled angle-by-height map. Implement pointer hit testing, selection, arrow keys, Escape and high-DPI resizing. Use a small isolated canvas fixture while B is in progress.

**Pass when** both views cover every LED exactly once. Check LED 1, LED 210, either side of the angular seam, pointer versus keyboard selection, focus, clearing and resizing. Verify the star never appears as an extra strip LED. Hand B the API test result and D the commit.

### B · Codex owns playback and export

Write `studio.js`, `studio.html` and `tests/studio/` only. Implement show selection, play, pause, seek, frame step, loop, preview speed, orbit reset, inspector modes, selected LED details, current, scale and star duty. Keep a single frame clock. Download the exact selected GIF. Use a stub inspector and minimal test styling in isolated tests until A and C land.

**Pass when** all six shows switch reliably, known frame seeks repeat, previous and next work at boundaries, and paused selection and resize preserve the frame. Confirm input focus prevents conflicting shortcuts. Assert the two renderers receive identical output and the selected download matches the source bytes. Hand C any selector changes and D the commit.

### C · Claude Code owns presentation

Use a fresh branch from the common main baseline in the Claude checkout after pushing A. Write `studio.css` and `tests/presentation/` only. Keep both panels side by side on desktop, stack them on narrow screens, show keyboard focus and keep controls reachable. Use the contract and a local fixture if B is still working. Avoid remote fonts and assets.

**Pass when** the layout works at 1440 × 900 and 390 × 844 without clipped controls or horizontal scrolling. Record which checks used fixtures. D repeats them against the combined page. Hand D the CSS commit.

### D · Claude Code owns integration and browser checks

Start from current `origin/main` in a clean checkout. Record the main SHA and the exact A, B and C SHAs. Check for unexpected changes and review B's clock, exports and state transitions. Combine the three commits in A, B, C order on `claude/integration` only. Keep integration-owned changes to `tests/browser/`, root `README.md` and a demonstrated bundling defect in `build.py`. Return component defects to their owners.

1. Run the component checks, then `python3 visualizer/build.py` from the repository root. Open the generated file directly in a browser with networking disabled. Confirm no external requests, console errors or missing scripts.
2. Exercise all six shows, play, pause, speed, loop, seek, frame steps, keyboard selection, orbit, reset and both inspector modes. Check the calibration sequence at the endpoints, during its scan, with the star alone and in darkness. Repeat the two viewport checks from C.
3. Compare all six browser downloads with `exports/manifest.json` using SHA-256. Check frame count, dimensions, delays and decoder results. Confirm camera movement, selected LED and preview speed leave the files unchanged.
4. Hand E the exact candidate SHA, component SHAs, test commands, browser version, results, remaining assumptions and local artifact paths. Keep the HTML, GIFs and screenshots out of Git.

**Pass when** a clean checkout can reproduce the complete offline page and the checks above. If B's code fails, send the narrow failing case to Codex before requesting E.

### E · Codex owns the final read-only review

Use a fresh session with the combined diff and D's evidence. Inspect the candidate at its exact SHA in a separate checkout. Focus on Claude's canvas, responsiveness and integration. D provides the cross-review of B. Reproduce the build and independently compare decoded GIF pixels at selected frames with both rendered inputs, including one star-only and one dark frame. Confirm the estimate labels, disabled network, keyboard focus and private-file exclusions.

**Pass when** the review identifies no blocking mismatch. Report findings by severity, reproduction, affected file and assigned repair owner. An untested required check is a gap. Return fixes to the original writer, then D refreshes the candidate and E rechecks the changed paths. Never edit the candidate during review.

## Git handoff and release

Use the two existing task branches for A and B. For C and D, push the previous assignment before switching branches. Keep one clean checkout per active writer. Verify the remote SHA against the intended content before another agent consumes it. GitHub shares commits. Each platform still needs its own session to run.

For each handoff give **task, verdict, branch, remote SHA, base SHA, files, checks and results, remaining risk, next owner** in under 200 words. Use PASS, PASS WITH CONDITIONS or BLOCKED. Mark any local-only commit explicitly. If blocked, continue only independent tasks. Do not poll an idle branch.

Claude Code is the designated integrator. When PRs are authorised, only the combined candidate targets main for release. Keep A–C as task branches. Merge only when authorised and E passes on the exact candidate, with current main accounted for. If main moves, D incorporates it and repeats affected checks. No force pushes or automatic merges.

Record four separate verdicts. Only **offline software** can pass in this milestone. **Controller playback**, **physical appearance** and **owner acceptance** remain unverified. The next separately authorised stage is the saved WLED preset trial, including recovery, Home Assistant behaviour and standalone playback. No device access, DDP, capture, firmware or electrical changes are part of A–E.
