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

- [ ] Total PR-gated ship merges `>= 20` (currently `14 / 20` with PR #15)
- [ ] Every dimension `>= 7`, and hero dimensions (`Core Experience`, `Lighting / Polish`, `Audio / Feedback`, `First Five Minutes`) `>= 8`
- [x] Cold-start run completes all 3 modes on Portrait, Landscape, and Desktop without debug tools or blockers
- [x] Progression (`localStorage` garage, 4 skates, 8 achievements, Daily streaks), Pause/Settings, Export/Import/Reset, and `#ghost=` 3D replay work end-to-end
- [ ] Clean Release (`dist/`) build passes soak test crash-free, `debugHooksExposed: false`, meets perf target (`p95 <= 16.6 ms`), zero placeholder/debug artifacts *(smoke soak PASS, real-GPU p95 & 300s full soak pending Wave 4)*
- [x] All automated tests pass, zero `Error`/`Critical` oracle violations across 4 AI personas, every dep logged in `ASSET_LICENSES.md`

---

## Scorecard Matrix (`Audit 012` — Unanimous 3–0 HIGH-CONFIDENCE Blind A/B Win over `011`, Composite **`93.4/100`**!)

| Dimension | Ship Gate | Prev (`011`) | Latest (`012`) | Est. / Verified | Stall Count (of 3) | Evidence Pack | Top Defect / Next Action |
| --- | ---: | ---: | ---: | --- | ---: | --- | --- |
| Core Experience (Fun & Feel) | `>= 8` | 7.5–8.0 | **7.5–8.0** | Estimate + Verified | 0 | `artifacts/ship-audits/012/` | `93.4/100`, `Core Flow 25/25/25`! Widen Figure/Downhill pro ceiling in Wave 4 |
| Visuals / Art Direction | `>= 7` | 5.5–6.0 | **6.5** | Verified | 0 | `artifacts/ship-audits/012/` | **Track `3.5→6.5`, Skyline `4.0→6.5`, Cohesion `4.0→6.5`!** Next: cut 1px rails/halo hoop + upgrade low-bar/cones/Garage podium in Wave 4 |
| Lighting / Polish / VFX | `>= 8` | 6.0 | **6.0–6.5** | Verified | 0 | `artifacts/ship-audits/012/` | **Clean asphalt + bold curbs + windowed skyline + rim-lit skater + grounded bollard collars!** Stronger AO + wider trails in Wave 4 |
| Audio / Feedback | `>= 8` | 3.5 | **3.5** | Verified DSP / Est | 0 | `artifacts/ship-audits/012/audio/` | **NEXT: Iter 15 Full Audio Mastering + Full Audit #3 (`-15 LUFS`, `+0.35..+0.80` corr, dead hat fix, pad+sidechain)!** |
| Interface / Mobile UX & A11y | `>= 7` | 7.5 | **7.0–7.5** | Verified | 0 | `artifacts/ship-audits/012/` | Fix `844×390` landscape center callout stacking + compact Results achievement pills in Wave 4 |
| Modes, Progression & Viral | `>= 7` | 7.5 | **7.5** | Verified | 0 | `artifacts/ship-audits/012/` | 3 modes, 3 controls, Garage (round collar!), Career, 8 Ach, Daily, `#ghost=` w/ `pose`, ShareCard |
| Technical / Performance & QA | `>= 7` | 8.5–9.0 | **9.0** | Verified | 0 | `artifacts/ship-audits/012/` | `43/43` tests, `0` errors, **`p95Ms 133.3→100ms` (-25% hitch!)**, `coldLoad=1822ms`, `dist/` clean, zero leaks! |
| First Five Minutes | `>= 8` | 7.5 | **7.5** | Estimate | 0 | `artifacts/ship-audits/012/` | Clean 1-row Hub + crisp road readability; gesture onboarding cues in Iter 16 |

---

## Audit History & Merge Counter

- **Total Ship Merges Completed:** 14 *(with PR #15)*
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
  - **Iter 10 (`PR #10`, `Full Audit #2` / `Audit 008`):** `DailyChallenge`, `GhostCodec` (10 Hz `deflate-raw` + raw fallback `#ghost=v1...`, decompression bomb guard, `wrapAngle` modulo, spline tangent yaw, non-sticky `rivalGhost`, async tokens), `ShareCard` (Web Share API + `AbortError` safe + Clipboard fallback), Iter 09 polish nits swept (`desktop-career.png`, `desktop-garage.png`, `desktop-results.png`, `landscape-cardio-rotated.png`). `42/42` tests, clean Release `dist/` zero leaks, `25s` smoke soak PASS (`-9.37 MB/min`). **5-Critic Panel vs FA#1 (`003`):** Art **`6.0` vs `4.0`** (High), Graphics **`4.8` vs `4.5`** (`coldLoad 1709ms` 2.08× faster, Low), Playability **`7.0` vs `3.5`** (High), Audio **`3.5` Tie** (`setSkateStyle()` wired, mastering Iter 15), Software/QA **`9.0/10 PASS WITH NITS`**. `AUDIT_REPORT.md` + `OWNER_PLAYTEST_NOTE.md` saved.
  - **Iter 11 (`PR #11`, `Audit 009`):** Soft-alpha longitudinal plasma skid streaks (per-mark tangent/slope + `hDist < 8.0` guard, cross-mode scale reset), thinner additive sparks + high-speed wind streaks, shared radial contact-AO discs, procedural cyan/gold ramp chevron texture, gate plinths, lifted twilight lighting (`0x1c0f45` mountains), `-30m` road lead-in, **2 `InstancedMesh` roadside bollard draw calls** (collapsed from 268–424!), `Pause Motion` moved into Pause modal (`aria-describedby`). `42/42` tests, clean Release `dist/` zero leaks, **record SwiftShader perf (`p50=66.7ms p95=83.3ms fps=13.7 coldLoad=1678.8ms`)**. **Unanimous 3–0 High-Confidence blind A/B win over `008`:** Art `6.0` vs `5.5` (High), Graphics **`6.0` vs `5.0`** (High 85%), Playability `7.0` vs `5.5` (High).
  - **Iter 12 (`PR #12`, `Audit 010`):** **25-seed paired-seed A/B `DECISION: KEEP` (`83.5 → 93.5/100`, +10.0 pts!)** promoted to `DEFAULT_TUNING` (`version: '1.2.0'`), `CURB_MARGIN_M = 0.95` shared across riding/wipeout/`auditGeometry()` (narrow-track outer pylons hugging rail), fairer drones + dead-zone fix, Downhill `165s` DNF cap + `DNF` scorecard/share label, live `HR` vs `BPM` readout, `SECTOR · TIME`, `C Duck` chip, `CARDIO PB: —`, `43/43` tests. **Unanimous 3–0 blind A/B win over `009`:** Art `4.6` vs `4.4` (Low), Graphics `5.6` vs `5.2` (Mod-High, curb `4.0→6.0`), Playability **`7.5–8.0` Flow / High 9/10** (`overallComposite 93.4`, `Core Flow 25/25/25`, Cardio `skilled` **`50% → 100%`** survival!).
  - **Iter 13 (`PR #14`, `Audit 011`):** 360° instanced Figure cyber-stadium skyline (32 towers, 2 draw calls), grounded corner arena stanchions (plinth + shaft + glowing cyan halo cap), ground-hugging inner spotlight ring (removed abrupt mid-air trapezoid cone), `SkaterMesh.setGroundSlope(slope, -bankAngle)` + obstacle `-f.bankAngle` (`0.00°` tilt error vs `TrackSpline`), tighter powerslide ring, distinct Flow neon-lime (`0x39ff88`) vs Slide gold (`0xffb800`), diegetic mid-air landing alignment ring (`>=55°`), `applyPoseCode()` + `ghostState.pose`, `InstancedMesh.dispose()` cleanup, full-opacity `desktop-results.png` capture guard. `43/43` tests, clean Release `dist/` zero leaks, `coldLoad=1725ms` (`p50=99.9ms`, `p95=133.3ms`). **Unanimous 3–0 blind A/B win over `010`:** Art `5.5` vs `5.0` (Medium, Arena `5.5` vs `4.5`), Graphics **`6.0` vs `4.0` grounding/slope (`0.01–0.10°` error!)** (Medium), Playability `6.0` vs `5.0` sightlines (Medium).
  - **Iter 14 (`PR #15`, `Audit 012`):** Sleek matte-sheen asphalt deck + solid `ClampToEdgeWrapping` cyan/magenta curbs + dashed cyan lane dividers (eliminated horizontal magenta grid bleed!), grounded bollard collar plinths (`InstancedMesh`), procedural glowing windowed skyline facades + `±26°` dead-north sun gap (unobstructed retro sun on `desktop-results.png`), lifted hero skater + shoulder/collar rim plates + round `TorusGeometry` helmet collar + ghost `depthWrite: false`, `FogExp2(0x0b0522, 0.0052)`, `ParticleSystem.clear()` on `results`/`startRun`/`goToHub`, fixed `clearGroup()` `MeshBasicMaterial.map` disposal. `43/43` tests, clean Release `dist/` zero leaks (`178.00 kB` / `51.98 kB` gzip), SwiftShader **`p50=100ms p95=100ms (-25% hitch!) fps=10.7 coldLoad=1821.9ms`**. **Unanimous 3–0 HIGH-CONFIDENCE blind A/B win over `011`:** Art **`6.5` vs `4.0`** (Track **`6.5` vs `3.5`**, Skyline **`6.5` vs `4.0`**, Hero **`5.5` vs `3.5`**), Graphics **`6.0` vs `3.5` road, `5.5` vs `3.5` skyline, `5.8` vs `4.5` hero, `6.0` vs `5.5` perf**, Playability **`6.5` vs `4.5` sightlines, `6.5` vs `5.0` contrast, `7.0` vs `5.5` arena/results**.
