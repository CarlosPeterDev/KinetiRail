/** Shop, missions and the continue-run offer. */
import { POWER_INFO } from '../../game/PowerUps';
import {
  BOARD_PRICE,
  BOX_PRICE,
  MAX_UPGRADE,
  MISSION_REWARD,
  missionText,
  OUTFITS,
  REVIVE_PRICE,
  upgradePrice,
  type Progress,
  type Upgradable,
} from '../../game/Progress';
import { button, h, panel } from '../dom';

export function missionList(progress: Progress): HTMLElement {
  return h(
    'ul',
    { class: 'missions' },
    ...progress.data.missions.map((m) =>
      h('li', { class: m.done ? 'done' : '' }, h('span', {}, missionText(m)), h('b', {}, m.done ? 'Done' : `${m.have}/${m.goal}`)),
    ),
  );
}

export function missionsScreen(progress: Progress, back: () => void): HTMLElement {
  return panel(
    'Missions',
    h('p', {}, `Score multiplier ×${progress.multiplier}. Finish all three to raise it. Each mission pays ${MISSION_REWARD} coins.`),
    missionList(progress),
    button('Back', back, 'primary'),
  );
}

export function shopScreen(progress: Progress, back: () => void, changed: (message?: string) => void, message = ''): HTMLElement {
  const data = progress.data;
  const row = (title: string, detail: string, label: string, enabled: boolean, buy: () => void) =>
    h(
      'div',
      { class: 'shop-row' },
      h('div', {}, h('b', {}, title), h('span', {}, detail)),
      button(label, buy, '', { disabled: !enabled, 'aria-label': `${label}: ${title}` }),
    );
  const today = new Date().toISOString().slice(0, 10);

  return panel(
    'Shop',
    h('p', { class: 'bank' }, `${data.bank.toLocaleString()} coins`),
    message ? h('p', { class: 'status good', role: 'status' }, message) : null,
    button(
      data.lastGift === today ? 'Daily gift claimed' : 'Open your daily gift',
      () => changed(`Daily gift: ${progress.dailyGift(today)}`),
      'primary',
      { disabled: data.lastGift === today },
    ),
    h('h3', {}, 'Items'),
    row('Glide Board', `Survive one crash. You have ${data.boards}.`, `${BOARD_PRICE}`, data.bank >= BOARD_PRICE, () => {
      progress.buyBoard();
      changed();
    }),
    row('Mystery box', 'Coins, boards or a jackpot.', `${BOX_PRICE}`, data.bank >= BOX_PRICE, () => {
      const prize = progress.buyBox();
      changed(prize ? `You got ${prize}` : undefined);
    }),
    h('h3', {}, 'Longer power-ups'),
    ...(['magnet', 'double', 'springs', 'jetpack'] as Upgradable[]).map((kind) => {
      const level = data.upgrades[kind];
      const price = upgradePrice(level);
      return row(
        POWER_INFO[kind].name,
        `Level ${level}/${MAX_UPGRADE} · lasts ${POWER_INFO[kind].seconds + level * 2}s`,
        level >= MAX_UPGRADE ? 'Max' : `${price}`,
        level < MAX_UPGRADE && data.bank >= price,
        () => {
          progress.buyUpgrade(kind);
          changed();
        },
      );
    }),
    h('h3', {}, 'Outfits'),
    ...OUTFITS.map((o) => {
      const owned = data.outfits.includes(o.id);
      const worn = data.outfit === o.id;
      return row(
        o.name,
        owned ? 'Owned' : 'Locked',
        worn ? 'Wearing' : owned ? 'Wear' : `${o.price}`,
        !worn && (owned || data.bank >= o.price),
        () => {
          progress.chooseOutfit(o.id);
          changed();
        },
      );
    }),
    button('Back', back, 'primary'),
  );
}

export function reviveScreen(
  seconds: number,
  accept: () => void,
  decline: () => void,
  gestures: HTMLElement | null,
): HTMLElement {
  return panel(
    'Keep running?',
    h('div', { class: 'final', 'data-revive-seconds': '' }, `${seconds}`),
    button(`Continue for ${REVIVE_PRICE} coins`, accept, 'primary large'),
    button('End run', decline),
    gestures,
    h('p', { class: 'hint' }, 'You can continue once per run.'),
  );
}
