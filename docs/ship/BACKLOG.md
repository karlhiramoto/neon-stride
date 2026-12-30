# NEON STRIDE — Ship Backlog

> **Re-read at the start of every iteration.** Reordered after **Full Audit #4** (`Audit 018`, Merge #20).

---

## P0 — Wave 7: Post-FA#6 Polish & RC Readiness

- [x] **Iter 31 (`Audit 029`) — Live In-Engine Tutorials (All 3 Modes), `96 BPM` Showcase Default & Industrial Techno Beats:** Added `TutorialDirector`, persisted `tutorialsCompleted`, Hub `? Tutorial` & Pause `Replay Tutorial` buttons, true no-fail `SpeedCardioMode.setTutorialPractice(true)`, looping `FigureFreestyleMode.setTutorialPractice(true)`, Landscape `♪`/`‖` `19px` clearance, `W/↑/Spc` parity, widened Showcase timing windows (`0.0` wipeouts, `2.58s` lookahead), and dark Phrygian industrial techno Figure beats (`96 → 112 → 126 BPM`). **`58/58` tests, `ZERO_LEAKS_OK`, `31/31` IHDR PNGs, `360/360` matrix `27/27` monotonic!** **Unanimous `3–0` Blind Shuffled Win over `028`!**
- [ ] **Landscape `844×390` Split Thumb Pads & Desktop Tutorial Spacing:** Consider 2-left / 2-right landscape thumb zones, give Desktop Figure tutorial banner `10px` extra clearance below `SCORE`, and hide wireframe ghost skater during tutorial drills.
- [ ] **Audio/Input Calibration & Scroll Speed:** Persisted ms timing-offset slider (`−150..+150 ms`) and highway scroll speed in Pause Settings for Bluetooth headphones & varied browser audio latency.
- [ ] **Figure Flow Pacing & Industrial Sub Balance:** Boost `Showcase` `flowGain` slightly so `meanFlowPct` climbs into `22–38%`, widen `pro` vs `skilled` spread on `championship`, soften industrial `−9.7..−10.0 dB` bar-downbeat pocket toward `−4..−5 dB`, add subtle 4–8 bar evolution & lift `overdrive` centroid.
- [ ] **≥10-Min Multi-Mode Release Soak & Real-GPU Perf Gate (`p95 <= 16.6 ms`):** Confirm `figure` heap plateaus cleanly across restarts/mode switches (investigate `3.1 MB/min` `26s` smoke slope) and capture real desktop/mobile GPU timings.
- [ ] **Visual Craft & Meta-Progression Polish:** Cut/replace raw yellow skyline stick-line fireworks in Finale, optionally move inline Hub `<select>`s into a pre-run picker drawer, surface per-routine/difficulty PBs in Career, replace cryptic `84P` label & align `Triple Axel` `720°` copy, simplify overlapping floor rings during highway play.
- [ ] **Audio Evolution & Mastering:** Longer 4–8 bar evolving synthwave phrases, lift `overdrive-146bpm-l4.wav` centroid (`497.7 → ~580 Hz`), smooth `figure-disco-126bpm.wav` `head10` dip, consistent sub-bass across routine tracks, and listen-check `groove-118bpm-l2.wav` loop wrap.
- [ ] **Owner Real-Device HTTPS Playtest & Final RC Sign-off:** Test `v1.0.0` on physical iOS/Android + desktop GPU (`OWNER_PLAYTEST_NOTE.md` in `artifacts/ship-audits/028/`).

## Completed (Wave 6: Merges 26–30 — Rhythm & Dance Figure Redesign + FA#6)

