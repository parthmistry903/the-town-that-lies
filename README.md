# The Town That Lies

Everything in this town looks perfect. Carry the light.

![The house for sale. Lantern down: a smiling seller and a board that says "Clear title". Lantern up: somebody stands in the doorway, and the board says "One heir left out"](docs/house.jpg)

**Walk through it: [town.parthmistry.me](https://town.parthmistry.me)** · [the walk in words](https://town.parthmistry.me/text/) · [straight to the last room](https://town.parthmistry.me/#room)

An old street in Gujarat at night, just after the rain. You carry a lantern, and where its light falls you see what is really there. Nine things lie. Most of them stand for a problem that my software finds. The last door is mine, and it looks the same in the light.

## What the lies stand for

| You see | The light shows | The project behind it |
| --- | --- | --- |
| A sign: "Everything here is fine" | "Look again" | The idea of the whole street |
| A house with a clear title | An heir nobody mentioned | [Pramaan](https://github.com/parthmistry903/pramaan-title-intelligence) rebuilds who owned a piece of land and flags who is missing |
| The same house | A chain and a lock: the loan is still open | Pramaan compares sale papers with loan records |
| Fifty coins for one cup of tea | One coin | Pramaan records a deposit once, even when fifty clients send it at the same moment |
| A clean resume | White words on white paper | [Inference](https://github.com/parthmistry903/inference-resume-evidence) compares every word with the page a person sees |
| Two people on a bench, a board full of papers | The same person, the same resume, again and again | Inference takes the names out, then a copy looks like a copy |
| Wet stone | A queue, four workers and a ledger | How Inference survives a crash |
| A letter from your bank, and a whole rack of trusted senders | All of it from somebody else, and a postman without a face | Email security tools I am building. Not launched yet |
| The moon | A circle of lines | Everything here is made with code |

The postman's page can check a real domain: does it tell mailboxes what to do with forged letters?

## How the light works

There is one street with two versions of some things in it. A lie and its truth stand in the same place, and a cone of light decides for every pixel which one is drawn:

```glsl
float m = smoothstep(outer, inner, dot(toPixel, beamDirection)); // inside the cone?
m *= 1. - smoothstep(range * .8, range, distance);               // close enough?
m += ragged noise at the edge;
if (m > .5) discard;                                             // this is a lie: gone
```

The shadow pass runs the same test, so the shadows tell the truth too. Raise the lantern at the postman and his shadow changes with him. The code is in [`src/shared/reveal.ts`](src/shared/reveal.ts), and the same function runs on the CPU to decide when something was found.

## How it is made

- **No image files, no downloaded models.** Houses, faces, painted signs and sounds are made by code. The pictures in `public/` are the icon and the preview card.
- **Baked lamp light.** A script traces the warm light of every street lamp into the corners of the houses, about 320,000 triangles, before the site is built.
- **People on a lathe.** Everyone is a turned wooden toy with one painted sheet: body, face, clothes.
- **A machine that really runs.** Below the square, jobs, crashes, retries and a ledger are simulated, not animated.
- **Sound without files.** Wind, crickets, a tanpura and a nine-note phrase in Raag Yaman are computed after the first click. Each find adds the next note.
- **Real visitors.** If you see another lantern, somebody is there right now. One Cloudflare Durable Object passes positions along. It stores counters and nothing about anyone. An empty street is empty.

Built with TypeScript, three.js, GLSL, Vite and Web Audio, without a framework. The live server is one Cloudflare Worker.

## Measured

On a MacBook with an M3 chip and 8 GB of memory, in Chrome, 23 December 2026:

| | |
| --- | --- |
| Title page, compressed | 14.5 KB |
| Everything on a first visit | 2,756 KB |
| One frame at best quality | three out of four take less than 8.2 to 12.3 ms, depending on the place, with other programs running. I aimed for 8 ms and missed it |
| Script memory after two rounds of the street | 10.3 MB, the same as after one |
| Tests | 313 unit and 21 browser tests: keyboard, mouse, touch, screen reader rules, no WebGL, no storage, no server |

## What it does not do well

- It has not run on a real phone yet, only on phone sizes in a desktop browser. Phones get fewer pixels and a simpler reflection.
- It is slower than I planned, see the frame times above.
- The Gujarati is six short lines. The rest is English.
- The street is one straight walk. Nobody gets lost, and nobody can explore far.
- The domain check reads two public email rules. That is one part of the picture, not an audit.
- The first-time visitor tests were done with AI helpers, not with a group of real people.

## Run it

You need Node 24 or newer.

```bash
npm install
npm run dev      # the street
npm run check    # types, lint and unit tests
npm run e2e      # browser tests, needs an installed Chrome
npm run worker   # the live server, for other visitors
```

## Where things are

```
src/content/      every word, number and link
src/shared/       the map and the lantern effect
src/engine/       renderer, frame loop, quality levels
src/world/        houses, ground, sky, lamps, the machine below
src/experience/   walking, lantern, people, camera, sound, notebook, ending
worker/           the live server
scripts/          light baking, pictures, budgets, the text version
tests/            unit and browser tests
```

## Credits

Written by [Parth Mistry](https://code.parthmistry.me) with the help of Claude. The idea of a portfolio you can walk through was sparked by [samsy.ninja](https://samsy.ninja). Nothing from it is used here.

Thank you: [three.js](https://threejs.org), [meshoptimizer](https://github.com/zeux/meshoptimizer), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), and the fonts Atkinson Hyperlegible and Shrikhand by Jonny Pinhorn, both under the Open Font License.

Code: [AGPL-3.0](LICENSE).
