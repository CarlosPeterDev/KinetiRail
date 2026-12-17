import { POWER_INFO, type TimedKind } from '../../game/PowerUps';
import { button, h } from '../dom';

export class Hud {
  readonly element: HTMLElement;
  readonly previewSlot = h('div', { class: 'preview-slot' });
  private score = h('b', {}, '0');
  private distance = h('b', {}, '0 m');
  private coins = h('b', {}, '0');
  private speed = h('b', {}, '0');
  private tracking = h('div', { class: 'tracking', role: 'status', hidden: true });
  private last = '';
  private lastPowers = '';
  private powers = h('div', { class: 'powers' });
  private boards = h('div', { class: 'boards' });
  private toasts = h('div', { class: 'toasts', role: 'status' });
  private hint = h('div', { class: 'swipe-hint', hidden: true });

  constructor(pause: () => void) {
    const stat = (label: string, value: HTMLElement, cls = '') => h('div', { class: `stat ${cls}` }, h('span', {}, label), value);
    this.element = h(
      'div',
      { class: 'hud', hidden: true },
      h(
        'div',
        { class: 'stats' },
        stat('Score', this.score, 'big'),
        stat('Distance', this.distance),
        stat('Coins', this.coins, 'gold'),
        stat('km/h', this.speed),
      ),
      button('❚❚', pause, 'pause', { 'aria-label': 'Pause' }),
      this.tracking,
      this.previewSlot,
      this.powers,
      this.boards,
      this.toasts,
      this.hint,
    );
  }

  update(score: number, distance: number, coins: number, speed: number): void {
    const values = [score.toLocaleString(), `${Math.floor(distance)} m`, `${coins}`, `${Math.round(speed * 3.6)}`];
    const joined = values.join('|');
    if (joined === this.last) return;
    this.last = joined;
    [this.score.textContent, this.distance.textContent, this.coins.textContent, this.speed.textContent] = values;
  }

  setPowers(list: { kind: TimedKind; seconds: number }[], boards: number, multiplier: number): void {
    const chips = list.map((p) => `${p.kind}:${Math.ceil(p.seconds)}`).join();
    const joined = `${chips}|${boards}|${multiplier}`;
    if (joined === this.lastPowers) return;
    this.lastPowers = joined;
    this.powers.replaceChildren(
      ...list.map((p) =>
        h(
          'div',
          { class: 'chip', style: `--chip:#${POWER_INFO[p.kind].color.toString(16).padStart(6, '0')}` },
          `${POWER_INFO[p.kind].name} ${Math.ceil(p.seconds)}s`,
        ),
      ),
    );
    this.boards.textContent = `×${+multiplier.toFixed(2)} score · ${boards} board${boards === 1 ? '' : 's'}`;
  }

  toast(text: string): void {
    const el = h('div', { class: 'toast' }, text);
    this.toasts.append(el);
    while (this.toasts.childElementCount > 3) this.toasts.firstElementChild!.remove();
    setTimeout(() => el.remove(), 2200);
  }

  showHint(text: string | null): void {
    this.hint.hidden = text === null;
    if (text !== null) this.hint.textContent = text;
  }

  setTracking(text: string | null, good = false): void {
    this.tracking.hidden = text === null;
    if (text !== null && this.tracking.textContent !== text) this.tracking.textContent = text;
    this.tracking.classList.toggle('good', good);
  }
}
