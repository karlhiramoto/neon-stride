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

- [ ] Total PR-gated ship merges `>= 20` (currently `0 / 20`)
- [ ] Every dimension `>= 7`, and hero dimensions (`Core Experience`, `Lighting / Polish`, `Audio / Feedback`, `First Five Minutes`) `>= 8`
- [ ] Cold-start run completes all 3 modes on Portrait, Landscape, and Desktop without debug tools or blockers
- [ ] Progression (`localStorage` garage, 4 skates, 8 achievements, Daily streaks), Pause/Settings, Export/Import/Reset, and `#ghost=` 3D replay work end-to-end
- [ ] Clean Release (`dist/`) build passes soak test crash-free, `debugHooksExposed: false`, meets perf target (`p95 <= 16.6 ms`), zero placeholder/debug artifacts
- [ ] All automated tests pass, zero `Error`/`Critical` oracle violations across 4 AI personas, every dep logged in `ASSET_LICENSES.md`

---

## Scorecard Matrix

| Dimension | Ship Gate | Baseline (`001`) | Latest | Est. / Verified | Stall Count (of 3) | Evidence Pack | Top Defect / Next Action |
| --- | ---: | ---: | ---: | --- | ---: | --- | --- |
| Core Experience (Fun & Feel) | `>= 8` | — | — | Estimate | 0 | Pending Iter 03 | Implement core physics & Cardio Rush |
| Visuals / Art Direction | `>= 7` | — | — | Verified | 0 | Pending Iter 03 | Build 3D Synthwave scene & silhouettes |
| Lighting / Polish / VFX | `>= 8` | — | — | Verified | 0 | Pending Iter 03 | Add adaptive bloom, sparks, shaders |
| Audio / Feedback | `>= 8` | — | — | Estimate | 0 | Pending Iter 04 | Build 4-layer BPM synth + foley + DSP |
| Interface / Mobile UX & A11y | `>= 7` | — | — | Verified | 0 | Pending Iter 03 | Build Portrait/Landscape HUD & Modern Web UI |
| Modes, Progression & Viral | `>= 7` | — | — | Verified | 0 | Pending Iter 06–10 | Add Figure, Downhill, Garage, Daily & Ghosts |
| Technical / Performance & QA | `>= 7` | — | — | Verified | 0 | Iter 01 bootstrap | Strict TS, ESLint, Vitest, headless invariants |
| First Five Minutes | `>= 8` | — | — | Estimate | 0 | Pending Iter 03 | Instant tap-to-skate & gesture onboarding |

---

## Audit History & Merge Counter

- **Total Ship Merges Completed:** 2
- **Consecutive Full Audits Passing All Gates:** 0 / 2
- **Audit Log:**
  - **Iter 01 (`PR #1`):** Repo bootstrap, `docs/ship/` memory files, pure 60 Hz deterministic core (`TuningConfig`, `prng`, `types`, `TrackSpline`, `SkaterPhysics`), ESLint pure-core import guard, and 17/17 passing Vitest tests. Pre-commit Software Critic caught 1 P1 (inverted road banking), 7 P2, 5 P3, and 3 P4 findings — all fixed and verified.
  - **Iter 02 (`PR #2`):** Implemented `SpeedCardioMode` (90s 3-wave `118/132/146 BPM`, fairness-validated obstacles, post-ramp 38m exclusion, analytic pylon corridor audit, 3 shields) and full headless AI Playtest / Paired-Seed A/B Engine (`4` personas, `HeadlessSimulator`, `TelemetryMetrics`, `ABTestRunner`, `scripts/playtest.ts`). Baseline 60-run playtest: **`Composite 88/100`**, **`Hard Gate: PASS`**, `0` violations (`novice 73% surv`, `skilled 87%`, `pro 87%` with `569k > 436k > 339k` ladder). Software Critic Loop 1 caught 3 P1, 6 P2, 7 P3, 2 P4 — all fixed and re-verified (`24/24` tests).
