/**
 * The only numbers the town may show. Each one is copied from code.parthmistry.me (read on 22 December 2026).
 * A new number needs a source here first. If a number is wrong, the whole idea of the site is broken.
 */
export const LINKS = {
  portfolio: 'https://code.parthmistry.me/',
  resume: 'https://code.parthmistry.me/resume.pdf',
  github: 'https://github.com/parthmistry903',
  linkedin: 'https://www.linkedin.com/in/parthmistry-code',
  email: 'mailto:parthmistry903@gmail.com',
  pramaanDemo: 'https://pramaan.parthmistry.me/',
  pramaanStory: 'https://pramaan-story.parthmistry.me/',
  pramaanCode: 'https://github.com/parthmistry903/pramaan-title-intelligence',
  inferenceStory: 'https://inference.parthmistry.me/',
  inferenceDemo: 'https://inference.parthmistry.me/app',
  inferenceCode: 'https://github.com/parthmistry903/inference-resume-evidence',
} as const;

export interface Fact {
  big: string;
  text: string;
  /** True when the data behind the number is generated. The page says so right under it. */
  madeUp?: boolean;
  /** Section of the portfolio it comes from. */
  source: string;
}

const PRAMAAN = 'code.parthmistry.me, Builds, Pramaan, Proof measured';
const INFERENCE = 'code.parthmistry.me, Builds, Inference, Proof measured';

export const FACTS = {
  titleDefects: {
    big: '100%',
    text: 'of 4,852 planted title defects caught, with 0 false flags on 6,130 clean parcels',
    madeUp: true,
    source: PRAMAAN,
  },
  titleRules: {
    big: '7 + 5',
    text: 'chain rules and gap rules check the records. No machine learning, and every flag names its proof',
    source: 'code.parthmistry.me, Builds, Pramaan, What Pramaan answers',
  },
  onePayment: {
    big: '0',
    text: 'duplicate payments when 50 clients pay the same deposit at once',
    source: PRAMAAN,
  },
  hiddenWords: {
    big: '99.1%',
    text: 'of hidden words removed: 2,022 of 2,041, across eight ways to hide them',
    madeUp: true,
    source: INFERENCE,
  },
  falseAlarms: { big: '0', text: 'false alarms in 1,060 resumes with nothing to hide', madeUp: true, source: INFERENCE },
  copies: { big: '44 of 45', text: 'copied resumes caught among 1,330, and nobody wrongly flagged', madeUp: true, source: INFERENCE },
  crash: {
    big: 'Halfway',
    text: 'is where the tests kill the programs. Each resume still arrives',
    source: 'code.parthmistry.me, Builds, Inference, Built for what goes wrong',
  },
} as const satisfies Record<string, Fact>;
export type FactId = keyof typeof FACTS;

/** What does not work yet. Shown in the last room. Never soften these. */
export const LIMITS = [
  'All of Pramaan’s land records are synthetic, its money is virtual, and nothing in it is legal advice.',
  'Every resume in Inference is generated, and its AWS and Firebase run as local emulators.',
  'No real AI model has been measured in Inference yet. Its keyword matcher agrees with the answer key on 55% of criteria.',
  'Both public demos run on recorded data, without a live server behind them.',
  'My email security tools have not launched.',
] as const;
