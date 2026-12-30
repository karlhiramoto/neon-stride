# NEON STRIDE

A mobile-first, instant-play 3D Retro Synthwave browser rollerblading and skating arcade game built with **TypeScript**, **Three.js**, **Vite**, and procedural **Web Audio**. Includes a pure 60 Hz deterministic simulation engine for headless AI playtesting and paired-seed A/B balance tuning.

**[Play Live on GitHub Pages](https://karlhiramoto.github.io/neon-stride/)**

---

## Game Modes

| Mode | Format | Core Mechanics |
| --- | --- | --- |
| **Speed Cardio Rush** | 90s · 3 BPM waves (`118 → 132 → 146 BPM`) | Rhythm Double-Push cadence, `^ ^ ^` pass-through beat gates, obsidian-framed overhead duck bars, hazard-striped low jump bars, oscillating drones, jump ramps, near-miss chains, and hairpin Powerslide → Snap Boosts with 3 energy shields. |
| **Figure & Freestyle Jam** | 75s · Open `48m × 34m` cyber rink | Trace glowing Floor Flow Ribbons, launch `360°`/`540°+` Axel jump-spins off Launch Arcs, spin inside spotlight rings, hit the final-10s Powerslide Finale Stop, and score on a 3-Judge (`3.0–30.0`, `C`–`S+`) panel with `NEXT RANK` feedback. |
| **Downhill Powerslide Bomb** | `2,600m` mountain descent (`165s` DNF cap) | High-speed banked canyon highway, aero-tuck straights, spark-throwing switchback powerslides, glowing urethane skid marks, slalom gates (`-0.4s` time bonus), shortcut ramps, `90m` turn warnings, and 3 sector splits. |

---

## Controls

Runs natively in both **Portrait** (`390×844`) and **Landscape** (`844×390`) with mid-run rotation reflow and aspect-aware camera FOV compensation. Switch mobile control schemes anytime in the **Pause** modal.

### Mobile Control Schemes

- **Gesture Flow *(Default — zero permissions)*:** Horizontal drag to carve (and flick left/right mid-air to spin), **Swipe Up** to Jump/Ollie, **Swipe Down & Hold** to Powerslide (release at high charge for **Snap Boost**), and **Quick Tap** on the beat for Double-Push.
- **Tilt-to-Carve:** Gyro steering via `DeviceOrientationEvent` compensated across `0° / 90° / -90° / 180°` screen orientations, with 1-tap neutral calibration and sensitivity adjustment. On iOS 13+, browser sensor permission requires HTTPS and an explicit user tap (falls back cleanly to Gesture Flow if denied or unsupported).
- **Arcade Thumb Pads:** Multi-touch `≥ 48×48px` safe-area-padded buttons (`◀`, `▶`, `SLIDE`, `PUSH`, `JUMP`, plus `DUCK` in Cardio/Downhill or `↺` / `↻` spin pads in Figure mode).

### Desktop Keyboard

| Key(s) | Action |
| --- | --- |
| `A` / `D` or `←` / `→` | Carve left / right |
| `Space`, `W`, or `↑` | Jump / Ollie |
| `Shift`, `S`, or `↓` | Powerslide (charge → release for **Snap Boost**) |
| `C` | Duck / Aero Tuck |
| `Q` / `E` | Spin left / right (mid-air & Figure spotlight rings) |
| `F` or `Enter` | Rhythm Double-Push (tap on beat) |
| `R` | Restart run |
| `P` or `Esc` | Pause / Settings |

---

## Progression, Accessibility & Social Features

- **Resilient `localStorage` Save (`neon_stride_save_v1`):** Persists Neon Credits, unlocks, personal bests, PB ghosts, 30-day UTC Daily Challenge history, streaks, career stats, achievements, and preferences — with corruption recovery and in-memory fallback.
- **Fair-Play Skate Garage:** Live 3D rotating showcase with **4 skate models** (*Urban Inline*, *3-Wheel Speed*, *Retro Quads*, *Cyber Blades*), **4 LED palettes**, and **4 trail styles**. Physics remain normalized across all cosmetics so Daily Challenges and Ghost Replays stay fair.
- **Career & Achievements:** Lifetime career counters, **8 unlockable achievements** granting bonus Neon Credits, and a collapsible **Save Data & Backup** drawer (`Export Save`, `Import Save`, and `Reset Data` with confirmation).
- **Serverless Viral Hooks:** Deterministic UTC **Daily Challenge** seeds, **10 Hz `deflate-raw` URL ghost replays** (`#ghost=...`) rendered as a 3D holographic rival skater (with proximity fade when close to the player), and 1-click **Emoji Scorecard** sharing via Web Share API / Clipboard fallback.
- **Accessibility & Audio:** Persisted **Reduced Motion** toggle (`aria-pressed`, respects `prefers-reduced-motion`), audio volume/mute controls, procedural 4-layer BPM-synced Web Audio synth + skating foley, and mobile haptics.

---

## Getting Started

### Prerequisites

- **Node.js 24+** and **npm** (matching CI in [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

### Local Development

```bash
npm ci
npm run dev
```

### Build & Preview Production Release

```bash
npm run build
npm run preview
```

### Available npm Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start local Vite dev server with live debug/autopilot tools enabled. |
| `npm run build` | Build clean production Release bundle into `dist/` (debug hooks stripped). |
| `npm run build:audit` | Build audit bundle into `dist-audit/` with `VITE_AUDIT_MODE=1` (enables headless evidence/autopilot hooks). |
| `npm run preview` | Preview the built `dist/` bundle locally. |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`). |
| `npm run lint` | Run ESLint across `src/`, `tests/`, and `scripts/`. |
| `npm test` | Run Vitest unit and integration test suite. |
| `npm run playtest` | Run headless 60 Hz multi-persona AI playtest batch (`tsx scripts/playtest.ts run`). |
| `npm run ab-test` | Run paired-seed A/B tuning experiment (`tsx scripts/playtest.ts ab`). |

---

## AI Playtesting & Paired-Seed A/B Engine

All physics, pacing, obstacle, and scoring parameters live in a typed JSON `TuningConfig` (`src/game/core/TuningConfig.ts`). Because the simulation has zero DOM or Three.js dependencies, the exact same 60 Hz loop runs in Node.js across four deterministic bot personas:

- `casual_novice` — ~233ms reaction delay, imperfect steering/beat accuracy, minimal slide chaining.
- `skilled_arcade` — ~100ms reaction delay, reliable obstacle dodging, powerslides, and `360°` jumps.
- `pro_speedrunner` — ~33ms reaction delay, aero-tucking, pylon near-miss grazing, slalom lines, and `540°+` launches.
- `chaos_fuzzer` — Seeded adversarial fuzzer verifying zero NaN, OOB, soft-lock, or impossible-geometry violations.

### CLI Examples

```bash
# Run headless playtest across all 3 modes (default: 15 seeds x 4 personas)
npm run playtest -- --seeds 25 --modes cardio,figure,downhill --out reports/playtest.json

# Run a headless playtest with a custom tuning patch JSON (merged onto defaults)
npm run playtest -- --tuning experiments/tune-iter12.json --seeds 15

# Run a paired-seed A/B comparison (computes Cohen's d, 95% bootstrap CI & KEEP/REJECT/ITERATE)
npm run ab-test -- --baseline default --candidate experiments/tune-v2.json --seeds 25 --out reports/ab-report.md
```

**Supported flags (`scripts/playtest.ts`):**
- `--seeds <1..200>` (default `15`)
- `--modes <comma-separated>` (`cardio`, `figure`, `downhill`; defaults to all registered modes)
- `--tuning <default|path.json>` (`run` command)
- `--baseline <default|path.json>` & `--candidate <default|path.json>` (`ab` command; defaults to `default` vs `experiments/tune-v2.json`)
- `--out <path>` (writes JSON for `run`, or Markdown + companion `.json` when ending in `.md` for `ab`)

### Live Browser Autopilot & Tuning Params

- **`?seed=<number>`** — Override the run PRNG seed.
- **`?variant=<base64url-json>`** — Apply a strictly sanitized URL-safe base64url partial `TuningConfig` patch (`-`/`_`, optional `=` padding, ≤ 4,096 chars; runs are tagged experimental so they never pollute Daily Challenge history or PB ghosts).
- **`?autopilot=<persona>`** *(dev & `build:audit` only)* — Auto-starts Speed Cardio Rush driven by any of the 4 bot personas (`casual_novice`, `skilled_arcade`, `pro_speedrunner`, `chaos_fuzzer`) and stays active if you switch modes. Production `dist/` builds strip all debug/autopilot hooks, enforced automatically by CI.

---

## Project Architecture

```text
.
├── .github/workflows/
│   ├── ci.yml                  # PR verification: typecheck, lint, test, build & Release zero-leak check
│   └── deploy-pages.yml        # Auto-deploys main to GitHub Pages
├── docs/ship/                  # Living ship memory (BRIEF, SCORECARD, BACKLOG, DECISIONS, ASSET_LICENSES)
├── experiments/                # Sample TuningConfig patch JSONs for A/B sweeps
├── scripts/
│   ├── playtest.ts             # Headless AI playtest & paired-seed A/B CLI
│   ├── capture-evidence.ts     # Multi-viewport Playwright screenshot, perf & audio pack capture
│   ├── soak-release.ts         # Clean Release build soak test (heap slope, debug-hook check)
│   ├── stage-blind-ab.ts       # Blind shuffled A/B pack stager
│   └── analyze-audio.py        # Offline audio DSP diagnostics helper
├── src/
│   ├── game/
│   │   ├── core/               # Pure 60 Hz deterministic physics, TrackSpline, PRNG, TuningConfig
│   │   ├── modes/              # SpeedCardioMode, FigureFreestyleMode, DownhillBombMode
│   │   ├── playtest/           # BotPolicies, HeadlessSimulator, TelemetryMetrics, ABTestRunner
│   │   ├── input/              # InputManager (Gesture/Pads/Keyboard) & TiltController (Gyro)
│   │   ├── render/             # SynthwaveScene, SkaterMesh, ParticleSystem, CameraRig
│   │   ├── audio/              # 4-layer procedural Web Audio engine & offline WAV renderer
│   │   ├── social/             # ProgressionStore, DailyChallenge, GhostCodec, ShareCard
│   │   └── GameController.ts   # Fixed-timestep loop, UI orchestration & DEV/AUDIT-gated hooks
│   ├── ui/                     # DialogHelpers, ModeCarousel, ToastManager
│   └── styles/main.css         # Responsive Portrait/Landscape synthwave UI & safe-area styling
├── tests/                      # Vitest suites (PRNG, physics, spline, modes, ghost, progression, tilt, playtest)
├── index.html
├── vite.config.ts
└── LICENSE                     # Apache-2.0
```

---

## Documentation & Licensing

- **Live Deployment:** [https://karlhiramoto.github.io/neon-stride/](https://karlhiramoto.github.io/neon-stride/)
- **Ship Brief & Gates:** [`docs/ship/BRIEF.md`](docs/ship/BRIEF.md)
- **Scorecard & Audit History:** [`docs/ship/SCORECARD.md`](docs/ship/SCORECARD.md)
- **Backlog:** [`docs/ship/BACKLOG.md`](docs/ship/BACKLOG.md)
- **Architecture Decision Records (ADRs):** [`docs/ship/DECISIONS.md`](docs/ship/DECISIONS.md)
- **Third-Party Asset & Dependency Licenses:** [`docs/ship/ASSET_LICENSES.md`](docs/ship/ASSET_LICENSES.md)

### CI & Deployment

- **Pull Requests ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):** Runs `typecheck`, `lint`, `test`, `build`, and a strict **Release zero-leak check** confirming `dist/` contains no debug/autopilot hooks.
- **GitHub Pages ([`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)):** Automatically verifies, builds (with `VITE_BASE_PATH`), and deploys pushes to `main` to [`https://karlhiramoto.github.io/neon-stride/`](https://karlhiramoto.github.io/neon-stride/).

## License

Original code, procedural 3D geometry, shaders, and Web Audio synthesis are licensed under the **Apache License 2.0** — see [`LICENSE`](LICENSE). Third-party runtime dependencies (`three`, `@oddbird/popover-polyfill`) are documented in [`docs/ship/ASSET_LICENSES.md`](docs/ship/ASSET_LICENSES.md).
