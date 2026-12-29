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
