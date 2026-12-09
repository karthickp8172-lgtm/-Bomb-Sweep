# Bomb Sweep (`v1.0.0`)

**Bomb Sweep** is a fast-paced, single-screen 2D retro-industrial arcade puzzle game built with **HTML5 Canvas** and **vanilla JavaScript** (zero frameworks or external dependencies). Navigate tightening corridors, manipulate floor switches and laser gates, dodge armed patrol drones, and push timed warheads into containment safe zones before detonation.

---

## Key Features

- **5-Sector Progressive Campaign**: Five handcrafted, data-driven arenas scaling from introductory containment drills (`EASY`) to multi-hazard warhead puzzles (`EXPERT`).
- **Tactical Grid Movement & Bomb Physics**: Smooth single-cell tile movement and bomb pushing with strict wall/gate/bomb collision rules and move/push budgets.
- **Timed Fuses, Blast Radii & Chain Reactions**: Configurable per-bomb fuse countdowns, cardinal blast propagation blocked by walls and closed gates, destructible crates (including multi-hit reinforced crates), and loop-safe BFS chain detonations.
- **Interactive Switches & Patrol Drones**: Toggle and latch floor switches controlling bulkhead gates alongside grid-aware patrol drones featuring telegraph warnings (`!`) and bomb-shock fuse penalties.
- **Scoring, Combos, Achievements & Final Victory**: Consecutive safe-zone placement combo multipliers, efficiency bonuses, 6 career milestones (`+2150 PTS` total), persistent `localStorage` best records, and an animated Final Victory summary with `Replay Level 5`, `Return to Level Select`, and confirmed `New Game` (preserving permanent achievements and high scores).
- **Procedural Audio & Visual Polish**: Zero-dependency Web Audio synthesizer for movement, pushing, switches, warnings, explosions, containment chimes, fanfare, and looping D-minor background music, plus arena-scoped screen shake and particle effects.
- **Settings & Accessibility**: Music/SFX volume sliders, mute toggle, **Relaxed / Standard / Intense** difficulty presets, **Reduced Motion**, **High Contrast** visual mode, **100% / 115% / 130%** HUD & menu text scaling, and rebindable keyboard controls with conflict validation.
- **Interactive Tutorial & Credits**: First-launch 4-step operator briefing (with replay anytime), dedicated Credits & Asset Attribution screen, browser loading/error recovery UI, and auto-pause on tab visibility loss.

---

## Controls (Default)

| Action | Default Keys | Configurable |
| :--- | :--- | :--- |
| Move & Push Bombs | `W` `A` `S` `D` or Arrow Keys (`↑` `←` `↓` `→`) | Yes (Settings) |
| Pause / Resume | `P` or `Space` | Yes (Settings) |
| Restart Level | `R` | Yes (Settings) |
| Return / Back | `Esc` | Yes (Settings) |
| Performance Diagnostics | `F3` | Dev Shortcut |

---

## Five-Level Campaign Overview

| Level | Name | Difficulty | Grid | Bombs | Time / Budget | Core Mechanics |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `LVL-01` | **Bomb Basics** | `EASY` | `12×8` | `1` (`45s`) | `90s` • `80` moves • `25` pushes | Guided objective, single safe zone, efficiency bonus (`+300`) |
| `LVL-02` | **Switch & Survive** | `MEDIUM` | `16×10` | `2` (`26s`, `30s`) | `75s` • `70` moves • `28` pushes | Toggle switches (`S1`/`S2`), bulkhead gates (`G1`/`G2`), crates |
| `LVL-03` | **Explosive Maze** | `MEDIUM` | `18×11` | `3` (`32s–44s`) | `110s` • `130` moves • `45` pushes | Designated safe zones (`Z1:B1`–`Z3:B3`), destructible crates, `blastRadius: 2` |
| `LVL-04` | **Countdown Chaos** | `HARD` | `18×12` | `3` (`22s–36s`) | `90s` • `135` moves • `50` pushes | Latch switches, multi-path vaults, patrol drones (`H1`, `H2`) |
| `LVL-05` | **Ultimate Bomb Sweep** | `EXPERT` | `20×12` | `4` (`28s–46s`) | `130s` • `185` moves • `68` pushes | Twin chain pairs, `durability: 2` crates, 4 vaults, dual drones, `x1.5` score multiplier |

