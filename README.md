# Echo Shift

**Play it: https://echo-shift.onrender.com**

*The World Responds to You.* A third-person 3D puzzle adventure for the browser. Lean, turn, shake, clap, hum and draw on a phone, or play all of it with a keyboard and mouse.

Five chapters, thirteen kinds of puzzle, fifteen hidden memories and two endings. Vite, Three.js (WebGL 2), Web Audio and IndexedDB, with no backend.

## Run it

Needs Node 22 or newer.

```bash
npm ci
npm run dev        # http://localhost:5173
npm run build      # writes dist/
npm run preview    # serves dist/ on http://localhost:4173
```

Phones only allow motion, microphone, camera and offline play on **https** (or localhost). To try a phone before deploying, use an https tunnel to the preview server.

## Test it

```bash
npm test                          # 94 unit tests (Vitest)
npx playwright install chromium   # once
npm run build && npm run test:e2e # 11 browser tests (Playwright)
```

To use a browser that's already installed, set `CHROME_PATH`. Results from the last run are in [docs/TESTING.md](docs/TESTING.md), with a checklist for physical phones.

## Deploy to Render

1. Push this folder to the `main` branch of a GitHub repository.
2. In Render, choose **New > Blueprint** and pick the repository. `render.yaml` sets the build command, the `dist` folder, https headers and the SPA fallback.
3. Every push to `main` redeploys. Installed copies and open pages update themselves; see below.

By hand: **New > Static Site**, build command `npm ci && npm run build`, publish directory `dist`. Paths are relative, so any static host works, subfolders included.

After deploying, check that: the menu loads over https; the menu footer says "Ready to play offline"; airplane mode and a reload still start the game; the browser offers to install it; and an iPhone and an Android phone both ask for motion after New game.

## Controls

| Action | Keyboard and mouse | Phone |
|---|---|---|
| Walk | W A S D or arrows | Left side of the screen, or tilt (Settings) |
| Look | Drag, or click to lock the mouse | Drag on the right |
| Jump, climb, glide | Space (keep running at a ledge to climb it; hold to glide after chapter three) | Arrow button |
| Sprint | Shift | Stick at its edge |
| Interact, charge | F, held to charge | Ring button, held to charge |
| Energy pulse | X | Shake, pulse button, or double tap |
| Clap | C | A real clap, or the clap button |
| Rotate | Q and E | Rotate the phone, twist two fingers, or drag |
| Lean a puzzle | W A S D, or drag | Tilt, or drag |
| Strike a beat | Space, or click | Clap, or tap |
| Raise or tune sound | W and S, or A and D, or the slider | Hum, or the slider |
| Look closer | Mouse wheel, or hold W | Pinch |
| Draw the word | Drag, or keys 1 to 9 | One finger |

Keys can be remapped in Settings. A standard gamepad works for play, but not for menus.

## Sensors and privacy

- **Permission:** each request comes after an explanation, only when a feature needs it, and only once. After "Not now" or a refusal the game doesn't ask again, and Settings shows how to turn it on.
- **Processing:** motion, sound and camera frames are measured on the device and overwritten. Nothing is recorded, stored or sent, and the game has no server or analytics.
- **Microphone:** the track is switched off except in chapter two and at sound puzzles.
- **Camera:** asked for only at the Watching Eye in chapter four, shrunk to 32 by 24 grey pixels, and stopped on leaving the puzzle.
- **Stored:** progress and settings, in this browser's IndexedDB. Calibration keeps your neutral pose and a noise-floor number.

Every puzzle can be finished with no sensors. **Settings > Play without sensors** ignores them everywhere.

## Compatibility

What each browser is documented to offer. **None of this has been confirmed on physical devices yet.** The game checks what really works at run time, and shows it in Settings.

| | Chrome, Android | Safari, iPhone | Desktop browsers |
|---|---|---|---|
| Tilt, rotation, shake | Yes | Yes, after a prompt | No sensor, so keys and mouse |
| Microphone | Yes | Yes | Yes |
| Camera light | Yes | Yes | Yes |
| Vibration | Yes | Not offered to web pages, so screen pulses | No motor, so screen pulses |
| Install | Prompt or menu | Share > Add to Home Screen | Chrome and Edge |
| Offline | Yes | Yes | Yes |

## How it's put together

`src/game` flow, state and story · `src/world` environment, materials, chapters · `src/player`, `src/camera` · `src/sensors` detection, permission, signal processing, fusion · `src/puzzles` · `src/audio` synthesis · `src/ui` · `src/save` · `scripts` asset generators.

- `sensors/signal.js` is pure maths with no browser code, which is why it can be tested thoroughly.
- `SensorFusionController` lets one source move AURA at a time. Hands always override sensors.
- Sensor events only store numbers. All processing happens once per frame.
- Add `?dev` to the address to expose the game as `echo` in the console.

`npm run assets` rebuilds every model, texture and icon from code. It needs Python 3.13 with `pip install bpy numpy scipy pillow`, then Node. The results are committed, so a normal build doesn't need it.

## Installing, landscape and updates

- **Install:** choose **Install the game** in the menu. Chrome and Edge install in one tap. On an iPhone or iPad, open the page in Safari, tap Share, then **Add to Home Screen**.
- **Landscape:** the installed app opens in landscape on Android. In an Android browser, starting a game goes full screen and locks to landscape. iPhones don't let web pages lock the screen, so there the game suits whichever way it's held. Players can switch to **Follow the device** in Settings > Graphics.
- **Updates:** the game looks for a new version when it opens, when it comes back to the front, and every 15 minutes. It downloads quietly, then applies itself at the menu, never during play. Saves are kept. The menu shows the version number.
- **Releasing:** raise `version` in `package.json` and merge to `main`. Prefer one merge to several uploads, because each push is a release.

## What's new

### 1.3
**Movement.** Speed, turning and the camera now follow springs, so they respond at once but never jerk. AURA builds up to a sprint, skids on a hard turn, climbs ledges she just misses, and rolls out of a long fall. Her feet are placed by inverse kinematics and stay planted instead of sliding.

**Models.** Everything was remade in Blender in two versions. Computers get the dense set: about 590,000 triangles across all models, with AURA alone at about 110,000. Phones, distant scenery and reflections use a light set of about 95,000. The dense set downloads in the background after the game has started, and phones never fetch it.

**Light and surfaces.** New stone, metal and cloth textures, contact shading, sunlight through leaves, grass that parts around AURA's feet, dust under them, and a final colour pass.

### 1.2

Landscape by default, installable from the menu on every device, and automatic updates.

### 1.1

**1.1.1:** automatic quality now steps down on slow devices, and the menu says so when the browser isn't using a graphics card.

New polygon art throughout, modelled in Blender by `scripts/build_blender.py`:

- **AURA** has layered plate armour, a wrap-round visor, jointed hands and a split coat, about 11,000 triangles on the same skeleton.
- **The ruins** are built from separate cut stones with bronze and light inlays. Broken vaults and low walls open onto the sky.
- **The world** has faceted trees, grass, ferns, mushrooms and crystals that sway, drifting islands, and a ringed planet.
- **Each chapter** has its own palette: teal dawn, green dusk, violet sunset, blue night and ember red.
- **The cost** is about 330,000 triangles and 240 draw calls in the heaviest view, before shadows and reflections. The models shrank from 4.2 MB to 1.5 MB.

See also [docs/LICENSES.md](docs/LICENSES.md) and [docs/LIMITATIONS.md](docs/LIMITATIONS.md).
