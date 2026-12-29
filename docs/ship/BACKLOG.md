# NEON STRIDE — Ship Backlog

> **Re-read at the start of every iteration.** Reordered after **Full Audit #3** (`Audit 013`, Merge #15).

---

## P0 — Wave 4: Pushing All 8 Dimensions Past Ship Gates (Merges 16–20+)

- [ ] **Iter 16: Mobile UX (`DUCK` Pad + Landscape Clearance), Onboarding, Results Pills & Audio `8/10` Polish** *(Targets: First-5-Min `7.5→8.5`, Audio `7.0→8.2`, UX `7.0→8.0`)*
  - Add explicit **`DUCK`** pad on mobile Arcade Thumb Pads (`portrait-pads-action.png`).
  - Fix **`844×390` landscape center callout stacking** blocking overhead gates at `148 km/h` (`top`/side positioning).
  - Compact **Results achievement pill badges** (fix `(+50 / NC)` wrap), surface compact icon-only **`Motion`** toggle on Hub without wrapping Portrait, unify/clarify `BPM`/`HR` cue.
  - **Audio `8/10` pass:** brighter `>4 kHz` crisp noise hats/gated snare air (`4–8 kHz` lift), deeper rhythmic sidechain breathing (`overdrive` `+1.5..2.0 LU` above `groove`), `-1.5 dB` BS.1770 trim (`-14.0 LUFS`), `20 Hz` post-limiter DC HPF.
- [ ] **Iter 17: Visuals/Lighting `6.0→8.0` Leap — Cleanup, Contact AO, Hazard `low_bar`, Garage Podium** *(Targets: Art `6.1→7.5`, Lighting/VFX `6.0→8.0`)*
  - **Cut** redundant detached 1px `railL`/`railR` outer wireframes & disconnected overhead Figure magenta hoop.
  - Fog/fade distant road curve & lampposts cleanly **before crossing the retro sun disk**.
  - Stronger soft **contact AO shadows** under skater, cones, barriers, gates, bollards; **hollow/translucent powerslide inner ring** (no opaque dark disc!).
  - Procedural **hazard-striped `low_bar`** (kills flat yellow/red specular hotspot!), shaded cones/gates, sleek **Garage turntable podium**, cleaner helmet crest (`BoxGeometry` → slim rounded fin!), optional **warm-gold Figure volumetric spotlight cone**.
- [ ] **Iter 18: Paired-Seed Balance Ceiling & Time-Trial Spread** *(Targets: Core Experience `7.5→8.5`)*
  - Paired-seed A/B (`25` seeds) widening **Figure `pro`/`skilled` spread** (`25.16` vs `24.79` → `>= 1.8+ pts`) & **Downhill Time Trial spread** (`63.54 / 62.65 / 62.72s` → real pro advantage!).
  - Tighten `Gravity Legend` achievement (`<100s` → `<58s`).
- [ ] **Iter 19: RC Hardening, 50-Seed Fuzzer & `300s` Full Release Soak** *(Targets: Technical/QA `8.5→9.5`)*
  - Investigate & confirm **`+1.7 MB/min` smoke-soak heap plateaus** across **`300s` full Release soak (`soakTier: "full"`)**.
  - Run 50-seed `chaos_fuzzer` sweep, strip inert `auditSynthetic` field from Release `dist/`, bump `package.json` → `1.0.0` when ready for RC.
- [ ] **Iter 20+:** **Full Audit #4** (compare vs FA#3 `013`). Continue to `#25` if needed until **`>= 20` merges** AND **`2/2` consecutive Full Audits pass ALL Ship Gates** → tag `rc-v1.0.0`.

## Completed (Wave 3: Merges 11–15)

- [x] **Iter 15 (`PR #16`, `Full Audit #3` / `Audit 013`):** Full `AudioEngine.ts` mastering overhaul (`buildMasterGraph()`, mono `<150 Hz` **`+0.9998`** periodic corr, stereo **`+0.615/+0.623`**, **`9.96/10.28 dB`** crest, `0` clips, `0` silence, linear wrap crossfade, noise snare + FM hats, tritone fix, lookahead clock, `ASSET_LICENSES.md` `BSD-3-Clause` fix), **`25s` smoke soak PASS**, **5–0 High-Confidence win vs FA#2 (`008`)**: Audio **`3.0→7.0`**, Art **`4.6→6.1`**, Graphics **`4.0→6.0`**, Playability **`5.5→7.5`**, Software/QA **`8.5/10`**.
- [x] **Iter 14 (`PR #15`, `Audit 012`):** Matte-sheen asphalt + `ClampToEdgeWrapping` curbs + dashed cyan lanes, bollard collar plinths, glowing windowed skyline w/ `±26°` sun gap, rim-lit skater + round helmet collar, **3–0 High-Confidence win over `011`**.
- [x] **Iter 13 (`PR #14`, `Audit 011`):** 360° Figure skyline, corner stanchions, `-bankAngle` alignment (`0.00°` error), landing ring, ghost `pose`, **3–0 win over `010`**.
- [x] **Iter 12 (`PR #12`, `Audit 010`):** 25-seed A/B **`KEEP` (`83.5→93.5/100`)**, `CURB_MARGIN_M=0.95`, Downhill `165s` DNF, **3–0 win over `009`**.
- [x] **Iter 11 (`PR #11`, `Audit 009`):** Plasma skid streaks, contact AO, ramp chevrons, 2 `InstancedMesh` bollards, 1-row Hub, **3–0 High-Confidence win over `008`**.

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
