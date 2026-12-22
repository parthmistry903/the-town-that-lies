/** Every name both halves of the project use. Order matters: it is the walking order. */
export const LIE_IDS = ['sign', 'heir', 'loan', 'coins', 'ink', 'twins', 'street', 'face', 'moon'] as const;
export type LieId = (typeof LIE_IDS)[number];
export const LIE_COUNT = LIE_IDS.length;

export const PLACE_IDS = ['gate', 'house', 'tea', 'office', 'bench', 'chowk', 'post', 'door'] as const;
export type PlaceId = (typeof PLACE_IDS)[number];

/** Where each lie lives. The moon can be found from anywhere with open sky. */
export const LIE_PLACE: Readonly<Record<LieId, PlaceId | null>> = {
  sign: 'gate',
  heir: 'house',
  loan: 'house',
  coins: 'tea',
  ink: 'office',
  twins: 'bench',
  street: 'chowk',
  face: 'post',
  moon: null,
};

/** People made by Chat B, placed at the anchors in layout.ts. */
export const CAST_IDS = ['seller', 'heir', 'teaSeller', 'twinA', 'twinB', 'postman'] as const;
export type CastId = (typeof CAST_IDS)[number];

/**
 * boot  = loading, the HTML title is already on screen
 * title = the first section is ready, waiting for the click
 * intro = the crane shot, no control
 * play  = the visitor is in control
 * door  = the last-door sequence, no control
 * room  = the HTML room is open, the world idles
 */
export type Phase = 'boot' | 'title' | 'intro' | 'play' | 'door' | 'room';

export type Tier = 'low' | 'medium' | 'high';
