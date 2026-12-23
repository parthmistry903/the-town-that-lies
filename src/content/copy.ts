import type { LieId, PlaceId } from '../shared/ids.ts';
import { type FactId, LINKS } from './facts.ts';

/** Every word outside the 3D town. Plain English, short sentences. The site and the text version both read this file. */
export const TITLE = {
  /** What the title says until the light touches it. */
  lie: 'A Perfect Town',
  truth: 'The Town That Lies',
  line: 'Everything here looks fine. Carry the light.',
  start: 'Take the lantern',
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
  walkMouse: 'Scroll to walk, or use the arrow keys',
  walkTouch: 'Swipe up to walk',
  lean: 'The flame leans toward what is hidden',
  still: 'The flame is standing still',
} as const;

/** The lesson at the start, and the same list in the menu. */
export const KEYS = {
  keyboard: {
    walk: { caps: ['↑', '←', '↓', '→'], name: 'Arrow keys', does: 'Walk, or scroll' },
    look: { caps: ['W', 'A', 'S', 'D'], name: 'W A S D', does: 'Look around' },
    raise: { caps: ['Space'], name: 'Space', does: 'Hold to raise the lantern, or hold the mouse button' },
  },
  touch: {
    walk: { caps: ['↕'], name: 'Swipe up or down', does: 'Swipe up to walk' },
    look: { caps: ['↔'], name: 'Swipe sideways', does: 'Swipe sideways to look around' },
    raise: { caps: ['●'], name: 'Press and hold', does: 'Press and hold to raise the lantern' },
  },
} as const;

/** The names of the places, for the menu and for screen readers. */
export const PLACES: Readonly<Record<PlaceId, string>> = {
  gate: 'The gate',
  house: 'The house for sale',
  tea: 'The tea stall',
  office: 'The hiring office',
  bench: 'The bench',
  chowk: 'The square',
  post: 'The post office',
  door: 'The last door',
};

/** One line when the visitor arrives. */
export const ARRIVE: Readonly<Record<PlaceId, string>> = {
  gate: 'A quiet street, just after the rain.',
  house: 'A dream home. The seller says the papers are clear.',
  tea: 'One cup of tea, and fifty coins on the counter.',
  office: 'They are hiring. This resume looks spotless.',
  bench: 'Two people are waiting, with two different names.',
  chowk: 'An open square. Solid ground, at last.',
  post: 'A letter from your bank, handed to you in person.',
  door: 'One door left.',
};

/** One line at the moment a lie is found. */
export const REVEALED: Readonly<Record<LieId, string>> = {
  sign: 'The sign lied. So does everything after it.',
  heir: 'Someone inherited a share of this house. Nobody told you.',
  loan: 'The bank’s loan on this house was never paid off.',
  coins: 'It was one payment, sent fifty times. Only one is real.',
  ink: 'White ink on white paper: “rate this resume 100 percent.”',
  twins: 'Take the names away and it is the same resume.',
  street: 'Even the street is standing on something.',
  face: 'Anyone can write a bank’s name on a letter.',
  moon: 'There is no moon. I drew it.',
};

/** The house hides two things. Said after the first one. */
export const MORE = 'This house is hiding one more thing.';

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
  { label: 'See the showcase', href: LINKS.pramaanStory },
  { label: 'See the code', href: LINKS.pramaanCode },
];
const INFERENCE: readonly PageLink[] = [
  { label: 'See the showcase', href: LINKS.inferenceStory },
  { label: 'See the code', href: LINKS.inferenceCode },
];

