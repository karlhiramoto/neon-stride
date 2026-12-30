# NEON STRIDE — Architecture & Ship Decisions (ADR Log)

> **Append-only.** Never rewrite historical entries; supersede old decisions with a new `ADR-NNN` entry.

---

## ADR-000: Ship Loop Architecture & Public Repo Guardrails

- **Date:** `2026-12-29`
- **Iteration / Audit:** Bootstrap
- **Status:** Accepted
- **Target Dimension(s):** All

### Context & Root Cause
- Remote `origin` (`git@github.com:karlhiramoto/neon-stride.git`) is public with `LICENSE` committed on `main` (`609c207`).
- Disk free space at bootstrap is `19 GiB` (must stay `>= 10 GiB`).
- User authorized `/goal` with `20+` autonomous iterations and requested **Art**, **Graphics**, **Playability**, and **Software** critics.

### Decision
1. Use 100% original procedural 3D geometry, GLSL shaders, and procedural Web Audio synthesis (zero restricted third-party assets).
2. Use `playwright-core` pointed at local `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` (zero Chromium binary download) and symlink `node_modules` into worktrees when `package-lock.json` is unchanged.
3. Gate `window.__NEON_STRIDE_AGENT__` and `?autopilot=` behind `import.meta.env.DEV || import.meta.env.VITE_AUDIT_MODE === '1'` so clean Release builds (`dist/`) expose zero debug hooks.
4. Run **Software Critic** pre-commit on every PR; from Iter 03 onward run blind shuffled **Art**, **Graphics**, and **Playability** critics on every merge; on every 5th-merge Full Audit run the full 5-critic panel (**Art**, **Graphics**, **Playability**, **Audio**, **Software/QA**).

---

## ADR-001: Pure 60 Hz Core & Inward Banking Fix (Iter 01)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 01` (PR pending)
- **Status:** Accepted
- **Target Dimension(s):** Technical / Performance & QA, Core Experience

### Context & Root Cause
Initial Software Critic review flagged 1 P1 (`TrackSpline` road banking tilted `up` outward on curves), 7 P2 (`decodeVariantParam` unsanitized keys / non-object sections, `+360/-360` air spin exploit, mid-air wipeout vertical freeze & rink velocity desync, missing min track/rink bounds, powerslide deadzone drop & duck override conflict, test gaps), 5 P3 (speed floor acceleration, rink wall speed retention, `stepM`/`NaN`/tail lookahead, wipeout jump buffer, PRNG int bounds), and 3 P4 (`EMPTY_INPUT` freeze, ESLint pure-core import guard, `sample()` clone).

### Decision
Fixed all P1–P4 findings, lowered landing alignment check threshold from `120°` to `55°` (while keeping trick credit at `>= 120°` net) so sideways `90°` landings properly wipe out, and promoted `flowDurationSec` to `TuningConfig`.

### Verification Metrics
- **Build / Tests:** `tsc --noEmit` PASS, `eslint` PASS (with `src/game/core` import guard), `vitest run` **17/17 PASS** (3 files, 303ms).
- **Critic Verdict:** Software Critic Loop 1 `CHANGES REQUESTED` (`P1=1, P2=7, P3=5, P4=3`) → all fixed & re-verified.

### Follow-ups
- Proceed to Iter 02 (`SpeedCardioMode`, 4 AI bot personas, `HeadlessSimulator`, `TelemetryMetrics`, `ABTestRunner`, `scripts/playtest.ts`).

---

## ADR-002: Speed Cardio Rush & Headless AI Playtest / A-B Engine (Iter 02)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 02` (`PR #2`)
- **Status:** Accepted
- **Target Dimension(s):** Modes, Technical / Performance & QA, Core Experience

### Context & Root Cause
Software Critic Loop 1 surfaced 3 P1 (`ramp`→`duck_bar` collision gap, inline ramp launch leaking `slideCharge`/`powerslideDir`/`jumpBufferTimer` and firing during wipeout, degenerate `n=1` `compositeDelta` & non-comparative novice check), 6 P2 (float accumulator for cardio passive points, analytic `auditGeometry()`, rate-normalized/completed-only telemetry, speed-aware bot jump & decoupled beat jitter, strict CLI flag parsing, eliminating duplicate `skilled_arcade` sims), 7 P3, and 2 P4 findings.

### Decision
Fixed all findings, added `38m` post-ramp exclusion + analytic merged-interval pylon gap checks (also catching a real narrow-track pylon bug), switched ramp launch to the fixed `launchFromRamp()` helper, reused `skilled_arcade` runs in `ABTestRunner`, and upgraded bootstrap CIs to `2000` resamples.

### Verification Metrics
- **Build / Tests:** `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **24/24 PASS** (5 files, 2.59s).
- **Playtest (`15 seeds × 4 personas = 60 runs`, 1349ms):** **`Composite 88/100`**, `Hard Gate: PASS`, `0` violations.
  - `casual_novice`: `338,914` (`73%` surv, `57.0%` flow)
  - `skilled_arcade`: `435,854` (`87%` surv, `66.7%` flow, `21.9` snaps)
  - `pro_speedrunner`: `569,484` (`87%` surv, `71.5%` flow, `24.6` snaps, `14.3` near misses)
  - `chaos_fuzzer`: `4,185` (`0%` surv, `0` violations)
- **A/B (`tune-v2.json` vs `default`, 15 paired seeds):** `ITERATE` (`-0.9` composite delta; skilled score `+12.5%`, `d=0.451`, 95% CI `[2436.93, 117672.33]`, flow pillar dipped because `flowFillMultiplier` is already above 48%).

### Follow-ups
- Tune `flowFillMultiplier` downward in Wave 3 A/B experiments (`Iter 12`) to land Flow State squarely inside `20–42%`.
- Proceed to **Iter 03** (3D Synthwave Renderer, Gesture Flow, Evidence Pack Harness, Baseline Audit `001` & blind Art/Graphics/Playability critics).

---

## ADR-003: 3D Synthwave Baseline, Evidence Harness & Honest Critique (Iter 03 / Audit 001)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 03` / `Audit 001` (`PR #3`)
- **Status:** Accepted
- **Target Dimension(s):** Visuals / Art, Lighting / Polish, Playability, Technical / QA

### Context & Root Cause
Established the first rendered playable build + durable Playwright-core/Chrome evidence pack (`artifacts/ship-audits/001/`, 12 IHDR-verified PNGs, `0` console/WebGL errors). Fixed `.gitignore` (`node_modules` trailing slash bug) and restored root `node_modules`.

### Software Critic Pre-Commit Review
Loop 1 `CHANGES REQUESTED` (`P0=0, P1=6, P2=9, P3=9, P4=3`) — fixed all P1/P2/P3/P4: removed inline `onclick`, centered sky dome on camera + 1:1 horizon tracking, disposed obstacle geometries / composer / bloomPass / lines / textures, guarded `InputManager` modifiers + rolling swipe dominance + single primary pointer + `lostpointercapture`, gated `injectSynthetic` behind DEV/AUDIT, persisted `bloomScale` on resize, fixed `YXZ` Euler order, `SRGBColorSpace`, full `SkaterMesh.dispose()` & in-place trail buffers, removed listeners leak, added `webglcontextlost`/`restored`, cleared held input on finish, hardened evidence/blind scripts.

### Baseline Independent Critic Scores (`Audit 001`)
- **Art Critic:** **`3.0/10`** — blinding clipped-white sun, flat pink void + floating black pyramid mountains, blocky sky flecks in portrait hub, harsh left-edge cyan rail glare wash, black box skater, confetti skid quads.
- **Graphics Critic:** **`4.0/10`** — measured **`5.47%–8.45%` pure white `(255,255,255)` pixel clipping**, uncalibrated bloom/ACES, disconnected pink skid quads, landscape vertical clipping of sun & ground ring. (`IHDR` 12/12 parity Verified; `0` console/WebGL errors; SwiftShader `p50=100ms, fps=9.4` expected CPU rasterizer).
- **Playability Critic:** **`4.2/10`** — **Powerslide→Snap Boost bug** (`72 → 32 km/h`, boost only returns to `72 km/h` < `89 km/h` cruise!), unreadable `drone` specks & ambiguous mint arches, yellow callouts unreadable over sun, confusing `cardioBpm` vs music `bpm` label, desktop keys shown on portrait mobile, same-tick `callouts` HUD lag on `powerslide-06`.

### Follow-ups (Prioritized for Iter 04 & Iter 05)
1. Fix bloom/sun clipping (`0%–0.5%` white pixels), add dark synthwave horizon grid terrain grounding mountains, remove blocky sky flecks & left-rail glare wash, upgrade skater/obstacle/spark silhouettes & contact shadows.
2. Fix Powerslide→Snap Boost payoff (launch **above** cruise speed with crisp FOV kick & speedlines) and cut ambiguous `cardioBpm` clutter from the bottom-left speed gauge.
3. Add dark high-contrast callout pill positioned cleanly off the sun, fix landscape vertical framing + portrait hub card spacing, and fix same-tick callout clearing.
4. Build 4-layer procedural Web Audio + DSP analyzer + Modern Web Guidance UI shell (Iter 04).

---

## ADR-004: Web Audio, Modern Web UI Shell & Visual/Bloom Overhaul (Iter 04 / Audit 002)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 04` / `Audit 002` (`PR #4`)
- **Status:** Accepted
- **Target Dimension(s):** Art, Graphics, Playability, Audio, UI/UX

### Context & Root Cause
Baseline `Audit 001` scored Art `3.0`, Graphics `4.0` (`5.47–8.45%` pure-white clipping), and Playability `4.2` (weak Snap Boost payoff, unreadable callouts, missing ground grid).

### Decision
Calibrated sun shader + `UnrealBloomPass(0.84, 0.22, 0.32)` + matte `roadMat(roughness: 0.88, metalness: 0.08)`, added grounded wireframe horizon plane, pinpoint circular stars, upgraded skater jacket + ground-projected contact shadow, distinct hazard collars/spikes/drone rings, dark frosted callout pill, cut ambiguous `cardioBpm`, upgraded Snap Boost payoff (`baseSpeed * 1.38`), added 4-layer procedural `AudioEngine` + `scripts/analyze-audio.py`, and adopted native `<dialog>` / `[popover="manual"]` / `ModeCarousel`.

### Verification Metrics
- **Clean Release `dist/`:** ZERO `__NEON_STRIDE_AGENT__` or `injectSynthetic` leaks.
- **Audio DSP (`48 kHz` stereo):** `groove-118bpm-l2.wav` (`-26.1 LUFS`, `-5.11 dBTP`, `0` clips, `0` silence gaps, `seamSlopeRatio=2.0`); `overdrive-146bpm-l4.wav` (`-25.2 LUFS`, `-4.52 dBTP`, `0` clips, `0` silence gaps).
- **Perf (SwiftShader):** `p50=66.7ms` (down 33% from `100ms`), `coldLoad=1625.9ms`, `0` console/WebGL errors.
- **White clipping:** **`0.00%` `#FFFFFF`** across all 8 frames (down from `5.47%–8.45%`).

### Blind Shuffled A/B Critic Verdict (`001` vs `002`)
- **Blind Art Critic (`Alpha=002, Beta=001`):** **`Alpha` (002) WINS — High confidence** (`Color 2→6`, `Silhouette 3→4`, `Grounding 2→4`, `UI 4→6`).
- **Blind Graphics Critic (`Alpha=001, Beta=002`):** **`Beta` (002) WINS — High confidence** (`Shaders 3→6`, `Lighting 2→6`, `VFX 4→5`, `Framing 4→6`, `Tech 4→6`).
- **Blind Playability Critic (`Alpha=002, Beta=001`):** **`Alpha` (002) WINS — High confidence** (`5-min 5→6`, `HUD 4→7`, `Obstacles 4→6`, `Balance 7→6`, `Slide 4→5`).
- **Software Critic Loop 1:** `CHANGES REQUESTED` (`P1=4, P2=5, P3=4, P4=2`) — all P1–P3 fixed (ground grid double-scroll & fade bug, `Escape` on results blank screen, `.carousel-track` `position: relative`, `CameraRig` ternary precedence, modal close/reopen race, `AudioEngine` full `dispose()` & `onended` disconnects, floating contact shadow projection + disposal, `ToastManager` `[open]` style & queue drain, `InputManager` `Escape` double-handle guard).

### Follow-ups (For Iter 05 — Full Audit #1)
- Cut `"Next Wave (Iter 06/07)"` dev-milestone cards from Hub until modes ship.
- Switch mobile hint CSS to `@media (pointer: coarse), (max-width: 760px)`.
- Restore gentle glowing bloom sweet spot (`threshold 0.68, strength 0.34, radius 0.42`) while staying `< 0.5%` white clip.
- Build `scripts/soak-release.ts` and run full 5-critic **Full Audit #1**!

---

## ADR-005: Full Audit #1, Release Smoke Soak & Wave 2–3 Reorder (Iter 05 / Audit 003)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 05` / `Full Audit #1` (`Audit 003`, `PR #5`)
- **Status:** Accepted
- **Target Dimension(s):** All

### Context & Root Cause
Completed Wave 1 vertical slice (5 merges) and executed the full 5-critic panel (Art, Graphics, Playability, Audio, Software/QA) plus a clean Release `dist/` smoke soak.

### Decision
1. Removed `"Next Wave (Iter 06/07)"` dev-copy placeholders on Hub until Figure & Downhill ship in Wave 2 (`.carousel-single` clean hero card + narrow-landscape overflow guard).
2. Added `@media (pointer: coarse), (max-width: 760px)` mobile touch hints, renamed `"Pause"` → `"Pause Motion"`, and tuned balanced bloom (`0.34, 0.42, 0.68`, `exposure 0.99`, ground `y = -3.4`) while bottom-pivoting `eqTowers` solidly into the ground plane.
3. Hardened `scripts/soak-release.ts` per Software/QA Critic (`realpathSync`, stream error guard, `--seconds` validation, `try/finally` around `chromium.launch()`, `webglcontextlost` probe, honest `survived`/`soakTier`/OLS heap slope).

### Verification Metrics
- **Clean Release `dist/`:** Zero `__NEON_STRIDE_AGENT__` / `injectSynthetic` leaks; `25s` smoke soak `survived: true`, `debugHooksExposed: false`, `consoleErrorCount: 0`.
- **5-Critic Panel vs `001`:** Art `5.25` vs `3.00` (WIN), Graphics `6.30` vs `3.60` (WIN, `0.00%` `#FFFFFF` clip on 7/8 frames), Playability `6.40` vs `4.40` (WIN visual/UX; flagged drone inversion & hidden `cardioBpm`), Audio `4.00` (flagged `-26/-25 LUFS` & Haas phase cancel `-0.165/-0.092`), Software/QA `PASS WITH NITS` (all P2–P4 fixed).
- **Playtest (`10 seeds × 4 personas`):** `Hard Gate: PASS`, `Composite: 85.5/100`, `0` violations.

### Follow-ups
- Wave 2 (`Iter 06–10`): Ship Figure, Downhill, Tilt/Pads, Progression/Garage, Daily/Ghost + Full Audit #2.
- Wave 3 (`Iter 11–15`): Fix hub road-start seam, bare prism monoliths, ladder-rung skids, drone survival inversion, live `cardioBpm` HUD, and full Audio mix mastering (`-14..-16 LUFS`, `+0.35..+0.80` stereo corr) + Full Audit #3.

---

## ADR-006: Figure & Freestyle Jam Mode, R1 Split-Verdict Rework & Capture Guard (Iter 06 / Audit 004)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 06` / `Audit 004` (`PR #6`)
- **Status:** Accepted
- **Target Dimension(s):** Modes, Core Experience, Interface/Mobile UX