- [x] **Iter 30 (`Audit 028` — Full Audit #6 vs FA#5 `023`):** Exact ITU-R BS.1770-4 K-weighted LUFS + 4× FFT oversampled true peak in `scripts/analyze-audio.py` (`±0.05 LU` vs `ffmpeg ebur128`!), soft top-edge highway gradient fade, `26s` Release `dist/` Figure soak PASS (`survived: true, debugHooksExposed: false, 0` errors). **Unanimous `5–0` Blind Shuffled Sweep vs FA#5 (`023`)!** Saved `AUDIT_REPORT.md` + `OWNER_PLAYTEST_NOTE.md`.
- [x] **Iter 29 (`PR #32`, `Audit 027` R2):** Additive soft radial golden `finaleGlowTex` halo, `200`-seg sleek ribbon, equal-height Hub cards, gentle Act 1/2 Axel stumble (`novice 6.8→2.0` wipes, `SkillSep 21.1`, `360/360` 10-seed matrix `27/27` monotonic), dedicated top-slot judgment bar. **R2 Unanimous `2–0` High-Confidence Blind Win!**
- [x] **Iter 28 (`PR #31`, `Audit 026`):** Honest dual-channel `max(L,R)` seam checks, `neon_disco` bass octave fix (`60–120 Hz` `12.5→29.0%`), `4.0ms` circular crossfade, Lane 4 `#b28cff` parity, unclipped cyan highway border, opaque Career modal + hidden Hub. **Unanimous `3–0` High-Confidence Blind Win!**
- [x] **Iter 27 (`PR #30`, `Audit 025`):** Full **Rhythm & Dance Figure Redesign** (3 routines × 3 diffs, auto-glide 3-act path, `RhythmTrackRenderer`, 8 dance poses, 3 synthwave routine tracks, `figure-matrix` sweep `9/9` monotonic `0` viol, `51/51` tests, `ZERO_LEAKS_OK`). **R2 Unanimous `4–0` Blind Shuffled Win over `024`**!

## Completed (Wave 5: Merges 21–25)

- [x] **Iter 25 (`PR #26`, `Full Audit #5` / `Audit 023` vs FA#4 `018`):** Full 5-critic blind panel + `gitSha: "8a43b4c"` `25s` smoke soak PASS (`debugHooksExposed: false`, `0` errors). **Unanimous `5–0` Blind Win vs FA#4 (`018`):** Art `5.5 vs 5.0`, Graphics `6.0 vs 5.0`, Playability `7.0 vs 6.0` (`95.2 vs 93.7`), Audio `6.5 vs 5.5` (`Tonal 6.5 vs 4.5`), Software/QA `7.5/10 PASS WITH NITS`. `AUDIT_REPORT.md` + `OWNER_PLAYTEST_NOTE.md` saved.
- [x] **Iter 24 (`PR #25`, `Audit 022`):** Commercial audio air (`-14.1 LUFS`, `+2.51/+2.18 dB` air lift, `-2.54/-0.40 dB` low-mid, `+0.989/+0.986` mono), Figure ghost proximity fade, upward `^` pass-through `beat_gate` chevrons + solid ground threshold bar + stronger `aoTex`, `60 Hz` `sparkAccum` (`2.35×` gold spark px!), centered `.hud-top` CSS Grid + compact single-row Landscape `SCORE` & `WARMUP` pills. **Unanimous HIGH-CONFIDENCE 2–0 Blind Win** (`coldLoad=1598.8ms`, `p95=100ms`, `fps=12.4`).
- [x] **Iter 23 (`PR #24`, `Audit 021`):** Shared `FIGURE_GRADE_THRESHOLDS` / `getFigureGrade()` / `formatNextRank()`, `gitSha` stamped at launch in `soak-release.ts`, widened Figure mastery ceiling (`15 / 24 / 27`, `SkillSep 17.5→20.7–21.0`, no `STYLE 10.0` saturation on `A`!), Cardio `pro` **`100%` survival (`0.5` wipes)**, **`95.2/100` composite**, **`45/45` tests**, **record `coldLoad=1599.7ms`**. **Unanimous Blind WIN** (Playability `8.5 vs 7.3` High, Perf `6.5 vs 6.0`). Software Critic Loop 2 **`PASS WITH NITS`** (all `[P3]` fixed).
- [x] **Iter 22 (`PR #23`, `Audit 020`):** Audio commercial mastering — `280 Hz -2.5 dB` mud cut, `3100 Hz +3.5 dB` presence, `6500 Hz +4.5 dB` air shelf, `ceilingGain 0.56` → **`-13.9 / -13.9 LUFS`**, **`lowmid -2.11 / -0.03 dB`**, **`+0.987/+0.984` mono corr**, **all-time record `coldLoad=1664.8ms`**. **Blind Audio HIGH-CONFIDENCE win (`8.0 vs 7.0`)**, Graphics/Playability High-Confidence Tie (zero regressions), Software Critic `PASS WITH NITS` (`[P4][S4]` fixed).
- [x] **Iter 21 (`PR #22`, `Audit 019`):** Stall-break pivot — kept tall `3.6m` streetlamps, cut unanchored Figure cone → crisp concentric bullseye + low floating 3D `holoRing` (`y=0.72`), zero-glare `64`-seg matte Garage dais (`0` vs `1,112` glare px) + wide `stridePhase: Math.PI * 0.5` pose (`updateTrails=false`), wider contact AO, `waitForFunction` 3rd-arg fix. **Unanimous HIGH-CONFIDENCE blind win over `018`** (Dais `7 vs 5`, Arena `7 vs 5`, `coldLoad -159.3ms`).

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
