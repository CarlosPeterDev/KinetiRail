type Child = Node | string | null | false | undefined;

/** Tiny element helper. Strings become text nodes, so nothing is parsed as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    else if (key === 'class') el.className = value as string;
    else if (key in el) (el as unknown as Record<string, unknown>)[key] = value;
    else el.setAttribute(key, String(value));
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== false && c !== undefined));
  return el;
}

export const button = (label: string, onClick: () => void, variant = '', extra: Record<string, unknown> = {}) =>
  h('button', { type: 'button', class: `btn ${variant}`, onClick, ...extra }, label);

export const panel = (title: string, ...children: Child[]) =>
  h('section', { class: 'panel', role: 'dialog', 'aria-label': title }, h('h2', {}, title), ...children);
