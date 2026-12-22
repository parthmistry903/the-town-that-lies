/**
 * Frame times, draw calls and triangles at every place, lantern down and up. Uses the built site.
 * npm run perf                       laptop, 1440 x 900, high
 * npm run perf -- --phone            390 x 844, low, processor four times slower
 * npm run perf -- --places house --frames 200
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from '@playwright/test';
import { build } from 'vite';
import { PLACE_IDS } from '../src/shared/ids.ts';

const { values: arg } = parseArgs({
  options: {
    phone: { type: 'boolean', default: false },
    tier: { type: 'string' },
    places: { type: 'string', default: PLACE_IDS.join(',') },
    frames: { type: 'string', default: '60' },
    walk: { type: 'boolean', default: false },
  },
});
interface Probe {
  /** Whole frame: our work and the graphics card's, until its last pixel is done. */
  all: number[];
  /** Only our own code. */
  cpu: number[];
}
/** Runs before the page. The card's own timer counts overlapping frames twice on Apple chips, so each frame waits for its last pixel. */
const install = () => {
  const probe: Probe = { all: [], cpu: [] };
  Object.assign(window, { __probe: probe });
  let gl: WebGL2RenderingContext | null = null;
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
    const c = (get as (...a: unknown[]) => unknown).apply(this, args);
    if (args[0] === 'webgl2' && c) gl = c as WebGL2RenderingContext;
    return c;
  } as typeof HTMLCanvasElement.prototype.getContext;
  const pixel = new Uint8Array(4);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) =>
    raf((now) => {
      if (window.__town?.ready !== true || !gl) return fn(now);
      const t0 = performance.now();
      fn(now);
      const t1 = performance.now();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      probe.cpu.push(t1 - t0);
      probe.all.push(performance.now() - t0);
    });
};
const DIST = '.tmp/perf-dist';
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
execFileSync('node', ['scripts/text.ts']);
await build({ logLevel: 'error', build: { outDir: DIST, emptyOutDir: true, reportCompressedSize: false } });
const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url ?? '/', 'http://x').pathname);
  try {
    const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const { port } = server.address() as AddressInfo;
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  // No waiting for the screen: frames come as fast as the machine can make them
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
});
/** From the title to the last door with the scroll wheel, like a visitor. Lists every frame that took longer than 50 ms. */
const walk = async (page: Page): Promise<void> => {
  await page.goto(`http://localhost:${port}/?dev&tier=${tier}`);
  const t0 = Date.now();
  await page.getByRole('button', { name: /lantern/i }).click({ timeout: 40_000 });
  console.log(`button ready after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await page.evaluate(() => {
    const slow: string[] = [];
    let last = 0;
    let frames = 0;
    const tick = (now: number) => {
      const gap = now - last;
      if (last && gap > 50) slow.push(`${gap.toFixed(0)} ms in ${window.__town?.phase?.()} at z ${window.__town?.pose?.().z.toFixed(1)}`);
      last = now;
      frames++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    Object.assign(window, { __walk: () => ({ slow, frames }) });
  });
  await page.waitForFunction(() => window.__town?.phase?.() === 'play', undefined, { timeout: 20_000 });
  await page.mouse.move(600, 400);
  const from = Date.now();
  let z = 0;
  while (z > -91.5 && Date.now() - from < 55_000) {
    await page.mouse.wheel(0, 260);
    await page.waitForTimeout(60);
    z = await page.evaluate(() => window.__town?.pose?.().z ?? 0);
  }
  const r = await page.evaluate(() => (window as unknown as { __walk(): { slow: string[]; frames: number } }).__walk());
  console.log(
    `walked to z ${z.toFixed(1)} in ${((Date.now() - from) / 1000).toFixed(0)} s, ${r.frames} frames, ${r.slow.length} above 50 ms`,
  );
  for (const line of r.slow) console.log(`  ${line}`);
  if (z > -91.5 || r.slow.length > 0) failed = true;
};
const tier = arg.tier ?? (arg.phone ? 'low' : 'high');
let failed = false;
try {
  const context = await browser.newContext(
    arg.phone
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 }
      : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  );
  await context.addInitScript(install);
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  if (arg.phone) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
  console.log(`${arg.phone ? 'phone 390 x 844, 4x slower processor' : 'laptop 1440 x 900'}, ${tier}\n`);
  if (!arg.walk) console.log('place       lantern  median     p75     max  our code   calls  triangles');
  if (arg.walk) await walk(page);
  else
    for (const place of arg.places.split(',')) {
      for (const raise of [0, 1]) {
        await page.goto(`http://localhost:${port}/?dev&shot=${place}&raise=${raise}&tier=${tier}&hud=0`);
        await page.waitForFunction(() => window.__town?.ready === true, undefined, { timeout: 30_000 });
        const r = await page.evaluate(async (n) => {
          const probe = (window as unknown as { __probe: Probe }).__probe;
          probe.all.length = probe.cpu.length = 0;
          const from = performance.now();
          // Until there are enough answers, or three seconds
          while (probe.all.length < n && performance.now() - from < 3000) await new Promise((next) => setTimeout(next, 20));
          const sum = (list: number[]) => {
            const cut = list.slice(5).sort((x, y) => x - y);
            const at = (q: number) => cut[Math.min(cut.length - 1, Math.floor(cut.length * q))] ?? 0;
            return { median: at(0.5), p75: at(0.75), max: at(1) };
          };
          return { all: sum(probe.all), cpu: sum(probe.cpu), ...window.__town?.stats?.() };
        }, Number(arg.frames));
        const limits = arg.phone ? { ms: 16, calls: 180, triangles: 250_000 } : { ms: 8, calls: 180, triangles: 700_000 };
        const over = [
          r.all.p75 > limits.ms ? 'slow' : '',
          (r.calls ?? 0) > limits.calls ? 'calls' : '',
          (r.triangles ?? 0) > limits.triangles ? 'triangles' : '',
        ].filter(Boolean);
        if (over.length > 0) failed = true;
        const n = (v: number | undefined, w: number, d = 1) => (v ?? 0).toFixed(d).padStart(w);
        console.log(
          `${place.padEnd(11)} ${raise ? 'up  ' : 'down'}  ${n(r.all.median, 8)} ${n(r.all.p75, 7)} ${n(r.all.max, 7)} ${n(r.cpu.p75, 8)} ${n(r.calls, 7, 0)} ${n(r.triangles, 10, 0)}  ${over.join(' ')}`,
        );
      }
    }
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);
