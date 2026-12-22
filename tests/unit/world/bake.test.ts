import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../../src/shared/math.ts';
import { buildTown } from '../../../src/world/build.ts';
import { decodeSection, encodeSection } from '../../../src/world/file.ts';
import { MeshBuilder } from '../../../src/world/kit/builder.ts';
import { jharokha } from '../../../src/world/kit/facade.ts';
import { type Chunk, cut, packLive } from '../../../src/world/kit/pack.ts';
import { LAMPS } from '../../../src/world/lamps.ts';
import { liveLight } from '../../../src/world/live.ts';
import { fingerprint } from '../../../src/world/print.ts';

const files = [0, 1, 2, 3].map((i) => `public/town/s${i}.bin`);

describe('the town files', () => {
  it('come out exactly as they went in', async () => {
    await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
    const b = new MeshBuilder(mulberry32(2));
    b.at(0, 2, -10, () => jharokha(b, { w: 2 }));
    const chunks = cut([b]).map((r) => packLive(r, liveLight()));
    const back = decodeSection(encodeSection(chunks, 'abc', MeshoptEncoder), MeshoptDecoder);
    expect(back.print).toBe('abc');
    back.chunks.forEach((c, i) => {
      const was = chunks[i] as Chunk;
      expect(c.position).toEqual(was.position);
      expect(c.normal).toEqual(was.normal);
      expect(c.light).toEqual(was.light);
      expect(c.color).toEqual(was.color);
      expect(c.scale).toBe(was.scale);
      expect(c.index.length).toBe(was.index.length);
    });
  });
  it.runIf(files.every(existsSync))('belong to the street as it is now (else: run npm run bake)', async () => {
    await MeshoptDecoder.ready;
    const now = fingerprint(cut(buildTown()));
    for (const f of files)
      expect(decodeSection(new Uint8Array(gunzipSync(readFileSync(f))), MeshoptDecoder).print, `${f}: run npm run bake`).toBe(now);
  });
  it.runIf(files.every(existsSync))('have a pool of light on the ground under every street lamp', async () => {
    await MeshoptDecoder.ready;
    const ground = files.flatMap((f) =>
      decodeSection(new Uint8Array(gunzipSync(readFileSync(f))), MeshoptDecoder).chunks.filter(
        (c) => c.surface === 'ground' || c.surface === 'square',
      ),
    );
    for (const lamp of LAMPS) {
      if (lamp.kind !== 'arm' || lamp.id === 'last') continue;
      let best = 0;
      for (const c of ground)
        for (let i = 0; i < c.position.length; i += 4) {
          const d = Math.hypot(
            (c.position[i] as number) * c.scale + c.offset[0] - lamp.pos[0],
            (c.position[i + 2] as number) * c.scale + c.offset[2] - lamp.pos[2],
          );
          if (d < 1.3) best = Math.max(best, c.light[i] as number);
        }
      // 60 means a light of 0.22. Something hangs in front of the lamp when it is darker.
      expect(best, lamp.id).toBeGreaterThan(60);
    }
  });
});
