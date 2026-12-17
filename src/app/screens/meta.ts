/** Shop, missions and the continue-run offer. Rows update in place; nothing reloads. */
import { POWER_INFO } from '../../game/PowerUps';
import {
  BOARD_PRICE,
  BOOSTS,
  BOX_PRICE,
  DECKS,
  MAX_UPGRADE,
  missionText,
  OUTFITS,
  REVIVE_PRICE,
  stationPrice,
  SWAP_PRICE,
  TRAILS,
  upgradePrice,
  type Boost,
  type Progress,
  type Upgradable,
  type Wardrobe,
} from '../../game/Progress';
import { WardrobePreview } from '../../rendering/WardrobePreview';
import { button, h, panel } from '../dom';

export function missionList(progress: Progress): HTMLElement {
  return h(
    'ul',
    { class: 'missions' },
    ...progress.data.missions.map((m) =>
      h('li', {}, h('span', {}, missionText(m)), h('b', {}, `${m.have}/${m.goal} · +${m.reward}`)),
    ),
  );
}

export function missionsScreen(progress: Progress, back: () => void, click: () => void): HTMLElement {
  const summary = h('p', {});
  const rows = h('div', { class: 'mission-rows' });
  const slots = [0, 1, 2].map((slot) => {
    const text = h('b', {});
    const detail = h('span', {});
    const swap = button(`Swap · ${SWAP_PRICE}`, () => {
      click();
      progress.swapMission(slot);
      refresh();
    });
    rows.append(h('div', { class: 'shop-row' }, h('div', {}, text, detail), swap));
    return { text, detail, swap };
  });
  const refresh = () => {
    const d = progress.data;
    summary.textContent = `${d.bank.toLocaleString()} coins · score ×${progress.multiplier} · ${d.history.completed} missions done`;
    slots.forEach((s, i) => {
      const m = d.missions[i];
      s.text.textContent = missionText(m);
      s.detail.textContent = `${m.have}/${m.goal} · pays ${m.reward} coins`;
      s.swap.disabled = d.bank < SWAP_PRICE;
    });
  };
  refresh();
  return panel(
    'Missions',
    h('p', {}, 'They never run out: finish one and a new one takes its place. Every third one raises your multiplier.'),
    summary,
    rows,
    button('Back', back, 'primary'),
  );
}

export interface Shop {
  element: HTMLElement;
  close(): void;
}

