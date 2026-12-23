import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { FALLBACK, moonText, PAGES, PLACES, ROOM, STORY } from '../src/content/copy.ts';
import { FACTS, type FactId, LIMITS, LINKS } from '../src/content/facts.ts';
import { LIE_IDS, LIE_PLACE, PLACE_IDS } from '../src/shared/ids.ts';

/** Writes text/index.html: the whole town in words, from the same files the town reads. No script on the page. */
const stats = JSON.parse(readFileSync('src/content/townStats.json', 'utf8')) as { triangles: number | null; kb: number | null };
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const p = (text: string, cls = ''): string => `<p${cls ? ` class="${cls}"` : ''}>${esc(text)}</p>`;
const a = (label: string, href: string): string => `<a href="${esc(href)}">${esc(label)}</a>`;
const fact = (id: FactId): string => `<p class="fact"><strong>${esc(FACTS[id].big)}</strong> ${esc(FACTS[id].text)}.</p>`;
const links = (list: readonly (readonly [string, string])[]): string => `<p class="links">${list.map(([l, h]) => a(l, h)).join(' ')}</p>`;

const lie = (id: (typeof LIE_IDS)[number]): string => {
  const page = PAGES[id];
  return [
    p(STORY.scenes[id]),
    p(id === 'moon' ? moonText(stats) : page.built, 'built'),
    page.fact ? fact(page.fact) : '',
    page.links.length > 0 ? links(page.links.map((l) => [l.label, l.href] as const)) : '',
  ].join('\n');
};

const places = PLACE_IDS.filter((id) => id !== 'door')
  .map(
    (id) =>
      `<section>\n<h2>${esc(PLACES[id])}</h2>\n${LIE_IDS.filter((l) => LIE_PLACE[l] === id)
        .map(lie)
        .join('\n')}\n</section>`,
  )
  .join('\n');

const css = `
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0 auto;max-width:42rem;padding:8vh 20px 12vh;background:#07080a;color:#ecdfc9;font:18px/1.55 "Helvetica Neue",Arial,sans-serif}
h1{margin:0 0 1rem;color:#fff3dc;font:700 2.4rem/1.08 Georgia,serif;text-wrap:balance}
h2{margin:3.2rem 0 .6rem;color:#fff3dc;font:700 1.6rem/1.2 Georgia,serif}
h3{margin:1.8rem 0 .3rem;color:#fff3dc}
p{margin:0 0 .9rem}
.built{padding-left:1rem;border-left:2px solid #c8ff4d}
.fact strong{color:#fff3dc}
a{color:#fff3dc;text-underline-offset:4px}
a:hover{color:#c8ff4d}
a:focus-visible{outline:2px solid #c8ff4d;outline-offset:3px}
.links a{display:inline-block;min-height:44px;margin-right:1.2rem;line-height:44px;font-weight:700}
.go{display:inline-block;padding:14px 24px;border-radius:3px;background:#c8ff4d;color:#0a0c05;font-weight:700;text-decoration:none}
.go:hover{background:#eaffc2;color:#0a0c05}
.go:focus-visible{outline-color:#fff}
ul{margin:0 0 1rem;padding:0;list-style:none}
li{padding:.6rem 0;border-top:1px solid #ecdfc938}
small{color:#a99c86;font-size:1rem}
@media print{:root{color-scheme:light}body{padding:0;background:#fff;color:#000;font-size:11pt}h1,h2,h3,a,.fact strong{color:#000}.go{display:none}.built{border-color:#000}h2{break-after:avoid}section{break-inside:avoid}.links a[href^=http]::after{content:" (" attr(href) ")";font-weight:400}}
`.trim();

const contact = [
  [ROOM.portfolio, LINKS.portfolio],
  [ROOM.resume, LINKS.resume],
  [ROOM.github, LINKS.github],
  [ROOM.linkedin, LINKS.linkedin],
  [ROOM.email, LINKS.email],
] as const;
const results = (ids: readonly FactId[]): string =>
  `<ul>${ids.map((id) => `<li class="fact"><strong>${esc(FACTS[id].big)}</strong> ${esc(FACTS[id].text)}.</li>`).join('')}</ul>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Town That Lies, in words</title>
<meta name="description" content="The whole walk through The Town That Lies as a short story, with what Parth Mistry built and what does not work yet.">
<link rel="canonical" href="https://town.parthmistry.me/text/">
<link rel="icon" href="data:,">
<style>${css}</style>
</head>
<body>
<main>
<h1>${esc(STORY.heading)}</h1>
${p(STORY.lead)}
<p><a class="go" href="/">${esc(STORY.walk3d)}</a></p>
${p(STORY.start)}
${places}
<section>
<h2>${esc(PAGES.moon.title)}</h2>
${lie('moon')}
</section>
<section>
<h2>${esc(PLACES.door)}</h2>
${p(STORY.door)}
</section>
<section>
<h2>${esc(ROOM.title)}</h2>
${p(ROOM.intro)}
${links(contact)}
<h3>Pramaan</h3>
${p(ROOM.pramaan)}
${results(['titleDefects', 'onePayment'])}
${links([
  [ROOM.story, LINKS.pramaanStory],
  [ROOM.demo, LINKS.pramaanDemo],
  [ROOM.code, LINKS.pramaanCode],
])}
<h3>Inference</h3>
${p(ROOM.inference)}
${results(['hiddenWords', 'falseAlarms', 'copies'])}
${links([
  [ROOM.story, LINKS.inferenceStory],
  [ROOM.demo, LINKS.inferenceDemo],
  [ROOM.code, LINKS.inferenceCode],
])}
</section>
<section>
<h2>${esc(ROOM.limitsHeading)}</h2>
<ul>${LIMITS.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
</section>
<p><small>${esc(FALLBACK.privacy)}</small></p>
</main>
</body>
</html>
`;
mkdirSync('text', { recursive: true });
writeFileSync('text/index.html', html);
