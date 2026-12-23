# Assets and licences

Everything you see and hear was made for this game, by code in this repository. There are no stock, downloaded or generated-image assets.

| Asset | Source |
|---|---|
| Models (`kit-a-hi`, `kit-b-hi`, `kit-lo`, `aura-hi`, `aura-lo`) | `scripts/build_blender.py` (Blender), finished by `scripts/build-models.mjs` and `scripts/sdf.mjs` |
| Textures and icons | `scripts/build-textures.py` |
| Music, effects, voices | Synthesised while playing, `src/audio/AudioManager.js` |
| Story and dialogue | `src/game/story.js` |

| Third party, shipped to players | Licence |
|---|---|
| Three.js (includes the meshopt decoder) | MIT |
| Forum typeface, Denis Masharov | SIL Open Font Licence 1.1 |
| Jura typeface, Daniel Johnson | SIL Open Font Licence 1.1 |

Build and test only: Vite, Vitest, three-mesh-bvh, glTF Transform, meshoptimizer, fake-indexeddb (MIT or Apache 2.0) and Playwright (Apache 2.0). Blender (GPL) is only the tool that makes the models, so its licence doesn't apply to them. Licence texts are in each package under `node_modules`.

The repository has no licence for the game itself. Choose one before making it public.
