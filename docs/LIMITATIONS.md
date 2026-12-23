# Known limitations

**Not yet verified**
- No physical phone has run the game. Motion, microphone, camera, vibration and iOS behaviour were tested with simulated input only. Tilt and rotation directions in landscape deserve the first look.
- Frame rate is unmeasured on real graphics hardware. On a Windows PC without graphics acceleration, the live site ran at 21 to 32 frames a second on Lowest. Counting shadow and reflection passes, the heaviest view measured is about 3.8 million triangles on High (computers) and 790,000 on Medium (most phones), in 240 to 860 draw calls. Those are high for older laptops and mid-range phones, so check mid-range phones first.
- The sound was checked for errors and clipping, not by ear.

**Differences from the brief**
- *Texture compression:* textures are WebP, which makes downloads small but not graphics memory. KTX2 would do both, and matters most on low-memory phones.
- *Baked lighting:* ambient occlusion is baked into the models. Other light is real-time.
- *Vibration strength:* browsers can't set it, so the intensity setting changes how long each buzz lasts.
- *Fused gyroscope:* rotation uses the browser's orientation data, which already combines gyroscope and accelerometer, instead of raw rotation rates.
- *Dialogue* is subtitled, with wordless tones for voices. There is no recorded speech.

**Behaviour to know about**
- iPhones and iPads don't allow a web game to lock the screen to landscape. The game shows a short tip instead.
- An update waits until the player is at the menu, or until the game is next opened.
- A change of graphics quality takes full effect at the next chapter load.
- Loud speakers can leak into the microphone. The game lowers its music and ignores the microphone just after its own sounds, but headphones work best.
- Progress lives in one browser on one device. Clearing site data erases it.
