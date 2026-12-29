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

- [ ] Total PR-gated ship merges `>= 20` (currently `3 / 20`)
- [ ] Every dimension `>= 7`, and hero dimensions (`Core Experience`, `Lighting / Polish`, `Audio / Feedback`, `First Five Minutes`) `>= 8`
- [ ] Cold-start run completes all 3 modes on Portrait, Landscape, and Desktop without debug tools or blockers
- [ ] Progression (`localStorage` garage, 4 skates, 8 achievements, Daily streaks), Pause/Settings, Export/Import/Reset, and `#ghost=` 3D replay work end-to-end
- [ ] Clean Release (`dist/`) build passes soak test crash-free, `debugHooksExposed: false`, meets perf target (`p95 <= 16.6 ms`), zero placeholder/debug artifacts
- [ ] All automated tests pass, zero `Error`/`Critical` oracle violations across 4 AI personas, every dep logged in `ASSET_LICENSES.md`

---

## Scorecard Matrix (`Baseline Audit 001`)

| Dimension | Ship Gate | Baseline (`001`) | Latest | Est. / Verified | Stall Count (of 3) | Evidence Pack | Top Defect / Next Action |
| --- | ---: | ---: | ---: | --- | ---: | --- | --- |
| Core Experience (Fun & Feel) | `>= 8` | **4.2** | **4.2** | Estimate + Verified | 0 | `artifacts/ship-audits/001/` | Powerslide stalls `72→32 km/h` and Snap Boost only hits `72 km/h`! Raise boost above cruise speed + FOV punch |
| Visuals / Art Direction | `>= 7` | **3.0** | **3.0** | Verified | 0 | `artifacts/ship-audits/001/` | Flat pink void, floating black pyramid mountains, blocky sky stars, box skater, ambiguous mint gates |
| Lighting / Polish / VFX | `>= 8` | **4.0** | **4.0** | Verified | 0 | `artifacts/ship-audits/001/` | **5.47–8.45% pure white clipping**, left cyan rail glare wash, stair-step opaque pink skid quads |
| Audio / Feedback | `>= 8` | — | — | Estimate | 0 | Pending Iter 04 | Build 4-layer BPM synth + roll/screech foley + DSP |
| Interface / Mobile UX & A11y | `>= 7` | **4.0** | **4.0** | Verified | 0 | `artifacts/ship-audits/001/` | Yellow callouts unreadable over sun, confusing `cardioBpm` label, landscape clipping, portrait hub overlaps legs |
| Modes, Progression & Viral | `>= 7` | **5.0** | **5.0** | Verified | 0 | `artifacts/ship-audits/001/` | Only Cardio built; add Figure (Iter 06), Downhill (Iter 07), Garage (Iter 09), Daily/Ghost (Iter 10) |
| Technical / Performance & QA | `>= 7` | **6.0** | **6.0** | Verified | 0 | `artifacts/ship-audits/001/` | `0` console/WebGL errors, `12/12` IHDR parity, debug hook stripped from `dist/`; real GPU perf unverified |
| First Five Minutes | `>= 8` | **5.0** | **5.0** | Estimate | 0 | `artifacts/ship-audits/001/` | Desktop keys shown on mobile portrait; unexplained `Double-Push`/`Flow Overdrive` & shield diamonds |

---

## Audit History & Merge Counter

- **Total Ship Merges Completed:** 3
- **Consecutive Full Audits Passing All Gates:** 0 / 2
- **Audit Log:**
  - **Iter 01 (`PR #1`):** Repo bootstrap, `docs/ship/`, pure 60 Hz core, `17/17` tests, Software Critic P1–P4 fixed.
  - **Iter 02 (`PR #2`):** `SpeedCardioMode`, 4 AI personas, `HeadlessSimulator`, `ABTestRunner`, `scripts/playtest.ts`. `24/24` tests, `Composite 88/100`, `0` violations.
  - **Iter 03 (`PR #3`, Baseline Audit `001`):** 3D Synthwave renderer, Gesture Flow + Keyboard, Playwright-core + local Chrome evidence harness (`12` IHDR-verified PNGs, `0` console/WebGL errors, clean Release `dist/` strips `__NEON_STRIDE_AGENT__` & `injectSynthetic`). Fixed all Software Critic P1–P4 bugs (inline `onclick` CSP, sky dome exit, obstacle geometry leaks, composer/line/texture disposal, `bloomScale` resize, `InputManager` modifier/swipe/multi-touch lifecycle, `YXZ` Euler order, `SRGBColorSpace`). Baseline blind critic scores: **Art `3.0/10`**, **Graphics `4.0/10`**, **Playability `4.2/10`**.