export function shopScreen(progress: Progress, back: () => void, changed: () => void): Shop {
  const data = progress.data;
  const updates: (() => void)[] = [];
  const bank = h('p', { class: 'bank' });
  const note = h('p', { class: 'status good shop-note', role: 'status' });
  const preview = new WardrobePreview();
  const look = { outfit: data.outfit, trail: data.trail, deck: data.deck };
  let riding = false;

  const showLook = () =>
    preview.show(
      {
        outfit: OUTFITS.find((o) => o.id === look.outfit) ?? OUTFITS[0],
        trail: TRAILS.find((o) => o.id === look.trail) ?? TRAILS[0],
        deck: DECKS.find((o) => o.id === look.deck) ?? DECKS[0],
      },
      riding,
    );
  const refresh = () => {
    bank.textContent = `${data.bank.toLocaleString()} coins`;
    updates.forEach((u) => u());
  };
  /** Runs a purchase, then refreshes the labels without rebuilding the screen. */
  const act = (purchase: () => string | void) => () => {
    note.textContent = purchase() || '';
    refresh();
    changed();
  };

  const row = (title: string, detail: () => string, label: () => string, enabled: () => boolean, buy: () => string | void) => {
    const text = h('span', {});
    const action = button('', act(buy));
    updates.push(() => {
      text.textContent = detail();
      action.textContent = label();
      action.disabled = !enabled();
      action.setAttribute('aria-label', `${label()}: ${title}`);
    });
    return h('div', { class: 'shop-row' }, h('div', {}, h('b', {}, title), text), action);
  };

  const wardrobe = (type: Wardrobe, items: readonly { id: string; name: string; price: number }[]) =>
    items.map((item) => {
      const text = h('span', {});
      const see = button('Try on', () => {
        look[type] = item.id;
        riding = type === 'deck';
        showLook();
        note.textContent = `Previewing ${item.name}${progress.owns(type, item.id) ? '' : ' (not bought yet)'}`;
      });
      see.setAttribute('aria-label', `Try on ${item.name}`);
      const action = button(
        '',
        act(() => {
          if (!progress.choose(type, item.id)) return;
          look[type] = item.id;
          riding = type === 'deck';
          showLook();
        }),
      );
      updates.push(() => {
        const owned = progress.owns(type, item.id);
        const worn = data[type] === item.id;
        text.textContent = worn ? 'Equipped' : owned ? 'Owned' : `${item.price.toLocaleString()} coins`;
        action.textContent = worn ? '✓' : owned ? 'Use' : 'Buy';
        action.disabled = worn || (!owned && data.bank < item.price);
        action.setAttribute('aria-label', `${action.textContent}: ${item.name}`);
      });
      return h('div', { class: 'shop-row' }, h('div', {}, h('b', {}, item.name), text), h('div', { class: 'pair' }, see, action));
    });

  const boosts = (Object.keys(BOOSTS) as Boost[]).map((key) => {
    const b = BOOSTS[key];
    const toggle = h('input', { type: 'checkbox', 'aria-label': `Use ${b.name} on the next run`, onChange: () => progress.toggleBoost(key) });
    const item = row(
      b.name,
      () => `${b.detail} · you have ${data.boosts[key]}`,
      () => b.price.toLocaleString(),
      () => data.bank >= b.price,
      () => void progress.buyBoost(key),
    );
    updates.push(() => (toggle.checked = data.equipped[key]));
    return h('div', { class: 'boost' }, item, h('label', { class: 'use' }, toggle, h('span', {}, 'use on each run')));
  });

  const today = () => new Date().toISOString().slice(0, 10);
  const gift = button(
    '',
    act(() => {
      const prize = progress.dailyGift(today());
      return prize ? `Daily gift: ${prize}` : '';
    }),
    'primary',
  );
  updates.push(() => {
    gift.disabled = data.lastGift === today();
    gift.textContent = gift.disabled ? 'Daily gift claimed' : 'Open your daily gift';
  });

  const element = panel(
    'Shop',
    h('div', { class: 'shop-head' }, preview.canvas, bank, note),
    gift,
    h('h3', {}, 'Your metro line (never ends)'),
    row(
      'Build the next station',
      () => `${data.stations} built · +${data.stations * 2}% score for ever`,
      () => stationPrice(data.stations).toLocaleString(),
      () => data.bank >= stationPrice(data.stations),
      () => (progress.buyStation() ? `Station ${data.stations} opened!` : ''),
    ),
    h('h3', {}, 'Run boosts'),
    ...boosts,
    h('h3', {}, 'Items'),
    row(
      'Glide Board',
      () => `Survive one crash · you have ${data.boards}`,
      () => BOARD_PRICE.toLocaleString(),
      () => data.bank >= BOARD_PRICE,
      () => void progress.buyBoard(),
    ),
    row(
      'Mystery box',
      () => 'Boards, boosts, upgrades or rare outfits. No coins.',
      () => BOX_PRICE.toLocaleString(),
      () => data.bank >= BOX_PRICE,
      () => {
        const prize = progress.buyBox();
        return prize ? `You got ${prize}` : '';
      },
    ),
    h('h3', {}, 'Longer power-ups'),
    ...(['magnet', 'double', 'springs', 'jetpack'] as Upgradable[]).map((kind) =>
      row(
        POWER_INFO[kind].name,
        () => `Level ${data.upgrades[kind]}/${MAX_UPGRADE} · lasts ${POWER_INFO[kind].seconds + data.upgrades[kind] * 2}s`,
        () => (data.upgrades[kind] >= MAX_UPGRADE ? 'Max' : upgradePrice(data.upgrades[kind]).toLocaleString()),
        () => data.upgrades[kind] < MAX_UPGRADE && data.bank >= upgradePrice(data.upgrades[kind]),
        () => void progress.buyUpgrade(kind),
      ),
    ),
    h('h3', {}, 'Outfits'),
    ...wardrobe('outfit', OUTFITS),
    h('h3', {}, 'Trails'),
    ...wardrobe('trail', TRAILS),
    h('h3', {}, 'Boards'),
    ...wardrobe('deck', DECKS),
    button('Back', back, 'primary'),
  );
  refresh();
  showLook();
  return { element, close: () => preview.dispose() };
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
