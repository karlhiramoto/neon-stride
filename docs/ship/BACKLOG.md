# NEON STRIDE — Ship Backlog

> **Re-read at the start of every iteration.** Reordered after **Full Audit #2** (`Audit 008`, Merge #10).

---

## P0 — Wave 3: VFX/Lighting/Grounding, Balance, Arena & Audio Mastering (Merges 11–15)

- [ ] **Iter 11: World Grounding, Skater Rim-Light, Tapered Ribbons & Speed VFX** *(Fixes FA#2 Art `6.0` & Graphics `4.8` Dealbreakers)*
  - Cut discrete magenta "railroad-tie" plank skids → continuous tapered alpha-fading plasma ribbons; thin additive sparks + radial speed/wind streaks (`>=110 km/h`); Snap Boost shockwave/FOV kick; directional launch chevrons & soft contact shadows/AO on cones, gates, ramps & skater; **rim/key fill light lifting dark-on-dark skater & mountain silhouettes (`28–31%` crushed blacks)**; extend road mesh behind `s=0` (`-30m`); move `Pause Motion` pill from mobile hub header into Pause/Settings modal.
- [ ] **Iter 12: Paired-Seed AI A/B Balance Tuning & Live Cardio BPM HUD** *(Fixes FA#2 Playability Dealbreaker)*
  - Run `npm run ab-test` (`25` seeds × `4` personas × all `3` modes): fix **Cardio `skilled 50%` survival inversion & `drone` hotspot**, widen **Figure `skilled 26.46` vs `pro 26.56`** separation, add **Downhill DNF timer**, fix powerslide edge overhang (`lat=4.95`) & `-57%` speed drop (`79→34 km/h`), add Duck hint chip + `CHECKPOINT` label on Downhill timer, live `cardioBpm` + Target Zone badge, unify `CARDIO PB: —` when unplayed.
- [ ] **Iter 13: Figure Jam Skyline, Arena Architecture & Landing Ring** *(Target: Art, Graphics, Core Experience)*
  - Replace empty magenta sky slab with stadium skyline/sun horizon, remove lone cyan pole & blurry pink beam smear, simplify overlapping rink floor cues, add diegetic mid-air landing alignment ring & pass `ghostState.pose` to `GhostSkaterMesh`.
- [ ] **Iter 14: Selective Neon Bloom, Distance Fog & Roadside Parallax** *(Target: Lighting/Polish `>= 8`, Art `>= 7`)*
  - Real glowing halos on gates/rails/sun/skids while keeping `#FFFFFF` clip `< 0.5%`; horizon atmospheric fog fading distant curving track cleanly off the sun; styled bevelled emissive roadside light poles/palm silhouettes on plinths for crisp speed parallax.
- [ ] **Iter 15: Audio Mix Mastering & Full Audit #3** *(Fixes FA#2 Audio Dealbreaker `3.5/10`)*
  - Unified live/offline `buildMasterGraph()`; delete full-band 11 ms Haas `rDelay`; `<150 Hz` mono (`corr >= +0.98`), stereo `>250 Hz` (`corr +0.35..+0.80`); makeup gain + true-peak limiter (**`-14..-16 LUFS`**, **`<= -1.0 dBTP`**, crest `6–11 dB`); noise snare + metallic FM hats (fix dead `step % 4 === 2` branch); warm pad + kick sidechain (`boundaryRmsDipDb >= -12 dB`, `seamSlopeRatio <= 1.5`); fix step-29 `Bb1`/`E4` tritone clash; `ctx.currentTime` lookahead clock. Run **Full Audit #3** (5-critic panel vs FA#2 `008`).

## P1 — Onboarding, Polish, Perf & RC Hardening (Wave 4: Merges 16–20+)

- [ ] **Iter 16:** First-5-Minutes interactive gesture onboarding cues + `<100ms` retry polish.
- [ ] **Iter 17–18:** Critic-driven weakest-dimension deep fixes & clutter cuts (3-Attempt Stall-Break Rule).
- [ ] **Iter 19:** Perf/load-time pass, 50-seed `chaos_fuzzer` sweep, Release security audit, **300s full Release soak** (`soakTier: "full"`).
- [ ] **Iter 20+:** **Full Audit #4** (continue to `#25` if needed) until **`>= 20` merges** AND **`2/2` consecutive Full Audits passing ALL Ship Gates** → tag `rc-v1.0.0`.

## Cut / Deferred (Do Not Build Until Ship Gates Pass)

- Backend leaderboards / user accounts (deliberately zero-backend viral architecture).

## Completed (Waves 1–2: Merges 1–10)

- [x] **Iter 01 (`PR #1`):** Pure 60 Hz physics, `TrackSpline`, `TuningConfig`, ship memory (`17/17` tests).
- [x] **Iter 02 (`PR #2`):** `SpeedCardioMode`, 4 AI personas, `HeadlessSimulator`, `ABTestRunner` (`24/24` tests, `Composite 88/100`).
- [x] **Iter 03 (`PR #3`, `Audit 001`):** 3D Synthwave baseline, Gesture Flow, evidence harness (Art `3.0`, Graphics `4.0`, Playability `4.2`).
- [x] **Iter 04 (`PR #4`, `Audit 002`):** Web Audio, Modern Web UI shell, bloom/grounding overhaul (`0.00%` clip, 3–0 win).
- [x] **Iter 05 (`PR #5`, `Full Audit #1` / `Audit 003`):** Single-card hub cleanup, `soak-release.ts` hardening, 5-critic panel vs `001`.
- [x] **Iter 06 (`PR #6`, `Audit 004`):** `FigureFreestyleMode` (75s cyber rink, 3-judge reveal), `capture-evidence.ts --audit` guard (3–0 R2 win).
- [x] **Iter 07 (`PR #7`, `Audit 005`):** `DownhillBombMode` (2,600m `-12.5°`), full 3-mode Hub, bare monoliths cut (3–0 R2 win).
- [x] **Iter 08 (`PR #8`, `Audit 006`):** `TiltController` (`0°/90°/-90°/180°`), Arcade Thumb Pads, Figure spin pads (3–0 win).
- [x] **Iter 09 (`PR #9`, `Audit 007`):** `ProgressionStore`, live 3D Skate Garage (`2×2` + swatches/specs), Career (8 Ach + backup drawer), `audio.setSkateStyle()` (3–0 R2 win).
- [x] **Iter 10 (`PR #10`, `Full Audit #2` / `Audit 008`):** `DailyChallenge`, `GhostCodec` (`deflate-raw` `#ghost=v1...`, bomb/non-finite/async guards), `ShareCard` (`AbortError`-safe), `42/42` tests, `25s` soak PASS (`-9.37 MB/min`), **5-critic panel vs FA#1 (`003`)**: Art `6.0`, Graphics `4.8` (`coldLoad 1709ms`), Playability `7.0`, Audio `3.5`, Software/QA `9.0/10`.
