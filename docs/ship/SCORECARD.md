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

- [ ] Total PR-gated ship merges `>= 20` (currently `6 / 20` with PR #6)
- [ ] Every dimension `>= 7`, and hero dimensions (`Core Experience`, `Lighting / Polish`, `Audio / Feedback`, `First Five Minutes`) `>= 8`
- [ ] Cold-start run completes all 3 modes on Portrait, Landscape, and Desktop without debug tools or blockers
- [ ] Progression (`localStorage` garage, 4 skates, 8 achievements, Daily streaks), Pause/Settings, Export/Import/Reset, and `#ghost=` 3D replay work end-to-end
- [ ] Clean Release (`dist/`) build passes soak test crash-free, `debugHooksExposed: false`, meets perf target (`p95 <= 16.6 ms`), zero placeholder/debug artifacts
- [ ] All automated tests pass, zero `Error`/`Critical` oracle violations across 4 AI personas, every dep logged in `ASSET_LICENSES.md`

---

## Scorecard Matrix (`Audit 004` — Unanimous 3–0 Blind A/B Win over `003`)

| Dimension | Ship Gate | FA#1 (`003`) | Latest (`004`) | Est. / Verified | Stall Count (of 3) | Evidence Pack | Top Defect / Next Action |
| --- | ---: | ---: | ---: | --- | ---: | --- | --- |
| Core Experience (Fun & Feel) | `>= 8` | 6.0 | **6.0** | Estimate + Verified | 0 | `artifacts/ship-audits/004/` | Cardio pro `959k` (`1.1` wipes); Figure `skilled 26.5` vs `pro 26.6` flat — tune in Iter 12 |
| Visuals / Art Direction | `>= 7` | 5.25 | **4.5–5.3** | Verified | 0 | `artifacts/ship-audits/004/` | Cut/replace bare box monoliths; add sun/skybox backdrop to Figure rink (Iter 11/13) |
| Lighting / Polish / VFX | `>= 8` | 6.3 | **5.4** | Verified | 0 | `artifacts/ship-audits/004/` | `0.00%` white clip 11/13 frames; cut ladder-rung skids → tapered ribbons + boost VFX (Iter 11) |
| Audio / Feedback | `>= 8` | 4.0 | **4.0** | Verified DSP / Est | 0 | `artifacts/ship-audits/004/audio/` | Unchanged this iter; full mastering queued for Iter 15 (`-15 LUFS`, `+0.35..+0.80` corr) |
| Interface / Mobile UX & A11y | `>= 7` | 6.5 | **6.5** | Verified | 0 | `artifacts/ship-audits/004/` | Symmetrical 2-card hub + mobile carousel (`< • ○ >` + peek); add live `cardioBpm` (Iter 12) |
| Modes, Progression & Viral | `>= 7` | 5.0 | **6.0** | Verified | 0 | `artifacts/ship-audits/004/` | 2 of 3 modes live (Cardio + Figure!); Downhill (Iter 07), Controls (08), Garage (09), Viral (10) |
| Technical / Performance & QA | `>= 7` | 7.0 | **6.8** | Verified | 0 | `artifacts/ship-audits/004/` | `coldLoad=1779.8ms` (`2×` faster!), `0` errors, `26/26` tests; watch `566ms` SwiftShader hitch |
| First Five Minutes | `>= 8` | 6.5 | **6.5** | Estimate | 0 | `artifacts/ship-audits/004/` | Clean 2-mode Hub framing; add interactive gesture cues (Iter 16) |

---

## Audit History & Merge Counter

- **Total Ship Merges Completed:** 6 *(with PR #6)*
- **Consecutive Full Audits Passing All Gates:** 0 / 2
- **Audit Log:**
  - **Iter 01 (`PR #1`):** Repo bootstrap, `docs/ship/`, pure 60 Hz core, `17/17` tests, Software Critic P1–P4 fixed.
  - **Iter 02 (`PR #2`):** `SpeedCardioMode`, 4 AI personas, `HeadlessSimulator`, `ABTestRunner`, `scripts/playtest.ts`. `24/24` tests, `Composite 88/100`, `0` violations.
  - **Iter 03 (`PR #3`, `Audit 001`):** 3D Synthwave renderer, Gesture Flow, evidence harness (`12` IHDR PNGs, `0` errors). Baseline: **Art `3.0`, Graphics `4.0`, Playability `4.2`**.
  - **Iter 04 (`PR #4`, `Audit 002`):** 4-layer procedural Web Audio + DSP analyzer, Modern Web Guidance `<dialog>` / `[popover="manual"]` / `ModeCarousel`, calibrated sun/bloom (`0.00%` clip!), grounded grid, Snap Boost overhaul. **Unanimous 3–0 blind A/B win over `001`**.
  - **Iter 05 (`PR #5`, `Full Audit #1` / `Audit 003`):** Clean single-card hub (removed dev-copy placeholders), `"Pause Motion"` label, mobile-width touch hints, balanced bloom halo, grounded `eqTowers` bottom pivots, hardened `scripts/soak-release.ts` (clean `dist/` `25s` smoke soak PASS, `debugHooksExposed: false`, `0` errors). **5-Critic Panel vs `001`:** Art `5.25` vs `3.00` (WIN), Graphics `6.30` vs `3.60` (WIN, `0.00%` white clip 7/8 frames), Playability `6.40` vs `4.40` (WIN visual/UX, flagged drone inversion & hidden `cardioBpm`), Audio `4.00` (flagged `-26 LUFS` & Haas phase cancel), Software/QA `PASS WITH NITS` (all P2–P4 fixed). `AUDIT_REPORT.md` + `OWNER_PLAYTEST_NOTE.md` saved.
  - **Iter 06 (`PR #6`, `Audit 004`):** `FigureFreestyleMode` (75s `48m×34m` cyber rink, Floor Flow Ribbons, Launch Arcs, Spotlight Spin Rings, Finale Stop, 3-Judge `1.0–10.0` scorecard + animated flip reveal), 2-mode `ModeCarousel`, Software Critic P1–P4 fixed, R1 split-verdict rework fixed bot spin-release timing (Figure `63.3→81.3/100`, Cardio `pro 959k` / `1.1` wipeouts). **Unanimous 3–0 blind R2 A/B win over `003`:** Art `4.5` vs `3.9` (High), Graphics `5.36` vs `5.30` (Low, `2×` faster `coldLoad=1779.8ms`), Playability `004` WIN (High). *(Note: `001` baseline folder was accidentally overwritten during initial capture before `capture-evidence.ts --audit` was made mandatory; `002`/`003`/`004` intact.)*
