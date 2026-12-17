/** Full-screen, huge-type instructions for calibrating lanes from across the room. */
import type { GuideState, GuideStep } from '../../recognition/GuidedCalibration';
import { button, h } from '../dom';

const STEPS: Record<GuideStep, { arrow: string; title: string; closer: string; say: string }> = {
  center: { arrow: '⬇️', title: 'GO TO THE CENTER', closer: '', say: 'Go to the center and stand still.' },
  left: { arrow: '⬅️', title: 'STEP LEFT', closer: 'MORE TO THE LEFT', say: 'Step left and stand still.' },
  right: { arrow: '➡️', title: 'STEP RIGHT', closer: 'MORE TO THE RIGHT', say: 'Now step right and stand still.' },
  done: { arrow: '✅', title: 'DONE', closer: '', say: 'Done. Raise both hands to start.' },
};

export class GuideOverlay {
  readonly element: HTMLElement;
  private arrow = h('div', { class: 'guide-arrow' });
  private title = h('div', { class: 'guide-title', role: 'status' });
  private count = h('div', { class: 'guide-count' });
  private skipBar = h('i');
  private stage = h('div', { class: 'guide-stage' });
  private said = '';

  constructor(
    preview: HTMLElement,
    skip: () => void,
    private voice: () => boolean,
    private beep: (final: boolean) => void,
  ) {
    this.stage.append(preview);
    this.element = h(
      'div',
      { class: 'guide', role: 'dialog', 'aria-label': 'Lane calibration' },
      this.arrow,
      this.title,
      this.count,
      this.stage,
      h('p', { class: 'guide-skip' }, '🙌 Both hands up = skip (use default)'),
      h('div', { class: 'progress' }, this.skipBar),
      button('Use default', skip),
    );
  }

  update(state: GuideState): void {
    const step = STEPS[state.step];
    this.arrow.textContent = step.arrow;
    this.title.textContent =
      state.problem === 'unseen' ? 'I CAN’T SEE YOU' : state.problem === 'closer' ? step.closer : step.title;
    const count = state.count !== null ? `${state.count}` : state.problem === 'none' && state.step !== 'done' ? 'STAND STILL' : '';
    this.count.classList.toggle('words', state.count === null);
    if (this.count.textContent !== count) {
      this.count.textContent = count;
      if (state.count !== null) {
        this.beep(state.count === 1);
      }
    }
    this.speak(step.say);
  }

  showSkipProgress(share: number): void {
    this.skipBar.style.width = `${Math.min(100, share * 100)}%`;
  }

  speak(text: string): void {
    if (text === this.said) return;
    this.said = text;
    if (!this.voice() || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }

  remove(): void {
    this.element.remove();
  }
}
