# Offline baseline, tree acceptance and connected studio

> **Closed, 22 December 2026.** Task 1 was completed. The connected studio in Tasks 3 to 6 was dropped in favour of adding finished scenes directly. The remaining Task 2 checks are not being pursued as a separate task. Kept as history.

**First task — Claude Code prepares the offline viewer baseline for release. Codex verifies it.** This is the assignment queue as of 16 December 2026. The owner has requested planning and paused feature development.

The owner compared the viewer and example scenes from in front of the tree and accepted it as a usable visualizer. Speed appeared slightly different on some scenes. Strand position and playback timing are both open explanations. Earlier device checks verified file hashes and changing controller frames for five shows and Calibration in slots 5–10. Independent selection with the studio computer offline, long-running behaviour and restart recovery still need checking.

| Order | Assignment | Owner | Start point |
|---|---|---|---|
| 1 | Close the offline viewer baseline | Claude Code integrates, Codex verifies | First assignment |
| 2 | Finish acceptance of the six saved presets | Codex operates, owner observes and uses Home Assistant | Baseline identified, owner available for a live check |
| 3 | Define the connected studio interface | Codex drafts, Claude Code reviews | Use Task 2 findings when feature work resumes |
| 4a | Implement audition, Stop and verified installation | Codex | Task 3 interface agreed |
| 4b | Add connected controls to the studio | Claude Code | Same interface, in parallel with 4a |
| 5 | Integrate and review using a simulated controller | Claude Code integrates, fresh Codex session reviews | Both implementations handed off |
| 6 | Accept one scene end to end on the tree | Codex operates, owner accepts | Offline checks pass and owner schedules the device session |

### Task 1 — Close the offline viewer baseline

**Claude Code** works in a clean release branch. Fetch current main and inspect the exact [reviewed candidate](https://github.com/ryanscreech/XMASTREE/commit/2a221a2b0dba09e8139de2205d865006e82f4789). Incorporate that candidate with current main and retain the current task instructions. Replace the old “incomplete prototype” status in the README. Record the owner’s visual verdict and timing caveat, the six saved examples, and the still-open device checks. Keep the underlying device receipts in the private workspace.

**Codex** independently checks the exact proposed release commit from a clean checkout. Follow the candidate README to run the component checks, build the portable HTML and run the offline browser checks. Compare the generated HTML SHA-256 with the reviewed copy, `40b16a34038d5ce2f8f8592ec9f14ebd8cc7809351de455214c997995b7efc86`. Verify all six browser downloads against the export manifest. Investigate any discrepancy before sign-off.

**Handoff:** Claude gives Codex the release branch, commit, comparison with the reviewed candidate and check commands. Codex returns the verified commit, hashes, outcomes and any discrepancy. On release authorisation, Claude merges and tags the verified baseline, then verifies and reports the remote main and tag. Task 1 covers the existing viewer only.

### Task 2 — Finish acceptance of the installed presets

Codex and the owner use one agreed device window after the owner has had a chance to tighten the strands. Codex records the starting preset and settings. Use the already installed examples.

1. Time five complete Calibration loops at 1× in the viewer and five on the tree, using the same visible marker at each boundary. The nominal total is 40 seconds. Record both totals. Compare the Rising Gold sweep and star peak by eye and record the owner’s judgement. Investigate timing variants only if the discrepancy matters.
2. With the studio computer offline, the owner selects a demo from Home Assistant on a separate device, lets it loop, selects an ordinary preset, then reselects the demo. Arrange observation before disconnecting the operator computer.
3. Compare the visible star with its Home Assistant state. Try the star override and master brightness. Return to an ordinary preset and verify the tree and star resume their normal independent behaviour.
4. Run a saved show for at least ten minutes, exercise switching among demos and ordinary presets, and record responsiveness, uptime and free-memory trend. During the agreed restart, verify boot preset 1, OLED operation and demo re-selection. Return to the agreed final state, respecting any newer manual change.

**Handoff:** give a result for each check, the final preset and the owner’s observations. Describe any difference that affects Task 3. Keep raw device evidence private. A pending individual check stays visible in the handoff.

### Task 3 — Agree the interface

Codex drafts the contract and example requests, replies and failure cases. Claude checks that the UI can implement it against a fake bridge. Identify each approved GIF by checksum. Define how the local studio starts or stops an audition, follows the bridge playhead, installs exactly the approved bytes, and displays the verified preset number. Specify behaviour on retry, disconnect, device busy and manual takeover. Assign bridge and UI paths before parallel work. The existing portable file must still open from disk with networking disabled.

**Handoff:** both owners can exercise one scene against the same fixture and agree what the tree, studio and preset library should show at each step.

### Task 4a — Build the local WLED bridge (Codex)

- Own the bridge and its tests. Start on loopback with a simulated WLED device. Accept an explicit audition for one configured target. Validate show dimensions, checksum and output profile. Use the bridge clock to stream all 210 LEDs and the star over DDP, with the agreed colour conversion. Verify timing and channel order from captured packets.
- On Stop or session loss, discard pending frames and release the audition without overriding a newer manual choice. Exercise ordinary presets, off state and playlists.
- Reuse the verified demo installation sequence. Check free space, filenames and slots. Upload a new file, read it back and verify its checksum before publishing the preset. Preserve existing presets and boot settings. Handle interrupted writes and retries without activating a partial show or overwriting someone else’s change.

**Pass:** simulated playback, Stop and installation produce the expected output and recovery state. Return the tested commit, commands and device assumptions to Claude.

### Task 4b — Build the studio controls (Claude Code)

Own the interface and browser tests. Use the Task 3 fixture while Codex develops the bridge. Provide **Audition**, **Stop** and **Install as preset** in the locally served studio. Show which scene is being auditioned, make both panels follow its playhead, and distinguish preview speed from actual tree speed. Identify the approved version at installation and show the preset number only after verification. Give the user an actionable status on disconnect, conflict or failure.

**Pass:** the browser can complete the workflow with the fake bridge. The portable file still plays, inspects and downloads all six examples offline. Hand the exact commit and browser evidence to integration.

### Task 5 — Integrate and independently review

Claude combines the two tested commits and runs the assembled studio against a simulated controller. Cover normal audition and Stop, a hidden or disconnected browser, a competing manual change, occupied slot, insufficient space, interrupted transfer, read-back mismatch and retry. Check that the approved checksum follows the scene from preview to saved preset and that the offline viewer still works.

A fresh Codex session reviews that exact commit, reproduces the end-to-end path and reports defects to the relevant owner. Claude hands the owner the tested commit, remaining limitations and the steps for one physical trial.

### Task 6 — Accept Rising Gold on the tree

In an authorised device session, Codex records the initial state and the owner previews Rising Gold, auditions it, presses Stop and verifies recovery. Install the approved scene in an unused slot. Verify its checksum and preset number. With the studio computer offline, select it from Home Assistant. Compare saved playback with the audition from the usual viewing position, including speed and star timing. Switch back to an ordinary preset and verify the agreed final state.

**Finish:** record the approved version, preset number, controller results and owner verdict. Scene editing, a larger library and further visual calibration are later assignments.
