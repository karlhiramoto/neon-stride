# NEON STRIDE — Ship Backlog

> **Re-read at the start of every iteration.** Reordered after **Full Audit #3** (`Audit 013`, Merge #15).

---

## P0 — Wave 4: Pushing All 8 Dimensions Past Ship Gates (Merges 16–20+)

- [x] **Iter 16 (`PR #17`, `Audit 014`):** Explicit mobile **`DUCK`** pad + `<=480px/380px` breakpoints, `844×390` landscape side-docked callout/turn pills (100% clear center road!), compact `#results-badges` pills (`NEW PB`, `★ ... NC`), Audio `>4 kHz` air (`+4.4..+28.2 dB`), deeper `padDuck` (`0.36`), post-limiter `24 Hz` DC-block (**`-98..-109 dBFS`!**), **3–0 High-Confidence win over `013`**.
- [x] **Iter 17 (`PR #18`, `Audit 015`):** Cut 1px detached `railL`/`railR`/`centerLine` & floating Figure `haloRing`, dedicated `matLowBarHazard` diagonal hazard-striped `low_bar`, neon **Garage turntable podium**, stronger contact AO (`0.94`) & softer skater shadow (`0.42`), sleek swept helmet fin, Figure volumetric spotlight beacon, `FogExp2(0x11072c, 0.0068)`, **3–0 High-Confidence win over `014`** (Road `6 vs 3`, Edge/AO `6.5 vs 4.5`, Beacon `6.5 vs 3.5`).
- [x] **Iter 18 (`PR #19`, `Audit 016`):** Opaque grayscale `beaconFadeTex` (`THREE.NoColorSpace`, `opacity: 0.14`), Audio `highShelf` (`3200 Hz`, `+3.5 dB`, `2.5 ms` micro-crossfade → `-14.1/-13.8 LUFS`, `+2.4..+2.6 dB` air), `Figure` `TECH`/`STYLE` ceiling + `BotPolicies` `540°`/spotlight-latch fix (`17<24<25`, `0.0` wipes), `TelemetryMetrics` net `downhillTimeMs` (`57.76<58.17<60.13s`), `Gravity Legend < 60s` + negative boundary test, mobile `Swipe Down: Slide/Duck` hint. **Unanimous 3–0 blind R2 win over `015`.**
- [x] **Iter 19 (`PR #20`, `Audit 017`):** `duck_bar` obsidian backing + cyan-white rim trim + proud warning chevrons, dedicated `garageKeyLight`/`garageRimLight` + podium contact shadow, `emittingVfx` gating, `resultsMode` stadium panorama, Audio `3600 Hz +6.0 dB` air lift (`-14.9/-14.7 LUFS`, `+3.99/+3.91 dB` `airRelSubDb`), `devInputOverride` completely stripped from Release `dist/`, `package.json`+lock `1.0.0`, **50-seed 600-run sweep `94.2/100` (`0` viol)**, **`302s` full Release soak PASS (`-0.18 MB/min`, `12.14 MB` peak)**. **Unanimous 3–0 blind win over `016`.**
- [ ] **Iter 20+: Full Audit #4 (`Audit 018` vs FA#3 `013`) & Final RC Gate** *(Targets: Push Art/Lighting/Audio past Ship Gates)*
  - Soften Figure `floorMat` specular corner reflection (`roughness 0.16→0.32`), swap/hide `TOP SPEED` tile on Figure Jam results (show next rank target instead), run **5-Critic Blind Panel** vs FA#3 (`013`), write `AUDIT_REPORT.md` & `OWNER_PLAYTEST_NOTE.md`.
  - Continue focused iterations + Full Audit #5 if `< 2/2` consecutive Full Audits pass ALL Ship Gates → tag `rc-v1.0.0`.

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
