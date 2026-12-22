/**
 * The one rule of the palette: LIME IS THE TRUTH.
 * Nothing in the town may be green or lime unless the lantern touches it.
 */
export const COLOR = {
  /** Same accent as code.parthmistry.me */
  lime: '#C8FF4D',
  limePale: '#EAFFC2',
  onLime: '#0A0C05',

  night: '#07080A',
  skyTop: '#060A16',
  skyLow: '#16203A',
  fog: '#0D1526',
  moonlight: '#5C74A8',
  moon: '#E9E3D2',

  lamp: '#FFB35C',
  lampDeep: '#FF8A3A',
  window: '#FFC67A',

  woodDark: '#3A2418',
  woodMid: '#5A3620',
  woodRed: '#6E3426',
  plasterTurmeric: '#B9812F',
  plasterIndigo: '#2F4B6E',
  plasterRose: '#9A5650',
  plasterCream: '#CFC3AE',
  terracotta: '#8E4A32',
  stone: '#4A4541',
  brass: '#B98A3C',
  iron: '#3B3E45',

  /** Lacquered wooden people */
  lacquerMaroon: '#7A1D1A',
  lacquerOrange: '#D2601A',
  lacquerGold: '#D9A441',
  lacquerBlack: '#15110F',
  skinA: '#8A5232',
  skinB: '#A86A42',
  skinC: '#6E3F27',
} as const;

/** Interface tokens, matched to the portfolio so the two sites feel related. */
export const UI = {
  ink: '#F3F4F1',
  copy: '#C9CCD2',
  muted: '#9A9FA8',
  panel: '#0E0F13',
  hair: 'rgb(255 255 255 / .08)',
  paper: '#EFE6D2',
  paperInk: '#231A12',
  fontSans: '"Atkinson Hyperlegible Next Variable", "Helvetica Neue", Arial, sans-serif',
  fontMono: '"Atkinson Hyperlegible Mono Variable", ui-monospace, Menlo, monospace',
  fontSign: '"Shrikhand", Georgia, serif',
  easeOut: 'cubic-bezier(.16, 1, .3, 1)',
} as const;

export const TIME = {
  raiseUp: 0.22,
  raiseDown: 0.3,
  /** How long the beam must rest on a lie. */
  hold: 0.9,
  introDark: 0.8,
  introCrane: 3.4,
} as const;