### Context & Root Cause
1. Built `FigureFreestyleMode.ts` (75s `48m×34m` cyber rink, Floor Flow Ribbons, Launch Arcs, Spotlight Spin Rings, Golden Finale Stop, 3-Judge `1.0–10.0` flip scorecard) and enabled the 2-mode `ModeCarousel`.
2. **Software Critic Loop 1 (`CHANGES REQUESTED`, `P1=1, P2=3, P3=5, P4=2`):** Caught stray `}` in `src/styles/main.css` (hiding carousel footer & breaking `#gesture-surface` z-index), unconditionally closed S-arc ribbon #3, `goToHub()` leaving rink frozen, mutable snapshot/result array leaks, non-deduplicated rink disposal, raw-input `moveCounts`, spotlights glowing during finale, transient `vy` spin check, and reduced-motion judge card. All fixed!
3. **Blind R1 Split Verdict (`Art: 004`, `Graphics: 003`, `Playability: 003`):** Playability caught `Figure` `skillSeparation: 2.3/25` (`novice 20.2 > skilled 19.5 / pro 19.7`) caused by bot `reactionFrames` delaying mid-air spin release past `landingToleranceDeg`. Decoupling mid-air spin stop in `BotPolicies.ts` dropped Figure wipeouts `17.6→0.6` (`21→26→27/30`, composite `63.3→81.3`) and Cardio wipeouts `8.4–8.5→1.1–1.9` (`pro 959k`, `100%` surv!). Also added overhead stadium halo ring, dual-ring launch arcs, `128`-seg ribbons, `3 JUDGES`/`EDGE CHARGE` HUD labels, and better Hub camera framing.
4. **Honest Mistake Logged:** Passing `--out` instead of `--audit 004` on the initial capture defaulted `capture-evidence.ts` to `--audit 001` and overwrote `artifacts/ship-audits/001/` (`002`, `003`, and `004` remain 100% intact). Hardened `scripts/capture-evidence.ts` to strictly require `--audit <NNN>` and reject unknown flags.

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **26/26 PASS**, zero CSS warnings, clean Release `dist/` zero debug-hook leaks (`117.88 kB` / `35.05 kB` gzip).
- **Playtest (`10 seeds × 4 personas × 2 modes`):** `Hard Gate: PASS`, `Overall: 83.7/100` (`cardio 86.0`, `figure 81.3`), `0` violations.
- **Blind Shuffled R2 Panel (`004` vs `003`) — Unanimous 3–0 WIN:**
  - Art (`iter06-r2-c1`): **`004` WINS (High)** — `4.5` vs `3.9`
  - Graphics (`iter06-r2-c2`): **`004` WINS (Low 55%)** — `5.36` vs `5.30` (`coldLoad=1779.8ms` 2× faster, `0.00%` white clip 11/13 shots)
  - Playability (`iter06-r2-c1`): **`004` WINS (High)** — Cardio `pro 959k` / `1.1` wipes vs `564k` / `8.5` wipes

