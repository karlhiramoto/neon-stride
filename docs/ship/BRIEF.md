# NEON STRIDE — Ship Brief

> Re-read at the start of every iteration and after any context compaction or restart.

## Mission

Ship **NEON STRIDE**, a mobile-first, instant-play 3D Retro Synthwave browser rollerblading & skating arcade game with three distinct mini-games (*Speed Cardio Rush*, *Figure & Freestyle Jam*, *Downhill Powerslide Bomb*), seamless Portrait/Landscape rotation with Gesture/Tilt/Pad controls, resilient `localStorage` progression, serverless Daily Challenges & `#ghost=` 3D replays, and a dual-layer AI playtesting + paired-seed A/B self-improvement engine. "Ready to recommend" means strangers on phone or desktop immediately enjoy carving, jumping, powersliding, and beating their ghost with zero clutter or rough edges.

## Current Baseline Snapshot

| Dimension | Today (Iter 01 Start) | What Good Looks Like (Gate 7–8+) |
| --- | --- | --- |
| Core Experience (Fun & Feel) | Pure 60 Hz physics under construction | Tight carving, punchy Snap Boosts, thrilling near-misses, readable rhythm/tricks |
| Visuals / Art Direction | Not rendered yet | Cohesive Retro Synthwave silhouettes, clear figure-ground separation, legible hazards |
| Lighting / Polish / VFX | Not rendered yet | Adaptive bloom, directional urethane sparks, skid marks, speedlines, clean shaders |
| Audio / Feedback | Not synthesized yet | Punchy 4-layer BPM synthwave groove + roll/screech foley (`-14..-16 LUFS`, `<= -1 dBTP`) |
| Interface / Mobile UX & A11y | Not built yet | Seamless `390x844` Portrait & `844x390` Landscape reflow, Modern Web Guidance dialogs/toasts/carousel |
| Modes, Progression & Viral | Core types only | 3 distinct modes, `localStorage` garage (4 skates, 8 achievements), UTC Daily, `#ghost=` 3D replay |
| Technical / Performance & QA | Toolchain bootstrap | `p95 <= 16.6 ms`, `0` console/WebGL/oracle errors, `0` headless safety violations across 4 AI personas |
| First Five Minutes | Not built yet | Zero-friction tap-to-skate, intuitive gesture cue, instant `<100ms` retry |

## First Target Slice

Speed Cardio Rush end-to-end playable in-browser (Hub → Tap Play → 90s 3-wave rhythm skating with Gesture Flow + Keyboard → Audio + VFX → Post-run summary & instant retry), captured cleanly across Portrait, Landscape, and Desktop viewports before expanding to Figure & Freestyle Jam, Downhill Powerslide Bomb, Tilt-to-Carve, Garage Progression, and Viral Ghosts.

## Iteration Cadence

1. Re-read `docs/ship/BRIEF.md`, `SCORECARD.md`, `BACKLOG.md`, and recent `DECISIONS.md`.
2. Choose 1–2 highest-leverage changes targeting the weakest gated dimension.
3. Build in an isolated git worktree on `feat/iter-<NN>-<slug>` synced from `origin/main`.
4. Run `typecheck`, `lint`, `test`, clean Release `build`, and (from Iter 02+) `npm run playtest`.
5. Run independent **Software Critic** pre-commit review (`[P#][S#]` tags).
6. Capture reproducible evidence pack in `artifacts/ship-audits/<NNN>/` in the main checkout (from Iter 03+).
7. Self-inspect captures, motion strips, audio DSP JSON, logs, and playtest metrics.
8. Run **blind fresh-context shuffled A/B critics** (**Art**, **Graphics**, **Playability** on normal merges; add **Audio** & **Software/QA** on every 5th-merge Full Audit); hold and rework on splits or regressions.
9. Push branch, open PR, squash-merge to `main`, remove worktree, update `docs/ship/`, check disk (`>= 10 GiB`).

Run a **Full Audit** every **5th merge** (`#5, #10, #15, #20`, and `#25` if needed) comparing against the previous Full Audit.

## Evidence Requirements

