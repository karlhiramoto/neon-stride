# NEON STRIDE — Ship Backlog

> **Re-read at the start of every iteration.** Reordered after **Full Audit #1** (`Audit 003`, Merge #5).

---

## P1 — Full 3-Mode Game, Mobile Controls, Progression & Viral Loops (Wave 2: Merges 6–10)

- [x] **Iter 06 (`PR #6`, `Audit 004`):** `FigureFreestyleMode` (75s cyber rink, ribbons, jump-spin arcs, spotlights, finale stop, 3-judge flip reveal), 2-mode `ModeCarousel`, R1 split-verdict rework, **3–0 blind R2 A/B win over `003`**.
- [x] **Iter 07 (`PR #7`, `Audit 005`):** `DownhillBombMode` (2,600m `-12.5°` canyon descent, slalom `-0.4s`, shortcut ramps, 90m turn warnings, 3 monotonic splits), full 3-mode Hub, bare monoliths cut, grounded canyon mountains, **3–0 blind R2 A/B win over `004`** (Graphics cracked `6.04`!).
- [x] **Iter 08 (`PR #8`, `Audit 006`):** `TiltController` (`0°/90°/-90°/180°`, iOS permission + race guard, 1-tap calibration), `>=48–52px` Arcade Thumb Pads + Figure spin pads, Pause control selector, `32/32` tests, **3–0 blind A/B win over `005`**.
- [x] **Iter 09 (`PR #9`, `Audit 007`):** `ProgressionStore` (`neon_stride_save_v1`, atomic unlock/equip, full `experimental` isolation, strict UTC/bounds sanitization), live 3D rotating Skate Garage `<dialog>` (`2×2` cards + swatches + specs + full 3/4 view), Career `<dialog>` (8 achievements + collapsed Save Data drawer), `audio.setSkateStyle()` wired, `37/37` tests, **3–0 blind R2 A/B win over `006`**.
- [ ] **Iter 10: UTC Daily Challenge, `#ghost=` 3D Replay & Full Audit #2** *(Target: Modes/Viral, UI Polish, All Dimensions)*
  - `src/game/social/{DailyChallenge,GhostCodec,ShareCard}.ts` (UTC Daily, 10 Hz `deflate-raw` `#ghost=v1...` with 16 KB guard, live 3D `GhostSkaterMesh`, Web Share / Clipboard emoji cards), `tests/ghost.test.ts`, Release soak, **Full Audit #2** (5-critic panel vs FA#1 `003`), `AUDIT_REPORT.md` + `OWNER_PLAYTEST_NOTE.md`.
  - Sweep Iter 09 R2 nits: high-opacity Career modal scrim (zero hub bleed-through), `—` for unplayed `Figure PB`, `4×2` achievement grid (no orphan slot), concise 1-line Garage kicker + accurate cyan/lime swatch colors + locked dimming, `844×390` landscape `WARMUP`/`PERFECT GATE!` clearance, capture post-run Results still.

## P0 (Post-FA#1 Defect Queue) — Kinesthetics, Art, Audio Mastering & Balance (Wave 3: Merges 11–15)

