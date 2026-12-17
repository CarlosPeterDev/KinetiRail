import { button, h, panel } from '../dom';
import type { SaveManager } from '../../storage/SaveManager';

export function tutorialScreen(back: () => void): HTMLElement {
  const row = (move: string, key: string, touch: string, action: string) =>
    h('tr', {}, h('th', { scope: 'row' }, action), h('td', {}, move), h('td', {}, key), h('td', {}, touch));
  return panel(
    'How to play',
    h('p', {}, 'You run automatically. Grab coins, dodge trains, hop low barriers, duck under gates.'),
    h(
      'div',
      { class: 'table-wrap' },
      h(
        'table',
        {},
        h('tr', {}, h('th', {}, 'Action'), h('th', {}, 'Your body'), h('th', {}, 'Keys'), h('th', {}, 'Touch')),
        row('Jog gently in place (+50% score)', '—', '—', 'Run'),
        row('Lean or step left', '← / A', 'swipe left', 'Left lane'),
        row('Lean or step right', '→ / D', 'swipe right', 'Right lane'),
        row('Big fast step across', 'Shift + side', 'long swipe', 'Leap two lanes'),
        row('Hop while stepping', 'both keys', 'diagonal swipe', 'Jump + turn'),
        row('Both hands up (in a run)', 'B', 'double tap', 'Glide Board'),
        row('Small hop upward', '↑ / W', 'swipe up', 'Jump'),
        row('Comfortable half-squat', '↓ / S', 'swipe down', 'Slide'),
        row('Stand relaxed, centred', '—', '—', 'Centre lane'),
      ),
    ),
    h('h3', {}, 'The line'),
    h(
      'ul',
      {},
      h('li', {}, 'Some trains have a ramp: run up it, ride the roofs and jump from train to train.'),
      h('li', {}, 'Clip a train’s side and you stumble. Stumble again while the warden drone is close and you’re caught.'),
      h('li', {}, 'Power-ups: Flux Magnet, Double Score, Spring Boots (jump onto any train), Thruster Pack (fly), mystery boxes.'),
      h('li', {}, 'After a crash you can spend coins to continue, once per run.'),
      h('li', {}, 'Missions never run out and pay coins. Spend them in the Shop: your own metro line, run boosts, outfits, trails and boards.'),
      h('li', {}, 'Body runs need no touching: raise both hands for one second to start, resume or play again; hold your arms straight out to continue after a crash.'),
    ),
    h('h3', {}, 'Play safely'),
    h(
      'ul',
      {},
      h('li', {}, 'Clear at least 2 × 2 metres and stay roughly in one spot.'),
      h('li', {}, 'Prop the device about 2–3 m away so your head to hips (ideally knees) are in view.'),
      h('li', {}, 'Jog lightly and hop small. No sprinting or big jumps. Stop if anything hurts.'),
      h('li', {}, 'Can’t hop or squat? Turn on the hand / arm alternatives in Settings, or use keys or touch.'),
      h('li', {}, 'Raise both hands above your head and hold to start or resume without touching the screen.'),
    ),
    button('Back', back, 'primary'),
  );
}

export function scoresScreen(save: SaveManager, back: () => void, refresh: () => void): HTMLElement {
  const rows = save.highScores.map((s, i) =>
    h(
      'tr',
      {},
      h('th', { scope: 'row' }, `${i + 1}`),
      h('td', {}, s.score.toLocaleString()),
      h('td', {}, `${s.distance} m`),
      h('td', {}, `${s.coins}`),
      h('td', {}, s.mode === 'camera' ? 'Body' : 'Keys / touch'),
      h('td', {}, new Date(s.date).toLocaleDateString()),
    ),
  );
  return panel(
    'High scores',
    rows.length
      ? h(
          'div',
          { class: 'table-wrap' },
          h('table', {}, h('tr', {}, ...['#', 'Score', 'Distance', 'Coins', 'Mode', 'Date'].map((t) => h('th', {}, t))), ...rows),
        )
      : h('p', {}, 'No runs yet. Your best eight will appear here.'),
    h(
      'div',
      { class: 'row' },
      button('Back', back, 'primary'),
      rows.length > 0 &&
        button('Clear scores', () => {
          if (confirm('Delete all saved scores on this device?')) {
            save.clearScores();
            refresh();
          }
        }),
    ),
  );
}

export function aboutScreen(back: () => void): HTMLElement {
  return panel(
    'About KinetiRail',
    h('p', {}, 'A body-controlled endless runner built with Three.js and MediaPipe Pose Landmarker.'),
    h(
      'p',
      {},
      'Privacy: camera frames are processed on your device by a local model. No video, images or body data are uploaded or stored.',
    ),
    h('p', {}, 'Characters, environments, textures, music and sound effects are original and generated in code.'),
    button('Back', back, 'primary'),
  );
}
