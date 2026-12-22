/**
 * Pictures of the town, without a dev server and without a person.
 * npm run sheet -- --places house,tea --states down,up --size laptop|phone --tier high --labs kit --t 2 --aim loan
 * Pictures land in .shots/<name>.png and, with --sheet, together on .shots/sheet.png
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { parseArgs } from 'node:util';
import { type BrowserContext, chromium } from '@playwright/test';
import { build } from 'vite';
import { PLACE_IDS } from '../src/shared/ids.ts';

const { values: arg } = parseArgs({
  options: {
    sheet: { type: 'boolean', default: false },
    places: { type: 'string' },
    states: { type: 'string', default: 'down,up' },
    size: { type: 'string', default: 'laptop' },
    tier: { type: 'string' },
    labs: { type: 'string' },
    aim: { type: 'string' },
    t: { type: 'string', default: '2' },
    stub: { type: 'string', default: 'experience' },
    /** More address flags, for example --query "bake=0" */
    query: { type: 'string', default: '' },
    /** Where the pictures go. */
    out: { type: 'string', default: '.shots' },
    /** Fail when anything is green without the lantern. */
    colour: { type: 'boolean', default: false },
    /** Use the last build again. */
    nobuild: { type: 'boolean', default: false },
  },
});

if (arg.colour) {
  arg.states = 'down';
  arg.stub = 'experience';
  arg.query = 'nolantern';
  arg.out = '.shots/colour';
}
const DIST = '.tmp/shots-dist';
const OUT = arg.out;
const SIZES = {
  laptop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  card: { viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
} as const;
const size = SIZES[arg.size as keyof typeof SIZES] ?? SIZES.laptop;
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

interface Job {
  name: string;
  query: string;
}
const jobs: Job[] = [];
for (const state of arg.states.split(',')) {
  const raise = state === 'down' ? 0 : state === 'up' ? 1 : Number(state);
  const common = `dev&t=${arg.t}&raise=${raise}&hud=0${arg.tier ? `&tier=${arg.tier}` : ''}${arg.query ? `&${arg.query}` : ''}`;
  if (arg.labs) for (const lab of arg.labs.split(',')) jobs.push({ name: `lab-${lab}-${state}`, query: `${common}&lab=${lab}` });
  if (!arg.labs || arg.places)
    for (const place of (arg.places ?? PLACE_IDS.join(',')).split(','))
      jobs.push({
        name: `${place}-${state}`,
        query: `${common}&shot=${place}${arg.stub === 'none' ? '' : `&stub=${arg.stub}`}${arg.aim ? `&aim=${arg.aim}` : ''}`,
      });
}
// Down and up of the same subject side by side.
const subject = (n: string) => n.slice(0, n.lastIndexOf('-'));
const order = [...new Set(jobs.map((j) => subject(j.name)))];
jobs.sort((a, b) => order.indexOf(subject(a.name)) - order.indexOf(subject(b.name)));

const started = performance.now();
if (!arg.nobuild) {
  execFileSync('node', ['scripts/text.ts']);
  await build({ logLevel: 'error', build: { outDir: DIST, emptyOutDir: true, reportCompressedSize: false } });
}
mkdirSync(OUT, { recursive: true });

const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url ?? '/', 'http://x').pathname);
  try {
    const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(path.startsWith('/api') ? 503 : 404).end();
  }
}).listen(0);
const port = (server.address() as AddressInfo).port;

const problems: string[] = [];
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});

const take = async (ctx: BrowserContext, job: Job): Promise<void> => {
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error' && problems.length < 6) problems.push(`${job.name}: ${m.text().slice(0, 1500)}`);
  });
  // A broken page never gets ready, so its first error ends the wait.
  const broken = new Promise<never>((_, reject) => {
    page.on('pageerror', (e) => reject(new Error(`${e.message} ${(e.stack ?? '').split('\n')[1] ?? ''}`)));
  });
  broken.catch(() => {});
  try {
    await page.goto(`http://localhost:${port}/?${job.query}`);
    await Promise.race([
      page.waitForFunction(() => window.__town?.ready === true || document.documentElement.dataset['webgl'] === 'failed', undefined, {
        timeout: 20_000,
      }),
      broken,
    ]);
    if (await page.evaluate(() => document.documentElement.dataset['webgl'] === 'failed')) throw new Error('the 3D part did not start');
    await page.screenshot({ path: join(OUT, `${job.name}.png`) });
    if (arg.colour) {
      // Hue 65 to 170 degrees, clearly coloured, clearly visible
      const png = (await page.screenshot()).toString('base64');
      const green = await page.evaluate(async (data) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        const g = new OffscreenCanvas(image.width, image.height).getContext('2d') as OffscreenCanvasRenderingContext2D;
        g.drawImage(image, 0, 0);
        const d = g.getImageData(0, 0, image.width, image.height).data;
        let n = 0;
        let at = '';
        for (let i = 0; i < d.length; i += 4) {
          const [r, gr, b] = [d[i], d[i + 1], d[i + 2]] as [number, number, number];
          const hi = Math.max(r, gr, b);
          const lo = Math.min(r, gr, b);
          if (hi < 51 || (hi - lo) / hi < 0.25) continue;
          const c = hi - lo;
          const hue = 60 * (hi === r ? (gr - b) / c : hi === gr ? 2 + (b - r) / c : 4 + (r - gr) / c);
          if (hue < 65 || hue > 170) continue;
          n++;
          if (n === 200) at = `x ${(i / 4) % image.width}, y ${Math.floor(i / 4 / image.width)}`;
        }
        return { n, at };
      }, png);
      console.log(`${job.name.padEnd(18)} ${green.n} green pixels ${green.at}`);
      if (green.n > 60) problems.push(`${job.name}: ${green.n} green pixels near ${green.at}`);
      return;
    }
    const s = await page.evaluate(() => window.__town?.stats?.());
    if (s) console.log(`${job.name.padEnd(18)} ${String(s.calls).padStart(4)} calls ${String(s.triangles).padStart(8)} triangles`);
  } catch (e) {
    problems.push(`${job.name}: ${e instanceof Error ? e.message.split('\n')[0] : e}`);
  } finally {
    await page.close();
  }
};

try {
  const ctx = await browser.newContext(size);
  const queue = [...jobs];
  // Chrome mixes up phone pictures when several pages are captured at once: they come out tiled
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) await take(ctx, job);
  };
  await Promise.all(Array.from({ length: arg.size === 'phone' ? 1 : Math.min(4, jobs.length) }, worker));
} finally {
  await browser.close();
  server.close();
}

if (arg.sheet && problems.length === 0) {
  const phone = arg.size === 'phone';
  const columns = Math.min(jobs.length, phone ? 8 : jobs.length > 6 ? 4 : 2);
  const rows = Math.ceil(jobs.length / columns);
  const sheet = join(OUT, 'sheet.png');
  rmSync(sheet, { force: true });
  const inputs = jobs.flatMap((j) => ['-i', join(OUT, `${j.name}.png`)]);
  const chain = `${jobs.map((_, i) => `[${i}:v]`).join('')}concat=n=${jobs.length}:v=1,scale=${phone ? 240 : 640}:-1,tile=${columns}x${rows}:padding=4`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', chain, '-frames:v', '1', sheet]);
  console.log(`${jobs.length} pictures on ${sheet}`);
}
console.log(`${((performance.now() - started) / 1000).toFixed(1)} s`);
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
process.exit(0);
