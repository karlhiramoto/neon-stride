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

- [ ] Total PR-gated ship merges `>= 20` (currently `4 / 20`)
- [ ] Every dimension `>= 7`, and hero dimensions (`Core Experience`, `Lighting / Polish`, `Audio / Feedback`, `First Five Minutes`) `>= 8`
- [ ] Cold-start run completes all 3 modes on Portrait, Landscape, and Desktop without debug tools or blockers
- [ ] Progression (`localStorage` garage, 4 skates, 8 achievements, Daily streaks), Pause/Settings, Export/Import/Reset, and `#ghost=` 3D replay work end-to-end
- [ ] Clean Release (`dist/`) build passes soak test crash-free, `debugHooksExposed: false`, meets perf target (`p95 <= 16.6 ms`), zero placeholder/debug artifacts
- [ ] All automated tests pass, zero `Error`/`Critical` oracle violations across 4 AI personas, every dep logged in `ASSET_LICENSES.md`

---

## Scorecard Matrix (`Audit 002` — Unanimous 3–0 Blind A/B Win over `001`)

| Dimension | Ship Gate | Baseline (`001`) | Latest (`002`) | Est. / Verified | Stall Count (of 3) | Evidence Pack | Top Defect / Next Action |
| --- | ---: | ---: | ---: | --- | ---: | --- | --- |
| Core Experience (Fun & Feel) | `>= 8` | 4.2 | **5.5** | Estimate + Verified | 0 | `artifacts/ship-audits/002/` | `skilled_arcade` survival inverted (`70%` vs `80%`) due to drone hits; boost overshoot still soft |
| Visuals / Art Direction | `>= 7` | 3.0 | **5.0** | Verified | 0 | `artifacts/ship-audits/002/` | Remove `"Next Wave (Iter 06/07)"` dev copy; upgrade road/gate/skater silhouettes & contact shadows |
| Lighting / Polish / VFX | `>= 8` | 4.0 | **5.8** | Verified | 0 | `artifacts/ship-audits/002/` | White clip **`0.00%`** (was `5.5–8.5%`!); restore subtle bloom halo (`threshold 0.68`) + tapered skid ribbons |
| Audio / Feedback | `>= 8` | — | **6.0** | Verified DSP / Est | 0 | `artifacts/ship-audits/002/audio/` | `0` clips, `0` silence gaps, `seamSlopeRatio=2.0`; push `-26 LUFS → -15 LUFS` in Wave 3 |
| Interface / Mobile UX & A11y | `>= 7` | 4.0 | **6.5** | Verified | 0 | `artifacts/ship-audits/002/` | Show touch hints at `max-width: 760px` (not just `pointer: coarse`); fix `"Pause"` hub label |
| Modes, Progression & Viral | `>= 7` | 5.0 | **5.0** | Verified | 0 | `artifacts/ship-audits/002/` | Add Figure (Iter 06), Downhill (Iter 07), Garage (Iter 09), Daily/Ghost (Iter 10) |
| Technical / Performance & QA | `>= 7` | 6.0 | **6.5** | Verified | 0 | `artifacts/ship-audits/002/` | `p50=66.7ms` (-33%!), `0` errors; investigate `500ms` SwiftShader spike + add Release soak in Iter 05 |
| First Five Minutes | `>= 8` | 5.0 | **6.0** | Estimate | 0 | `artifacts/ship-audits/002/` | Clean single-card hub until other modes are playable; crisp touch hints on mobile portrait |

---

## Audit History & Merge Counter

- **Total Ship Merges Completed:** 4
- **Consecutive Full Audits Passing All Gates:** 0 / 2
- **Audit Log:**
  - **Iter 01 (`PR #1`):** Repo bootstrap, `docs/ship/`, pure 60 Hz core, `17/17` tests, Software Critic P1–P4 fixed.
  - **Iter 02 (`PR #2`):** `SpeedCardioMode`, 4 AI personas, `HeadlessSimulator`, `ABTestRunner`, `scripts/playtest.ts`. `24/24` tests, `Composite 88/100`, `0` violations.
  - **Iter 03 (`PR #3`, `Audit 001`):** 3D Synthwave renderer, Gesture Flow + Keyboard, Playwright-core/Chrome evidence harness (`12` IHDR PNGs, `0` errors). Baseline: **Art `3.0`, Graphics `4.0`, Playability `4.2`**.
  - **Iter 04 (`PR #4`, `Audit 002`):** 4-layer procedural Web Audio + DSP analyzer (`48 kHz` stereo, `0` clips, `0` silence gaps), Modern Web Guidance `<dialog>` / `[popover="manual"]` / `ModeCarousel`, calibrated sun/bloom (`0.00%` pure-white clip!), grounded indigo horizon grid, pinpoint stars, dark callout pills, matte road (`roughness 0.88`), upgraded Snap Boost payoff. **Unanimous 3–0 blind shuffled A/B win over `001` (High Confidence):** Art `Alpha(002) 3.0→5.0`, Graphics `Beta(002) 3.4→5.8`, Playability `Alpha(002) 4.2→6.0`. Software Critic Loop 1 caught 4 P1, 5 P2, 4 P3, 2 P4 — all fixed and verified!
