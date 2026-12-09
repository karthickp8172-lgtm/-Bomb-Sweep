# Bomb Sweep — Release Checklist (`v1.0.0`)

- **Version**: `1.0.0` (`BombSweep.VERSION` / `BombSweep.CONFIG.VERSION`)
- **Build Channel**: `RELEASE`

## Packaging & Cleanliness
- [x] Zero framework, bundler, or third-party runtime asset dependencies.
- [x] `console.*`, `debugger`, `TODO`, and `FIXME` statements audited and absent from `src/*.js`.
- [x] No development/test harness files left inside project root (`index.html`, `styles.css`, `README.md`, `RELEASE_CHECKLIST.md`, `src/*.js`).
- [x] SVG data-URI favicon embedded in `index.html` (no `/favicon.ico` 404 errors over HTTP).
- [x] Browser-friendly `#loading-screen` and `#boot-error-screen` error recovery overlays verified.

## Gameplay & Progression
- [x] All 5 levels (`LVL-01` through `LVL-05`) validate cleanly via `LevelRegistry.validateAll()`.
- [x] Full start-to-finish playthrough verified across Levels 1 → 2 → 3 → 4 → 5 (`FINAL_VICTORY`).
- [x] Bomb movement, pushing, fuse rules, chain reactions, safe-zone ID matching, switches, gates, destructible crates, and patrol hazards verified.
- [x] Scores, combos, all 6 achievements, duplicate-reward prevention, and `New Game` record preservation verified.

## UI, Tutorial, Settings & Runtime Environment
- [x] Main menu features `Play`, `Level Select`, `Settings`, `Achievements`, `Credits`, and `Tutorial`.
- [x] First-launch 4-step Tutorial triggers on initial fresh-install Play and supports replay from Main Menu and Settings.
- [x] Credits screen renders original procedural audio, Canvas graphics, and MIT license attributions cleanly.
- [x] Music/SFX volumes, mute, Reduced Motion, High Contrast, `100%/115%/130%` text scaling, Relaxed/Standard/Intense difficulty presets, rebindable controls with conflict detection, and confirmed `Restore Defaults` persisted and verified.
- [ ] Verified live over a local HTTP server (relative asset paths confirmed in [index.html](index.html); local port binding was declined by user permission outside sandbox — run `python -m http.server 8080` or `npx serve .` locally).