- [ ] **Iter 11: World Grounding, Silhouettes & Boost VFX** *(Fixes FA#1 Art & Graphics Dealbreakers)*
  - Extend track mesh behind `s=0` (`-30m`) to eliminate abrupt horizontal cut on Hub screens; replace bare rectangular prism monoliths with segmented glowing streetlights/EQ pylons on plinths; upgrade skater rig silhouette & pose kinesthetics; replace discrete magenta "ladder-rung" skid bars with continuous tapered plasma ribbons + soft additive sparks + Snap Boost speedlines/shockwave.
- [ ] **Iter 12: Paired-Seed AI A/B Balance Tuning & Live Cardio HUD** *(Fixes FA#1 Playability Dealbreaker)*
  - Run `npm run ab-test` (`25` seeds × `4` personas × all `3` modes): fix `drone` collision hotspot (`skilled 0.70 < novice 0.80` inversion), tune `flowFillMultiplier` (`67% → 20–42%`), reduce post-boost velocity decay slightly, surface live `cardioBpm` + Target Zone badge (and unify `Ollie`/`Jump` wording), adjust rotated-landscape HUD spacing above sun rim.
- [ ] **Iter 13: Figure Jam Diegetic Landing Arc & Rink Camera Polish** *(Target: Core Experience, First Five Minutes)*
  - Mid-air landing alignment ring, enhanced rink overview camera, ribbon magnet feel.
- [ ] **Iter 14: Synthwave Lighting/Bloom Sweet Spot & Atmosphere** *(Target: Lighting/Polish, Art)*
  - Restore soft neon halation on rails/sun/gates while keeping `#FFFFFF` clip `< 0.5%`, add layered mountain ridges & horizon atmospheric haze, sharpen drone telegraphing.
- [ ] **Iter 15: Audio Mix Mastering & Full Audit #3** *(Fixes FA#1 Audio Dealbreaker `4.0/10`)*
  - Delete full-band 11 ms Haas `rDelay`; keep `<150 Hz` mono, stereo width `>200 Hz` (`corr +0.35..+0.80`); add makeup gain + limiter to **`-14..-16 LUFS` / `<= -1.0 dBTP`**; unify live/offline bus; noise snare/hats + sustained chord pad + kick sidechain; fix step-29 `Bb1`/`E4` tritone clash; Web Audio lookahead clock + `onended` disconnects + crossfaded noise buffer; audit live-matched music+foley+SFX stress clip. Run **Full Audit #3** (5-critic panel vs FA#2).

## P2 — Onboarding, Polish, Perf & RC Hardening (Wave 4: Merges 16–20+)

- [ ] **Iter 16:** First-5-Minutes interactive gesture onboarding cues + `<100ms` retry flow.
- [ ] **Iter 17–18:** Critic-driven weakest-dimension deep fixes & clutter cuts (3-Attempt Stall-Break Rule).
- [ ] **Iter 19:** Perf/load-time pass (`coldLoadMs` `3549ms → <2000ms`), memory leak check, 50-seed `chaos_fuzzer` sweep, Release security audit.
- [ ] **Iter 20+:** **Full Audit #4** (continue to `#25` if needed) until **`>= 20` merges** AND **`2/2` consecutive Full Audits passing ALL Ship Gates** → tag `rc-v1.0.0`.

## Cut / Deferred (Do Not Build Until Ship Gates Pass)

- Backend leaderboards / user accounts (deliberately zero-backend viral architecture).

## Completed (Wave 1: Merges 1–5)

- [x] **Iter 01 (`PR #1`):** Core deterministic 60 Hz physics, `TrackSpline`, `TuningConfig`, ship memory (`17/17` tests).
- [x] **Iter 02 (`PR #2`):** `SpeedCardioMode`, 4 AI personas, `HeadlessSimulator`, `ABTestRunner`, `scripts/playtest.ts` (`24/24` tests, `Composite 88/100`).
- [x] **Iter 03 (`PR #3`, `Audit 001`):** 3D Synthwave renderer, Gesture Flow, Playwright-core/Chrome evidence harness (Baseline: Art `3.0`, Graphics `4.0`, Playability `4.2`).
- [x] **Iter 04 (`PR #4`, `Audit 002`):** 4-layer procedural Web Audio + DSP analyzer, Modern Web Guidance UI shell, bloom/grounding overhaul (3–0 blind A/B win, `0.00%` white clip).
- [x] **Iter 05 (`PR #5`, `Full Audit #1` / `Audit 003`):** Single-card hub cleanup, `"Pause Motion"`, mobile touch hints, bloom halo, grounded EQ towers, hardened `soak-release.ts` (`25s` smoke soak PASS, `debugHooksExposed: false`, `0` errors), 5-critic panel + `AUDIT_REPORT.md` + `OWNER_PLAYTEST_NOTE.md`.
