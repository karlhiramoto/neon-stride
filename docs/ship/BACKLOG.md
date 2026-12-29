# NEON STRIDE — Ship Backlog

> **Re-read at the start of every iteration.** Reordered after **Full Audit #4** (`Audit 018`, Merge #20).

---

## P0 — Wave 5: Pushing All 8 Dimensions Over Commercial Ship Gates (Merges 21–25 → FA#5)

- [ ] **Iter 21: Cut Clutter + Grounding & Garage Craft** *(Targets: Lighting `6.0→7.2`, Art `6.2→7.0+`)*
  - **Cut** unanchored Figure diagonal spotlight cone beam (keep crisp glowing ground pool/ring) & **cut** unlit stick streetlight poles (replace with low flush glowing trackside chevron markers!).
  - Soften Garage turntable dais specular hotspot (`roughness 0.25→0.58`, softer `garageKeyLight`) + front 3/4 showcase angle + thicker plinth bevel; update stale `floorMat` comment.
  - Stronger high-contrast contact-shadow AO pads under cones/barriers/gantry feet & skater; add rooftop spire silhouettes to Figure skyline.
- [ ] **Iter 22: Audio Commercial Mastering Polish** *(Targets: Audio `6.0→7.5–8.0+`)*
  - Carve `-2 dB` `250–320 Hz` low-mid mud (`overdrive` `lowmid > sub` fix!), lift `2.5–6 kHz` presence (`+3–4 dB`), target `-14.0 LUFS / -1.5 dBTP`, and refine offline wrap-around loop tail rendering.
- [ ] **Iter 23: Figure Skill Ceiling, Cardio Pro & Shared QA Helpers** *(Targets: Core `7.4→8.2`, Tech `8.0→9.0`)*
  - Widen Figure `pro`/`skilled` scoring ceiling (fix `17.5/25` `skillSeparation`, let `pro` reach `26.5–27.5` `S+`).
  - Extract shared `FIGURE_GRADE_THRESHOLDS` / `formatNextRank()` helper + Vitest boundary tests; stamp `gitSha` in `scripts/soak-release.ts`; optionally emit `THIRD_PARTY_NOTICES.txt` into `dist/`.
  - Investigate `cardio` `pro` late-course `drone`/`duck_bar` `0.9→1.0` survival.
- [ ] **Iter 24–25:** Final polish sweep + **Full Audit #5** (compare vs FA#4 `018`).

## Completed (Wave 4: Merges 16–20)

- [x] **Iter 20 (`PR #21`, `Full Audit #4` / `Audit 018` vs FA#3 `013`):** Satin-matte Figure `floorMat` (killed bottom-left corner reflection orb!), `NEXT RANK: S +0.8` tile on Figure results, `43/43` tests, `ZERO_LEAKS_OK`, `25s` smoke soak PASS (`-4.0 MB/min`), **5–0 High-Confidence win vs FA#3 (`013`)**: Art **`6.2 vs 4.9`**, Graphics **`6.0 vs 5.0`**, Playability **`7.4 vs 6.6`**, Audio **`6.0 vs 4.0`**, Software/QA **`8.0/10`**.
- [x] **Iter 19 (`PR #20`, `Audit 017`):** `duck_bar` obsidian backing + cyan-white rim trim + proud warning chevrons, dedicated `garageKeyLight`/`garageRimLight` + podium contact shadow, `emittingVfx` gating, `resultsMode` stadium panorama, Audio `3600 Hz +6.0 dB` air lift (`-14.9/-14.7 LUFS`, `+3.99/+3.91 dB` `airRelSubDb`), `devInputOverride` completely stripped from Release `dist/`, `package.json`+lock `1.0.0`, **50-seed 600-run sweep `94.2/100` (`0` viol)**, **`302s` full Release soak PASS (`-0.18 MB/min`, `12.14 MB` peak)**. **Unanimous 3–0 blind win over `016`.**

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
