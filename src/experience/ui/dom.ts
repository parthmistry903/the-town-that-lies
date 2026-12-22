type Child = Node | string | null | undefined | false;

/** el('p.caption', { id: 'x' }, 'text') */
export const el = <K extends keyof HTMLElementTagNameMap>(
  name: K | `${K}.${string}`,
  attributes: Readonly<Record<string, string | boolean>> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] => {
  const [tag, ...classes] = name.split('.');
  const node = document.createElement(tag as K);
  if (classes.length > 0) node.className = classes.join(' ');
  for (const [k, v] of Object.entries(attributes)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false) node.setAttribute(k, v);
  }
  node.append(...children.filter((c): c is Node | string => !!c));
  return node;
};

/** Small line drawings. Paths only, no user text ever goes in here. */
export const icon = (path: string, box = 24): SVGSVGElement => {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${box} ${box}`);
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
};
export const ICON = {
  book: 'M5 4.500h11.500a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2V4.500ZM5 17.500a2 2 0 0 1 2-1.500h11.500M9 8.500h6',
  sound: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4ZM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
  mute: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4ZM16 9.500l5 5M21 9.500l-5 5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M3 3l12 12M15 3L3 15',
} as const;

/** {name} is replaced by values.name. */
export const fill = (text: string, values: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));

export const minutes = (seconds: number): string => {
  const s = Math.max(1, Math.round(seconds));
  const m = Math.floor(s / 60);
  return m === 0 ? `${s} seconds` : `${m} min ${s % 60} s`;
};

/** A place name inside a sentence. */
export const lower = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);
