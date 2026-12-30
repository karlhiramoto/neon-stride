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
| `public/audio/electric-bloom.mp3` | https://freemusicarchive.org/music/niva/single/electric-bloom/ | Niva | [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/) | **No (Non-Commercial only)** | N/A | 2026-12-30 | Unmodified original MP3; runtime Web Audio fade-out & beat-grid playback in Figure mode (`midnight_waltz` slot) |
| `public/audio/midnight-run-alt.mp3` | https://freemusicarchive.org/music/niva/single/midnight-run-alternate-version/ | Niva | [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/) | **No (Non-Commercial only)** | N/A | 2026-12-30 | Unmodified original MP3; runtime Web Audio fade-out & beat-grid playback in Figure mode (`neon_disco` slot) |
| `public/audio/upbeat-2.mp3` | https://freemusicarchive.org/music/party-city/upbeat/upbeat-2/ | Partee Citee | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Yes | N/A | 2026-12-30 | Unmodified original MP3; runtime Web Audio fade-out & beat-grid playback in Figure mode (`hyper_gala` slot) |
| `public/audio/dance-energetic-party.mp3` | https://freemusicarchive.org/music/bodleasons/party-celebration-background-music/dance-energetic-party-medium-version/ | BoDleasons | [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/) | **No (Non-Commercial only)** | N/A | 2026-12-30 | Unmodified original MP3; runtime Web Audio fade-out & beat-grid playback in Figure mode (`dance_party` slot) |
| `public/audio/ciclos-infinitos.mp3` | https://freemusicarchive.org/music/niva/single/ciclos-infinitos/ | Niva | [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/) | **No (Non-Commercial only)** | N/A | 2026-12-30 | Unmodified original MP3; runtime Web Audio fade-out & beat-grid playback in Figure mode (`ciclos_infinitos` slot) |
| `public/audio/energetic-jungle-breakbeat-dnb.mp3` | https://freemusicarchive.org/music/databend/single/energetic-jungle-breakbeat-drum-bassmp3/ | Databend | [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/) | **No (Non-Commercial only)** | N/A | 2026-12-30 | Unmodified original MP3; runtime Web Audio fade/loop & beat-grid playback in Speed Cardio Rush & Downhill Bomb |

## Notes & Restrictions
- Dev-only packages (`vite`, `typescript`, `vitest`, `tsx`, `eslint`, `playwright-core`) are not shipped in the production bundle.
- System/local font stacks are used to avoid external font network requests or redistribution risks.
- All 6 Free Music Archive MP3s are stored and served **100% unmodified** (zero trimming, re-encoding, or pitch shifting) to comply strictly with **CC BY-NC-ND 4.0 NoDerivatives**, with in-game attribution links inside the Career modal (`Music Credits`).
