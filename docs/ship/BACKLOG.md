# NEON STRIDE — Ship Backlog

> **Re-read at the start of every iteration.** Reorder completely and prune obsolete items after every 5th-merge **Full Audit**.

---

## P0 — Blockers & Core Vertical Slice (Wave 1: Merges 1–5)

- [x] **Iter 01: Core Deterministic Physics & Ship Memory** *(Target: Technical / Perf, Core Experience)* — Completed in Iter 01 (`17/17` tests, Software Critic P1–P4 fixed).
- [ ] **Iter 02: Speed Cardio Rush & Headless AI Playtest/A-B Engine** *(Target: Modes, Technical / Perf, Core Experience)*
  - **Acceptance Criteria:** 90s 3-wave Cardio director with fairness-validated obstacles, 4 AI personas, invariant checks, `npm run playtest`, and `npm run ab-test` passing.
- [ ] **Iter 03: 3D Synthwave Renderer, Gesture Flow & Evidence Harness** *(Target: Visuals / Art, Lighting / Polish, First Five Minutes)*
  - **Acceptance Criteria:** Live 3D WebGL scene, articulated skater rig, pooled spark particles, aspect-compensated camera, Gesture Flow + Keyboard input, `scripts/capture-evidence.ts` + `scripts/stage-blind-ab.ts`, Baseline Audit `001` captured and scored by blind Art/Graphics/Playability critics.
- [ ] **Iter 04: 4-Layer Procedural Web Audio, DSP Analyzer & Modern Web UI Shell** *(Target: Audio / Feedback, Interface / UX)*
  - **Acceptance Criteria:** Zero-asset BPM synth + skate foley + `OfflineAudioContext` WAV capture, `scripts/analyze-audio.py` DSP report, Hub Carousel, `<dialog>` modals, `[popover="manual"]` toasts, Pause Motion toggle.
- [ ] **Iter 05: Release Debug-Strip Gate, Baseline Fixes & Full Audit #1** *(Target: All Dimensions)*
  - **Acceptance Criteria:** Prod `dist/` strips debug/agent hooks, `scripts/soak-release.ts` passes clean smoke soak, Full Audit #1 (5-critic panel + `AUDIT_REPORT.md` + `OWNER_PLAYTEST_NOTE.md`) completed, backlog reordered.

## P1 — Full 3-Mode Game, Controls, Progression & Viral Loops (Wave 2: Merges 6–10)

- [ ] **Iter 06:** Figure & Freestyle Jam mode (`48m x 34m` cyber rink, Floor Flow Ribbons, Axel/Salchow/Lutz jumps, Spotlight Spins, Finale Zone, 3-Judge reveal).
- [ ] **Iter 07:** Downhill Powerslide Bomb mode (`2,600m` mountain descent, >95 km/h aero tuck, banked switchbacks, glowing skid marks, slalom gates, jump shortcuts, sector splits).
- [ ] **Iter 08:** Tilt-to-Carve Gyro (`0°/90°/-90°/180°` screen orientation compensation, iOS permission prompt + fallback, calibration), Arcade Thumb Pads, mid-run Portrait↔Landscape rotation verification.
- [ ] **Iter 09:** `localStorage` Progression (`neon_stride_save_v1`), 4 unlockable 3D skate models, LED palettes, trails, live 3D Garage modal, Career modal, 8 Achievements, Export/Import/Reset.
- [ ] **Iter 10:** UTC Daily Challenges, `#ghost=` 10 Hz `deflate-raw` URL replays + live 3D Holo-Ghost, Web Share / Clipboard emoji scorecards + Full Audit #2.

## P2 — Kinesthetics, Art Direction, Audio Mastering, AI A/B Tuning & RC (Waves 3–4: Merges 11–20+)

- [ ] **Iter 11–15:** Skating feel & kinesthetics overhaul, paired-seed AI A/B balance tuning (`npm run ab-test`), Figure Jam diegetic landing arc, Synthwave art/lighting/silhouette polish, Audio mix mastering + Full Audit #3.
- [ ] **Iter 16–20+:** First-5-Minutes interactive gesture onboarding, critic-driven fixes & clutter cuts, frame-time/memory/chaos-fuzzer hardening, Full Audit #4 (and #5 if needed for `2/2` consecutive passing Full Audits) → RC tag `rc-v1.0.0`.

## Cut / Deferred (Do Not Build Until Ship Gates Pass)

- Backend leaderboards / user accounts (deliberately zero-backend viral architecture).

## Completed

- *(Move shipped items here with PR #, Audit #, and concise measured delta.)*
