import { button, h } from '../dom';

export class Hud {
  readonly element: HTMLElement;
  readonly pad: HTMLElement;
  readonly previewSlot = h('div', { class: 'preview-slot' });
  private score = h('b', {}, '0');
  private distance = h('b', {}, '0 m');
  private coins = h('b', {}, '0');
  private speed = h('b', {}, '0');
  private tracking = h('div', { class: 'tracking', role: 'status', hidden: true });
  private last = '';

  constructor(pause: () => void) {
    const stat = (label: string, value: HTMLElement, cls = '') => h('div', { class: `stat ${cls}` }, h('span', {}, label), value);
    const key = (cmd: string, glyph: string, label: string) =>
      h('button', { type: 'button', class: 'pad-btn', 'data-cmd': cmd, 'aria-label': label }, glyph);
    this.pad = h(
      'div',
      { class: 'pad' },
      h('div', {}, key('left', '◀', 'Move left'), key('right', '▶', 'Move right')),
      h('div', {}, key('slide', '▼', 'Slide'), key('jump', '▲', 'Jump')),
    );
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
      this.pad,
    );
  }

  update(score: number, distance: number, coins: number, speed: number): void {
    const values = [score.toLocaleString(), `${Math.floor(distance)} m`, `${coins}`, `${Math.round(speed * 3.6)}`];
    const joined = values.join('|');
    if (joined === this.last) return;
    this.last = joined;
    [this.score.textContent, this.distance.textContent, this.coins.textContent, this.speed.textContent] = values;
  }

  setTracking(text: string | null, good = false): void {
    this.tracking.hidden = text === null;
    if (text !== null && this.tracking.textContent !== text) this.tracking.textContent = text;
    this.tracking.classList.toggle('good', good);
  }
}
