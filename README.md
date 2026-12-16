# KinetiRail

A 3D endless runner you control with your body. Jog in place, lean to change lane, hop over barriers and squat under gates while your camera tracks you. It also plays with a keyboard or touch.

**Play:** https://carlospeterdev.github.io/KinetiRail/

![Main menu](docs/menu.jpg)

| Desktop | Phone |
| --- | --- |
| ![Gameplay on desktop](docs/gameplay-desktop.jpg) | <img src="docs/gameplay-phone.jpg" width="220" alt="Gameplay on a phone"> |

*Screenshots are of the running game.*

## Controls

| Action | Body | Keyboard | Touch |
| --- | --- | --- | --- |
| Left / right lane | Lean or step sideways | ← → or A D | swipe or ◀ ▶ |
| Jump | Small hop | ↑, W or Space | swipe up or ▲ |
| Slide | Half-squat | ↓ or S | swipe down or ▼ |
| +50 % distance score | Jog gently | – | – |
| Start / resume / retry | Hold both hands above your head | Esc pauses | ❚❚ pauses |

**If you can't hop or squat**, turn on *Jump by raising one hand* and *Slide with arms out wide* in Settings. Each movement also has a sensitivity slider.

**Play safely:** clear about 2 × 2 m, stay roughly on one spot, move gently and stop if anything hurts.

**Camera setup:** prop the device 2–3 m away in good light with your head and hips (ideally knees) visible, and hold still for the short calibration. If left and right come out reversed, use *Swap left and right*.

## Privacy

Frames are processed on the device and never uploaded. MediaPipe's web library normally posts usage statistics to Google; KinetiRail blocks that request inside the pose worker ([`networkGuard.ts`](src/camera/networkGuard.ts)). Only settings and high scores are stored, in `localStorage`.

## Development

Needs Node.js 22.12 or newer.

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # type-check and build into dist/
npm run preview    # serve the build
```

`dev` and `build` first run `scripts/fetch-assets.mjs`, which copies the MediaPipe WASM runtime and downloads the pose model (about 6 MB, checksum-verified) into `public/mediapipe/`.

Cameras only work over **HTTPS or localhost**, so testing on a phone through a LAN IP needs an HTTPS tunnel or the deployed site.

## Deployment

`.github/workflows/ci.yml` tests and builds every push, and publishes `main` to GitHub Pages. One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**, then re-run the workflow.

The build uses relative paths, so `dist/` also works on any static host.

## Architecture

```
src/
  app/          screen flow and UI (plain TypeScript DOM)
  camera/       camera stream, pose worker, preview
  recognition/  calibration and gesture detectors (no DOM, no MediaPipe: unit tested)
  controls/     one command interface for keyboard, touch and body
  game/         rules: physics, track generation, collisions, difficulty
  rendering/    Three.js scene, lighting, effects, procedural models and textures
  audio/        synthesised music and effects (Web Audio)
  storage/      settings and high scores
```

- Pose inference runs in a Web Worker with one frame in flight, so a slow device tracks less often instead of stuttering the game.
- Track segments, obstacles and coins are pooled or instanced; static geometry is merged per material.
- Quality tiers plus dynamic resolution adapt to the device.
- Camera runs are slower, with longer jumps and slides and more forgiving hit boxes, to absorb tracking latency.

## Testing status

| Checked | How |
| --- | --- |
| Gesture recognition, collisions, scoring, saving | Unit tests with synthetic poses |
| Every generated layout is survivable | A bot plays 12 seeds × 4 km in both modes |
| Calibration, lane changes, jump, slide, tracking loss and resume, camera release | Chrome with the real MediaPipe model; the camera feed was a **photo of a person moved around the frame** |
| Keyboard, touch, pause, restart, settings, camera denied | Automated in Chrome, desktop and phone-sized viewports |

**Not yet verified:**

- A live person in front of a real camera. Gesture thresholds may need tuning.
- Real phones, iOS Safari, Firefox and front/rear camera switching.
- Frame rate. The test machine had no GPU, so the 30 / 60 FPS targets are unmeasured.
- The music and sound effects, by ear.

## Assets and licences

Character, environments, models, textures, music and sounds are original and generated in code (there are no GLB files). Uses [three.js](https://threejs.org) (MIT), [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) and its Pose Landmarker Lite model (Apache 2.0).

## Android (future)

The app is static, offline-friendly and uses relative paths, so it can be wrapped with Capacitor (`webDir: "dist"`). That wrapper is not included yet and will need the Android camera permission.
