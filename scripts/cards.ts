/** Social card and icons from real pictures of the town. node scripts/cards.ts */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

execFileSync('node', ['scripts/shot.ts', '--places', 'house', '--stub', 'none', '--size', 'card', '--out', '.shots/card'], {
  stdio: 'inherit',
});
const data = (file: string, type: string) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const lie = data('.shots/card/house-down.png', 'image/png');
const truth = data('.shots/card/house-up.png', 'image/png');
const font = data('node_modules/@fontsource/shrikhand/files/shrikhand-latin-400-normal.woff2', 'font/woff2');
const flame = readFileSync('public/icons/flame.svg', 'utf8');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  // The cut between the two worlds, with the same burning edge as in the town
  const cut = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    return [468 + 62 * t + Math.sin(t * 23) * 9 + Math.sin(t * 51 + 1) * 5, 630 * t] as const;
  });
  const line = cut.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  await page.setContent(`<!doctype html><style>
    @font-face { font-family: S; src: url(${font}); }
    body { margin: 0; background: #07080a; width: 1200px; height: 630px; overflow: hidden; }
    svg { position: absolute; inset: 0; }
    h1 { position: absolute; left: 44px; top: 26px; margin: 0; font: 400 104px/0.98 S; color: #f6e6c0; text-shadow: 0 5px 0 #2a0c06, 0 0 60px #000, 0 0 22px #000; }
    h1 b { font-weight: 400; color: #c8ff4d; text-shadow: 0 5px 0 #14200a, 0 0 60px #000, 0 0 30px rgb(200 255 77 / .4); }
  </style>
  <svg viewBox="0 0 1200 630"><defs><clipPath id="r"><polygon points="${line} 1200,630 1200,0"/></clipPath><filter id="g"><feGaussianBlur stdDeviation="9"/></filter></defs>
    <image href="${lie}" width="1200" height="630"/><image href="${truth}" width="1200" height="630" clip-path="url(#r)"/>
    <polyline points="${line}" fill="none" stroke="#c8ff4d" stroke-width="16" opacity=".55" filter="url(#g)"/>
    <polyline points="${line}" fill="none" stroke="#e6ffb0" stroke-width="3.5"/>
    <radialGradient id="d" cx="0" cy="0" r="1"><stop stop-color="#000" stop-opacity=".7"/><stop offset=".45" stop-color="#000" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><rect width="860" height="420" fill="url(#d)"/></svg>
  <h1>The Town<br>That <b>Lies</b></h1>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'public/og.png' });
  for (const [size, name] of [
    [180, 'apple-touch-icon'],
    [32, 'icon-32'],
  ] as const) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${size > 64 ? flame.replace('rx="14"', 'rx="0"') : flame}`,
    );
    await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
  }
} finally {
  await browser.close();
}
