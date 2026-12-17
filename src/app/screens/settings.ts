import type { Quality, Settings } from '../../storage/SaveManager';
import { button, h, panel } from '../dom';

export function settingsScreen(settings: Settings, change: (patch: Partial<Settings>) => void, back: () => void): HTMLElement {
  const slider = (label: string, key: keyof Settings, min: number, max: number) => {
    const out = h('output', {}, `${Math.round((settings[key] as number) * 100)}%`);
    const input = h('input', {
      type: 'range',
      min: String(min),
      max: String(max),
      step: '0.05',
      value: String(settings[key]),
      onInput: () => {
        out.textContent = `${Math.round(Number(input.value) * 100)}%`;
        change({ [key]: Number(input.value) });
      },
    });
    return h('label', { class: 'field' }, h('span', {}, label), input, out);
  };
  const toggle = (label: string, key: keyof Settings) => {
    const input = h('input', {
      type: 'checkbox',
      checked: settings[key] as boolean,
      onChange: () => change({ [key]: input.checked }),
    });
    return h('label', { class: 'field toggle' }, h('span', {}, label), input);
  };
  const quality = h(
    'select',
    { onChange: () => change({ quality: quality.value as Quality }) },
    ...(['auto', 'low', 'medium', 'high'] as const).map((q) =>
      h('option', { value: q, selected: settings.quality === q }, q[0].toUpperCase() + q.slice(1)),
    ),
  );

  return panel(
    'Settings',
    h('h3', {}, 'Audio'),
    slider('Music volume', 'musicVolume', 0, 1),
    slider('Effects volume', 'sfxVolume', 0, 1),
    toggle('Mute everything', 'muted'),
    h('h3', {}, 'Graphics'),
    h('label', { class: 'field' }, h('span', {}, 'Quality'), quality),
    toggle('Reduce motion (no blur or shake)', 'reducedMotion'),
    h('h3', {}, 'Body control'),
    slider('Lean sensitivity', 'laneSensitivity', 0.6, 1.4),
    slider('Jump sensitivity', 'jumpSensitivity', 0.6, 1.4),
    slider('Slide sensitivity', 'slideSensitivity', 0.6, 1.4),
    toggle('Jump by raising one hand (no hopping)', 'jumpWithHand'),
    toggle('Slide with arms out wide (no squatting)', 'slideWithArms'),
    toggle('Swap left and right', 'swapSides'),
    toggle('Run with my body (move only while I jog)', 'runWithBody'),
    toggle('Camera preview during play', 'showPreview'),
    button('Done', back, 'primary'),
  );
}
