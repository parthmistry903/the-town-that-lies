import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { watch } from './helpers.ts';

/** The real worker on this machine, with three real visitors. */
const PORT = 8799;
let server: ChildProcess;
let store: string;

test.beforeAll(({ isMobile }) => {
  test.skip(isMobile, 'once is enough');
  store = mkdtempSync(join(tmpdir(), 'town-'));
  server = spawn('node_modules/.bin/wrangler', ['dev', '--port', String(PORT), '--inspector-port', '0', '--persist-to', store], {
    stdio: 'ignore',
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' },
  });
});
test.afterAll(() => {
  server?.kill('SIGTERM');
  if (store) rmSync(store, { recursive: true, force: true });
});

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const open = (origin = `http://localhost:${PORT}`) =>
  new Promise<{ ws: WebSocket; heard: unknown[][]; closed: () => number }>((ok, no) => {
    // Node's own WebSocket can send an Origin header, a browser always does.
    const ws = new WebSocket(`ws://localhost:${PORT}/api/town`, { headers: { origin } } as never);
    const heard: unknown[][] = [];
    let code = 0;
    ws.onmessage = (e) => heard.push(JSON.parse(String(e.data)));
    ws.onclose = (e) => {
      code = e.code;
    };
    ws.onopen = () => ok({ ws, heard, closed: () => code });
    ws.onerror = () => no(new Error('refused'));
  });

test.describe.configure({ mode: 'serial' });

test('three visitors join, move, find, flood and leave', async () => {
  await expect
    .poll(
      async () =>
        fetch(`http://localhost:${PORT}/api/nothing`).then(
          (r) => r.status,
          () => 0,
        ),
      { timeout: 25_000 },
    )
    .toBe(404);
  await expect(open('https://evil.example')).rejects.toThrow('refused');
  expect((await fetch(`http://localhost:${PORT}/api/town`)).status).toBe(426);

  const a = await open();
  const b = await open();
  a.ws.send('["p",120,-2420,157,1]');
  await wait(400);
  // Somebody who comes later sees who is already there.
  const c = await open();
  await wait(200);
  const id = a.heard[0]?.[1];
  expect(a.heard).toEqual([['w', id]]);
  const seen = ['s', [[id, 120, -2420, 157, 1]]];
  expect(b.heard.slice(1)).toEqual([seen]);
  expect(c.heard.slice(1)).toEqual([seen]);

  a.ws.send('["f",0]');
  a.ws.send('["f",0]');
  b.ws.send('["f",8]');
  a.ws.send('["d"]');
  for (const junk of ['hello', '["p",99999,0,0,0]', '["p",0,0,0,0,"my name"]', '{"a":1}']) c.ws.send(junk);
  await wait(300);
  expect(b.heard).toHaveLength(2);
  const stats = await (await fetch(`http://localhost:${PORT}/api/stats`)).json();
  expect(stats).toMatchObject({ visits: 3, room: 1, found: { sign: 1, moon: 1, heir: 0 } });

  a.ws.close();
  await expect.poll(() => b.heard.at(-1)).toEqual(['l', id]);
  for (let i = 0; i < 400; i++) c.ws.send('["p",0,0,0,0]');
  await expect.poll(() => c.closed()).toBe(1008);
  b.ws.close();
});

test('the built site works under the strict headers, and two people see each other', async ({ browser }) => {
  const url = `http://localhost:${PORT}/?dev&stub=world`;
  await expect
    .poll(
      async () =>
        fetch(url).then(
          (r) => r.status,
          () => 0,
        ),
      { timeout: 25_000 },
    )
    .toBe(200);
  const headers = (await fetch(url)).headers;
  expect(headers.get('content-security-policy')).toContain("default-src 'self'");
  expect((await fetch(`http://localhost:${PORT}/no-such-street`)).status).toBe(404);
  const context = await browser.newContext();
  const page = await context.newPage();
  const { problems } = watch(page);
  const heard: string[] = [];
  page.on('websocket', (ws) => ws.on('framereceived', (f) => heard.push(String(f.payload))));
  await page.goto(url);
  await page.waitForFunction(() => window.__town?.ready === true);
  await page.locator('.title-start').click();
  await expect.poll(() => heard.length, { timeout: 15_000 }).toBeGreaterThan(0);
  const other = await open();
  other.ws.send('["p",0,-1200,0,1]');
  await expect.poll(() => heard.some((h) => h.includes('0,-1200,0,1')), { timeout: 5000 }).toBe(true);
  other.ws.close();
  expect(problems).toEqual([]);
  await context.close();
});
