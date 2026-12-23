# Test results

23 December 2026, version 1.3.0, Chrome for Testing 159 on Linux with software rendering.

| Suite | Result |
|---|---|
| Unit (Vitest) | 94 of 94 passed |
| Browser (Playwright) | 11 of 11 passed |

**Browser tests**
1. The whole story, all five chapters and an ending, played by a bot through the public keyboard controls with sensors off. Progress is then checked after a reload.
2. Continue returns to a mid-chapter checkpoint. New Game asks before replacing a save.
3. Real key presses move, jump and pause. Keys can be remapped.
4. Simulated motion events tilt, calibrate, shake, and turn gravity.
5. A desktop with no gyroscope reports that, and doesn't show motion as working.
6. A refused microphone leaves the game playable, and isn't asked for again.
7. With the network off, the game starts and all five chapters load.
8. Computers fetch the dense models in the background and keep them for offline play. The light set alone is enough to start.
9. On a phone, starting a game asks for full screen and landscape (with stand-ins for the browser's lock), and the menu offers installation.
10. A new release installs itself at the menu, and waits while someone is playing.
11. Phone layout: the on-screen stick moves AURA, and controls fit at 360×640, 412×915 and 844×390.

**Unit tests** cover capability detection, permission outcomes, interruption and reconnection, calibration, smoothing, dead zones, shake, pitch, claps, rhythm, light spots, every gesture, haptic fallbacks, input priority, saves (damage, backup, migration), labyrinth solvability, movement at different frame rates, ledge climbing, sprint and skid, planted feet, frame pacing, and adaptive resolution.

## Still to do: physical devices

Try on one iPhone (Safari) and one Android phone (Chrome), from the https address.

- [ ] New game asks for motion. Refuse once, and check that on-screen controls take over.
- [ ] Allow it. At the first dish, tilting right rolls the spark right, and tilting away rolls it away. Repeat in landscape.
- [ ] Settings > Calibrate: the dot rests at the centre after "Set neutral position". Walking doesn't trigger Shake, and three quick shakes do.
- [ ] Chapter two: a clap reveals the path. Humming lifts the Lung, and tunes the Forks.
- [ ] Chapter three: a quarter turn of the phone turns the hall the same way, once.
- [ ] Chapter four: a torch steers the beam, and the camera light goes off on leaving.
- [ ] Android vibrates. iPhone shows a pulse at the screen edge.
- [ ] Lock and unlock the phone in the middle of a puzzle: sound, motion and microphone come back.
- [ ] Android: starting a game turns to landscape. The installed app opens in landscape.
- [ ] Install, turn on airplane mode, open, and continue.
- [ ] After the next release, open the installed game: the menu says "Updated to version …".
- [ ] Ten minutes of play on Automatic quality stays smooth.