---

## Installation & Running Locally

No build step or package installation is required.

### Option 1: Serve Over a Local HTTP Server (Recommended)

Run any static HTTP server from the project root directory:

```bash
# Python 3
python -m http.server 8080

# Node.js
npx serve .

# Windows PowerShell (or VS Code "Live Server" extension)
```

Then open **`http://localhost:8080/index.html`** in any modern browser (Chrome, Edge, Firefox, or Safari).

### Option 2: Direct Browser Open

Open `index.html` directly in your browser. All scripts load via relative `<script defer>` modules under the `window.BombSweep` namespace, and `localStorage` persists campaign progress, achievements, tutorial state, and settings cleanly.

---

## Development & Architecture

```text
Bomb Sweep/
├── index.html             # Stage container, overlays (Title, Tutorial, Credits, Settings, Pause, Results)
├── styles.css             # Retro industrial styling, responsive scaling, high-contrast & text-scale themes
├── README.md              # Project documentation
├── RELEASE_CHECKLIST.md   # Pre-release verification checklist (v1.0.0)
└── src/
    ├── config.js          # Version, constants, difficulty/text profiles, default controls, color palette
    ├── levels.js          # Data-driven definitions & schema validator for Levels 1–5
    ├── progress.js        # Prerequisite unlocking, career vs campaign records, corrupted save recovery
    ├── scoring.js         # Bomb placement points, combos, time/resource bonuses, HUD pulse state
    ├── achievements.js    # 6 milestone definitions, reward claim tracking & localStorage persistence
    ├── audio.js           # Procedural Web Audio SFX/music engine & persisted accessibility settings store
    ├── effects.js         # Screen shake state & capped particle bursts (explosions, crates, fireworks)
    ├── safeZones.js       # Safe-zone validation, designated bomb ID locks, capture/rejection feedback
    ├── hazards.js         # Grid-aware patrol drones with warmup grace, telegraphs & bomb fuse shocks
    ├── state.js           # Mode state machine & level/session initialization with graceful fallback
    ├── input.js           # Buffered directional input & runtime-rebindable shortcut handling
    ├── movement.js        # 1-tile player movement, bomb pushing & resource limit checks
    ├── explosions.js      # Wall/gate-blocked blast propagation, crate durability & BFS chain reactions
    ├── renderer.js        # DPR-aware Canvas renderer, offscreen terrain cache, HUD, high-contrast & perf overlay
    ├── game.js            # Main requestAnimationFrame loop, visibility auto-pause & round outcomes
    └── main.js            # DOM wiring, UI screen transitions, tutorial/settings/victory modals
```

### Developer Tools & Checks
- **In-Game Performance Diagnostics**: Press `F3` while playing or in menus to toggle FPS, frame/update/render timings, skipped idle renders, and terrain cache hit/rebuild counts.
- **Level Validation**: Open browser DevTools console and run `BombSweep.LevelRegistry.validateAll()` to inspect geometry/constraint checks across all 5 levels.

---

## Credits & Asset Licenses

- **Code & Game Architecture**: Original Bomb Sweep HTML5 Canvas & vanilla JS implementation (**MIT License**).
- **Audio Assets**: 100% original procedural waveforms and noise buffers synthesized live using the Web Audio API (`src/audio.js`). Zero third-party copyrighted audio assets.
- **Visual & Brand Assets**: Original HTML5 2D Canvas procedural tilework/sprites (`src/renderer.js`), inline SVG brand emblem and favicon (`index.html`), and native system monospace/sans-serif font stacks (`styles.css`). Zero external font, icon, or image dependencies.