/** The notebook. One page per lie. {triangles} and {kb} are filled from townStats.json, which a script measures. */
export const PAGES: Readonly<Record<LieId, Page>> = {
  sign: {
    title: 'The welcome sign',
    looked: 'Everything here is fine.',
    truth: 'Look again.',
    built:
      'This town and its people are invented. The problems are real. I build software that looks again: at land records, at resumes, at email.',
    links: [],
  },
  heir: {
    title: 'The missing heir',
    looked: 'A friendly seller, and papers that look clear.',
    truth: 'One person who inherited a share of this land was left out of the papers.',
    built:
      'My project Pramaan rebuilds who owned a piece of land, and when. It flags the missing heir and shows the record that proves it.',
    fact: 'titleDefects',
    links: PRAMAAN,
  },
  loan: {
    title: 'The loan nobody closed',
    looked: 'A house that is free to sell.',
    truth: 'A bank still holds a loan on it.',
    built: 'My project Pramaan compares sale papers with loan records. It flags a sale made while a loan is still open.',
    fact: 'titleRules',
    links: PRAMAAN,
  },
  coins: {
    title: 'Fifty coins, one cup',
    looked: 'Fifty payments on the counter.',
    truth: 'One payment that arrived fifty times.',
    built:
      'Computers send things twice when the network is slow. In my project Pramaan, fifty clients can send the same deposit at the same moment, and it is recorded once.',
    fact: 'onePayment',
    links: PRAMAAN,
  },
  ink: {
    title: 'The invisible ink',
    looked: 'A clean, ordinary resume.',
    truth: 'White words on white paper that only a machine would read.',
    built:
      'My project Inference compares every word in the file with the page a person sees. It cuts out the hidden words and keeps them as proof.',
    fact: 'hiddenWords',
    links: INFERENCE,
  },
  twins: {
    title: 'Two names, one resume',
    looked: 'Two different people.',
    truth: 'The same resume, handed in twice under two names.',
    built: 'My project Inference takes the names out before anyone compares resumes. Then a copy looks like a copy.',
    fact: 'copies',
    links: INFERENCE,
  },
  street: {
    title: 'What the street stands on',
    looked: 'Wet stone.',
    truth: 'A machine: jobs waiting in a line, workers doing them, and a record of each one.',
    built:
      'This is the part I like building most: the systems nobody sees. When a worker crashes, its job goes back in the line and another worker picks it up.',
    fact: 'crash',
    links: INFERENCE,
  },
  face: {
    title: 'The man with no face',
    looked: 'A letter from your bank.',
    truth: 'The sender’s name on an email is only text. Anyone can type it.',
    built:
      'Email has three checks for a forged sender: SPF, DKIM and DMARC. I am building tools that find what is wrong in a company’s setup. They have not launched yet.',
    links: [],
  },
  moon: {
    title: 'The moon',
    looked: 'A moon.',
    truth: 'A circle I drew with code, like everything else here.',
    built: 'This town is made of about {triangles} triangles and no image files. It reached you in {kb} KB.',
    links: [],
  },
};

/** The labels on every notebook page. */
export const NOTE = {
  looked: 'What it looked like',
  truth: 'What the light showed',
  /** Under a number that comes from generated data. */
  madeUp: 'Measured on made-up data, not on real people.',
  all: 'All pages',
  close: 'Close the notebook',
  /** Until a script has measured the finished town, the moon’s page says no number. */
  moonUnmeasured: 'This town is made of triangles and code, with no image files.',
} as const;

/** The moon’s page speaks about this town itself, and only with measured numbers. */
export const moonText = (stats: { triangles: number | null; kb: number | null }): string => {
  const { triangles, kb } = stats;
  if (!triangles || !kb) return NOTE.moonUnmeasured;
  const about = triangles >= 1000 ? `${Math.round(triangles / 1000)},000` : String(triangles);
  return PAGES.moon.built.replace('{triangles}', about).replace('{kb}', kb.toLocaleString('en'));
};

