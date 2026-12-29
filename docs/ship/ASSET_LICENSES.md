# NEON STRIDE — Asset Licenses & Provenance Register

> **Mandatory gate before merging any third-party asset.**
> `karlhiramoto/neon-stride` is a **PUBLIC** repository. All art, 3D geometry, shaders, textures, and audio are 100% original procedural code unless listed below.

| Asset / Dependency | Source / URL | Author | License | Commercial OK? | `NoAI` Tag Respected? | Date Added | Usage / Modifications |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Procedural 3D meshes (skater, 4 skate models, tracks, rink, props) | Original repo code (`src/game/render/`) | NEON STRIDE project | Apache-2.0 | Yes | N/A | 2026-12-29 | 100% procedural Three.js geometry |
| Procedural GLSL shaders (sky dome, sun, grid floor, speedlines) | Original repo code (`src/game/render/`) | NEON STRIDE project | Apache-2.0 | Yes | N/A | 2026-12-29 | 100% original GLSL |
| Procedural Web Audio synthesis (4-layer synthwave + foley + SFX) | Original repo code (`src/game/audio/`) | NEON STRIDE project | Apache-2.0 | Yes | N/A | 2026-12-29 | 100% Web Audio API synthesis |
| `three` (`0.174.0` locked) | https://github.com/mrdoob/three.js | Three.js authors | MIT | Yes | N/A | 2026-12-29 | Runtime WebGL 3D engine |
| `@oddbird/popover-polyfill` (`0.4.4` locked) | https://github.com/oddbird/popover-polyfill | OddBird | BSD-3-Clause | Yes | N/A | 2026-12-29 | Conditionally loaded only if native Popover API is missing |

## Notes & Restrictions
- Dev-only packages (`vite`, `typescript`, `vitest`, `tsx`, `eslint`, `playwright-core`) are not shipped in the production bundle.
- System/local font stacks are used to avoid external font network requests or redistribution risks.
