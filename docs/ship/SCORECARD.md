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

- [ ] Total PR-gated ship merges `>= 20` (currently `5 / 20` with PR #5)
- [ ] Every dimension `>= 7`, and hero dimensions (`Core Experience`, `Lighting / Polish`, `Audio / Feedback`, `First Five Minutes`) `>= 8`
- [ ] Cold-start run completes all 3 modes on Portrait, Landscape, and Desktop without debug tools or blockers
- [ ] Progression (`localStorage` garage, 4 skates, 8 achievements, Daily streaks), Pause/Settings, Export/Import/Reset, and `#ghost=` 3D replay work end-to-end
- [ ] Clean Release (`dist/`) build passes soak test crash-free, `debugHooksExposed: false`, meets perf target (`p95 <= 16.6 ms`), zero placeholder/debug artifacts
- [ ] All automated tests pass, zero `Error`/`Critical` oracle violations across 4 AI personas, every dep logged in `ASSET_LICENSES.md`

---

## Scorecard Matrix (`Full Audit #1` — `Audit 003` vs Baseline `001`)

| Dimension | Ship Gate | Baseline (`001`) | FA#1 (`003`) | Est. / Verified | Stall Count (of 3) | Evidence Pack | Top Defect / Next Action |
| --- | ---: | ---: | ---: | --- | ---: | --- | --- |
| Core Experience (Fun & Feel) | `>= 8` | 4.2 | **6.0** | Estimate + Verified | 0 | `artifacts/ship-audits/003/` | `skilled_arcade` survival inverted (`70%` vs `80%`) on `drone` hits; fast Snap Boost decay |
| Visuals / Art Direction | `>= 7` | 3.0 | **5.25** | Verified | 0 | `artifacts/ship-audits/003/` | Road ends bluntly on hub; bare prism monoliths & boxy skater rig (Iter 11) |
| Lighting / Polish / VFX | `>= 8` | 4.0 | **6.3** | Verified | 0 | `artifacts/ship-audits/003/` | `0.00%` white clip (7/8 frames); matte/under-bloomed glow & ladder-rung skid bars (Iter 11/14) |
| Audio / Feedback | `>= 8` | — | **4.0** | Verified DSP / Est | 0 | `artifacts/ship-audits/003/audio/` | **`-26/-25 LUFS`**, **negative stereo corr (`-0.165/-0.092`)**, tritone clash, dead `setSkateStyle()` (Iter 15!) |
| Interface / Mobile UX & A11y | `>= 7` | 4.0 | **6.5** | Verified | 0 | `artifacts/ship-audits/003/` | Clean single-card hub + touch hints; surface live `cardioBpm` & space rotated-landscape HUD (Iter 12) |
| Modes, Progression & Viral | `>= 7` | 5.0 | **5.0** | Verified | 0 | `artifacts/ship-audits/003/` | Add Figure (Iter 06), Downhill (Iter 07), Controls (Iter 08), Garage (Iter 09), Daily/Ghost (Iter 10) |
| Technical / Performance & QA | `>= 7` | 6.0 | **7.0** | Verified | 0 | `artifacts/ship-audits/003/` | `p50=66.7ms`, `0` errors, `debugHooksExposed: false`, 25s soak PASS; watch `coldLoadMs=3549ms` |
| First Five Minutes | `>= 8` | 5.0 | **6.5** | Estimate | 0 | `artifacts/ship-audits/003/` | Unify `Ollie`/`Jump` wording; extend road behind hub camera; interactive gesture cue (Iter 16) |

---

## Audit History & Merge Counter

- **Total Ship Merges Completed:** 5 *(with PR #5)*
- **Consecutive Full Audits Passing All Gates:** 0 / 2
- **Audit Log:**
  - **Iter 01 (`PR #1`):** Repo bootstrap, `docs/ship/`, pure 60 Hz core, `17/17` tests, Software Critic P1–P4 fixed.
  - **Iter 02 (`PR #2`):** `SpeedCardioMode`, 4 AI personas, `HeadlessSimulator`, `ABTestRunner`, `scripts/playtest.ts`. `24/24` tests, `Composite 88/100`, `0` violations.
  - **Iter 03 (`PR #3`, `Audit 001`):** 3D Synthwave renderer, Gesture Flow, evidence harness (`12` IHDR PNGs, `0` errors). Baseline: **Art `3.0`, Graphics `4.0`, Playability `4.2`**.
  - **Iter 04 (`PR #4`, `Audit 002`):** 4-layer procedural Web Audio + DSP analyzer, Modern Web Guidance `<dialog>` / `[popover="manual"]` / `ModeCarousel`, calibrated sun/bloom (`0.00%` clip!), grounded grid, Snap Boost overhaul. **Unanimous 3–0 blind A/B win over `001`**.
  - **Iter 05 (`PR #5`, `Full Audit #1` / `Audit 003`):** Clean single-card hub (removed dev-copy placeholders), `"Pause Motion"` label, mobile-width touch hints, balanced bloom halo, grounded `eqTowers` bottom pivots, hardened `scripts/soak-release.ts` (clean `dist/` `25s` smoke soak PASS, `debugHooksExposed: false`, `0` errors). **5-Critic Panel vs `001`:** Art `5.25` vs `3.00` (WIN), Graphics `6.30` vs `3.60` (WIN, `0.00%` white clip 7/8 frames), Playability `6.40` vs `4.40` (WIN visual/UX, flagged drone inversion & hidden `cardioBpm`), Audio `4.00` (flagged `-26 LUFS` & Haas phase cancel), Software/QA `PASS WITH NITS` (all P2–P4 fixed). `AUDIT_REPORT.md` + `OWNER_PLAYTEST_NOTE.md` saved.