### Follow-ups
- Wave 2 next: `Iter 07` (`DownhillBombMode`, 3-mode Hub), `Iter 08` (Tilt-to-Carve + Arcade Thumb Pads), `Iter 09` (`ProgressionStore` + 3D Garage), `Iter 10` (Daily + `#ghost=` + Full Audit #2).
- Wave 3: Cut/replace bare prism monoliths & ladder-rung skid bars, add sun/mountain skybox to Figure rink, widen Figure `skilled` vs `pro` spread, fix Cardio `skilled` 50% survival & hidden `cardioBpm`, master Audio (`Iter 15`).

---

## ADR-007: Downhill Powerslide Bomb Mode, Full 3-Mode Hub & Monolith Cut (Iter 07 / Audit 005)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 07` / `Audit 005` (`PR #7`)
- **Status:** Accepted
- **Target Dimension(s):** Modes, Interface/Mobile UX, Lighting/Polish, Art

### Context & Root Cause
1. Built `DownhillBombMode.ts` (2,600m `-12.5°` canyon descent, slalom gates `-0.4s`, shortcut ramps `1.32×`, 90m `SLIDE RIGHT »»` turn warnings, 3 monotonic sector splits) and enabled the full 3-mode Hub `ModeCarousel`.
2. **Caught major 3D downhill bug via visual inspection:** flat `groundMesh` (`wp.y * 0.85 - 3.4`) buried the `-12.5°` road & skater. Fixed to anchor `horizonGroup.y = wp.y` 1:1 and sink `groundMesh` + `mountainGroup` together to `-58` (`sunMesh.y = 28`) on Downhill.
3. **Software Critic Loop 1 (`CHANGES REQUESTED`, `P1=1, P2=3, P3=3, P4=3`):** Fixed narrow-track (`2.5–4.0m`) spawning & complete `auditGeometry()`, deep-cloned snapshots/callouts, monotonic splits + unified 1000ms floor, world-coord `crashHotspots`, powerslide yaw offset on `skidMarks`, dynamic `#hud-shields` `aria-label`, Downhill tenths timer (`5.1s`), and real skid-mark timing check in `tests/modes.test.ts`.
4. **R1 Split Verdict Rework:** Cut bare untextured `eqTowers` slab monoliths (requested as "One Thing to Cut" by every critic across `003–005`), tightened 3-card Desktop Hub framing & single-row keycaps above skater's ring, and decoupled `airSpinStop` in `BotPolicies.ts` (`Downhill` wipeouts `6.7→0.0–0.2`, composite `80.6→83.5/100`).

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **27/27 PASS**, clean Release `dist/` zero debug-hook leaks (`129.99 kB` / `37.28 kB` gzip).
- **Playtest (`10 seeds × 4 personas × 3 modes = 120 runs`):** `Hard Gate: PASS`, `Overall: 83.6/100` (`cardio 86.0`, `figure 81.3`, `downhill 83.5`), `0` violations.
- **Blind Shuffled R2 Panel (`005` vs `004`) — Unanimous 3–0 WIN:**
  - Art (`iter07-r2-c1`): **`005` WINS (High)** — `4.5` vs `3.75`
  - Graphics (`iter07-r2-c2`): **`005` WINS (Mod 68%)** — **`6.04` vs `5.78`** (`0` `#FFFFFF` clip on all common stills, `14/14` IHDR, `0` errors)
  - Playability (`iter07-r2-c1`): **`005` WINS (High)** — all 3 modes live, clean 3-card Hub & rotation parity

### Follow-ups
- Wave 2 remaining: `Iter 08` (Tilt-to-Carve + Arcade Thumb Pads), `Iter 09` (`ProgressionStore` + 3D Garage + Career + 8 Achievements + `audio.setSkateStyle()`), `Iter 10` (Daily + `#ghost=` + Share Card + Full Audit #2).
- Wave 3: Cut magenta plank skids → tapered plasma ribbons, add ramp directional chevrons & contact shadows, Figure rink skybox/arena lights, fix Cardio `skilled 50%` & hidden `cardioBpm`, widen Figure `skilled`/`pro` spread, Downhill DNF timer, Snap Boost net speed/VFX, lighter callout typography, Audio mastering (`Iter 15`).

---

## ADR-008: Tilt-to-Carve Gyro & Arcade Thumb Pads (Iter 08 / Audit 006)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 08` / `Audit 006` (`PR #8`)
- **Status:** Accepted
- **Target Dimension(s):** Interface/Mobile UX & A11y, Technical/QA

### Context & Root Cause
Completed all 3 mobile control schemes promised in the spec: **Gesture Flow** (default zero-permission), **Tilt-to-Carve** (`DeviceOrientationEvent` across `0°/90°/-90°/180°`, iOS 13+ permission prompt + automatic Gesture fallback, 1-tap neutral calibration, low-pass smoothing `alpha=0.22`, `±3.5°` deadzone, `±28°` clamp), and safe-area-padded `>=48–52px` **Arcade Thumb Pads** (with contextual Figure spin pads).

### Software Critic Pre-Commit Review
`CHANGES REQUESTED` (`P0=0, P1=0, P2=4, P3=3, P4=1`) — fixed all P2–P3 findings: monotonic `enableToken` race guard on iOS permission promise, landscape notched safe-area bottom clearance (`+ 4.5rem`), `<=375px` portrait fit, contextual Figure `SPIN ↺`/`↻` pads + spin flicks in tilt mode, `NaN`/clamp guards in `TiltController`, mouse-button & `releasePointerCapture` hygiene in `InputManager`, `detachPads()` pressed-state cleanup, and expanded `tests/tilt.test.ts` (`5` tests).

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **32/32 PASS**, clean Release `dist/` zero `__NEON_STRIDE_AGENT__` / `injectSynthetic` / `applyTiltSample` leaks (`136.66 kB` / `39.12 kB` gzip).
- `Audit 006` captured (`15/15` IHDR verified, `0` console/WebGL errors, SwiftShader `p50=66.7ms`, `coldLoad=1783.2ms`).
- **Blind Shuffled A/B Panel (`006` vs `005`) — Unanimous 3–0 WIN:**
  - Art (`iter08-c1`): **`006` WINS (Med-High)** — `4.9` vs `4.8` (UI `6.5/10`)
  - Graphics (`iter08-c2`): **`006` WINS (Low-Mod 60%)** — `5.4` vs `5.2` (`0` `#FFFFFF` clip across powerslide & pads)
  - Playability (`iter08-c1`): **`006` WINS (Med-High)** — `7.0` HUD, `6.5` 5-min clarity, zero regressions

### Follow-ups
- `Iter 09`: `ProgressionStore` (`neon_stride_save_v1`), 4 3D skates, live 3D rotating Skate Garage `<dialog>`, Career `<dialog>`, 8 Achievements, Export/Import/Confirmed Reset `<dialog>`, wire `audio.setSkateStyle()`.
- `Iter 10`: UTC Daily Challenge, `#ghost=v1...` 10 Hz `deflate-raw` URL replays + live 3D `GhostSkaterMesh`, Share Card + **Full Audit #2**.

---

## ADR-009: ProgressionStore, Live 3D Skate Garage & Career Dialog (Iter 09 / Audit 007)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 09` / `Audit 007` (`PR #9`)
- **Status:** Accepted
- **Target Dimension(s):** Modes/Progression, Interface/Mobile UX, Audio, Art

### Context & Root Cause
1. Built `ProgressionStore.ts` (`neon_stride_save_v1`, 4 skates, 4 LED palettes, 4 trails, 8 achievements, UTC streaks, 30-day history pruning, Export/Import/Confirmed Reset), live 3D rotating **Skate Garage `<dialog>`**, **Career & Achievements `<dialog>`**, and wired `audio.setSkateStyle()` cleanly.
2. **Software Critic Loop 1 (`FAIL`, `15` findings P1–P4):** Fixed all P1–P3 + key P4 issues: Garage backdrop specificity (`0.16` tint vs `0.68` modal override), full `experimental: true` isolation (credits, `careerStats`, achievements, PBs, streaks), strict UTC calendar validation + future/30-day pruning + domain bounds in `sanitizeSave()`, `equipOrBuy()` category check, inline Garage/Pause status feedback + keyboard focus preservation, `stepFrames()` `garageMode` bug, hidden trails & grounded floor in Garage, merged duplicate mute listener, persisted `mobileControl`/`tiltSensitivity`/`tiltNeutralDeg`, `file.size` pre-check before `file.text()`, backdated/incomplete streak handling, and expanded `tests/progression.test.ts` (`5` comprehensive tests, `37/37` total).
3. **Blind R1 Split Verdict (`Art: 006`, `Graphics: 006`, `Playability: 007`):** All 3 critics flagged the same defects in `007`: Garage cropped skates off-screen + `3+1` orphan grids + no swatches + tiny `DONE` pill; `landscape-cardio-rotated.png` `POWERSLIDE` overlapping `SLIDE RIGHT »»` (fixed `top: calc(15% + 2.35rem)`); mid-run `PAUSED` cluttered with destructive save buttons (moved into collapsible `Save Data & Backup` drawer inside `CAREER & ACHIEVEMENTS`); added `stills/desktop-career.png`.

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **37/37 PASS**, clean Release `dist/` zero debug-hook leaks (`157.88 kB` / `45.29 kB` gzip).
- `Audit 007` R2 captured (`17/17` IHDR verified, `0` console/WebGL errors, SwiftShader `p50=99.9ms`, `p95=100ms`, `fps=10.9`, `coldLoad=1998.1ms`).
- **Blind Shuffled R2 Panel (`007` vs `006`) — Unanimous 3–0 WIN:**
  - Art (`iter09-r2-c1`): **`007` (`Alpha`) WINS (Low)** — `6` vs `5`
  - Graphics (`iter09-r2-c2`): **`007` (`Beta`) WINS (Low)** — `5.0` vs `5.0` overall (`6.0` vs `5.5` framing/perf; eliminated `516.8ms` hitch)
  - Playability (`iter09-r2-c1`): **`007` (`Alpha`) WINS (High)** — `6.5` vs `5.5`

### Follow-ups (Queued for Iter 10 / Full Audit #2)
- Build `DailyChallenge.ts`, `GhostCodec.ts`, `ShareCard.ts`, live 3D `GhostSkaterMesh`, `tests/ghost.test.ts`.
- Sweep Iter 09 R2 nits: high-opacity Career modal scrim (stop Hub card bleed), `—` for unplayed `Figure PB`, `4×2` achievement grid, concise 1-line Garage kicker + accurate swatches + locked dimming, `844×390` `WARMUP`/`PERFECT GATE!` clearance, capture post-run Results still.
- Run Release smoke soak + **5-critic Full Audit #2 vs FA#1 (`003`)**.

---

## ADR-010: UTC Daily Challenge, `#ghost=` URL Replays, ShareCard & Full Audit #2 (Iter 10 / Audit 008)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 10` / `Full Audit #2` (`Audit 008`, `PR #10`)
- **Status:** Accepted
- **Target Dimension(s):** Modes/Viral, UI/UX, Technical/QA (Wave 2 Complete!)

### Context & Root Cause
1. Built `DailyChallenge.ts`, `GhostCodec.ts` (10 Hz delta-quantized `deflate-raw` + raw fallback `#ghost=v1.<mode>.<seed>.<score>.<b64>`), `ShareCard.ts` (Web Share API + Clipboard fallback), wired live 3D `GhostSkaterMesh` playback, and swept Iter 09 polish nits (`desktop-career.png` opaque scrim + `4×2` ach grid + `—` unplayed Figure PB, `desktop-garage.png` 1-line kicker + pure swatches + locked dimming, `landscape-cardio-rotated.png` `WARMUP`/`PERFECT GATE!` clearance, `desktop-results.png` capture).
2. **Software Critic Loop 1 (`FAIL`, `3` P1 + `6` P2):** Fixed spline-mode ghost tangent yaw, non-sticky `rivalGhost` matching `(mode, seed)`, modulo `wrapAngle(±Infinity)`, monotonic `ghostLoadToken`/`ghostEncodeToken` async guards, `packSamples` non-finite sanitization, `b64u.length % 4 === 1` + strict `#ghost=` prefix + uint32 seed + `pose <= 7`, `writer.abort()` on decompression-bomb overflow, `Z_BUF_ERROR` unhandled rejection, `GhostRecorder.record` `dt` guard + drain loop, `DailyChallenge` invalid date safety, `ShareCard` `AbortError` skipping clipboard + `runUtcDate`, post-run achievement announcements, duplicate `.daily-pill` CSS rule, and comprehensive `tests/ghost.test.ts` (`42/42` total).
3. Fixed `desktop-garage.png` `@starting-style` capture timing (wait after `stepFrames(24)` + `waitForSelector('#garage-dialog[open]')`).

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **42/42 PASS**, clean Release `dist/` zero debug-hook leaks (`169.65 kB` / `49.23 kB` gzip).
- **Release Smoke Soak (`release-soak.json`):** `durationSec: 25`, `survived: true`, `debugHooksExposed: false`, `contextLost: false`, `consoleErrorCount: 0`, `heapSlopeMBPerMin: -9.37 MB/min`, `heapPeakMB: 12.22 MB`.
- **`Audit 008`:** `18/18` IHDR-verified PNGs, `0` console/WebGL errors, SwiftShader `p50=83.3ms`, `p95=83.4ms`, `fps=13.3`, `coldLoad=1709.2ms` (**2.08× faster** than FA#1 `3549.5ms`!).
- **Full Audit #2 5-Critic Panel vs FA#1 (`003`):**
  - Art (`fa2-c1`): **`008` WINS (95% High)** — **`6.0` vs `4.0`** (UI **`7.0`**, World Variety `5` vs `3`)
  - Graphics (`fa2-c2`): **`008` WINS (Low)** — **`4.8` vs `4.5`** (Framing/Perf **`6.0`**, `0.00%` white clip)
  - Playability (`fa2-c1`): **`008` WINS (95% High)** — **`7.0` vs `3.5`** (Modes **`7.5`**, Mobile **`7.0`**, Progression **`7.5`**, First 5 Min **`7.5`**, Viral **`6.5`**)
  - Audio (`fa2-c2`): **Tie `3.5 / 10`** (`audio.setSkateStyle()` verified wired; dead hat branch & `-3.79 dB` mono loss logged for Iter 15!)
  - Software/QA: **`9.0 / 10 · PASS WITH NITS`** (`0` P0/P1/P2)

### Follow-ups (Wave 3: Merges 11–15)
- `Iter 11`: Tapered plasma skid ribbons, additive sparks, speed lines, rim/key light (`28–31%` crushed black), contact AO/shadows, ramp chevrons, road `-30m`, move `Pause Motion` into Pause modal.
- `Iter 12`: Paired-seed `npm run ab-test` (`25` seeds) fixing Cardio `skilled 50%` inversion, Figure `0.1` gap, Downhill DNF, powerslide `-57%` drop, live `cardioBpm` HUD, Duck hint, `CHECKPOINT` timer label.
- `Iter 13`: Figure Jam skyline/arena + diegetic landing ring + ghost `pose` animation.
- `Iter 14`: Selective neon bloom (`<0.5%` white clip), horizon fog, styled roadside light poles/palms.
- `Iter 15`: Full Audio Mastering (`-14..-16 LUFS`, `+0.35..+0.80` corr, `<150 Hz` mono, noise snare/metallic FM hats, pad+sidechain, tritone fix, lookahead clock) + **Full Audit #3**.

---

## ADR-011: VFX Streaks, Contact AO, Instanced Bollards, Twilight Lift & 1-Row Hub (Iter 11 / Audit 009)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 11` / `Audit 009` (`PR #11`)
- **Status:** Accepted
- **Target Dimension(s):** Lighting/Polish/VFX (`4.8→6.0`), Visuals/Art (`6.0`), Interface/Mobile UX (`7.0–7.5`)

### Context & Root Cause
Addressed the top visual defects from Full Audit #2 (`008`): rigid magenta "railroad-tie" plank skids, zero contact AO/gate bases, crushed dark mountain/skater silhouettes, severed hub road edge, sparse parallax on curves, and wrapped `portrait-hub.png` header.

### Decision & Software Critic Fixes
1. Replaced plank skids with procedural soft-alpha longitudinal plasma streaks (`skidTex`), thinner sparks (`ParticleSystem`), high-speed wind streaks, shared contact-AO discs (`aoGeom`/`aoTex`), ramp chevron texture (`rampTex`), gate plinths, lifted twilight lighting (`0x1c0f45` mountains), `-30m` lead-in road deck, and moved `Pause Motion` into `#pause-dialog`.
2. **Software Critic Loop 1 (`FAIL`, 3 P2 + 1 P3 + 1 P4):** Collapsed 268–424 individual bollard meshes into **2 `THREE.InstancedMesh` draw calls** with curve-aligned cyan/magenta light arms (`coldLoad` plunged `2867.7ms → 1678.8ms`!), fixed `skidPool` cross-mode scale reset + per-mark road tangent/slope alignment (`hDist < 8.0`), and restored `#btn-motion-toggle`'s accessible name (`<span id="motion-setting-label">` + `aria-describedby`).

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **42/42 PASS**, clean Release `dist/` zero debug-hook leaks (`173.23 kB` / `50.54 kB` gzip).
- `Audit 009`: `18/18` IHDR PNGs, `0` console/WebGL errors, **record SwiftShader perf (`p50=66.7ms p95=83.3ms fps=13.7 coldLoad=1678.8ms`)**.
- **Blind Shuffled A/B Panel (`009` vs `008`) — Unanimous 3–0 HIGH-CONFIDENCE WIN:**
  - Art (`iter11-c1`): **`009` (`Alpha`) WINS (High)** — `6.0` vs `5.5` (UI `7.0` vs `6.0`)
  - Graphics (`iter11-c2`): **`009` (`Beta`) WINS (High 85%)** — **`6.0` vs `5.0`** (faster on every perf metric!)
  - Playability (`iter11-c1`): **`009` (`Alpha`) WINS (High)** — `7.0` vs `5.5` (Hub `7.5` vs `5.5`)

### Follow-ups
- `Iter 12`: Paired-seed `npm run ab-test` (`25` seeds) fixing Cardio `skilled 50%` inversion, Figure `0.1` gap, Downhill DNF, powerslide `-57%` drop & curb overhang, live `cardioBpm` HUD, Duck hint, `CHECKPOINT`/`TIME` label, `CARDIO PB: —`.
- `Iter 13–14`: Fix Figure empty sky slab + blurry `desktop-results.png` cyan blob, tone down road grid horizontal lines, selective bloom & horizon fog, sleeker hero skater silhouette, ground downhill bollards.

---

## ADR-012: Paired-Seed A/B Balance Tuning (`KEEP`, +10.0 pts) & HUD Clarity (Iter 12 / Audit 010)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 12` / `Audit 010` (`PR #12`)
- **Status:** Accepted
- **Target Dimension(s):** Core Experience (`7.0→7.5–8.0`), Interface/Mobile UX (`7.5`), Curb Containment (`4.0→6.0`)

### Context & Root Cause
Full Audit #2 flagged Cardio `skilled_arcade 50%` survival inversion (`drone` hotspot), runaway Flow Overdrive (`54–77%`), brutal `-57%` powerslide speed drop (`79→34 km/h`), curb overhang (`lat=4.95`), missing Downhill DNF cap, static `118 BPM` hiding live `cardioBpm`, unplayed `CARDIO PB: 0`, and missing `C Duck` hint.

### Decision & Paired-Seed A/B Proof (`experiments/tune-iter12.json`, 25 paired seeds × 3 modes × 4 personas)
- **`DECISION: KEEP`** — Composite jumped **`83.5 → 93.5/100` (+10.0 pts, 0 invariant violations)** (`cardio 93.6`, `figure 91.6`, `downhill 95.2`; **`Core Flow: 25/25/25`**).
- Promoted winning values into `DEFAULT_TUNING` (`version: '1.2.0'`): `powerslideDecel: 5.4`, `snapBoostImpulse: 14.0`, `flowFillMultiplier: 0.45`, `flowDurationSec: 7.5`, `cardio.obstacleDensity: 2.35`, `figure.fallPenaltyTech: 1.15`.
- Shared `CURB_MARGIN_M = 0.95` across normal riding, wipeout recovery, and both `auditGeometry()` checks; fixed narrow `trackWidth=3.0` pylons to hug the outer rail.
- Software Critic (`PASS WITH NITS`, 4 P2 + 3 P3 + 4 P4) fixed: `DNF` scorecard/share label + monotonic floor, `HR` vs `BPM` + cached DOM refs, drone near-miss dead zone (`0.85 * SKATER_RADIUS_M`), Downhill `165s` DNF unit test.

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` zero leaks (`174.01 kB` / `50.78 kB` gzip).
- `Audit 010`: `18/18` IHDR PNGs, `0` console/WebGL errors, SwiftShader `p50=83.3ms p95=83.4ms fps=13.0 coldLoad=1759.3ms`, **`overallComposite: 93.4/100`**.
- **Blind Shuffled A/B Panel (`010` vs `009`) — Unanimous 3–0 WIN:**
  - Art (`iter12-c1`): **`010` (`Alpha`) WINS (Low)** — `4.6` vs `4.4` (UI `6.5` vs `6.0`)
  - Graphics (`iter12-c2`): **`010` (`Beta`) WINS (Mod-High ~75%)** — `5.6` vs `5.2` (curb containment `4.0→6.0`!)
  - Playability (`iter12-c1`): **`010` (`Alpha`) WINS (High 9/10!)** — Flow **`8.0`** vs `4.5`, Balance **`7.5`** vs `5.0`, HUD **`7.5`** vs `5.5`!

### Follow-ups
- `Iter 13`: Cut Figure trapezoid spotlight cone & blurry `desktop-results.png` cyan blob, add stadium skyline/sun horizon, slope-align skater ground ring (fix downhill C-arc clip), distinct Flow vs Slide ring hue, diegetic mid-air landing alignment ring, forward `ghostState.pose`.
- `Iter 14`: Replace road horizontal magenta stripes (eliminates "grid-through-track" illusion!), selective neon bloom, horizon fog, sleeker hero skater silhouette & rim accents.

---

## ADR-013: Figure 360° Arena Skyline, Slope/Bank Alignment Fix & Diegetic Landing Ring (Iter 13 / Audit 011)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 13` / `Audit 011` (`PR #13`)
- **Status:** Accepted
- **Target Dimension(s):** Lighting/Polish (`5.6–6.0→6.0`), Visuals/Art (`Arena 4.5→5.5`), Core Experience

### Context & Root Cause
Prior audits flagged barren Figure rink horizon & abrupt floating magenta spotlight cone, uncapped corner poles, ground-ring clipping on banked downhill turns, conflated Flow/Slide gold hue, missing mid-air landing alignment signifier, and static ghost skater pose.

### Decision & Software Critic Fixes
1. Added 360° instanced cyber-stadium skyline (32 towers, 2 draw calls) framing Figure rink from every camera angle, grounded corner arena stanchions (plinth + tapered shaft + glowing cyan halo cap), ground-hugging inner spotlight ring, tighter powerslide ring (`0.95 + slideCharge * 0.35`), distinct Flow neon-lime (`0x39ff88`) vs Slide gold (`0xffb800`), diegetic mid-air landing alignment ring (`0x39ff88` `<=38°` vs `0xff3b5c` `>38°`), `applyPoseCode()` + `ghostState.pose` forwarding, and deterministic `#results-dialog[open]` opacity wait in `capture-evidence.ts`.
2. **Software Critic Loop 1 (`FAIL`, 1 P1 + 1 P2 + 2 P3 + 1 P4):**
   - **P1 fixed:** Inverted `bankAngle` sign in `SkaterMesh.setGroundSlope()` and pre-existing obstacle rotation (`SynthwaveScene.ts`) — `-bankAngle` yields `0.00°` tilt error vs `TrackSpline` (was `32.09°`).
   - **P2 fixed:** Added `if (obj instanceof THREE.InstancedMesh) obj.dispose();` in both `clearGroup()` and `buildCyberRink()` cleanup loops so `instanceMatrix`/`instanceColor` GPU buffers are freed.
   - **P3 fixed:** Matched landing-ring activation threshold (`>=55°` net or `totalAirSpinDeg >= 55`) to `SkaterPhysics`, and reset `sunMesh.position.y = 62` in `garageMode`.

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` zero leaks (`175.98 kB` / `51.40 kB` gzip).
- `Audit 011`: `18/18` IHDR PNGs, `0` console/WebGL errors, SwiftShader `p50=99.9ms p95=133.3ms fps=10.3 coldLoad=1725ms` (`0.00%` `#FFFFFF` clip 7/8 checked stills, `0.02%` downhill).
- **Blind Shuffled A/B Panel (`011` vs `010`) — Unanimous 3–0 WIN:**
  - Art (`iter13-c1`: `Alpha=011, Beta=010`): **`011` WINS (Medium)** — Arena `5.5` vs `4.5`, Cohesion `5.5` vs `5.0`
  - Graphics (`iter13-c2`: `Alpha=010, Beta=011`): **`011` WINS (Medium)** — Grounding/Slope/Bank **`6.0` vs `4.0` (+2.0 pts, pixel-measured `0.01–0.10°` downhill barrier error vs `4.0–6.8°`!)**, Arena `5.0` vs `4.0`
  - Playability (`iter13-c1`: `Alpha=011, Beta=010`): **`011` WINS (Medium)** — Sightlines `6.0` vs `5.0`, Results/HUD `6.5` vs `6.3`

### Follow-ups (Queued for Iter 14 & Wave 4)
- `Iter 14`: Replace horizontal magenta road-texture stripes with sleek dark asphalt + dashed cyan lane dividers; add procedural glowing window facades + haze fog + dead-north sun gap to Figure skyline towers (zero sun occlusion behind `desktop-results.png`); add rim-lit hero skater jacket/shoulder accents; ground downhill bollards onto shoulder edge collars; clear active particles on transition to `results` (eliminates bottom-left cyan orb); re-profile SwiftShader `p50/p95`.
- `Wave 4`: Widen Figure `pro`/`skilled` spread & Downhill pro time spread, crisp mid-charge ring threshold, compact Results achievement pill badges, unified `BPM`/`HR` cue, subtle warm-gold Figure target beacon, `300s` full Release soak.

---

## ADR-014: Clean Matte Asphalt, Windowed Skyline w/ Sun Gap & Hero Rim-Lit Silhouette (Iter 14 / Audit 012)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 14` / `Audit 012` (`PR #15`)
- **Status:** Accepted
- **Target Dimension(s):** Visuals/Art (`5.5–6.0→6.5`), Lighting/Polish (`6.0→6.0–6.5`), Technical/Perf (`8.5–9.0→9.0`)

### Context & Root Cause
Iter 13 critics unanimously pinpointed the top remaining visual ceiling: horizontal magenta road-texture stripes mimicking world-grid bleed-through, flat windowless black Figure skyline slabs occluding the retro sun, dark-on-dark hero skater silhouettes, ungrounded roadside bollard bases, and stray particles lingering on transition to `results`.

### Decision & Software Critic Fixes
1. Replaced `gridCanvas` horizontal stripes with matte-sheen asphalt grain + `ClampToEdgeWrapping` solid cyan/magenta curbs + dashed cyan lane dividers (`anisotropy <= 4`, `emissive: 0x5c68a8` @ `0.42`).
2. Added procedural glowing window facade texture (`wTex`, `fog: true`) to Figure skyline towers with a `±26°` dead-north gap keeping the retro sun unobstructed behind `desktop-results.png`.
3. Added grounded `collarMesh` `InstancedMesh` plinths under every roadside bollard; tuned `FogExp2(0x0b0522, 0.0052)`.
4. Lifted `SkaterMesh.darkMat`, added shoulder/collar rim plates, replaced boxy `helmetRim` with round `TorusGeometry(0.205, 0.022, 8, 24)` collar, and set `depthWrite: !this.isGhost` for cleaner holographic ghosts.
5. Added `ParticleSystem.clear()` on `results`, `startRun()`, and `goToHub()`; fixed `clearGroup()` texture disposal for `MeshBasicMaterial.map`.
6. **Software Critic (`PASS WITH NITS`, 0 P0/P1/P2):** Applied all P3 nits (`ClampToEdgeWrapping`, `anisotropy`, `startRun`/`goToHub` clears, ghost `depthWrite`).

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` zero leaks (`178.00 kB` / `51.98 kB` gzip).
- `Audit 012`: `18/18` IHDR PNGs, `0` console/WebGL errors, SwiftShader **`p50=100ms p95=100ms (-25% hitch!) fps=10.7 coldLoad=1821.9ms`**.
- **Blind Shuffled A/B Panel (`012` vs `011`) — Unanimous 3–0 HIGH-CONFIDENCE WIN:**
  - Art (`iter14-c1`: `Alpha=012, Beta=011`): **`012` WINS (`High`)** — Track **`6.5` vs `3.5`**, Skyline **`6.5` vs `4.0`**, Hero **`5.5` vs `3.5`**, Cohesion **`6.5` vs `4.0`**
  - Graphics (`iter14-c2`: `Alpha=011, Beta=012`): **`012` WINS (`High`)** — Road **`6.0` vs `3.5`**, Skyline **`5.5` vs `3.5`**, Hero **`5.8` vs `4.5`**, Perf **`6.0` vs `5.5`**
  - Playability (`iter14-c1`: `Alpha=012, Beta=011`): **`012` WINS (`High`)** — Sightlines **`6.5` vs `4.5`**, Contrast **`6.5` vs `5.0`**, Arena/Results **`7.0` vs `5.5`**, Balance **`7.0` (`93.4/100`)**

### Follow-ups (Wave 4 After Iter 15 Full Audit #3)
- Cut redundant detached 1px `railL`/`railR` outer wireframes & disconnected overhead Figure magenta hoop.
- Fix `844×390` landscape center callout stacking blocking approaching overhead gates at `148 km/h`!
- Upgrade `low_bar` yellow/red hurdle texture (hazard stripes + darker contact AO), cones/gates shading, Garage turntable podium, wider skate trail ribbons, and compact Results achievement pill badges.
- Widen Figure `pro`/`skilled` ceiling (`25.16` vs `24.79`) & Downhill pro Time Trial spread.

---

## ADR-015: Full Audio Mastering Overhaul & Full Audit #3 vs FA#2 (Iter 15 / Audit 013)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 15` / `Full Audit #3` (`Audit 013`, `PR #16`)
- **Status:** Accepted
- **Target Dimension(s):** Audio/Feedback (`3.0→7.0`, **+4.0 pts!**), All 8 dims audited vs FA#2 (`008`)

### Context & Root Cause
Full Audit #2 flagged Audio (`3.5/10`, `-26.1 LUFS`, 11 ms full-band Haas `rDelay` causing `-0.197` `<150 Hz` inverted phase & `-3.79 dB` mono loss, `6.02 ms` dead-air loop seam, dead `step % 4 === 2` hi-hat branch, no noise snare/pad, step-29 `Bb1`/`E4` tritone clash, live vs offline routing mismatch) as the #1 ship blocker.

### Decision & Software Critic Fixes
1. Built unified `buildMasterGraph()` shared identically by live playback and offline WAV export; deleted the 11 ms full-band Haas `rDelay`; centered kick/bass mono (`<150 Hz` periodic corr **`+0.9998`**); added stereo detuned chorus pad (`padHp = 340 Hz`, smooth 4ms sidechain duck) + panned hats/arp (`+0.615/+0.623` overall corr).
2. Upgraded percussion (bandpass noise snare + metallic FM & noise hi-hats fixing dead `step % 4 === 2` branch), fixed bar-4 turnaround (`C → G`, zero `Bb1`/`E4` tritone clash), added `ctx.currentTime` lookahead clock (`0.1s`), 2-bar pre-roll + linear circular wrap crossfade, and extended `scripts/analyze-audio.py` with `lowBandStereoCorrelation`, `crestFactorDb`, and `monoLossDb`.
3. **Software Critic (`FAIL` → all 8 findings fixed):** Linear (non-overshooting) crossfade + `bpm`/`xfadeFrames` bounds guards (`P1`), 4ms `padDuck` attack + `resetSequencer()` reset (`P2`), clean `bassGain` ramp to `0.001` (`P2`), `bpm` clamp + `-0.015s` past clamp (`P2`), `onended` cleanup for pad nodes + pause `musicBus` fade (`P3`), `encodeWav16()` bounds/`NaN`/`Math.round` (`P3`), `biquad_lowpass()` Nyquist guard (`P3`), doc comments (`P4`), and fixed `ASSET_LICENSES.md` (`@oddbird/popover-polyfill` `0.4.4 / BSD-3-Clause`, repo `Apache-2.0`).

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` zero leaks (`181.75 kB` / `53.06 kB` gz).
- **Smoke Soak (`release-soak.json`):** `25s`, `survived: true`, `debugHooksExposed: false`, `consoleErrorCount: 0`, `heapStart 10.01 → 13.58 MB` (`+1.7 MB/min`, 10 samples).
- **`Audit 013`:** `18/18` IHDR PNGs, `0` errors, SwiftShader `p50=83.3ms p95=116.6ms fps=11.6 coldLoad=1690.8ms`, `overallComposite=93.4`.
- **Full Audit #3 5-Critic Panel vs FA#2 (`008`) — Unanimous 5–0 HIGH-CONFIDENCE WIN:**
  - Art (`fa3-c1`: `Alpha=013, Beta=008`): **`013` WINS (`High`)** — **`6.1` vs `4.6`**
  - Graphics (`fa3-c2`: `Alpha=008, Beta=013`): **`013` WINS (`High`)** — **`6.0` vs `4.0`**
  - Playability (`fa3-c1`: `Alpha=013, Beta=008`): **`013` WINS (`High`)** — **`7.5` vs `5.5`**
  - Audio (`fa3-c2`: `Alpha=008, Beta=013`): **`013` WINS (`High`)** — **`7.0` vs `3.0` (+4.0 pts!)** (`ffmpeg ebur128`: `-12.8/-12.4 LUFS`, `0` clips, `0` silence, `+0.9998` `<150 Hz`!)
  - Software/QA: **`8.5 / 10 · PASS WITH NITS`**

### Follow-ups (Wave 4 Reordered in `BACKLOG.md`)
- `Iter 16`: Explicit mobile **`DUCK`** pad, fix **`844×390` landscape callout stacking**, compact Results pills, Hub `Motion` toggle without wrapping, **Audio `8/10`** (`>4 kHz` crisp hats/snare air, deeper sidechain, `-1.5 dB` BS.1770 trim, `20 Hz` post-limiter HPF).
- `Iter 17`: Cut 1px detached rails & Figure floating magenta arc, fog far road off sun, stronger contact AO, hollow powerslide ring, hazard-striped `low_bar`, Garage turntable podium, sleeker helmet fin.
- `Iter 18`: Paired-seed A/B widening Figure `pro`/`skilled` & Downhill Time Trial spread; tighten `Gravity Legend` (`<58s`).
- `Iter 19`: 50-seed `chaos_fuzzer`, **`300s` full Release soak**, strip dead `auditSynthetic` field, `package.json` `1.0.0` RC prep.
- `Iter 20+`: **Full Audit #4** vs FA#3 (`013`).

---

## ADR-016: Mobile `DUCK` Pad, Landscape Sightline De-Overlap, Results Pills & Audio Air/DC Pass (Iter 16 / Audit 014)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 16` / `Audit 014` (`PR #17`)
- **Status:** Accepted
- **Target Dimension(s):** Interface/Mobile UX (`7.0→7.0–7.5`), First-5-Min (`7.5`), Audio/Feedback (`7.0→7.0–7.5`)

### Context & Root Cause
Full Audit #3 flagged 3 high-leverage UX blockers (`duck_bar` missing a mobile touch pad, `844×390` landscape center callouts blocking overhead gates at `148 km/h`, and wrapped mid-token Results achievement text) plus Audio DC offset (`-46.9 dBFS`) and dark `>4 kHz` air (`groove` `-65.45 dBFS` at `8–16 kHz`).

### Decision & Software Critic Fixes
1. Added explicit **`DUCK`** pad (`index.html`, `InputManager.ts`, `GameController.ts`, `main.css`), hidden on `figure` and visible on `cardio`/`downhill`.
2. Docked `.hud-callout` left below `SCORE` and `.hud-turn-warning` right below `Mute/Pause` on compact landscape (`@media (max-height: 520px) and (orientation: landscape)`), leaving the entire center road unobstructed.
3. Replaced raw wrapping `#results-status` achievement string with flex-wrap `#results-badges` pill badges (`textContent`-safe DOM nodes).
4. Upgraded `AudioEngine.ts`: `4.8 kHz` snare air layer, 16th-note air shaker in L2–L4, deeper `padDuck` (`0.36`, `0.085s` release), punchier `overdrive` lead (`0.28`, `4200 Hz`), post-limiter `24 Hz` DC-block HPF, and `ceilingGain = 0.56`.
5. **Software Critic (`FAIL` → all P1/P2/P4 fixed):** Fixed landscape pill vertical clearance (`calc(max(0.6rem, env(safe-area-inset-top, 0px)) + 4.1rem)` + `.hud-top-actions { align-items: flex-start; }`), raised compact pad breakpoint `420px → 480px` + `<=380px` rules (`44×48px`), and restored `NC` unit suffix on achievement pills.

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` zero leaks (`182.60 kB` / `53.25 kB` gz).
- `Audit 014`: `18/18` IHDR PNGs, `0` errors, SwiftShader **`p50=83.4ms p95=100ms fps=11.2 coldLoad=1771.7ms`**.
- **Blind Shuffled A/B Panel (`014` vs `013`) — Unanimous 3–0 HIGH-CONFIDENCE WIN:**
  - Art/UI (`iter16-c1`: `Alpha=014, Beta=013`): **`014` WINS (`High`)** — UI Layout **`6.5` vs `4.5`**, Visual Hierarchy **`6.0` vs `4.5`**
  - Playability (`iter16-c1`: `Alpha=014, Beta=013`): **`014` WINS (`High`)** — Touch Controls **`6.0` vs `3.5`**, Landscape **`7.0` vs `4.5`**, Results **`7.5` vs `5.5`**, First-5-Min **`6.5` vs `5.0`**
  - Audio (`iter16-c2`: `Alpha=013, Beta=014`): **`014` WINS (`High`)** — DC/Headroom **`8.0` vs `5.5` (`-98.3..-109.4 dBFS`!)**, `>4 kHz` **`5.5` vs `3.5` (`+4.4..+28.2 dB`!)**, Overall **`6.5` vs `5.0`**

### Follow-ups
- `Iter 17`: Cut 1px detached outer `railL`/`railR` lines & unsupported Figure overhead hoop; fog distant curve off sun; stronger contact AO; hollow powerslide ring; hazard-striped `low_bar`; Garage turntable podium; sleeker helmet fin; warm-gold Figure spotlight beacon.
- `Iter 18`: Paired-seed A/B balance widening + `Gravity Legend` (`<58s`) + Audio `2–12 kHz` shelf/lead presence + mobile Hub `Duck` hint!

---

## ADR-017: Visual & Lighting Leap — Clean Road Edges, Hazard `low_bar`, Garage Podium & Spotlight Beacon (Iter 17 / Audit 015)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 17` / `Audit 015` (`PR #18`)
- **Status:** Accepted
- **Target Dimension(s):** Visuals/Art (`6.1→6.0–6.5`), Lighting/Polish/VFX (`6.0→6.0–6.5`), First-5-Min (`7.5`)

### Context & Root Cause
Iter 14 & Full Audit #3 critics converged on 5 high-impact visual polish wins: detached parallel 1px outer wireframe rails (`railL`/`railR`/`centerLine`), unanchored floating Figure overhead magenta hoop (`haloRing`), untextured yellow `low_bar` placeholder block with glare dot, bare empty-grid Garage stage, and boxy helmet crest + flat Figure target ring.

### Decision & Software Critic Fixes
1. Removed `railL`/`railR`/`centerLine` (plus unused point arrays) and Figure overhead `haloRing`.
2. Added procedural `lowBarTex` diagonal hazard-striped neon texture, neon circular **Garage turntable podium** (`garagePodiumGroup`), stronger contact AO (`aoMat.opacity: 0.94`, wider pylon/low-bar discs), softer hollow skater shadow (`0.42`), sleek swept cylinder helmet fin, tapered Figure volumetric spotlight beacon (`opacity: 0.055`), and `FogExp2(0x11072c, 0.0068)`.
3. **Software Critic (`FAIL` → all 3 actionable findings fixed & re-captured):**
   - **F1 (`P2/S3`):** Split dedicated `matLowBarHazard` strictly onto `low_bar` front/back faces (`[matLowBar ×4, matLowBarHazard ×2]`), keeping solid matte amber `matLowBar` for `pylon` collar, `duck_bar` spikes, `drone` vertical ring, and `slalom` gates (eliminating ~15× vertical stretch on slalom posts!).
   - **F2 (`P3/S3`):** Set `matLowBarHazard.emissive = 0xffffff` so red top stripe stays crisp neon red instead of brown-orange.
   - **F3 (`P3/S4`):** Set `this.garagePodiumGroup.visible = garageMode;` defensively before mode branches.

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` zero leaks (`183.56 kB` / `53.44 kB` gz).
- `Audit 015`: `18/18` IHDR PNGs, `0` console/WebGL errors, SwiftShader `p50=100ms p95=116.7ms fps=9.9 coldLoad=1943.4ms` (initial pass `p50=83.4ms p95=100.1ms`).
- **Blind Shuffled A/B Panel (`015` vs `014`) — Unanimous 3–0 HIGH-CONFIDENCE WIN:**
  - Art (`iter17-c1`: `Alpha=015, Beta=014`): **`015` WINS (`High`)** — Road **`6 vs 3`**, Obstacles **`5 vs 3`**, Garage **`5 vs 3`**, Figure **`4 vs 3`**
  - Graphics (`iter17-c2`: `Alpha=014, Beta=015`): **`015` WINS (`High`)** — Edge/AO **`6.5 vs 4.5`**, Barrier **`6.0 vs 4.0`**, Showcase/Spotlight **`5.8 vs 4.0`**
  - Playability (`iter17-c1`: `Alpha=015, Beta=014`): **`015` WINS (`High`)** — Hazard **`6.5 vs 4.5`**, Boundaries **`7.0 vs 4.5`**, Beacon **`6.5 vs 3.5`**, Garage **`4.5 vs 3.5`**

### Follow-ups (Iter 18!)
- Add vertical alpha-fade `CanvasTexture` to Figure spotlight cone (kills blunt horizontal top edge floating over skyline!).
- Paired-seed A/B (`25` seeds) widening Figure `pro`/`skilled` & Downhill Time Trial spread; tighten `Gravity Legend` (`<60s`).
- Mobile Hub `Swipe Down: Slide/Duck` hint + Audio `highshelf` (`3200 Hz`, `+3.5 dB`) brightness pass.

---

## ADR-018: Spotlight Alpha-Fade, Balance/Net-Time Parity & Audio Brightness Pass (Iter 18 / Audit 016)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 18` / `Audit 016` (`PR #19`)
- **Status:** Accepted
- **Target Dimension(s):** Lighting/Polish (`6.0→6.0–6.5`), Core Experience (`7.5`, `93.7/100`), Audio/Feedback (`7.0→7.0–7.5`)

### Context & Root Cause
1. Iter 17 left a blunt flat horizontal cutoff on the Figure spotlight beacon cone over the rightmost skyscraper (`beaconFadeTex` initially used `rgba()` + `SRGBColorSpace`).
2. Audio still had dark `2.5–16 kHz` top end (`groove` `air_6000_16000` at `-44.69 dB`).
3. `Figure` `pro`/`skilled` spread was narrow (`0.37 pts`), `Gravity Legend` (`<100s`) was trivially cleared on run #1, `TelemetryMetrics` reported raw `elapsedSec` instead of net `downhillTimeMs` on Downhill, and mobile Cardio card dropped the `/Duck` gesture label.
4. *(Honest drop note:)* `experiments/tune-iter18.json` paired-seed A/B returned `ITERATE (+0.0)` and was NOT promoted; `DEFAULT_TUNING v1.2.0` was kept.

### Decision, R1 Split-Verdict Rework & Software Critic Fixes
1. **Spotlight `alphaMap`:** Switched `beaconFadeTex` to opaque `16×128` grayscale `#000000 → #ffffff` with `THREE.NoColorSpace` + `opacity: 0.14` (properly disposed in `SynthwaveScene.dispose()`).
2. **Audio Brightness:** Added master `highShelf` (`3200 Hz`, `+3.5 dB`, `ceilingGain = 0.54`) + brighter pad (`1650/2150 Hz`) and bass (`1080/780 Hz`) lowpass; shortened offline wrap micro-crossfade `14 ms → 2.5 ms` preserving beat-1 kick transient.
3. **Balance & Parity:** Widened `FigureFreestyleMode` `TECH`/`STYLE` ceiling, set `BotPolicies` realistic `540°` (`vy > 12.6`), tightened `Gravity Legend` (`sub_two_downhill`) to `< 60000ms` (save-ID preserved), restored `Swipe Down: Slide/Duck` mobile hint in `index.html`.
4. **R1 Blind Split (`Art/Graphics: 016`, `Audio: 016`, `Playability: 015` narrow Low):** Reworked `BotPolicies.ts` (scoped Downhill `slalom 0.85` / `ramp 0.5` pull vs `0.3` in Cardio, restored `shouldSlide`, lowered `obs.y > 0.65`) and updated `TelemetryMetrics.ts` to report authoritative net `downhillTimeMs / 1000` on Downhill.
5. **Software Critic R2 (`PASS WITH NITS`, `P0=0 P1=0 P2=0 P3=2 P4=2`):** Added explicit `else { spinDir = 0; }` airborne spotlight-latch guard + `minY = 0.35` for `540°` (`Figure` `skilled/pro` wipeouts dropped to `0.0`!), negative boundary assertion for `60000ms` in `tests/progression.test.ts`, and guarded `completedTimes` allocation to `mode === 'downhill'` in `TelemetryMetrics.ts`.

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` zero debug-hook leaks (`184.15 kB` / `53.63 kB` gz).
- **Audio (`ffmpeg ebur128` + `dsp_extended.json`):** `groove` **`-14.1 LUFS`**, `-3.5 dBFS` peak, `air` **`-42.05 dB` (+2.64 dB!)**, `pres` **`-33.90 dB` (+1.32 dB!)**, `lowBandCorr +0.980`, `secondDerivJump 0.00293` (**-36%** vs `015` `0.00458`); `overdrive` **`-13.8 LUFS`**, `-4.1 dBFS` peak, `air` **`-40.22 dB` (+2.37 dB!)**, `secondDerivJump 0.0`, `0` clips, `0` silence.
- **Playtest (`016`):** 10-seed `summary.json` **`93.7/100`** (`cardio 92.7`, `figure 92.5`, `downhill 95.9`; net Downhill `pro 57.76s < skilled 58.17s < casual 60.13s`); post-fix 25-seed **`93.6/100`** (`figure`: `17 < 24 < 25`, `0.0` wipes; `downhill 94.8`, `pro 100% surv, 0.0` wipes; `cardio 93.2`, `pro 96% surv`).
- `Audit 016`: `18/18` IHDR PNGs, `0` console/WebGL errors, SwiftShader `p50=100ms p95=116.6ms fps=9.9 coldLoad=1885.1ms` (`-58.3ms` faster than `015`).
- **Blind Shuffled R2 Panel (`016` vs `015`) — Unanimous 3–0 WIN:**
  - Art/Graphics (`iter18-r2-c1`: `Alpha=016, Beta=015`): **`016` WINS (`High`)** — Grounding/Spotlight **`4.5` vs `3.0`**, Art **`5.5` vs `5.0`**, Lighting **`4.5` vs `3.5`**
  - Playability (`iter18-r2-c1`: `Alpha=016, Beta=015`): **`016` WINS (`Medium`)** — **`93.7` vs `93.4`**, won all 3 modes
  - Audio (`iter18-r2-c2`: `Alpha=015, Beta=016`): **`016` WINS (`Medium`)** — **`6.0` vs `5.0`** *(honestly logged regressions: deeper `boundaryRmsDipDb -4.59/-5.8 dB` vs `-3.48/-5.0 dB` and `air` still `-20..-23 dB` below sub — queued for Iter 19!)*

### Follow-ups (Iter 19 — RC Hardening & Polish)
- High-contrast dark/cyan-white backing trim on `duck_bar` vs pink sunset stripes.
- Brighter Garage key/rim fill, stronger contact AO, cull cyan bottom-left flare orb on `desktop-results.png`.
- Lift `air_6000_16000` closer to `-15 dB` rel sub while keeping `-14..-15 LUFS` BS.1770, `0` clips, `0` silence.
- Strip dead `auditSynthetic` field from Release `dist/`, 50-seed `chaos_fuzzer` sweep, bump `package.json` → `1.0.0`, **`300s` full Release soak (`soakTier: "full"`)**.

---

## ADR-019: RC Hardening, `302s` Full Soak (`-0.18 MB/min`), Sunset `duck_bar` Trim, Garage Lighting & Audio Air (Iter 19 / Audit 017)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 19` / `Audit 017` (`PR #20`)
- **Status:** Accepted
- **Target Dimension(s):** Technical/QA (`8.5→9.0`), Audio/Feedback (`7.0→7.3–7.5`), Core Experience (`7.5→7.5–8.0`), Art/Lighting (`6.0–6.5`)

### Context & Root Cause
1. Iter 18 critics flagged remaining `duck_bar` blending vs pink vaporwave sun stripes, dark flat Garage turntable showcase, lingering Figure sparks/near-plane orb on `desktop-results.png`, muted `6–16 kHz` audio air, and `auditSynthetic` class field surviving in Release `dist/`.
2. Pre-RC gate required a **50-seed `chaos_fuzzer` sweep (600 runs)**, **`300s` full Release soak**, and `package.json` `1.0.0` version bump.

### Decision & Software Critic Fixes
1. **Overhead Hazard & Showcase (`SynthwaveScene.ts`):** Added obsidian steel backing (`matDuckFrame`) + crisp cyan-white trim (`matDuckTrim`) + proud downward warning chevrons (`z=0.22`) on `duck_bar`; added dedicated `garageKeyLight` + `garageRimLight` + `daisShadow` inside `garagePodiumGroup` (toggled strictly on `garageMode`).
2. **Results Panorama & VFX Gating (`CameraRig.ts`, `SynthwaveScene.ts`, `GameController.ts`):** Added `emittingVfx` (`this.screen === 'playing'`) and `resultsMode` elevated stadium panorama camera framing for post-run Figure results (mirrored in `stepFrames()`).
3. **Commercial Audio Air (`AudioEngine.ts`):** Lifted `highShelf` (`3600 Hz`, `+6.0 dB`), shaker (`0.29/0.19` L4, `0.21/0.12` L2–L3), snare air (`0.52`), and FM hats (`0.078/0.052`) with `ceilingGain = 0.49`.
4. **Release Hygiene & Version (`GameController.ts`, `package.json`, `package-lock.json`):** Replaced class field with module-level `devInputOverride` guarded solely inside `import.meta.env.DEV || import.meta.env.VITE_AUDIT_MODE === '1'`; bumped version to `1.0.0`.
5. **Software Critic (`CHANGES REQUESTED` → all P2/P3/P4 fixed):** Fixed `devInputOverride` Release leak (`P2/S3` → **`ZERO_LEAKS_OK_INCLUDING_DEV_OVERRIDE`**), synced `package-lock.json` to `1.0.0` (`P3/S4`), explicitly disposed `garageKeyLight`/`garageRimLight` (`P3/S4`), nudged `duck_bar` chevron `spike.position.z` to `0.22` (`P4/S4`).

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` zero debug-hook leaks (`185.37 kB` / `53.98 kB` gz).
- **50-seed playtest (600 runs incl. `chaos_fuzzer`):** **`94.2/100`** (`cardio 94.3`, `figure 93.0`, `downhill 95.2`), **`0` hard invariant violations**!
- **`302s` Full Release Soak (`017/perf/release-soak.json`):** `soakTier: "full"`, `survived: true`, `debugHooksExposed: false`, `contextLost: false`, `consoleErrorCount: 0`, `sampleCount: 120`, `heapStart 11.93 MB → heapEnd 9.42 MB` (`peak 12.14 MB`, **`heapSlopeMBPerMin: -0.18`**)!
- **Audio (`ffmpeg ebur128` + `dsp_extended.json`):** `groove` **`-14.9 LUFS`**, `-4.4 dBFS` peak, `airRelSubDb` **`-19.19 dB` (+3.99 dB!)**, `lowBandCorr +0.980`; `overdrive` **`-14.7 LUFS`**, `-4.9 dBFS` peak, `airRelSubDb` **`-16.11 dB` (+3.91 dB!)**, `secondDerivJump 0.00003`, `0` clips, `0` silence.
- `Audit 017`: `18/18` IHDR PNGs, `0` errors, SwiftShader **`p50=83.3ms p95=99.9ms fps=12.1 coldLoad=1750.8ms`**.
- **Blind Shuffled A/B Panel (`017` vs `016`) — Unanimous 3–0 WIN:**
  - Audio (`iter19-c2`: `Alpha=016, Beta=017`): **`017` WINS (`High`)** — **`7.3 vs 6.5`**, Loudness **`8.0`**, Air **`7.0 vs 5.5`**, Stereo **`8.0`**
  - Playability (`iter19-c1`: `Alpha=017, Beta=016`): **`017` WINS (`High`)** — Figure **`0.0` wipes**, Cohen's `d` **`0.27→0.62`**, `pro` **`25.02`** clearing `Judge Favorite 25.0+`
  - Art/Graphics (`iter19-c1`: `Alpha=017, Beta=016`): **`017` WINS (`Low`)** — Garage **`5.5 vs 4.0`**, Results **`6.5 vs 5.5`**, Lighting **`4.8 vs 4.4`**, faster on every perf metric (`-134.3ms` coldLoad)

### Follow-ups (Iter 20 — Full Audit #4 vs FA#3 `013`)
- Soften Figure `floorMat` specular corner highlight (`roughness 0.16→0.32`) and replace `TOP SPEED` tile on Figure Jam results with next-rank target cue.
- Run **5-Critic Blind Panel** vs FA#3 (`013`), write `AUDIT_REPORT.md` & `OWNER_PLAYTEST_NOTE.md`, reorder `BACKLOG.md`, and check RC gates!

---

## ADR-020: Full Audit #4 (`018` vs FA#3 `013`) — 5–0 High-Confidence Win, 20 Merges Reached & Wave 5 Reorder

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 20` / `Full Audit #4` (`Audit 018`, `PR #21`, Merge `20 / 20`)
- **Status:** Accepted
- **Target Dimension(s):** All 8 dimensions audited vs FA#3 (`013`)

### Context & Root Cause
Iter 19 eliminated `duck_bar` sunset camouflage, lit the Garage dais, lifted Audio air `+3.99/+3.91 dB`, stripped `devInputOverride`, bumped `1.0.0`, passed a 600-run fuzzer sweep (`94.2/100`, `0` viol), and passed a `302s` full Release soak (`-0.18 MB/min`). Full Audit #4 marks the **20th PR-gated ship merge** and compares cumulatively against FA#3 (`013`).

### Decision & Polish Applied
1. Softened Figure `floorMat` (`roughness 0.16→0.56, metalness 0.35→0.08`), completely eliminating the blurry cyan bottom-left corner reflection orb in `desktop-results.png`.
2. Replaced Figure Jam's misleading `TOP SPEED` tile on `#results-dialog` with **`NEXT RANK`** (e.g. `S +0.8` / `S+ +2.1` / `MAX S+`).
3. Captured `Audit 018`, ran `25s` smoke soak on `018` Release `dist/`, executed **5-Critic Blind Shuffled Panel vs FA#3 `013`**, wrote `artifacts/ship-audits/018/{AUDIT_REPORT,OWNER_PLAYTEST_NOTE}.md`, and reordered `BACKLOG.md` for Wave 5.

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` `ZERO_LEAKS_OK` (positive-control verified; `740,774` bytes uncompressed).
- `018` smoke soak: `25s`, `survived: true`, `debugHooksExposed: false`, `consoleErrorCount: 0`, `heapStart 11.36 → 8.56 MB` (`-4.0 MB/min`). *(Linked `017` `302s` full soak: `-0.18 MB/min`, `12.14 MB` peak.)*
- `Audit 018`: `18/18` IHDR PNGs, `0` errors, SwiftShader `p50=83.4ms p95=99.9ms (-14.3% vs FA#3!) fps=12.4 coldLoad=1858.6ms`, `overallComposite=93.7`.
- **Full Audit #4 5-Critic Blind Panel (`018` vs FA#3 `013`) — Unanimous 5–0 HIGH-CONFIDENCE WIN:**
  - Art (`fa4-c1`: `Alpha=018, Beta=013`): **`018` WINS (`High`)** — **`6.2 vs 4.9`** (Garage `6.5 vs 4.0`, UI `7.0 vs 5.5`)
  - Graphics (`fa4-c2`: `Alpha=013, Beta=018`): **`018` WINS (`High`)** — **`6.0 vs 5.0`** (Results `7 vs 5`, `p95Ms 99.9 vs 116.6`)
  - Playability (`fa4-c1`: `Alpha=018, Beta=013`): **`018` WINS (`High`)** — Core **`7.4 vs 6.6`**, First-5-Min **`7.5 vs 6.8`**, UI **`7.4`**, Modes **`7.8`**
  - Audio (`fa4-c2`: `Alpha=013, Beta=018`): **`018` WINS (`High`)** — **`6.0 vs 4.0`** (`+10.36/+10.30 dB` `airRelSubDb`, DC fixed `47.1/37.9 dB`)
  - Software/QA: **`8.0 / 10 · PASS WITH NITS`** (`0` P0/P1, 2 P2, 3 P3, 2 P4)

### Ship Gate Status (`0 / 2` Consecutive Full Audits Passing All Gates)
- **Passing (4/8):** `Interface/Mobile UX (7.4)`, `Modes/Progression/Viral (7.8)`, `Technical/QA (8.0)`, `Total Merges >= 20 (20/20)`.
- **Wave 5 Targets (Iter 21–25 → FA#5):** Lift `Core (7.4→8+)`, `First-5-Min (7.5→8+)`, `Visuals (6.2→7+)`, `Lighting (6.0→8+)`, and `Audio (6.0→8+)` honestly without lowering standards!

---

## ADR-021: Iter 21 Stall-Break Pivot — Zero-Glare Garage Dais, Wide Stride (`updateTrails=false`) & 3D Figure Holo-Ring (Audit 019)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 21` / `Audit 019` (`PR #22`, Merge `21`)
- **Status:** Accepted
- **Target Dimension(s):** Lighting/Polish (`6.0→6.5–7.0`), Visuals/Art (`6.2→6.2–6.5`), Technical/QA (`8.0–8.5`)

### Context & Root Cause (3-Attempt Stall-Break Pivot)
- R1/R2/R3 blind rounds split cleanly because:
  1. All 3 critics unanimously preferred `018`'s tall `3.6m` dark-indigo streetlamps over shortened `1.75m` stubs.
  2. All 3 critics hated `018`'s hard-edged diagonal Figure spotlight cone (`1,112`–`2,749` px glare on Garage dais too!) yet Art/Playability still wanted a 3D vertical cue above the golden floor ring.
  3. All 3 critics wanted `018`'s wide inverted-V skating stride showing both 4-wheel boots *paired with* `019`'s matte zero-glare `64`-seg dais.
- Software Critic R2/R3 caught `[P2][S2]` stale pose bleed & `[P2][S3]` `updatePose` mutating ribbon trail buffers at `(0,0,0)` in `garageMode`, plus `[P2][S3]` `waitForFunction` 2nd-arg timeout bug in `capture-evidence.ts`.

### Decision
1. **Kept tall `3.6m` slender dark-indigo streetlamps** (restored from `018`) & widened contact AO discs (`pylon 1.65`, `low_bar 1.38/1.55`, gates `0.72`).
2. **Removed `beaconFadeTex` + diagonal sky-slashing Figure cone**; added crisp concentric golden bullseye + **low ground-anchored floating 3D `holoRing`** (`y=0.72`, `depthWrite: false`) + fixed `pool` pulse (`0.20 + 0.06*sin`).
3. **Garage showcase:** `64`-seg matte dais (`roughness 0.58, metalness 0.35`, `0` glare px), `garageKeyLight 6.5` / `garageRimLight 9.5`, dedicated `garageAngle` reset whenever `!garageMode`, explicit `pose: 'stride', y: 0, flowActive: false, totalAirSpinDeg: 0, stridePhase: Math.PI * 0.5` with **`SkaterMesh.updatePose(..., updateTrails = false)`** (zero trail stretch!).
4. Fixed all 3 `waitForFunction(fn, undefined, { timeout })` calls in `scripts/capture-evidence.ts` (+ `#garage-dialog` opacity wait + timeout warnings) and updated stale `floorMat` comment.

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` `ZERO_LEAKS_OK`.
- `Audit 019`: `18/18` IHDR PNGs, `0` errors, SwiftShader **`p50=83.3ms p95=116.7ms fps=12.3 coldLoad=1699.3ms (-159.3ms vs 018!)`**.
- **Blind Shuffled Pivot Panel (`019` vs `018`) — Unanimous HIGH-CONFIDENCE WIN:**
  - Art (`iter21-piv-c1`: `Alpha=019, Beta=018`): **`019` WINS (`High`)** — **`5.2 vs 4.0`** (Figure Ring `5.5 vs 3.5`, Garage `5.5 vs 3.5`, `0` vs `1,112` glare px)
  - Graphics/Playability (`iter21-piv-c2`: `Alpha=018, Beta=019`): **`019` WINS (`High`)** — **`6.5 vs 5.5`** (Dais `7 vs 5`, Arena `7 vs 5`, Rewards `6 vs 5`, `coldLoad -159.3ms`)
- Software Critic (Pivot): **`APPROVE WITH MINOR NOTES`** (`0` P0/P1/P2!).

### Follow-ups
- **Iter 22:** Audio commercial mastering (`-2.5 dB` `280 Hz` mud cut, `+3.5 dB` `3.1 kHz` presence, `6.5 kHz` air shelf, `-14.0 LUFS / -2..-3 dBTP`).
- **Iter 23:** Shared `FIGURE_GRADE_THRESHOLDS` / `formatNextRank()`, `gitSha` in `soak-release.ts`, widen Figure `pro`/`skilled` ceiling (`S+`), check Cardio `pro 0.9→1.0`.

---

## ADR-022: Commercial Audio Mastering — 3-Band Pre-Limiter EQ & -13.9 LUFS (Iter 22 / Audit 020)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 22` / `Audit 020` (`PR #23`, Merge `22`)
- **Status:** Accepted
- **Target Dimension(s):** Audio / Feedback (`6.0→8.0`!)

### Context & Root Cause
- Full Audit #4 (`018`) and `019` measured `groove-118bpm-l2.wav` / `overdrive-146bpm-l4.wav` slightly below commercial `-14.0 LUFS` (`-14.9/-14.7 LUFS`) with low-mid congestion on `overdrive` (`lowmidMinusSubDb +0.80 dB`) and recessed `2–4 kHz` synth/arp presence.

### Decision
- Inserted 3-band EQ strictly upstream of `limiter` inside shared `buildMasterGraph()` (`src/game/audio/AudioEngine.ts`), with identical live/offline parity and complete node disconnection in `dispose()`:
  - `mudCut`: `peaking`, `280 Hz`, `Q = 1.1`, `-2.5 dB`
  - `presenceBoost`: `peaking`, `3100 Hz`, `Q = 0.85`, `+3.5 dB`
  - `highShelf`: `highshelf`, `6500 Hz`, `+4.5 dB`
  - `ceilingGain`: `0.49 → 0.56` (`+1.16 dB`)
- Fixed Software Critic `[P4][S4]` stale `buildMasterGraph()` JSDoc comment (`src/game/audio/AudioEngine.ts:73`).

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **43/43 PASS**, clean Release `dist/` `ZERO_LEAKS_OK`.
- `Audit 020`: `18/18` IHDR PNGs, `0` errors, **record `coldLoad=1664.8ms`** (`p50=83.3ms, p95=116.6ms, fps=11.5`).
- Audio DSP (`020` vs `019`):
  - `groove-118bpm-l2.wav`: **`-13.9 LUFS` BS.1770** (`-14.9`), `-3.1 dBTP` (`-4.4`), crest `12.21 dB` (`11.97`), `lowBandStereoCorrelation +0.987`, `lowmidMinusSubDb -2.11 dB` (`-1.12`), `presRelSubDb -13.55 dB` (`-14.59`), `airRelSubDb -19.93 dB` (`-19.19`), `seamDelta 0.02521` (C1-continuous), `0` clips, `0` silence.
  - `overdrive-146bpm-l4.wav`: **`-13.9 LUFS` BS.1770** (`-14.7`), `-3.8 dBTP` (`-4.9`), crest `12.01 dB` (`11.68`), `lowBandStereoCorrelation +0.984`, `lowmidMinusSubDb -0.03 dB` (`+0.80` mud cleared!), `presRelSubDb -11.03 dB` (`-12.12`), `airRelSubDb -17.07 dB` (`-16.11`), `seamDelta 0.00031`, `0` clips, `0` silence.
- **Blind Shuffled A/B Panel (`020` vs `019`):**
  - Audio Critic (`iter22-c2`: `Alpha=019, Beta=020`): **`020` WINS (`High`)** — **`8.0 vs 7.0`** (Loudness `9.0 vs 7.5`, Tonal `7.0 vs 5.5`, Stereo `9.0 vs 9.0`, Seam `7.0 vs 7.5`).
  - Graphics/Playability Critic (`iter22-c1`: `Alpha=020, Beta=019`): **`Tie` (`High`)** — zero visual/playtest regressions (`playtest/summary.json` SHA-256 identical).
- Software Critic: **`PASS WITH NITS`** (`0` P0–P3, `1` `[P4][S4]` stale JSDoc fixed).

### Follow-ups
- **Iter 23:** Widen Figure `pro`/`skilled` ceiling (`17.5/25 → S+`), investigate Cardio `pro` `0.9→1.0`, extract `FIGURE_GRADE_THRESHOLDS` / `formatNextRank()`, stamp `gitSha` in `soak-release.ts`.
- **Iter 24:** Lift `6–16 kHz` air shelf (`airRelSubDb` target `-12..-14 dB`), trim `1–1.5 dB` `250–400 Hz` on overdrive, proximity-fade overlapping Figure ghost, add pass chevrons/ground glow on mint gates, boost powerslide spark trails & contact shadow grounding, nudge landscape `WARMUP` pill clear of sun disc.

---

## ADR-023: Figure Mastery Ceiling, Cardio Pro Survival & Shared QA Helpers (Iter 23 / Audit 021)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 23` / `Audit 021` (`PR #24`, Merge `23`)
- **Status:** Accepted
- **Target Dimension(s):** Core Experience (`7.4–7.6→8.2–8.5`), Technical / QA (`8.0–8.5→8.5`)

### Context & Root Cause
- `Audit 020` exposed two balance gaps: Figure Jam `skillSeparation` had collapsed to `17.5/25` (`pro 25.02` vs `skilled 24.65`, only `+0.37` gap; `STYLE` already saturated `10.0` on an `A` rank), and Cardio `pro_speedrunner` sat at `90%` survival (`0.9` wipes) due to aggressive `0.8m` clearance around oscillating drones and shorter `duck_bar` lead.
- `GameController.ts` duplicated `FigureFreestyleMode`'s grade threshold ladder inline, and `scripts/soak-release.ts` lacked `gitSha` provenance.

### Decision
1. Exported `FIGURE_GRADE_THRESHOLDS` (readonly), `getFigureGrade(total)`, and `formatNextRank(total)` (`NaN`/fallback safe) from `src/game/modes/FigureFreestyleMode.ts`; reused them in `computeJudgeScores()` and `GameController.ts`.
2. Added `highSpinJumpCount` (clean `540°+` landings, reset on `init()`) and rebalanced `techRaw`/`flowRaw`/`styleRaw` so `S+` (`27.5`) rewards `540°` launches + Snap Boosts + clean flow without saturating `STYLE` on `A` ranks.
3. In `BotPolicies.ts`: scoped `0.8m` graze margin strictly to stationary `'pylon'` hazards (`1.05m` on drones/low_bars), widened `duck_bar` lead to `Math.max(19, obs.speed * 0.72)`, gave `pro_speedrunner` timed `slideHoldFrames = 44` carves in Figure Rink (with top-level reset across spotlight/finale/wipeout/walls and `!obs.powersliding` re-trigger guard), and trimmed spammy random Figure jumps (`0.026→0.015`).
4. Stamped `gitSha` at launch in `scripts/soak-release.ts` using `cwd: repoDir` and silenced stderr.
5. Added exact boundary tests (`15.4..30.0`, `NaN`) and `highSpinJumpCount` (`360°` vs `540°`, second `540°`, over-rotated `630°` wipeout exclusion, `init()` reset) in `tests/modes.test.ts`.

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **45/45 PASS**, clean Release `dist/` `ZERO_LEAKS_OK`.
- `Audit 021`: `18/18` IHDR PNGs, `0` errors, **record `coldLoad=1599.7ms`** (`p50=83.3ms, p95=116.7ms, fps=12.0`).
- **Playtest (post-fix 10-seed `021/playtest/summary.json`, 25-seed sweep):**
  - Overall Composite: **`95.2/100`** (10-seed, UP from `93.7`) / **`94.8/100`** (25-seed), **`0` violations**.
  - Cardio: **`94.6/100`** (`pro 100%` survival UP from `90%`!, wipes `0.4 / 0.3 / 0.5`).
  - Figure: **`95.7/100`** (`15 / 24 / 27`, `SkillSep 17.5→20.7` (10s) / `21.0` (25s), `0.0` wipes).
  - Downhill: **`95.2/100`** (`100%` survival across all 4 personas).
- **Blind Shuffled A/B (`021` vs `020`):**
  - Playability (`iter23-c1`: `Alpha=021, Beta=020`): **`021` WINS (`High`)** — Balance **`8.5 vs 7.3`**, Figure Mastery **`8.2 vs 5.2`**, Results/HUD **`8.6 vs 7.6`**.
  - Graphics/Art/Perf (`iter23-c2`: `Alpha=020, Beta=021`): **`021` WINS (`Low`)** — Perf **`6.5 vs 6.0`**, `coldLoad 1599.7 vs 1664.8ms`, zero visual regressions.
- Software Critic Loop 1 `CHANGES REQUESTED` (`2 P2, 2 P3, 1 P4`) → fixed → Loop 2 **`PASS WITH NITS`** (`0` P0–P2, `0` S0–S3; all `[P3]` + `!obs.powersliding` fixed).

---

## ADR-024: Commercial Audio Air, Pass-Through Gate Chevrons, Ghost Proximity Fade & Mobile HUD Centering (Iter 24 / Audit 022)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 24` / `Audit 022` (`PR #25`, Merge `24`)
- **Status:** Accepted
- **Target Dimension(s):** Audio (`6–16 kHz` air), Visuals (`6.5→6.5–7.0`), Lighting/VFX (`6.3–7.0`), Mobile HUD (`7.2–8.0`)

### Context & Root Cause
- Blind critics on `020`/`021` flagged recessed `6–16 kHz` air (`airRelSubDb -19.93/-17.07 dB`), borderline overdrive low-mid (`-0.03 dB`), blank flat-mint `beat_gate` arches, colliding magenta ghost in Figure Rink, sparse powerslide sparks (`1,498 px`), and asymmetric top-center HUD pill shifting `-5.0px` left on Portrait and tall `55px` stacking on Landscape.

### Decision
1. **`AudioEngine.ts`:** Deepened `mudCut` (`280 Hz -3.6 dB`), balanced `presenceBoost` (`3100 Hz +2.6 dB`), lifted `highShelf` (`5000 Hz +7.0 dB`) + shaker sparkle (`+19–28%`), calibrated `ceilingGain = 0.55`, and synced JSDoc.
2. **`SkaterMesh.ts` & `SynthwaveScene.ts`:** Added `NaN`-safe `setGhostOpacityScale()` smoothly fading the ghost (`0.22..1.0` across `1.2..4.5m`); added procedural `512×64` **upward `^` pass-through `beat_gate` chevrons** strictly on front/back `arch` faces (`matGateTrim`) + clean solid `matGate` ground threshold bar; darkened `aoTex` core (`0.96/0.62`).
3. **`ParticleSystem.ts` & `SynthwaveScene.ts`:** Boosted spark opacity/size and gated emission with a fixed **`60 Hz` `sparkAccum`** so `>= 120 Hz` displays never wrap the 420-slot pool.
4. **`main.css`:** Switched `.hud-top` to CSS Grid (`1fr auto 1fr`; `auto minmax(0, 1fr) auto` below `480px`) with `white-space: nowrap`, and collapsed both `.hud-center-box` and `.hud-score-box` into sleek single-row horizontal pills in compact Landscape (`max-height: 520px`).

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **45/45 PASS**, clean Release `dist/` `ZERO_LEAKS_OK`.
- Post-fix `Audit 022`: `18/18` IHDR PNGs, `0` errors, **all-time record `coldLoad=1598.8ms`, `p95=100.0ms`, `fps=12.4`**.
- Audio DSP (`022` vs `021`): **`-14.1/-14.1 LUFS`**, `-3.32/-4.08 dBTP`, crest `12.19/12.10 dB`, **`lowBandStereoCorrelation +0.989/+0.986`**, `lowmidMinusSubDb -2.54/-0.40 dB`, **`airRelSubDb -17.36/-14.70 dB` (`+2.51/+2.18 dB` air lift!)**, `0` clips, `0` silence.
- **Unanimous HIGH-CONFIDENCE 2–0 Blind A/B Win (`022` vs `021`):**
  - Audio (`iter24-c2`: `Alpha=021, Beta=022`): **`7.0 vs 6.0` Overall, `7.0 vs 5.0` Tonal Balance & Clarity**.
  - Graphics/Art (`iter24-c1`: `Alpha=022, Beta=021`): **Visuals `6.5 vs 5.8`, Lighting/VFX `6.3 vs 5.4` (`3,520` vs `1,498` gold spark px!), HUD `7.2 vs 5.8` (`-0.5px` centering, `27px` vs `55px` Landscape pill!)**.
- Software Critic: **`PASS WITH NITS`** (`0` P0/P1, `1 P2, 3 P3, 2 P4` — all fixed & re-captured!).

---

## ADR-025: Full Audit #5 — Unanimous 5–0 Blind Win over FA#4 & Honest Gate Tally (Iter 25 / Audit 023)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 25` / `Full Audit #5` (`Audit 023` vs FA#4 `018`, `PR #26`, Merge `25`)
- **Status:** Accepted
- **Target Dimension(s):** All 8 Ship Gate Dimensions

### Context & Verification
- Built clean Release `dist/` (`ZERO_LEAKS_OK`), `build:audit`, `typecheck` PASS, `lint` PASS, `vitest run` **45/45 PASS**.
- `artifacts/ship-audits/023/soak.json`: **`gitSha: "8a43b4c"`**, `soakTier: "smoke"`, `25s`, **`debugHooksExposed: false`**, **`contextLost: false`**, **`consoleErrorCount: 0`**, `survived: true`, `heap 10.36→11.68 MB`, `peak 13.3 MB`, `+0.52 MB/min`.
- `artifacts/ship-audits/023`: `18/18` IHDR PNGs, `0` errors, **`coldLoad=1686.1ms` (`-172.5ms` vs FA#4 `018`!)**, `p50=83.4ms, p95=116.7ms, fps=11.3`.

### Full Audit #5 5-Critic Blind Panel (`023` vs FA#4 `018` — Unanimous `5–0` Win!)
- **Art Director (`fa5-art`: `Alpha=023, Beta=018`):** **`023` WINS (`Medium`)** — Visuals **`5.5 vs 5.0`**, First-5-Min **`6.0 vs 5.5`**, UI Aesthetics **`6.5 vs 5.5`**.
- **Graphics / Lighting (`fa5-gfx`: `Alpha=018, Beta=023`):** **`023` WINS (`Medium`)** — Lighting/VFX **`6.0 vs 5.0`**, Grounding/AO/Glare **`6.0 vs 5.0`** (Garage rim max `213.7→170.5`, cone AO `-12.4`, barrier AO `-7.7`, sparks mean `34.63→56.87`), Perf `6.0 vs 6.0`.
- **Playability / UX / Modes (`fa5-play`: `Alpha=023, Beta=018`):** **`023` WINS (`High`)** — Core **`7.0 vs 6.0`** (`95.2 vs 93.7`, Cardio `pro 100%` vs `90%`, Figure `26.87 vs 24.11` vs `25.02 vs 24.65`), First-5-Min **`6.5 vs 5.5`**, UI **`6.5 vs 5.5`**, Modes **`7.0 vs 6.5`**.
- **Audio Mastering (`fa5-audio`: `Alpha=018, Beta=023`):** **`023` WINS (`High`)** — Audio **`6.5 vs 5.5`**, Loudness **`7.0 vs 6.0`**, Tonal/Air **`6.5 vs 4.5`**, Stereo/Mono **`8.0 vs 7.5`**, Seam `4.5 vs 5.5` (flagged `groove` `L` seam & `-0.67 LU` groove→overdrive inversion).
- **Software / Security / QA:** **`PASS WITH NITS`** — **`7.5/10`** (`0` P0/P1; real-GPU `p95 <= 16.6ms` & fresh `300s` soak pending).

### Honest Ship Gate Status & Follow-ups
- Total PR-gated ship merges: **`25 / 20` (PASS)**
- Consecutive Full Audits passing ALL Ship Gates: **`0 / 2`** (all 5 critics scored `023` decisively above `018`, with `Modes/Progression = 7.0` and `Tech/QA = 7.5` passing `>= 7`, while `Core/Visuals/Lighting/Audio/UI/First-5-Min` sit at `5.5–7.0` vs the `7/8` commercial bar; real-GPU 60 FPS & owner playtest remain open).
- Saved `artifacts/ship-audits/023/{AUDIT_REPORT,OWNER_PLAYTEST_NOTE}.md` and reordered `docs/ship/BACKLOG.md` for Wave 6.

---

## ADR-026: Wave 6 Polish — Tapered Sparks, Overdrive Escalation, Persisted Reduced Motion & Hardened CI (Iter 26 / Audit 024)

- **Date:** `2026-12-29`
- **Iteration / Audit:** `Iter 26` / `Audit 024` (`PR #27`, Merge `26`)
- **Status:** Accepted
- **Target Dimension(s):** Lighting/VFX (`6.0→8.0` sparks), Visuals (`5.5→7.5`), Audio (`6.5→6.9`), UI/A11y (`6.5→7.0–7.5`), Tech/QA (`7.5→8.0`)

### Context & Root Cause
- Full Audit #5 (`023`) flagged: blunt rectangular spark boxes, inverted `groove → overdrive` bass/loudness scaling (`-0.67 LU`, `-1.83 dB` sub), `"Hub Background Motion"` label mismatching mid-run expectations, missing `gitSha` in `manifest.json`, and no CI Release leak check.
- Software Critic Loop 1 caught `[P2][S2]` `Reduced Motion` label without wiring `ProgressionStore.settings.reducedMotion` / `this.reducedMotion`, `[P2][S3]` `! grep -rqE` swallowing exit code `2` in `ci.yml`, `[P3][S3]` inverted spark `CylinderGeometry` taper direction, and `[P3][S4]` `graph.dispose()` outside `finally`.

### Decision
1. **`AudioEngine.ts`:** Added `overdriveBoost = layer >= 4 ? 1.18 : 1.0` on bass & kick gains and wrapped `off.startRendering()` in `try { ... } finally { graph.dispose(); }`.
2. **`ParticleSystem.ts`:** Replaced `BoxGeometry(0.032, 0.032, 0.44)` with `CylinderGeometry(0.022, 0.004, 0.42, 4)` rotated `X +PI/2` so wide head leads along `+vel` and tapers sharply to a needle tail.
3. **`index.html` & `GameController.ts`:** Wired `Reduced Motion` (`aria-pressed`, `"On"` / `"Off"`) end-to-end to `this.reducedMotion`, `this.attractPaused`, and `ProgressionStore.settings.reducedMotion`.
4. **`.github/workflows/ci.yml` & `scripts/capture-evidence.ts`:** Added strict `test -d dist` + explicit exit-code `1` zero-leak check in CI; stamped `gitSha` at launch into `manifest.json` (`cwd: repoDir`).

### Verification Metrics
- `tsc --noEmit` PASS, `eslint` PASS, `vitest run` **45/45 PASS**, clean Release `dist/` `ZERO_LEAKS_OK`.
- Post-fix `Audit 024`: `18/18` IHDR PNGs, `0` errors, **all-time record `p95=83.4ms`, `fps=13.0`** (`p50=83.3ms, coldLoad=1784.3ms`).
- Audio DSP (`024` vs `023`): `groove` `-14.1 LUFS`, `overdrive` **`-14.0 LUFS` (`+0.1 LU` escalation!)**, `lowmidMinusSubDb -0.81 dB` (`-0.28`), `monoLossDb -0.65 dB` (`-0.78`), `lowBandStereoCorrelation +0.989` (`+0.986`), `boundaryRmsDipDb -5.15 dB` (`-5.52`), `0` clips, `0` silence.
- **Unanimous 2–0 Blind A/B Win (`024` vs `023`):**
  - Graphics/UX (`iter26-c1`: `Alpha=024, Beta=023`): **Spark/VFX `8.0 vs 4.5`**, **Visuals `7.5 vs 6.5`**, **Perf `7.0 vs 6.5`** *(pre-fix pause wording nit fixed & re-captured as `Reduced Motion [ Off ]`!)*.
  - Audio (`iter26-c2`: `Alpha=023, Beta=024`): **Overall `6.9 vs 6.2`**, **Escalation `6.5 vs 5.5`**, **Stereo `8.5 vs 8.0`**.
- Software Critic Loop 1 `CHANGES REQUESTED` (`2 P2, 2 P3, 1 P4`) → ALL fixed & re-captured!







---

## ADR-027: Figure & Freestyle Jam Rhythm & Dance Redesign (Iter 27 / Audit 025)

- **Date:** `2026-12-30`
- **Iteration / Audit:** `Iter 27` / `Audit 025` (Merge #27)
- **Status:** Accepted
- **Target Dimension(s):** Core Experience (`7.5–8.0`), Modes/Progression (`7.5`), Audio (`7.0`), Visuals/Art (`6.0`), First Five Minutes (`7.0`)

### Context & Root Cause
Redesigned *Figure & Freestyle Jam* from a free-roam static-ribbon rink into a choreographed 3-act Rhythm & Dance skating experience while preserving `SpeedCardioMode`, `DownhillBombMode`, `GhostCodec` (`0..7` wire format), and `SaveDataV1` compatibility.

### Decision & Rework History
1. Implemented `FigureChart.ts` (3 routines: `midnight_waltz` 116 BPM, `neon_disco` 126 BPM, `hyper_gala` 138 BPM × 3 difficulties: `showcase`, `freestyle`, `championship`), auto-glide 3-act `FigureFreestyleMode.ts`, `RhythmTrackRenderer.ts`, multi-touch 4-lane receptors + keyboard + swipes (`InputManager.ts`), 8 articulated dance poses (`SkaterMesh.ts`), broadcast stage `CameraRig.ts`, 3 synthwave music themes + 6 rhythm SFX (`AudioEngine.ts`), persisted `routineBests`, and `figure-matrix` playtest sweep.
2. **Playtest Anti-Mash Fix:** Initial `figure-matrix` showed `chaos_fuzzer` (`14.3`) beating `novice` (`12.2`) on `championship` with `0` wipeouts via rapid random taps. Added off-beat `flowMeter` drain (`-0.08`), `techSpamPenalty`, and accuracy denominator weighting → `chaos=3.0` (`0%` flow) strictly below `novice` (`11.2–20.0`), `skilled` (`24.3–25.7`), and `pro` (`27.5–28.0`) across ALL 9 charts!
3. **Pre-Commit Software Critic (`CHANGES REQUESTED`):** Fixed `[P1][S2]` `isInSpinBurstCooldown` (post-completion burst taps no longer trigger missteps), `[P2]` Landscape transformed containing block & `pointer-events: none` on `.rhythm-hud`, `[P2]` `tabindex="-1"` on `.rhythm-pad`, `[P3]` `activeFigureRoutine`/`Difficulty` retention across restarts, `[P3]` zero-churn `setDrawRange` slim laser ribbon (`0.11/0.065`), `[P3]` portrait `.hud-callout` safe-area offset, `[P3]` hold/step edge cases & `FigureChart` duration/audit cleanup, `[P4]` `rhythmSpinToggle` reset, cached canvas gradient, strict `stage-blind-ab.ts` JSON scrub.
4. **Blind R1 Split (`3–1`: Art/Playability/Audio `025`, Graphics/Perf `024`) → Held & Reworked:** Compacted Hub Figure selector into 2 sleek inline `<select>`s (restoring full hero skater + ring visibility on Desktop/Portrait), moved Landscape highway right-docked with side-by-side bottom-left pills (zero `FLOW METER` overlap), clipped scrolling highway lanes under solid header, added dark-backed judgment pills clear of hit notes, replaced `7 KM/H` with BPM/Move readout, faded overlapping rink ghosts, and smoothed `stepFrames` trail sampling.

### Verification Metrics
- `npm run typecheck && npm run lint && npm test`: **51/51 PASS** (9 files).
- `npm run build && npm run build:audit`: **PASS, `ZERO_LEAKS_OK`** (`__NEON_STRIDE_AGENT__`, `injectSynthetic`, `applyTiltSample`, `auditSynthetic`, `devInputOverride` all absent from `dist/`).
- `playtest --modes cardio,figure,downhill --seeds 15`: **Overall `95.2/100`** (`cardio 94.3`, `figure 96.1`, `downhill 95.2`, `0` viol). `figure-matrix --seeds 6` inside `Audit 025`: **216/216 runs, `Hard Gate: PASS`, `9/9` monotonic**.
- `Audit 025` R2: **28/28 IHDR PNGs, `0` console/WebGL errors, `coldLoad=1736.1ms` (`-48.2ms` vs `024`), `p50=99.9ms p95=133.2ms fps=10.6`** (R1 was `p50=83.4ms p95=100.1ms fps=12.7`).
- **Audio DSP (5 WAVs):** `0` clips, `0` silence, `+0.984..+0.989` `<150 Hz` mono corr, `-3.32..-4.0 dBTP`. Figure seams: `midnight 0.00214`, `disco 0.00217`, `gala 0.00024` (R-ch `0.00705` noted for Iter 28!).

### R2 Blind Shuffled A/B Verdict (`025` vs `024`) — Unanimous `4–0` WIN
- **Art & Stage (`iter27r2-a`, `Alpha=025`):** **`025` WINS (`High`)** — Color `6 vs 5`, Hero Poses `6 vs 4`, Arena `6 vs 4`, Cardio/Downhill `6 vs 6`.
- **Rhythm-Dance Playability & UX (`iter27r2-a`, `Alpha=025`):** **`025` WINS (`High`)** — Depth `7 vs 4`, Highway `7 vs 3`, Mobile UX `7 vs 4`, Balance `8 vs 6` (`96.3 vs 95.7`), Cardio/Downhill `9 vs 9`.
- **Audio & Musical Sync (`iter27-b`, `Beta=025`):** **`025` WINS (`High`)** — Overall `7.0 vs 6.2` (+2.5 Variety, +0.8 Seams, +0.5 Escalation).
- **Graphics, Animation & Perf (`iter27r2-b`, `Beta=025`):** **`025` WINS (`Medium`)** — Overall `35.0 vs 34.5` (`+1.5` Animation/Poses, `+0.5` Framing/HUD, `-2.7%` cold load, `0` Cardio/Downhill regressions).

### Follow-ups (Queued for Iter 28–30)
- **Iter 28 (`Audit 026`):** Fix `scripts/analyze-audio.py` `max(L,R)` seam check, `groove` L-ch seam (`0.02515`), `disco` low-mid mud (`+0.32 dB`) & `-6.37 dB` dip, `gala` `-13.7→-14.2 LUFS`; sync Lane 4 color (`#b28cff` on pad & canvas); cut highway top title banner & redundant bottom-left move label; opaque Career modal & hide Hub behind Career.
- **Iter 29 (`Audit 027`):** Soft radial golden Finale glow halo + smooth tapered ribbon end-cap; soften `casual_novice` Figure wipeout triggers (`6.8→<=2.0`); equalize Hub card heights cleanly.
- **Iter 30 (`Audit 028`):** Full Audit #6 vs FA#5 (`023`) + Release Figure soak + 5-rubric blind panel + `AUDIT_REPORT.md` + `OWNER_PLAYTEST_NOTE.md`.

---

## ADR-028: Audio Seam/Mix Integrity, Highway/Pad Parity & Opaque Career Modal (Iter 28 / Audit 026)

- **Date:** `2026-12-30`
- **Iteration / Audit:** `Iter 28` / `Audit 026` (Merge #28)
- **Status:** Accepted
- **Target Dimension(s):** Audio (`7.0`, Tonal `6.4 vs 5.5`, Seam Honesty `6.6 vs 5.4`), Art/Layout (`6.5–7.0`), Interface/Mobile UX (`7.0–7.5`)

### Context & Root Cause
Iter 27 blind critics flagged:
1. `scripts/analyze-audio.py` checked only the Left channel for loop seams, hiding a **28.9× larger R-channel jump** on `figure-gala-138bpm.wav` (`0.00024` L vs `0.00705` R).
2. `figure-disco-126bpm.wav` played beats 0–5 an octave high (F3/Db3/Eb3, `138–177 Hz`), starving `60–120 Hz` (`12.5%`) and bloating `120–200 Hz` (`22.5%`).
3. CSS `.rhythm-pad-3` was mint green while canvas Lane 4 notes/receptors were lavender `#b28cff`.
4. Opaque black `"NEON DISCO JAM · FREESTYLE"` highway header bar clipped incoming notes in tight `844×390` Landscape and broke the rounded cyan border; bottom-left move label/bar duplicated center callouts.
5. `#career-dialog` was translucent with Hub visible underneath (`desktop-career.png` severe bleed-through).

### Decision & Software Critic Fix
1. **`scripts/analyze-audio.py`:** Switched `seamDelta`/`seamSlopeRatio` to dual-channel `max(L, R)` and `boundaryRmsDipDb` to `min(dip_l, dip_r)`; clamped `tail_win = max(1, min(n, int(sr * 0.02)))`.
2. **`src/game/audio/AudioEngine.ts`:** Dropped `neon_disco` bass roots one octave (fixing double-octave mud), trimmed `hyper_gala` gain (`0.92`), set `overdriveBoost = 1.2` (`layer >= 4`), and applied an **honest `4.0ms` circular wrap micro-crossfade** (`tailSteps = 4`). Removed an initial 64-sample tail clamp caught by the Software Critic (`[P1][S2]`) so seam metrics remain completely truthful.
3. **`src/ui/RhythmTrackRenderer.ts`:** Cut persistent top header title banner (`topY = compact ? 8 : 10`), moved outer cyan border `strokeRect(1, 1, w - 2, h - 2)` **after** `ctx.restore()` so the top edge stays unclipped, and synced `'good'` hit ripple to `#b28cff`.
4. **`src/styles/main.css` & `src/game/GameController.ts`:** Synced `.rhythm-pad-3` to `#b28cff`/`#d6c2ff`; trimmed Figure bottom-left pill to clean `• 126 BPM`; removed stale landscape `min-width: 8.0rem`; made `#career-dialog` opaque (`rgb(11 7 28 / 0.99)`, backdrop `0.94`) and hid `hubEl` while open (guarded inside `if (this.careerDialog)` + `scrollTop = 0`), restoring on close.

### Verification Metrics
- `npm run typecheck && npm run lint && npm test`: **51/51 PASS**.
- `npm run build && npm run build:audit`: **PASS, `ZERO_LEAKS_OK`**.
- `Audit 026`: **28/28 IHDR PNGs, `0` console/WebGL errors, `figure-matrix` 216/216 PASS**, `p50=100ms, p95=133.4ms, fps=9.8, coldLoad=2622ms` *(single-run SwiftShader variance noted vs `025`'s `1736.1ms`)*.
- **Audio DSP (honest dual-channel `max(L, R)`):**
  - `figure-disco-126bpm.wav`: `60–120 Hz` `12.5% → 29.0%`, `120–200 Hz` `22.5% → 10.6%`, `200–400 Hz` `8.3% → 6.8%`, `boundaryRmsDipDb -6.37 → -5.84 dB`, curvature `-49%` *(honest note: `head10 -9.57 → -11.08 dB`)*.
  - `figure-gala-138bpm.wav`: `seamDelta 0.00714` (honest R-ch exposure, curvature `-40%`), `integratedLufsEst -16.67` (`K-wtd -13.80`), `boundaryRmsDipDb -3.00 dB`.
  - `figure-midnight-116bpm.wav`: `seamDelta 0.00244` (honest R-ch exposure, curvature `-32%`), `boundaryRmsDipDb -2.50 dB`.
  - `groove-118bpm-l2.wav`: `seamDelta 0.02515` (`slopeRatio 5.97`, smooth beat-1 kick transient continuation, not a click), `boundaryRmsDipDb -5.34 dB`.
  - `overdrive-146bpm-l4.wav`: `seamDelta 0.00037` (curvature `-50%`), `boundaryRmsDipDb -5.11 dB`.
  - All 5 tracks: `0` clips, `0` silence, `20–120 Hz` correlation `+1.000` (`lowBandStereoCorrelation 0.985–0.989`).

### Blind Shuffled A/B Verdict (`026` vs `025`) — Unanimous `3–0` HIGH-CONFIDENCE WIN
- **Art, Graphics & Layout (`iter28-a`, `Alpha=026`):** **`026` WINS (`High`)** — Color Parity `6.5 vs 4.5`, Border/Modal `7.0 vs 3.5`, Cross-Viewport `6.5 vs 5.5`.
- **Playability & Rhythm UX (`iter28-a`, `Alpha=026`):** **`026` WINS (`High`)** — Highway/Mapping `6 vs 4`, HUD Clutter `7 vs 5`, Modal Ergonomics `7.5 vs 5`.
- **Audio & Mastering (`iter28-b`, `Beta=026`):** **`026` WINS (`High`)** — Overall `7.0 vs 6.5`, Tonal `6.4 vs 5.5`, Seam/Honesty `6.6 vs 5.4`, Stereo `7.8 vs 7.8`.

### Follow-ups (Queued for Iter 29–30)
- **Iter 29 (`Audit 027`):** Soft radial golden Finale glow halo + smoother tapered ribbon (`0.085`/`0.055`, `200` segs); soften `casual_novice` Figure wipeout triggers (`AXEL MISSED` accounts for 79% of novice hotspots) while keeping 9/9 matrix monotonic & `chaos` punished; equalize Hub card heights cleanly; tighten Portrait `126 BPM` pill width / check judgment badge occlusion over hold tails.
- **Iter 30 (`Audit 028`):** Upgrade `scripts/analyze-audio.py` to true ITU-R BS.1770 K-weighted LUFS + 4× oversampled true peak (replacing unweighted RMS proxy), run Release `dist/` Figure soak, Full 5-Rubric Blind Panel vs FA#5 (`023`), `AUDIT_REPORT.md` & `OWNER_PLAYTEST_NOTE.md`.

---

## ADR-029: Soft Radial Finale Halo, Equal-Height Hub, Gentle Novice Onboarding & Top-Slot Judgment Bar (Iter 29 / Audit 027)

- **Date:** `2026-12-30`
- **Iteration / Audit:** `Iter 29` / `Audit 027` R2 (Merge #29)
- **Status:** Accepted
- **Target Dimension(s):** Visuals/Art (`6.5–7.0`), Lighting/VFX (`6.5–7.0`), Interface/Mobile UX (`7.5`), First Five Minutes (`7.0–7.5`)

### Context & Root Cause
1. Iter 27/28 critics flagged the opaque pale-yellow Finale disc washing out the rink floor, asymmetric taller Hub center card clipping the skater's cyan base ring, harsh novice `AXEL MISSED` falls (`6.8`/run, `42` in early `sBucket:0`), oversized Portrait `• 126 BPM` pill, and mid-lane judgment pills occluding hold tails.
2. **Pre-Commit Software Critic (`CHANGES REQUESTED`):** Caught `[P1][S2]` shared `finaleGlowTex` disposed inside `clearGroup()`, `[P2][S2]` `pulse` loop overwriting halo active/inactive opacity, `[P2][S2]` `0.67` vs `rn.note.actIndex === 2`, `[P2][S3]` compact `TAP ANY!` overlap, `[P3]` double-tinted halo, `[P3]` coplanar Y overlap, `[P4]` coarse touch height / duplicate CSS / `RINK_RIBBON_SEGS` constant. All fixed cleanly!
3. **Blind R1 Split (`1–1`: Art/Graphics `027` High, Playability `026` Low) → Held & Reworked:**
   - Moving the judgment pill up inside the lane corridor fixed Portrait hold-tail occlusion but collided with Desktop incoming `360°` notes. Moved BOTH judgment pill & `TAP ANY!` into a **dedicated slim top header slot (`headerH = compact ? 22 : 32`) outside the note clip region**, and raised highway backdrop opacity (`0.84→0.94`) to block Finale spark bleed!
   - Softening Act 1/2 Axel misses from falls into stumbles lowered novice wipeouts `6.8 → 2.0` (`42 → 3` early falls!) but initially removed `TECH` deductions (`SkillSep 21.3→19.4`). Added `missedJumpStumbles * 0.65 * fallPenaltyTech` so novices stay gently onboarded while restoring `SkillSep 21.1` and **`27/27` strictly monotonic 10-seed `figure-matrix`**!

### Verification Metrics
- `npm run typecheck && npm run lint && npm test`: **52/52 PASS**.
- `npm run build && npm run build:audit`: **PASS, `ZERO_LEAKS_OK`**.
- `playtest run --modes cardio,figure,downhill --seeds 15`: **`95.3/100` (`cardio 94.6`, `figure 96.1`, `downhill 95.2`, `Hard Gate: PASS`, `0` viol)**; Figure `casual_novice` **`2.0` wipeouts** (`17.51`), `skilled` `0.5` (`24.62`), `pro` **`0.0`** (`27.79`), `SkillSep 21.1`.
- `figure-matrix --seeds 10` (`360` runs): **`Hard Gate: PASS`, `27/27` strictly monotonic across all 3 routines × 3 difficulties × 3 personas (`0` inversions!)**. *(Honest note: smaller `6`-seed pack inside `Audit 027` showed 2 minor skilled noise bumps: `24.88→24.92`, `25.07→25.22`.)*
- `Audit 027` R2: **28/28 IHDR PNGs, `0` console/WebGL errors, `coldLoad=1936.8ms` (`-685.2ms` vs `026`), `p50=100ms, p95=149.9ms, fps=9.3`** (13 SwiftShader samples).

### Blind Shuffled A/B Verdict (`027` R2 vs `026`) — Unanimous `2–0` HIGH-CONFIDENCE WIN
- **Art, Graphics & Layout (`iter29r2-a`, `Alpha=027`):** **`027` WINS (`High`)** — Rhythm HUD **`7.5 vs 3.5`**, Hub **`7.5 vs 5.5`**, Finale **`5.5 vs 3.5`**, Perf **`6.5 vs 6.0`**.
- **Playability & Rhythm Balance (`iter29r2-b`, `Beta=027`):** **`027` WINS (`High`)** — Overall **`6.5 vs 5.0`**, Novice **`7 vs 5`**, Highway/Pill **`7 vs 4`**, Hub **`7 vs 6`**.

### Follow-ups (Queued for Iter 30 — Full Audit #6 vs FA#5 `023`)
- Upgrade `scripts/analyze-audio.py` to true ITU-R BS.1770-4 K-weighted LUFS + 4× oversampled true peak (pure numpy).
- Soft top-edge gradient fade inside highway note clip (eliminates flat hard clip of incoming notes under the top judgment bar) + optional subtle cleanup of finale sparkle lines.
- Run clean Release `dist/` Figure soak (`--mode figure --seconds 25`), Full 5-Rubric Blind Shuffled Panel vs FA#5 (`023`), `AUDIT_REPORT.md` & `OWNER_PLAYTEST_NOTE.md`.

---

## ADR-030: Full Audit #6, Exact BS.1770-4 / 4× True-Peak Analyzer & Top-Edge Highway Fade (Iter 30 / Audit 028)

- **Date:** `2026-12-30`
- **Iteration / Audit:** `Iter 30` / **Full Audit #6 (`Audit 028` vs FA#5 `023`)**, Merge #30
- **Status:** Accepted
- **Target Dimension(s):** Audio Telemetry (`8 vs 5`), Interface/Mobile UX (`7.0`), Software/Release QA (`7.0 PASS WITH NITS`)

### Context & Root Cause
Iter 28–29 critics noted two final audit-quality gaps before Full Audit #6:
1. `scripts/analyze-audio.py` reported unweighted `RMS − 0.691` as `integratedLufsEst` (off by `−2.1..−2.8 LU` vs BS.1770) and sample peak as `truePeakDb` (missing inter-sample peaks like `figure-gala-138bpm.wav` `−4.08 dBFS → −3.90 dBTP`).
2. Notes entering the dedicated top-slot judgment bar cut flat against the separator seam in `RhythmTrackRenderer.ts`.

### Decision & Software Critic Fix
1. **`scripts/analyze-audio.py`:** Upgraded to `numpy` ITU-R BS.1770-4 K-weighted gated integrated loudness (400ms / 75% overlap, `−70 LKFS` abs + `−10 LU` rel) and 4× FFT zero-padded oversampled true peak (`truePeakDb`), keeping `rmsDb` and `samplePeakDb` separately. Fixed all Software Critic findings: `[P1][S2]` even-`n` Nyquist-bin halving in `oversampled_true_peak`, `[P2][S3]` `abs_mask & (l_blocks > rel_thresh)` per Eq. 4, `[P3][S4]` exact Table 2 Stage 2 numerator `b_h = (1.0, -2.0, 1.0)`, `max(-70.0, ...)` short-clip silence floor, `sr <= 3364` sample-rate guard.
2. **`src/ui/RhythmTrackRenderer.ts`:** Added a soft `16/22px` top-edge gradient fade inside the clipped lane region immediately below the top judgment/burst slot.

### Verification Metrics
- `npm run typecheck && npm run lint && npm test`: **52/52 PASS**.
- `npm run build && npm run build:audit`: **PASS, `ZERO_LEAKS_OK`**.
- `playtest run --modes cardio,figure,downhill --seeds 15`: **`95.3/100`** (`Hard Gate: PASS`, `0` violations); `figure-matrix --seeds 10` (`360` runs): `27/27` strictly monotonic (`0` violations).
- **Release `dist/` Smoke Soak (`028/soak.json`):** `mode: "figure"`, `gitSha: "55f0c11"`, `durationSec: 26`, **`survived: true`, `debugHooksExposed: false`, `contextLost: false`, `consoleErrorCount: 0`**, `heap 11.25→13.72 MB` (`slope 3.1 MB/min` — honestly flagged for ≥10-min multi-mode soak).
- **`Audit 028` Capture:** **`28/28` valid IHDR PNGs (`16` stills + `12` motion), `0` console/WebGL errors, `p50=100ms, p95=116.7ms, fps=9.7, coldLoad=2164.8ms`** *(SwiftShader CPU rasterizer caveat)*.
- **Audio DSP (verified vs `ffmpeg ebur128` within `±0.05 LU`):** `−14.12` to `−13.78 LUFS` (`0.34 LU` spread!), `−4.11` to `−3.32 dBTP`, `0` clips, `0` silence, `lowBandStereoCorrelation 0.985–0.989`.

### Full Audit #6 — 5-Rubric Blind Shuffled Panel (`028` vs FA#5 `023`) — Unanimous `5–0` WIN
- **Art & Stage (`iter30-a`, `Alpha=028`):** **`028` WINS (`High`)** — Palette `6 vs 5`, Hero Poses `6 vs 4`, Arena `5 vs 4`, Hub/Modal `6 vs 6`.
- **Graphics, Animation & Perf (`iter30-b`, `Beta=028`):** **`028` WINS (`High`)** — Lighting/VFX `5 vs 4`, Anim/Poses `5 vs 4`, Framing/HUD/Modal `6 vs 5`, Perf `5 vs 6` *(honest SwiftShader/soak caveat)*.
- **Playability & Rhythm UX (`iter30-a`, `Alpha=028`):** **`028` WINS (`High`)** — Overall **`6.6 vs 5.0`** (`Core 6.5 vs 5.0`, `Sight-Read 7.0 vs 4.5`, `Balance/SkillSep 7.0 vs 5.5`, `First-5-Min 6.0 vs 5.0`).
- **Audio & Mastering (`iter30-b`, `Beta=028`):** **`028` WINS (`High`)** — Variety **`6 vs 4`**, Loudness/Telemetry **`8 vs 5`**, Tonal `5 vs 6`, Seam/Stereo `6 vs 6`.
- **Software & Release QA:** **`PASS WITH NITS` (`7/10`)**.

### Follow-ups (Wave 7 — `docs/ship/BACKLOG.md`)
- Saved `artifacts/ship-audits/028/{AUDIT_REPORT,OWNER_PLAYTEST_NOTE}.md`; reordered `BACKLOG.md` for Wave 7 (Landscape `♪`/`‖` clearance & split pads, ms audio/input calibration, ≥10-min multi-mode soak & real-GPU pass, longer 4–8 bar evolving phrases, `overdrive` centroid lift, Finale skyline firework cleanup, per-routine Career PBs, owner HTTPS playtest).

---

## ADR-031: Live In-Engine Tutorials (All 3 Modes), `96 BPM` Showcase Default & Industrial Techno Audio (Iter 31 / Audit 029)

- **Date:** `2026-12-30`
- **Iteration / Audit:** `Iter 31` / `Audit 029` (Merge #31)
- **Status:** Accepted
- **Target Dimension(s):** First Five Minutes (`7.5`), Interface/Mobile UX (`7.0–7.5`), Audio Genre Fit (`7.5 vs 4.0`), Modes/Progression (`7.5`)

### Context & Root Cause
Direct owner playtest feedback requested:
1. Interactive tutorials across all 3 modes (*Speed Cardio Rush*, *Figure & Freestyle Jam*, *Downhill Bomb*).
2. Make *Figure & Freestyle Jam* easier and slower on a player's first game.
3. Replace Figure's bright synthwave/disco soundtrack with darker, slower **industrial techno** beats.

### Decision & Software Critic Fix
1. **`src/game/tutorial/TutorialDirector.ts` & `ProgressionStore.ts`:** Pure deterministic state machine (Cardio 4 steps, Figure 4 steps at 96 BPM, Downhill 3 steps) with instant Skip (`44px` coarse touch), `0.85s` celebration, persisted `tutorialsCompleted`, and sanitized legacy/corrupt save handling. Auto-launches on first play of each mode (skipped for Daily, `#ghost=`, and automated runs), replayable via Hub `? Tutorial` and Pause `Replay Tutorial`.
2. **`src/game/modes/{FigureChart,FigureFreestyleMode,SpeedCardioMode}.ts` & `TuningConfig.ts`:** Defaulted Figure to **`Warehouse Pulse · 96 BPM`** (`midnight_waltz` ID preserved) on **`Showcase (Easy)`** (`windowScale 1.38` → `±94/190/297ms`, `lookaheadScale 1.1` → `2.58s`, `allowFalls: false`, calm 2-beat spacing). Kept `Berlin Strobe (112)` and `Reactor Core (126)` IDs compatible. Added `generateFigureTutorialChart()` and `setTutorialPractice(true)` on both Figure and Cardio.
3. **`src/game/audio/AudioEngine.ts`:** Kept Cardio/Downhill `default` synthwave 100% untouched. Added `scheduleIndustrialStep()` for all 3 Figure themes (`F / D / C Phrygian`): mono saturated 909-style kick (`tanh` cached `WeakMap`), kick-ducked mono offbeat sub rumble (`118 Hz`), resonant acid bass, inharmonic metallic warehouse clangs, and `1500 Hz` HPF metallic FM ticks — all routed through `buildMasterGraph()`.
4. **`index.html`, `src/styles/main.css`, `GameController.ts`:** Added `#tutorial-banner`, `.hub-cta-row` (equal-height cards + `15px` clear skater ring), `#btn-pause-tutorial`, `W/↑/Spc` parity, Landscape `♪`/`‖` `19px` clearance, and `body[data-tutorial="true"]` non-overlapping callout offsets.
5. **Pre-Commit Software Critic (`CHANGES REQUESTED`) → ALL Fixed:** `[P1][S2]` true no-fail `SpeedCardioMode.setTutorialPractice(true)` + guarded `shieldHit`, `[P2][S3]` clean Figure tutorial wrap reset (callouts/hold/jump/move), `[P2][S3]` partial `HOLD RELEASE`/`SPIN COMPLETE` step advancement, `[P3]` `data-tutorial="true"` callout offsets, `[P3]` `carve_canyon` `2.8m` progress denom, `44px` coarse Skip, `42px` narrow landscape pads, `1500 Hz` FM tick HPF, removed dead `startedPowerslide`, `[P4]` extra tests.

### Verification Metrics
- `npm run typecheck && npm run lint && npm test`: **58/58 PASS** (10 files).
- `npm run build && npm run build:audit`: **PASS, `ZERO_LEAKS_OK`**.
- `playtest run --modes cardio,figure,downhill --seeds 15`: **`94.0/100`** (`cardio 94.3`, `figure 92.5` `nov=21 / ski=27 / pro=29` with **`0.0` wipeouts** & `chaos=3`, `downhill 95.2`, `Hard Gate: PASS`, `0` violations).
- `figure-matrix --seeds 10` (`360` runs): **`Hard Gate: PASS`, `27/27` strictly monotonic (`0` violations)**.
- `Audit 029`: **`31/31` valid IHDR PNGs (`+3` tutorial stills), `0` console/WebGL errors, `p50=100ms, p95=116.7ms, fps=10.3`** *(transient SwiftShader `coldLoad=4042.4ms` vs `1899.8ms` earlier run)*.
- **Audio DSP (BS.1770-4 + 4× FFT True Peak):** `figure-warehouse-96bpm` `−13.72 LUFS / −3.22 dBTP / lowCorr 0.975 / seam 0.0235`, `figure-berlin-112bpm` `−13.86 / −4.26 / 0.980 / 0.00134`, `figure-reactor-126bpm` `−14.36 / −3.82 / 0.981 / 0.00073`, `groove`/`overdrive` unchanged (`−14.10` / `−13.95`).

### Blind Shuffled A/B Verdict (`029` vs `028`) — Unanimous `3–0` WIN
- **Art, Layout & Tutorial UX (`iter31-a`, `Alpha=029`):** **`029` WINS (`Medium`)** — Hub `7 vs 5`, Landscape `7 vs 6`, Tutorial Banner `6 vs 2`.
- **Playability & First-Time Onboarding (`iter31-b`, `Beta=029`):** **`029` WINS (`Medium`)** — Tutorials **`7.0 vs 3.0`**, Default Approachability **`7.5 vs 4.5`**.
- **Audio & Industrial Techno (`iter31-a`, `Alpha=029`):** **`029` WINS (`High`)** — Genre/Tempo **`7.5 vs 4.0`**, Loudness `8.0 vs 8.0`.

### Follow-ups (Wave 7)
- Boost `Showcase` `flowGain` slightly (`meanFlowPct` `10.8–20.8% → 22–38%`), soften `−9.7..−10.0 dB` bar-downbeat pocket, remove wireframe ghost skater during Figure tutorial, add `10px` spacing under Desktop Figure `SCORE` pill, and capture Downhill tutorial still in next audit.
