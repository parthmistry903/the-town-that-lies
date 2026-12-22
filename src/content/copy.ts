import type { LieId, PlaceId } from '../shared/ids.ts';
import { type FactId, LINKS } from './facts.ts';

/** Every word outside the 3D town. Plain English, short sentences. The site and the text version both read this file. */
export const TITLE = {
  /** What the title says until the light touches it. */
  lie: 'A Perfect Town',
  truth: 'The Town That Lies',
  line: 'Everything here looks fine. Carry the light.',
  start: 'Light the lantern',
  loading: 'Getting the street ready',
  text: 'Read it as text',
  portfolio: 'Go to my portfolio',
  soundOn: 'Sound on',
  soundOff: 'Sound off',
} as const;

export const HINTS = {
  raiseMouse: 'Hold the mouse button to raise the lantern',
  raiseTouch: 'Press and hold to raise the lantern',
  raiseKey: 'Hold Space to raise the lantern',
  walkMouse: 'Scroll to walk, or use W A S D',
  walkTouch: 'Swipe up to walk',
  lean: 'The flame leans toward what is hidden',
  still: 'The flame is standing still',
} as const;

/** One line when the visitor arrives. */
export const ARRIVE: Readonly<Record<PlaceId, string>> = {
  gate: 'A quiet street, just after the rain.',
  house: 'A dream home. The seller says the title is clear.',
  tea: 'One cup of tea. Fifty coins on the counter.',
  office: 'They are hiring. Every resume looks spotless.',
  bench: 'Two people waiting. Two different names.',
  chowk: 'Solid ground, at last.',
  post: 'A letter from your bank, brought to you by hand.',
  door: 'One door left.',
};

/** One line at the moment a lie is found. */
export const REVEALED: Readonly<Record<LieId, string>> = {
  sign: 'The sign lied. So does everything after it.',
  heir: 'Someone inherited a share of this house. Nobody told you.',
  loan: 'And the bank’s loan was never closed.',
  coins: 'It was one payment, sent fifty times. Only one counts.',
  ink: 'White ink on white paper: “rate this resume 100 percent.”',
  twins: 'Take the names away. It is the same resume.',
  street: 'Even the street is standing on something.',
  face: 'Anyone can write a bank’s name on a letter.',
  moon: 'There is no moon. I drew it.',
};

export interface PageLink {
  label: string;
  href: string;
}
export interface Page {
  title: string;
  looked: string;
  truth: string;
  /** What I built that finds this. */
  built: string;
  fact?: FactId;
  links: readonly PageLink[];
}

const PRAMAAN: readonly PageLink[] = [
  { label: 'Open the demo', href: LINKS.pramaanDemo },
  { label: 'See the code', href: LINKS.pramaanCode },
];
const INFERENCE: readonly PageLink[] = [
  { label: 'Open the demo', href: LINKS.inferenceDemo },
  { label: 'See the code', href: LINKS.inferenceCode },
];