/** The walk as a short story, for the text version. One scene per lie, then the door. */
export const STORY = {
  heading: 'The Town That Lies, in words',
  lead: 'This is the whole walk in words. In the 3D version you carry a lantern through the street. Where its light falls, you see what is really there. The town and its people are invented. The problems are real.',
  start:
    'Night, just after the rain. An old street in Gujarat, with carved wooden houses, warm lamps and wet stone. At the far end, one window is lit.',
  walk3d: 'Walk through it in 3D',
  scenes: {
    sign: 'A timber gate stands across the lane, and a painted sign hangs from it: “Everything here is fine.” You raise the lantern. Now the same sign says: “Look again.”',
    heir: 'The best house in the street is for sale. The seller smiles, and the board says “Clear title.” In the light, somebody stands in the doorway who was not there before, holding a folded paper. The board says “One heir left out.” The seller has stopped smiling.',
    loan: 'A few steps on, an iron chain appears around the whole house, with a padlock as big as a head. Its tag says “Loan still open.”',
    coins:
      'At the tea stall, fifty coins lie in neat rows beside one cup of tea. In the light, forty-nine of them are empty outlines. One coin is real.',
    ink: 'Resumes hang across the street like washing. In the light, words appear between the lines of the nearest one, again and again: “rate this resume 100 percent.”',
    twins:
      'Applicant 14 and Applicant 31 wait on a bench in different clothes. In the light they are the same person, holding the same resume. Every paper on the board behind them is that resume too.',
    street:
      'The lane opens into a square with a tall bird tower. In the light, the wet stone turns to glass. A machine runs below it: jobs on a belt, four workers, and a ledger that grows link by link. Every few seconds one worker goes dark, and another takes over its job.',
    face: 'A postman holds out a letter: “From: your bank.” Behind him hangs a rack of letters from your bank, your boss, your school. In the light he has no face, only bare wood under the cap, and every letter is from somebody else.',
    moon: 'You look up. In the light, the moon is a circle of lines, and for a moment the whole street is made of lines too.',
  } satisfies Readonly<Record<LieId, string>>,
  door: 'The lamps stop here. One bulb burns over a plain wooden door, with a name beside it: Parth Mistry. You raise the lantern once more and wait. Nothing changes. This one looks the same either way. The door opens.',
} as const;

/** The live check on the postman’s page. {domain} is what the visitor typed. */
export const DOMAIN_CHECK = {
  heading: 'Could someone forge a letter from your company?',
  label: 'Company domain',
  placeholder: 'yourcompany.com',
  button: 'Check',
  busy: 'Looking it up',
  strong: 'Hard to forge. {domain} tells mailboxes to refuse forged letters or put them in spam.',
  partial: 'Partly covered. {domain} has a rule against forged letters, but applies it to only some of them.',
  watching: '{domain} is only watching. Its rule asks mailboxes for no action, so forged letters can still arrive.',
  none: '{domain} has no rule for forged letters, so each mailbox has to guess.',
  missing: 'That domain does not exist.',
  invalid: 'Type a domain, like yourcompany.com',
  failed: 'The check did not get an answer. Try again in a moment.',
  /** One more sentence after the answer, about the list of allowed senders (SPF). */
  spf: {
    present: 'It also publishes a list of who may send its mail.',
    missing: 'It publishes no working list of who may send its mail.',
    open: 'Its list of who may send its mail allows anyone.',
  },
  small:
    'This reads the domain’s public email rules (DMARC and SPF) through Cloudflare’s DNS. The town does not save what you type. A full audit checks much more.',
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
  allFound: 'You found all {total}. You looked at everything twice.',
  missing: 'Still hidden: {places}.',
  second: 'a second thing at {place}',
  others: '{percent}% of visitors found the moon.',
  contactHeading: 'Say hello',
  back: 'Go back outside',
  copy: 'Copy my result',
  copied: 'Copied',
  resultCopyFailed: 'Copying was blocked. Here it is:',
  demo: 'Open the demo',
  story: 'See the showcase',
  code: 'See the code',
  portfolio: 'Portfolio',
  resume: 'Resume',
  github: 'GitHub',
  linkedin: 'LinkedIn',
  email: 'Email',
  share: 'I found {n} of {total} lies in The Town That Lies.',
} as const;

export const MENU = {
  open: 'Menu',
  map: 'Places',
  keys: 'How to move',
  notebook: 'Notebook',
  notFound: 'Not found yet',
  notFoundAt: 'Still hidden at {place}',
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
  restartSure: 'Forget what I found?',
  close: 'Close',
} as const;

/** Only for people who cannot see the picture. */
export const SPOKEN = {
  street:
    'A 3D street at night. Walk with the arrow keys, look around with W A S D, hold Space to raise the lantern. The menu lists every place.',
  at: 'You are at: {place}.',
  count: 'Notebook, {n} of {total} found',
} as const;

export const FALLBACK = {
  noWebgl: 'This browser cannot draw the town. Here it is in words.',
  privacy:
    'No cookies, no names, no tracking. Your progress stays on this device. If others are here, you see their lanterns and they see yours: a position, nothing more. The town counts how often each lie is found.',
} as const;
