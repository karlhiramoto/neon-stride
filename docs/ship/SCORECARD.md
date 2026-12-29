# NEON STRIDE — Ship Scorecard

> **Re-read at the start of every iteration.** Track honest, evidence-backed 1–10 scores from fresh-context blind critics.
> Scale: **2** broken/absent · **4** prototype · **6** competent indie/MVP · **8** paid-product launch quality · **10** best in class.
> Subjective feel/fun/audio taste scores are **`Estimate`** until human owner playtest feedback arrives.

---

## Owner Needed

| Item | Status | What It Unblocks |
| --- | --- | --- |
| Physical phone HTTPS playtest (iOS/Android) | Open | Real-device Tilt-to-Carve permission, haptics & subjective fun sign-off |
| Public hosting setup (optional) | Open | Sharing live playable URL + HTTPS mobile testing |
| Final RC sign-off | Open | Declaring `v1.0.0` shipped after RC gate passes |

---

## Ship Gates Checklist (Must Hold in 2 Consecutive Full Audits & Merges >= 20)

- [ ] Total PR-gated ship merges `>= 20` (currently `9 / 20` with PR #9)
- [ ] Every dimension `>= 7`, and hero dimensions (`Core Experience`, `Lighting / Polish`, `Audio / Feedback`, `First Five Minutes`) `>= 8`
- [ ] Cold-start run completes all 3 modes on Portrait, Landscape, and Desktop without debug tools or blockers
- [ ] Progression (`localStorage` garage, 4 skates, 8 achievements, Daily streaks), Pause/Settings, Export/Import/Reset, and `#ghost=` 3D replay work end-to-end
- [ ] Clean Release (`dist/`) build passes soak test crash-free, `debugHooksExposed: false`, meets perf target (`p95 <= 16.6 ms`), zero placeholder/debug artifacts
- [ ] All automated tests pass, zero `Error`/`Critical` oracle violations across 4 AI personas, every dep logged in `ASSET_LICENSES.md`

---

## Scorecard Matrix (`Audit 007` — Unanimous 3–0 Blind R2 A/B Win over `006`)

| Dimension | Ship Gate | Prev (`006`) | Latest (`007`) | Est. / Verified | Stall Count (of 3) | Evidence Pack | Top Defect / Next Action |
| --- | ---: | ---: | ---: | --- | ---: | --- | --- |
| Core Experience (Fun & Feel) | `>= 8` | 6.0 | **6.0** | Estimate + Verified | 0 | `artifacts/ship-audits/007/` | Fix Cardio `skilled 50%`, Figure `0.1` gap, Downhill DNF & Snap Boost net speed (Iter 12) |
| Visuals / Art Direction | `>= 7` | 4.9 | **5.5–6.0** | Verified | 0 | `artifacts/ship-audits/007/` | Opaque Career modal, bloom/rim lighting, ramp chevrons, Figure backdrop (Iter 10/11/13/14) |
| Lighting / Polish / VFX | `>= 8` | 5.4–6.0 | **5.0–5.5** | Verified | 0 | `artifacts/ship-audits/007/` | `0%` bloom blowout; cut plank skids → tapered ribbons + bloom/rim light (Iter 11/14) |
| Audio / Feedback | `>= 8` | 4.0 | **4.0** | Verified DSP / Est | 0 | `artifacts/ship-audits/007/audio/` | `setSkateStyle()` wired! Mastering queued Iter 15 (`-15 LUFS`, `+0.35..+0.80` corr, tritone fix) |
| Interface / Mobile UX & A11y | `>= 7` | 7.0 | **7.0** | Verified | 0 | `artifacts/ship-audits/007/` | Clean Pause/Garage/Career; fix Career bleed & landscape `WARMUP`/`PERFECT GATE!` gap (Iter 10) |
| Modes, Progression & Viral | `>= 7` | 6.5 | **7.0** | Verified | 0 | `artifacts/ship-audits/007/` | **3/3 modes + Garage + Career + 8 Ach LIVE!** Add Daily/Ghost/Share + FA#2 (Iter 10) |
| Technical / Performance & QA | `>= 7` | 7.5 | **7.6** | Verified | 0 | `artifacts/ship-audits/007/` | `17/17` IHDR, `0` errors, `37/37` tests, `p95=100ms` (killed `516.8ms` hitch!), `dist/` clean |
| First Five Minutes | `>= 8` | 6.5 | **6.5** | Estimate | 0 | `artifacts/ship-audits/007/` | Clean Hub `NC`/Garage/Career row; add post-run reward still & gesture cues (Iter 10/16) |

---

## Audit History & Merge Counter

- **Total Ship Merges Completed:** 9 *(with PR #9)*
- **Consecutive Full Audits Passing All Gates:** 0 / 2
- **Audit Log:**
  - **Iter 01 (`PR #1`):** Repo bootstrap, `docs/ship/`, pure 60 Hz core, `17/17` tests, Software Critic P1–P4 fixed.
  - **Iter 02 (`PR #2`):** `SpeedCardioMode`, 4 AI personas, `HeadlessSimulator`, `ABTestRunner`, `scripts/playtest.ts`. `24/24` tests, `Composite 88/100`, `0` violations.
  - **Iter 03 (`PR #3`, `Audit 001`):** 3D Synthwave renderer, Gesture Flow, evidence harness (`12` IHDR PNGs, `0` errors). Baseline: **Art `3.0`, Graphics `4.0`, Playability `4.2`**.
  - **Iter 04 (`PR #4`, `Audit 002`):** 4-layer procedural Web Audio + DSP analyzer, Modern Web Guidance `<dialog>` / `[popover="manual"]` / `ModeCarousel`, calibrated sun/bloom (`0.00%` clip!), grounded grid, Snap Boost overhaul. **Unanimous 3–0 blind A/B win over `001`**.
  - **Iter 05 (`PR #5`, `Full Audit #1` / `Audit 003`):** Clean single-card hub (removed dev-copy placeholders), `"Pause Motion"` label, mobile-width touch hints, balanced bloom halo, grounded `eqTowers` bottom pivots, hardened `scripts/soak-release.ts` (clean `dist/` `25s` smoke soak PASS, `debugHooksExposed: false`, `0` errors). **5-Critic Panel vs `001`:** Art `5.25` vs `3.00` (WIN), Graphics `6.30` vs `3.60` (WIN, `0.00%` white clip 7/8 frames), Playability `6.40` vs `4.40` (WIN visual/UX, flagged drone inversion & hidden `cardioBpm`), Audio `4.00` (flagged `-26 LUFS` & Haas phase cancel), Software/QA `PASS WITH NITS` (all P2–P4 fixed). `AUDIT_REPORT.md` + `OWNER_PLAYTEST_NOTE.md` saved.
  - **Iter 06 (`PR #6`, `Audit 004`):** `FigureFreestyleMode` (75s `48m×34m` cyber rink, Floor Flow Ribbons, Launch Arcs, Spotlight Spin Rings, Finale Stop, 3-Judge `1.0–10.0` scorecard + animated flip reveal), 2-mode `ModeCarousel`, Software Critic P1–P4 fixed, R1 split-verdict rework fixed bot spin-release timing (Figure `63.3→81.3/100`, Cardio `pro 959k` / `1.1` wipeouts). **Unanimous 3–0 blind R2 A/B win over `003`:** Art `4.5` vs `3.9` (High), Graphics `5.36` vs `5.30` (Low, `2×` faster `coldLoad=1779.8ms`), Playability `004` WIN (High). *(Note: `001` baseline folder was accidentally overwritten during initial capture before `capture-evidence.ts --audit` was made mandatory; `002`/`003`/`004` intact.)*
  - **Iter 07 (`PR #7`, `Audit 005`):** `DownhillBombMode` (2,600m `-12.5°` canyon descent, slalom `-0.4s`, shortcut ramps `1.32×`, 90m `SLIDE RIGHT »»` turn cues, 3 monotonic sector splits), **full 3-mode Hub**, caught & fixed downhill horizon-burying bug (`groundMesh` + `mountainGroup` synced at `-58`, `sunMesh.y=28`), **cut bare `eqTowers` monoliths**, fixed `airSpinStop` on spline modes (`Downhill` wipeouts `6.7→0.0–0.2`, composite `83.5/100`), Software Critic P1–P4 fixed. **Unanimous 3–0 blind R2 A/B win over `004`:** Art `4.5` vs `3.75` (High), Graphics **`6.04` vs `5.78`** (Mod 68%, `0` `#FFFFFF` clip common stills), Playability `005` WIN (High).
  - **Iter 08 (`PR #8`, `Audit 006`):** `TiltController` (`0°/90°/-90°/180°`, iOS 13+ permission + `enableToken` race guard, 1-tap neutral calibration, low-pass smoothing), safe-area `>=48–52px` **Arcade Thumb Pads** + contextual Figure spin pads, Pause `Mobile Controls` selector, Software Critic P2–P4 fixed (`32/32` tests). **Unanimous 3–0 blind A/B win over `005`:** Art `4.9` vs `4.8` (Med-High), Graphics `5.4` vs `5.2` (Low-Mod 60%, `0` `#FFFFFF` clip across powerslide), Playability `006` WIN (Med-High).
  - **Iter 09 (`PR #9`, `Audit 007`):** `ProgressionStore` (`neon_stride_save_v1`, strict UTC date/bounds/import sanitization, full `experimental` isolation), live 3D rotating **Skate Garage `<dialog>`** (4 models, 4 LED palettes, 4 trails, symmetrical `2×2` cards with swatches & specs, full 3/4 camera showcase), **Career & Achievements `<dialog>`** (8 milestones, collapsed `Save Data & Backup` drawer keeping `PAUSED` clean), `audio.setSkateStyle()` wired, `37/37` tests. Software Critic Loop 1 (`FAIL`, `15` findings) fixed; R1 split verdict reworked. **Unanimous 3–0 blind R2 A/B win over `006`:** Art `6` vs `5` (Low), Graphics `5.0` vs `5.0` (`6.0` vs `5.5` framing/perf, killed `516.8ms` hitch, Low), Playability `6.5` vs `5.5` (High).
