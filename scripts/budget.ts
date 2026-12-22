/**
 * Fails when a download gets too big. Run after npm run build.
 * --write puts the measured numbers into src/content/townStats.json (step A4.6).
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { decodeSection } from '../src/world/file.ts';

const DIST = 'dist';
const ASSETS = join(DIST, 'assets');
const KB = 1024;
if (!existsSync(join(DIST, 'index.html'))) {
  console.error('No dist/ yet: npm run build');
  process.exit(1);
}
const packed = (file: string): number => gzipSync(readFileSync(file)).length;

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const files = readdirSync(ASSETS);
const inTitle = files.filter((f) => /\.(js|css)$/.test(f) && html.includes(f));
const testOnly = ['stubWorld', 'stubExperience', 'words', 'text']
  .concat(
    ...['src/dev/labs', 'src/experience/labs'].map((d) =>
      existsSync(d) ? readdirSync(d).map((f) => basename(f).replace(/\.ts$/, '')) : [],
    ),
  )
  .map((name) => new RegExp(`^${name}-[\\w-]{8}\\.(js|css)$`));
const code = files.filter((f) => /\.(js|css)$/.test(f) && !inTitle.includes(f) && !testOnly.some((r) => r.test(f)));
// Only the parts of the fonts that a visitor's browser really asks for.
const fonts = files.filter((f) => /\.woff2$/.test(f) && /latin|gujarati/.test(f) && !/latin-ext|italic/.test(f));

const sum = (list: string[], size: (file: string) => number) => list.reduce((n, f) => n + size(join(ASSETS, f)), 0);
const raw = (file: string) => statSync(file).size;
const town = existsSync(join(DIST, 'town'))
  ? readdirSync(join(DIST, 'town'))
      .filter((f) => f.endsWith('.bin'))
      .sort()
  : [];
const townSize = (f: string) => raw(join(DIST, 'town', f));

const title = packed(join(DIST, 'index.html')) + sum(inTitle, packed);
const code3d = sum(code, packed);
const fontSize = sum(fonts, raw);
const sections = town.reduce((n, f) => n + townSize(f), 0);

const rows: [string, number, number][] = [
  ['Title: page, styles, script', title, 35 * KB],
  ['3D code', code3d, 340 * KB],
  ['Fonts', fontSize, 110 * KB],
  ['Town, first section', town[0] ? townSize(town[0]) : 0, 800 * KB],
  ['Town, all sections', sections, 2.4 * KB * KB],
  ['First visit, everything', title + code3d + fontSize + sections, 3.1 * KB * KB],
];
let failed = false;
for (const [name, size, limit] of rows) {
  const ok = size <= limit;
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'OVER'}  ${name.padEnd(30)} ${(size / KB).toFixed(1).padStart(8)} KB of ${(limit / KB).toFixed(0)} KB`);
}

/** The numbers the moon's page tells. Counted from the files that were really built, nothing rounded up. */
if (process.argv.includes('--write')) {
  await MeshoptDecoder.ready;
  let triangles = 0;
  for (const f of town) {
    const { chunks } = decodeSection(new Uint8Array(gunzipSync(readFileSync(join(DIST, 'town', f)))), MeshoptDecoder);
    for (const c of chunks) triangles += c.index.length / 3;
  }
  const kb = Math.round((title + code3d + fontSize + sections) / KB);
  writeFileSync('src/content/townStats.json', `${JSON.stringify({ triangles, kb }, null, 2)}\n`);
  console.log(`townStats.json: ${triangles} triangles, ${kb} KB`);
}
process.exit(failed ? 1 : 0);
