# Offline prototype backlog

**Build paused.** The following division is ready for a future start. These assignments are suggestions and have not been dispatched.

| Order | Suggested owner | Files | Completion evidence |
|---|---|---|---|
| A, parallel | Claude, standard | `visualizer/inspector.js`, inspector tests | Strip and unrolled positions cover 210 indices once. Pointer and keyboard selection agree. Verify bottom, top and seam. |
| B, parallel | Codex, standard | `visualizer/studio.js`, `visualizer/studio.css`, `visualizer/studio.html`, UI tests | Wire show selection, shared playback, seeking, simulated stats and GIF download. Use a test double for A while it is pending. Verify paused seek and file bytes. |
| C, after A and B | One integrator | Integration fixes and browser tests | Merge approved work in dependency order. Open the built HTML offline. Verify both views, all shows, resize, orbit, timeline, keyboard controls, downloads and no network requests. |
| D, after C | Other agent, review only | Read combined diff and test evidence | Check the exported bytes against the preview, including any adjustments. Report mismatches and calibration assumptions. No device trial. |

## Proposed interface between A and B

- B owns the page, all control bindings outside the LED canvas, playhead and selected index. A owns the LED canvas rendering, hit testing and keyboard selection. Keep scripts compatible with the single-file build.
- A exposes `window.createInspector(canvas, leds, onSelect)` returning `{draw(rgb, selectedIndex, mode)}`. Modes are `"strip"` and `"map"`. `onSelect(index)` receives 0–209 or −1 to clear. A draw call must never trigger selection.
- `layout.py` provides 210 positions in wire order with i zero-based, n one-based, y in metres, hn normalised height and angle in degrees. The last RGB triple of each 633-byte frame is the separate grayscale star.
- B passes the same simulated RGB array to the inspector and `createTree(canvas, leds).draw(rgb, selectedIndex)`. The tree also exposes `reset()`. Repaint both when paused on resize or selection changes.
- `shows.generate()` supplies base64 GIF bytes and decoded pre-gamma frames. `simulate(frame)` returns rgb, demand, current, scale and pwm. Never gamma-correct the simulated output twice. The profile assumes 42 nominal ticks per second and 20 ms GIF delays. Real playback is unverified.
- The current template and build script reference missing files. Integration requires both A and B. Do not present the page as functional until C passes. Any visible tuning control must change exported bytes consistently or be left out of this milestone.
