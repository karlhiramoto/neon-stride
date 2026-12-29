# NEON STRIDE — Ship Backlog

> **Re-read at the start of every iteration.** Reorder completely and prune obsolete items after every 5th-merge **Full Audit**.

---

## P0 — Blockers & Core Vertical Slice (Wave 1: Merges 1–5)

- [x] **Iter 01: Core Deterministic Physics & Ship Memory** *(Target: Technical / Perf, Core Experience)* — Completed in Iter 01 (`17/17` tests, Software Critic P1–P4 fixed).
- [x] **Iter 02: Speed Cardio Rush & Headless AI Playtest/A-B Engine** *(Target: Modes, Technical / Perf, Core Experience)* — Completed in Iter 02 (`24/24` tests, `Composite 88/100`, `0` violations, Software Critic P1–P4 fixed).
- [x] **Iter 03: 3D Synthwave Renderer, Gesture Flow & Evidence Harness** *(Target: Visuals / Art, Lighting / Polish, First Five Minutes)* — Completed in Iter 03 (`Audit 001`: 12 IHDR-verified PNGs, `0` console/WebGL errors, debug hooks stripped from `dist/`, Software Critic P1–P4 fixed; baseline scores **Art 3.0 / Graphics 4.0 / Playability 4.2**).
- [ ] **Iter 04: 4-Layer Procedural Web Audio, DSP Analyzer, Visual/Bloom Overhaul & Modern Web UI Shell** *(Target: Audio 0->8, Art 3->6+, Graphics 4->6+, Playability 4.2->6+)*
  - **Acceptance Criteria:**
    - Calibrate sun shader & `UnrealBloomPass` threshold so pure-white clipping drops from `5.5–8.5%` to `< 1%`.
    - Add dark synthwave horizon grid ground plane grounding mountains (zero floating pink void gaps).
    - Replace blocky sky stars, harsh left-rail cyan glare wash, and stair-step opaque pink skid quads with crisp circles, tight rail stroke, glowing ribbons + bright sparks, brighter skater jacket + contact shadow.
    - Fix yellow callout contrast (dark pill + clear of sun), same-tick callout sync, cut ambiguous `cardioBpm` readout, fix Portrait Hub & Landscape framing.
    - Boost **Snap Boost** payoff well **above** cruise speed with clear FOV punch & speed streaks.
    - Implement `AudioEngine.ts` (4-layer BPM synth + skate foley + `OfflineAudioContext` WAV render) + `scripts/analyze-audio.py` DSP analyzer.
    - Implement Modern Web Guidance `<dialog>` modals (`DialogHelpers.ts`), `[popover="manual"]` toasts (`ToastManager.ts`), and accessible `ModeCarousel.ts`.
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
