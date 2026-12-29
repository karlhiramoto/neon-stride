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