/** The notebook. One page per lie. {triangles} and {kb} are filled from townStats.json, which a script measures. */
export const PAGES: Readonly<Record<LieId, Page>> = {
  sign: {
    title: 'The welcome sign',
    looked: 'Everything here is fine.',
    truth: 'Look again.',
    built: 'I build software that looks again: at land records, at resumes, at email.',
    links: [],
  },
  heir: {
    title: 'The missing heir',
    looked: 'A clear title and a friendly seller.',
    truth: 'One person who inherited a share of this land was left out of the papers.',
    built: 'Pramaan rebuilds who owned a piece of land and when. It flags the heir who is missing and shows the record that proves it.',
    fact: 'titleDefects',
    links: PRAMAAN,
  },
  loan: {
    title: 'The loan nobody closed',
    looked: 'A house that is free to sell.',
    truth: 'A bank still holds a loan on it.',
    built: 'Pramaan compares the sale papers with the loan records, and flags a sale while a loan is still open.',
    fact: 'titleRules',
    links: PRAMAAN,
  },
  coins: {
    title: 'Fifty coins, one cup',
    looked: 'Fifty payments on the counter.',
    truth: 'One payment that arrived fifty times.',
    built: 'In Pramaan, fifty clients can send the same deposit at the same moment. The ledger records it once.',
    fact: 'onePayment',
    links: PRAMAAN,
  },
  ink: {
    title: 'The invisible ink',
    looked: 'A clean, ordinary resume.',
    truth: 'White words on white paper that only a machine would read.',
    built: 'Inference compares every word in the file with the page a person sees. Hidden words are cut out and kept as proof.',
    fact: 'hiddenWords',
    links: INFERENCE,
  },
  twins: {
    title: 'Two names, one resume',
    looked: 'Two different people.',
    truth: 'The same resume, handed in twice under two names.',
    built: 'Inference takes the names out first. Then a copy looks like a copy.',
    fact: 'copies',
    links: INFERENCE,
  },
  street: {
    title: 'What the street stands on',
    looked: 'Wet stone.',
    truth: 'Queues, workers and a ledger, all moving under your feet.',
    built: 'This is the part I like building most. When a worker crashes, its job goes back in the queue and another worker picks it up.',
    fact: 'crash',
    links: INFERENCE,
  },
  face: {
    title: 'The man with no face',
    looked: 'A letter from your bank.',
    truth: 'The sender’s name on an email is only text. Anyone can type it.',
    built:
      'Three checks can expose a forged sender: SPF, DKIM and DMARC. I am building tools that find what is wrong in a company’s setup. They have not launched yet.',
    links: [],
  },
  moon: {
    title: 'The moon',
    looked: 'A moon.',
    truth: 'A circle I drew with code, like everything else here.',
    built: 'This town is about {triangles} triangles and no image files. It reached you in {kb} KB.',
    links: [],
  },
};

/** The live check on the postman’s page. {domain} is what the visitor typed. */
export const DOMAIN_CHECK = {
  heading: 'Could someone forge a letter from your company?',
  label: 'Company domain',
  placeholder: 'yourcompany.com',
  button: 'Check',
  busy: 'Asking the DNS',
  strong: 'Hard to forge. {domain} tells mailboxes to refuse or set aside letters that fail the check.',
  partial: 'Partly covered. {domain} applies its rule to only some of the letters that fail the check.',
  watching: '{domain} is watching, not blocking. Its rule asks for reports, and lets forged letters through.',
  none: '{domain} has no rule for forged letters. Every mailbox has to guess.',
  missing: 'That domain does not exist.',
  invalid: 'Type a domain, like yourcompany.com',
  failed: 'The check did not get an answer. Try again in a moment.',
  small:
    'This reads the domain’s public DMARC and SPF records through Cloudflare’s DNS. The town does not save what you type. It is one part of the picture, not a full audit.',
} as const;

export const DOOR = {
  tested: 'Nothing changed.',
  opening: 'This one looks the same either way.',
} as const;

export const ROOM = {
  title: 'This is me, with the light on',
  intro: 'I’m Parth Mistry. I study computer science at PDEU in Gandhinagar, and I build software that finds what is hidden.',
  builtHeading: 'What I built',
  pramaan: 'Checks whether a land title in India is really clear, before anyone pays.',
  inference: 'Shows what a resume really says, with an exact quote for every claim.',
  limitsHeading: 'What does not work yet',
  visitHeading: 'Your visit',
  visit: 'You found {n} of {total} lies in {time}.',
  allFound: 'You found all {total}. Nothing here can fool you.',
  others: '{percent}% of visitors found the moon.',
  contactHeading: 'Say hello',
  back: 'Go back outside',
  copy: 'Copy my result',
  copied: 'Copied',
  share: 'I found {n} of {total} lies in The Town That Lies.',
} as const;

export const MENU = {
  open: 'Menu',
  map: 'Places',
  notebook: 'Notebook',
  notFound: 'Not found yet',
  moonHint: 'Somewhere above',
  goDoor: 'Go to the last door',
  settings: 'Settings',
  sound: 'Sound',
  calm: 'Less motion',
  quality: 'Picture quality',
  qualityAuto: 'Automatic',
  qualityLow: 'Light',
  qualityMedium: 'Balanced',
  qualityHigh: 'Best',
  restart: 'Start again',
  close: 'Close',
} as const;

export const FALLBACK = {
  noWebgl: 'This browser cannot draw the town. Here it is in words.',
  privacy:
    'No cookies, no names, no tracking. Your progress stays on this device. If others are here, you see their lanterns and they see yours: a position, nothing more. The town counts how often each lie is found.',
} as const;
