<div align="center">

<img src="public/favicon.svg" width="110" alt="KinetiRail icon">

# KinetiRail

**A 3D endless runner you play with your body.**

Jog in place, lean to change lane, hop onto the next move and squat under gates while your camera tracks you.<br>
No camera? Swipe on a phone or use the keyboard.

### [▶ Play now: kineti-rail.vercel.app](https://kineti-rail.vercel.app)

Deployed on Vercel. Nothing to install, free, and your video never leaves your device.

![Main menu](docs/menu.jpg)

</div>

| Ride the roofs | Fly over the line |
| --- | --- |
| ![Running on train roofs](docs/roofs.jpg) | ![Thruster Pack flight](docs/thrusters.jpg) |
| **Glide Board and power-ups** | **Stations and tunnels** |
| ![Glide Board with power-ups active](docs/board.jpg) | ![Running through a station](docs/gameplay-desktop.jpg) |

<div align="center">
<img src="docs/gameplay-phone.jpg" width="220" alt="Gameplay on a phone">
<img src="docs/shop-phone.jpg" width="220" alt="The shop on a phone">
</div>

*All screenshots are of the running game.*

## What's in the game

- **Three lanes** of parked and oncoming trains, barriers to hop and gates to slide under.
- **Ramps** on some trains: run up, collect the roof coins and jump from train to train.
- **Leap:** cross from the first lane straight to the last, clearing whatever is in the middle.
- **Power-ups:** Flux Magnet, Double Score, Spring Boots, Thruster Pack, Glide Board (survives one crash) and mystery boxes.
- **The warden:** clip a train's side and you stumble. Stumble again while the drone is close and you're caught.
- **Second chance:** continue once per run for 400 coins.
- **Run with your body** (optional): the runner only moves while you jog, and stops when you stop.
- **Endless missions:** finish one and a new one appears, shaped by how you play. Each pays coins, and every third raises your score multiplier.
- **Shop:** try outfits, trails and boards before buying; build your own metro line for a permanent score bonus with no limit; run boosts, longer power-ups and mystery boxes (items only, never coins).
- A daily gift, local high scores and three areas: open city, stations and tunnels.

## Controls

| Action | Body | Phone | Keyboard |
| --- | --- | --- | --- |
| Left / right lane | Lean or step sideways | Swipe sideways | ← → or A D |
| Jump | Small hop | Swipe up | ↑, W or Space |
| Slide | Half-squat | Swipe down | ↓ or S |
| Jump and turn together | Hop while stepping | Diagonal swipe, or two thumbs | Press both |
| Leap two lanes | Big fast step across | Long sideways swipe | Shift + ← →, or tap twice fast |
| Glide Board | Both hands up (during a run) | Double tap | B or E |
| +50 % distance score (or run, with *Run with my body*) | Jog gently | – | – |
| Pause | – | ❚❚ | Esc or P |

### Playing without touching the screen (body control)

| When | Do this and hold for one second |
| --- | --- |
| Setup finished, paused, or run over | **Raise both hands** to start, resume or play again |
| "Keep running?" after a crash | **Arms straight out (T shape)** to continue for coins, or raise both hands for a new run |

The game-over screen shows your camera and a bar that fills while you hold the pose.

**Can't hop or squat?** Turn on *Jump by raising one hand* and *Slide with arms out wide* in Settings. Each movement has its own sensitivity slider.

**Play safely:** clear about 2 × 2 m, stay roughly on one spot, move gently and stop if anything hurts.

## Camera setup

1. Prop the device 2–3 m away in good light, with your head and hips (ideally knees) visible.
2. Choose **Play → Body control**. The first time, press *Enable camera* and allow it. After that the camera opens by itself, as long as your browser remembers the permission.
3. Hold still for a moment, then follow the big on-screen (and spoken) guide: stand in the **center**, step **left**, step **right**, holding each spot for 3 seconds. These become your lanes.
4. Try the moves, then raise both hands.

Lane calibration is kept until you close the game. To skip it, press *Use default* or raise both hands during the guide. Redo it any time with *Calibrate lanes*.

If left and right come out reversed, use *Swap left and right* in Settings. Some browsers (notably Safari on iPhone) can ask for permission again unless you set the site to *Allow* in their website settings.

**If movement feels late:** improve the lighting, close other apps and keep Graphics quality on *Auto*, which draws the game more cheaply on phones while the camera is tracking.

## Add it to your home screen

In your phone browser's menu choose **Add to Home screen** to get the KinetiRail icon.

## Privacy

Frames are processed on the device and never uploaded. MediaPipe's web library normally posts usage statistics to Google; KinetiRail blocks that request inside the pose worker ([`networkGuard.ts`](src/camera/networkGuard.ts)). Settings, high scores, coins and unlocks are stored only in your browser's `localStorage`.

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

Cameras only work over **HTTPS or localhost**, so to test on a phone use the deployed site or an HTTPS tunnel.

## Deployment

The site is a static build hosted on **Vercel**, which deploys every push to `main` of this repository. GitHub Actions ([`ci.yml`](.github/workflows/ci.yml)) separately runs the tests and the build.

## How it works

```
src/
  app/          screen flow and UI (plain TypeScript DOM)
  camera/       camera stream, pose worker, preview
  recognition/  calibration and gesture detectors (no DOM, no MediaPipe: unit tested)
  controls/     one command interface for keyboard, touch and body
  game/         rules: physics, track, collisions, power-ups, shop and missions
  rendering/    Three.js scene, lighting, effects, procedural models and textures
  audio/        synthesised music and effects (Web Audio)
  storage/      settings, high scores and progress
```

- Pose inference runs in a Web Worker with one frame in flight, so a slow device tracks less often instead of stuttering the game.
- Quick movements are recognised from their speed, before they finish.
- Track pieces, obstacles and coins are pooled or instanced; static geometry is merged per material.
- Quality tiers and dynamic resolution adapt to the device.
- Camera runs are slower, with longer jumps and more forgiving hit boxes.

## Not included

Online leaderboards, friends and timed events would need a server, so they are left out to keep the game free to host.

## License

[MIT](LICENSE): anyone can use, copy, change, publish and even sell this code, for anything. Just keep the copyright and license notice with it.

Characters, environments, models, textures, music, sounds and the icon are original to this project and covered by the same license. The libraries it uses keep their own licenses: [three.js](https://threejs.org) (MIT), [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) and its Pose Landmarker Lite model (Apache 2.0). KinetiRail is not affiliated with any other runner game.