- Fixed-seed multi-viewport PNG stills (`390x844` Portrait, `844x390` Landscape, `1280x800` Desktop) with verified PNG `IHDR` dimensions in `manifest.json`.
- 6-frame consecutive motion sequences for core verbs (Powerslide → Snap Boost, Jump → Spin → Stomp, Near-Miss, Mid-Run Portrait → Landscape Rotation).
- Runtime Web Audio `OfflineAudioContext` WAV captures + DSP diagnostics (`LUFS`, `dBTP`, clipping, silence gaps, stereo correlation, spectral bands, honest loop-seam metrics).
- Same-tick visual + JSON state parity snapshots (HUD/score/shields/progression/`#ghost=` playback).
- Capture-overhead-free steady-state performance metrics (`coldLoadMs`, `p50Ms`, `p95Ms`, `worstHitchMs`, `peakHeapMB`, `0` console/WebGL errors).
- Headless AI playtest summaries across all 4 personas (`casual_novice`, `skilled_arcade`, `pro_speedrunner`, `chaos_fuzzer`) plus paired-seed `ab-test` reports on tuning changes.

## Critique Rules

- Fresh-context strictly read-only critics with **anonymized evidence + rubric + external references only** (zero diff/effort/hypothesis leakage).
- Shuffle `Alpha`/`Beta` labels oppositely across critics.
- Critics on normal merges (Iter 03+): **Art Critic**, **Graphics Critic**, **Playability Critic** (+ pre-commit **Software Critic**).
- Critics on Every-5th-Merge Full Audits: **Art**, **Graphics**, **Playability**, **Audio**, and **Software/QA** Critics.
- Anchored 1–10 scale: **2** broken/absent · **4** prototype · **6** competent indie/MVP · **8** paid-product launch quality · **10** best in class.
- Tag subjective fun/feel/audio taste scores as `Estimate` until owner playtest feedback arrives.
- **3-Attempt Stall-Break Rule:** Pivot underlying approach if a dimension does not move after 3 attempts (record in `DECISIONS.md`).

## Assets & Licensing

- Public GitHub repo (`karlhiramoto/neon-stride`): **100% original procedural 3D meshes, custom GLSL shaders, procedural Web Audio synthesis, and MIT runtime packages** (`three`, `@oddbird/popover-polyfill`).
- Record every runtime/third-party dependency in `docs/ship/ASSET_LICENSES.md`.

## Constraints

- **Target hardware / runtime:** Modern mobile Safari/Chrome & desktop browsers; local macOS verification via Google Chrome + `playwright-core` (no extra Chromium download).
- **Performance target:** Clean steady-state `p95 <= 16.6 ms` (60 FPS target) with adaptive mobile bloom.
- **Disk budget:** Keep at least `10 GiB` free (currently `19 GiB` free); symlink `node_modules` into worktrees; prune finished worktrees immediately; never delete `artifacts/ship-audits/<NNN>/`.
- **Security / Release hygiene:** Gate `window.__NEON_STRIDE_AGENT__` and `?autopilot=` behind `import.meta.env.DEV || import.meta.env.VITE_AUDIT_MODE === '1'` so clean `npm run build` (`dist/`) strips all debug endpoints.

## Only the Owner Can Do These

- Real physical phone playtest over HTTPS (iOS/Android `DeviceOrientationEvent` Tilt-to-Carve permission, haptics, subjective fun/feel ratings).
- Custom domain / public hosting deployment (e.g., GitHub Pages, Vercel, Cloudflare Pages) if desired.
- Final public launch sign-off after RC tag.

## Ship Gates (Must Hold in 2 Consecutive Full Audits & Total Merges >= 20)

- [ ] Total PR-gated ship merges `>= 20`.
- [ ] Every dimension scores `>= 7`, and hero dimensions (`Core Experience`, `Lighting / Polish`, `Audio / Feedback`, `First Five Minutes`) score `>= 8`.
- [ ] Cold-start run completes all 3 modes across Portrait, Landscape, and Desktop without debug tools or blockers.
- [ ] Progression (`localStorage` credits, 4 skates, palettes, trails, 8 achievements, 30-day Daily streaks), Pause/Settings, Export/Import/Reset, and `#ghost=` 3D replay work end-to-end.
- [ ] Clean Release (`dist/`) build passes Full Audit soak test crash-free with `debugHooksExposed: false`, `0` console/WebGL errors, and `p95 <= 16.6 ms`.
- [ ] All Vitest unit/integration tests pass, `0` headless AI invariant violations across 4 personas, and all deps logged in `ASSET_LICENSES.md`.

## Owner Decisions Addendum

- **2026-12-29:** User authorized `/goal` unattended execution for `20+` iterations against `git@github.com:karlhiramoto/neon-stride.git`, explicitly requiring **Art Critics**, **Graphics Critics**, **Playability Critics**, alongside **Software Critics**.
