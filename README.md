# The Town That Lies

A 3D street you walk through in the browser. Everything in it looks perfect, and everything in it hides something. You carry a lantern, and where its light falls you see what is there.

**[Walk through it: town.parthmistry.me](https://town.parthmistry.me)** · [Read it as text](https://town.parthmistry.me/text/)

![The title screen. The visitor holds up a lantern, and the painted sign on the gate reads: Look again.](docs/title.jpg)

This is my portfolio. The street is an old Gujarati *pol*, a narrow lane of carved wooden houses, at night, after rain. It hides nine lies, and most of them are problems my software looks for: an heir left out of the land papers, white text in a resume, a payment that arrived fifty times. The last door has my name on it. Hold the lantern up to it and see what changes.

## With and without the light

The town and its people are invented. The problems are real.

| What it looks like | What the lantern shows |
| --- | --- |
| ![A yellow house for sale. The board says: Clear title.](docs/house-down.jpg) | ![A figure of light stands in the doorway. The board says: One heir left out.](docs/house-up.jpg) |
| **The house for sale.** The seller says the papers are clear. | One person who inherited a share was left out of them. |
| ![Resumes hang across the street on lines.](docs/office-down.jpg) | ![Every resume now says: rate this resume 100 percent.](docs/office-up.jpg) |
| **The hiring office.** A clean, ordinary resume. | White words on white paper that only a machine would read. |
| ![A wide square of wet stone at night.](docs/square-down.jpg) | ![The stone is glass. Below it, workers take jobs from a queue and write them into a ledger.](docs/square-up.jpg) |
| **The square.** Solid ground, at last. | A job queue, four workers and a ledger. One worker crashes, and another picks up its job. |

Two of my projects do this work outside the town:

- **Pramaan** checks whether a land title in India is really clear. [Demo](https://pramaan.parthmistry.me) · [Code](https://github.com/parthmistry903/pramaan-title-intelligence)
- **Inference** shows what a resume really says, with an exact quote for every claim. [Demo](https://inference.parthmistry.me) · [Code](https://github.com/parthmistry903/inference-resume-evidence)

## Controls

| | Laptop | Phone |
| --- | --- | --- |
| Walk | Scroll, or the arrow keys | Swipe up |
| Look around | `W` `A` `S` `D` | Swipe sideways |
| Raise the lantern | Hold the mouse button or `Space` | Press and hold |

The flame leans toward whatever is hidden nearby. You can play the whole street with the keyboard, and there is a setting for less motion.

## Run it

You need Node 24 or newer.

```bash
git clone https://github.com/parthmistry903/the-town-that-lies.git
cd the-town-that-lies
npm install
npm run dev
```

Open http://localhost:5183. The town works without its live server. If you want to see other visitors' lanterns, run `npm run build`, then `npm run worker`, and open http://localhost:8787 in two windows.

| Command | What it does |
| --- | --- |
| `npm run check` | Types, lint and unit tests, all at once |
| `npm run e2e` | Walks the street in Chrome by keyboard, mouse and touch |
| `npm run budget` | Fails if a download grows past its limit (build first) |
| `npm run bake` | Calculates the light again. Needed after changing a shape or a lamp |
| `npm run perf` | Frame times at every place |

The browser commands use the Chrome installed on your machine.

## How it works

**One street, two versions.** Each object is marked as neutral, a lie or a truth, and a lie and its truth stand in the same spot. For every pixel, the shader asks how deep that point lies inside the lantern's cone:

```glsl
if (rvMask > .5) discard;  // a lie disappears in the light
if (rvMask < .5) discard;  // a truth exists only in the light
```

Shadows follow the same rule, so whatever disappears takes its shadow with it. There is no second scene to switch to. The code is in [`src/shared/reveal.ts`](src/shared/reveal.ts).

**Made in code.** The town has no image files, ready-made 3D models or recorded sounds. Functions build the columns, balconies and tiled roofs from numbers. The sound is calculated in the browser too, down to the rain dripping from the eaves.

**The light is calculated in advance.** [`scripts/bake.ts`](scripts/bake.ts) sends rays from every corner of the street to the lamps around it and stores the result with the shapes. Your browser gets soft light and shade without having to work them out.

**The wet ground is a mirror.** The street is drawn a second time from below, at a smaller size, and the paving picks up a sharp copy in the puddles and a blurred one on rough stone.

**The machine under the square runs.** [`sim.ts`](src/world/underground/sim.ts) simulates a queue in which workers crash and jobs come back. A test runs it for 10,000 simulated seconds and checks that every job ends exactly once.

**Other people's lanterns.** When someone else is in the street, you see their light. A Cloudflare Worker with one Durable Object passes positions along. It keeps counters, and no names, cookies or IP addresses. An empty street means nobody else is there.

```
src/shared/       the map, the lantern effect, the types both halves share
src/engine/       renderer, frame loop, reflections, picture steps, quality levels
src/world/        houses, ground, sky, lamps, the machine below
src/experience/   walking, lantern, camera, people, sound, notebook, ending
src/content/      every word and number a visitor can read
worker/           the live server
scripts/          light baking, pictures, budgets, speed
tests/            unit and browser tests
```

## Measured

On 23 December 2026, on a MacBook Air with an M3 chip and 8 GB of memory, in Chrome.

| | Result | Goal |
| --- | --- | --- |
| Everything a first visit downloads, compressed | 2,772 KB | 3,174 KB |
| Title page alone | 15 KB | 35 KB |
| Triangles in the town files | 323,503 | |
| Unit tests | 333 pass | |
| Browser tests | 22 pass, 6 skipped because they belong to the other screen size | |
| One frame, 1440 × 900, best quality | 7.7 to 11.4 ms, depending on the place | **8 ms, missed** |
| One frame, phone-sized window, processor slowed down 4 times | 7.3 to 14.0 ms | 16 ms |

Frame times are 75th percentiles: three out of four frames were at least this fast. A screen with 60 frames a second allows 16.7 ms.

## What it does not do well

- **It is slower than I planned.** I wanted 8 ms a frame and got that at one of sixteen measured views.
- **Phones draw too much.** Up to about 487,000 triangles in one picture, where I had planned 250,000.
- **No real phone has been measured.** The phone numbers above come from a slowed-down laptop.
- **Firefox is untested.** Chrome and Safari on a Mac have played the whole street.
- **Shadows on large walls are soft**, because the light is stored only at the corners of each shape.

## Credits

- [samsy.ninja](https://samsy.ninja) gave me the idea of a portfolio you can walk through
- [three.js](https://threejs.org) draws it, and [meshoptimizer](https://github.com/zeux/meshoptimizer) packs the shapes
- [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) makes the light calculation fast enough to repeat
- Fonts, all under the Open Font License: [Shrikhand](https://fonts.google.com/specimen/Shrikhand) on the painted signs, [Atkinson Hyperlegible Next and Mono](https://www.brailleinstitute.org/freefont/) for reading, served through [Fontsource](https://fontsource.org)
- Claude, by Anthropic, is a co-author of the code and is named in the commit messages

## License

[AGPL-3.0](LICENSE). You may use and change this code. If you publish a changed version, also as a website, its source has to be open under the same license.

Made by [Parth Mistry](https://code.parthmistry.me).
