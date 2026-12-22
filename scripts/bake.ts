/**
 * Light baking. Runs here, costs the visitor nothing.
 * npm run bake            all four sections
 * npm run bake -- --quick fewer rays, for a first look
 * npm run bake -- --section 0   writes only that file (the light is calculated for its corners only)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mulberry32 } from '../src/shared/math.ts';
import { buildTown } from '../src/world/build.ts';
import { encodeSection } from '../src/world/file.ts';
import { STRIDE } from '../src/world/kit/builder.ts';
import { BAKE_STRIDE, type Chunk, cut, pack, sectionOf } from '../src/world/kit/pack.ts';
import { LAMP_REACH, LAMPS, lampFalloff } from '../src/world/lamps.ts';
import { MAT } from '../src/world/materials/ids.ts';
import { fingerprint } from '../src/world/print.ts';

interface Shared {
  /** STRIDE numbers per corner, all chunks after each other. */
  vertices: Float32Array;
  /** Three corners per triangle that casts shade. */
  casters: Uint32Array;
  /** Direct lamp light r g b and its summed direction x y z. */
  direct: Float32Array;
  /** Bounced light r g b, shade, and 1 when the corner is buried inside something. */
  bounce: Float32Array;
  /** Which corners need light. */
  todo: Uint32Array;
  /** All triangles of all chunks, and which of them some camera can see. */
  triangles: Uint32Array;
  seen: Uint8Array;
  /** 1 for corners of triangles that are kept. */
  used: Uint8Array;
  rays: number;
}
const DIRECT = 6;
const BOUNCE = 5;
const THREADS = 4;
const LAMP_RAYS = 4;
const SHADE_REACH = 2.5;
const BOUNCE_REACH = 8;
/** Light of a lit window, as seen by the wall across the lane. */
const WINDOW_LIGHT = 2.4;

/** Places a camera can be: the lane, the square, the crane shot of the intro, the last room, and the mirror below the ground. */
const eyes = (): Vector3[] => {
  const out: Vector3[] = [];
  for (let z = 7; z > -95; z -= 2.2) {
    if (z < -52 && z > -70) continue;
    for (const x of z < -70 ? [-1.3, 0.1, 1.3] : [-1.8, 0.1, 1.8]) for (const y of [1.1, 2.3, 3.7]) out.push(new Vector3(x, y, z));
    out.push(new Vector3(-0.8, -2.2, z), new Vector3(0.8, -2.2, z));
  }
  for (let z = -52; z > -70; z -= 3.4)
    for (let x = -7.6; x < 8; x += 3) for (const y of [-2.2, 1.3, 2.6, 3.8]) out.push(new Vector3(x, y, z));
  for (const z of [-21, -24, -27]) for (const y of [1.2, 2.3]) out.push(new Vector3(2.9, y, z));
  for (const z of [-39, -42, -45]) for (const y of [1.2, 2.3]) out.push(new Vector3(-2.8, y, z));
  for (const z of [4, 9, 14]) for (const y of [5.5, 8, 11, 15]) out.push(new Vector3(0, y, z));
  for (const z of [-94.5, -96.6, -98, -99]) for (const x of [-0.8, 0.8]) out.push(new Vector3(x, 1.9, z));
  return out;
};

const work = () => {
  const { vertices: v, casters, direct, bounce, todo, rays, triangles, seen, used, id } = workerData as Shared & { id: number };
  const count = v.length / STRIDE;
  const position = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) position[i * 3 + k] = v[i * STRIDE + k] as number;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(new BufferAttribute(new Uint32Array(casters), 1));
  const bvh = new MeshBVH(geometry);
  const ray = new Ray();
  const at = (i: number, k: number) => v[i * STRIDE + k] as number;
  const seedOf = (i: number) =>
    (Math.round(at(i, 0) * 500) * 73856093) ^ (Math.round(at(i, 1) * 500) * 19349663) ^ (Math.round(at(i, 2) * 500) * 83492791);
  const start = (i: number) => ray.origin.set(at(i, 0) + at(i, 3) * 0.02, at(i, 1) + at(i, 4) * 0.02, at(i, 2) + at(i, 5) * 0.02);

  /** First pass: look around from every camera and mark what the rays hit. */
  const look = () => {
    const from = eyes();
    const random = mulberry32(900 + id);
    for (let e = id; e < from.length; e += THREADS) {
      ray.origin.copy(from[e] as Vector3);
      for (let r = 0; r < 5200; r++) {
        const y = random() * 1.9 - 0.95;
        const w = Math.sqrt(1 - y * y);
        const phi = random() * Math.PI * 2;
        ray.direction.set(Math.cos(phi) * w, y, Math.sin(phi) * w);
        const hit = bvh.raycastFirst(ray, DoubleSide);
        if (hit?.face && hit.face.normal.dot(ray.direction) < 0) used[hit.face.a] = 1;
      }
    }
  };
  /** Second pass: what the rays missed is asked one by one, from the nearest cameras. */
  const visible = () => {
    const all = eyes();
    const high = all.filter((p) => p.y > 5);
    const order = all.filter((p) => p.y <= 5).map((p) => ({ p, d: 0 }));
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const n = new Vector3();
    const spot = new Vector3();
    const free = (p: Vector3, at: Vector3) => {
      ray.origin.copy(at).addScaledVector(n, 0.004);
      ray.direction.copy(p).sub(ray.origin);
      const far = ray.direction.length();
      ray.direction.divideScalar(far);
      return !bvh.raycastFirst(ray, DoubleSide, 0, far);
    };
    const total = triangles.length / 3;
    const slice = Math.ceil(total / (THREADS * 24));
    let sorted = -1000;
    for (let t = 0; t < total; t++) {
      // Neighbours together, so that the sorted cameras stay sorted
      if (Math.floor(t / slice) % THREADS !== id) continue;
      const [i, j, k] = [triangles[t * 3], triangles[t * 3 + 1], triangles[t * 3 + 2]] as [number, number, number];
      if (used[i] || used[j] || used[k] || (at(i, 1) === 0 && at(j, 1) === 0 && at(k, 1) === 0)) {
        seen[t] = 1;
        continue;
      }
      a.set(at(i, 0), at(i, 1), at(i, 2));
      b.set(at(j, 0), at(j, 1), at(j, 2));
      c.set(at(k, 0), at(k, 1), at(k, 2));
      n.copy(b).sub(a).cross(spot.copy(c).sub(a)).normalize();
      spot.copy(a).add(b).add(c).divideScalar(3);
      if (Math.abs(t - sorted) > 60) {
        for (const o of order) o.d = o.p.distanceToSquared(spot);
        order.sort((p, q) => p.d - q.d);
        sorted = t;
      }
      a.lerp(spot, 0.3);
      let asked = 0;
      let yes = false;
      for (const { p } of order) {
        if ((p.x - spot.x) * n.x + (p.y - spot.y) * n.y + (p.z - spot.z) * n.z <= 0.01) continue;
        if (free(p, spot) || free(p, a)) {
          yes = true;
          break;
        }
        if (++asked >= 26) break;
      }
      if (!yes) yes = high.some((p) => (p.x - spot.x) * n.x + (p.y - spot.y) * n.y + (p.z - spot.z) * n.z > 0 && free(p, spot));
      if (yes) seen[t] = 1;
    }
  };

  const lamps = () => {
    for (let t = id; t < todo.length; t += THREADS) {
      const i = todo[t] as number;
      const random = mulberry32(seedOf(i));
      start(i);
      const { x, y, z } = ray.origin;
      const o = i * DIRECT;
      for (const lamp of LAMPS) {
        const lx = lamp.pos[0] - x;
        const ly = lamp.pos[1] - y;
        const lz = lamp.pos[2] - z;
        const d2 = lx * lx + ly * ly + lz * lz;
        if (d2 > LAMP_REACH * LAMP_REACH) continue;
        const d = Math.sqrt(d2);
        const facing = (lx * at(i, 3) + ly * at(i, 4) + lz * at(i, 5)) / d;
        if (facing <= 0) continue;
        let seen = 0;
        const soft = lamp.kind === 'glow' ? 0.5 : 0.1;
        for (let r = 0; r < LAMP_RAYS; r++) {
          ray.direction.set(lx + (random() - 0.5) * soft, ly + (random() - 0.5) * soft, lz + (random() - 0.5) * soft);
          const far = ray.direction.length();
          ray.direction.divideScalar(far);
          if (!bvh.raycastFirst(ray, DoubleSide, 0, far - 0.03)) seen++;
        }
        const light = (lamp.power * lampFalloff(d2) * facing * seen) / LAMP_RAYS;
        for (let k = 0; k < 3; k++) direct[o + k] = (direct[o + k] as number) + (lamp.color[k] as number) * light;
        direct[o + 3] = (direct[o + 3] as number) + (lx / d) * light;
        direct[o + 4] = (direct[o + 4] as number) + (ly / d) * light;
        direct[o + 5] = (direct[o + 5] as number) + (lz / d) * light;
      }
    }
  };

  /** Rays in every direction: how closed is this corner, and what light comes back from what they hit? */
  const around = () => {
    for (let t = id; t < todo.length; t += THREADS) {
      const i = todo[t] as number;
      if (!used[i]) continue;
      const random = mulberry32(seedOf(i) ^ 0x5bd1e995);
      start(i);
      const nx = at(i, 3);
      const ny = at(i, 4);
      const nz = at(i, 5);
      // Two directions across the normal
      const s = nz < 0 ? -1 : 1;
      const a = -1 / (s + nz);
      const b = nx * ny * a;
      const t1 = [1 + s * nx * nx * a, s * b, -s * nx] as const;
      const t2 = [b, s + ny * ny * a, -ny] as const;
      let closed = 0;
      let inside = 0;
      const sum = [0, 0, 0];
      const spin = random();
      for (let r = 0; r < rays; r++) {
        // Even spread over the half sphere, turned by a random angle
        const u = (r + random()) / rays;
        const phi = (r * 0.618034 + spin) * Math.PI * 2;
        const q = Math.sqrt(u);
        const c = Math.cos(phi) * q;
        const e = Math.sin(phi) * q;
        const h = Math.sqrt(1 - u);
        ray.direction.set(t1[0] * c + t2[0] * e + nx * h, t1[1] * c + t2[1] * e + ny * h, t1[2] * c + t2[2] * e + nz * h);
        const hit = bvh.raycastFirst(ray, DoubleSide, 0, BOUNCE_REACH);
        if (!hit?.face) continue;
        const { a: fa, b: fb, c: fc, normal } = hit.face;
        const back = normal.dot(ray.direction) > 0;
        if (hit.distance < SHADE_REACH) closed += (1 - hit.distance / SHADE_REACH) ** 1.4;
        if (back) {
          if (hit.distance < 0.6) inside++;
          continue;
        }
        const glows = at(fa, 9) === MAT.glow;
        for (let k = 0; k < 3; k++) {
          const color = (at(fa, 6 + k) + at(fb, 6 + k) + at(fc, 6 + k)) / 3;
          const light = glows
            ? WINDOW_LIGHT
            : ((direct[fa * DIRECT + k] as number) + (direct[fb * DIRECT + k] as number) + (direct[fc * DIRECT + k] as number)) / 3;
          sum[k] = (sum[k] as number) + color * light;
        }
      }
      const o = i * BOUNCE;
      for (let k = 0; k < 3; k++) bounce[o + k] = ((sum[k] as number) / rays) * 1.3;
      bounce[o + 3] = 1 - closed / rays;
      bounce[o + 4] = inside > rays * 0.45 ? 1 : 0;
    }
  };
  parentPort?.on('message', (step: 'look' | 'visible' | 'lamps' | 'around' | 'end') => {
    if (step === 'end') process.exit(0);
    if (step === 'look') look();
    else if (step === 'visible') visible();
    else if (step === 'lamps') lamps();
    else around();
    parentPort?.postMessage(step);
  });
  parentPort?.postMessage('ready');
};

const share = (n: number) => new Float32Array(new SharedArrayBuffer(n * 4));

const main = async () => {
  const { values: arg } = parseArgs({ options: { quick: { type: 'boolean', default: false }, section: { type: 'string' } } });
  const t0 = performance.now();
  const say = (text: string) => console.log(`${((performance.now() - t0) / 1000).toFixed(1).padStart(5)} s  ${text}`);
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const raws = cut(buildTown());
  const print = fingerprint(raws);
  const starts: number[] = [];
  let total = 0;
  for (const r of raws) {
    starts.push(total);
    total += r.vertices.length / STRIDE;
  }
  const vertices = share(total * STRIDE);
  const casters: number[] = [];
  const only = arg.section === undefined ? null : Number(arg.section);
  const todo: number[] = [];
  raws.forEach((r, i) => {
    const base = starts[i] as number;
    vertices.set(r.vertices, base * STRIDE);
    if (r.mode !== 'truth') for (const n of r.index) casters.push(n + base);
    if (only === null || sectionOf(r.slot) === only) for (let k = 0; k < r.vertices.length / STRIDE; k++) todo.push(base + k);
  });
  const allTriangles = new Uint32Array(new SharedArrayBuffer(raws.reduce((m, r) => m + r.index.length, 0) * 4));
  const firsts: number[] = [];
  let put = 0;
  raws.forEach((r, i) => {
    firsts.push(put / 3);
    for (const k of r.index) allTriangles[put++] = k + (starts[i] as number);
  });
  const seen = new Uint8Array(new SharedArrayBuffer(put / 3));
  const used = new Uint8Array(new SharedArrayBuffer(total));
  const direct = share(total * DIRECT);
  const bounce = share(total * BOUNCE);
  say(`${(casters.length / 3).toLocaleString('en')} triangles, ${total.toLocaleString('en')} corners, ${print}`);

  const data: Shared = {
    vertices,
    casters: new Uint32Array(new SharedArrayBuffer(casters.length * 4)),
    direct,
    bounce,
    todo: Uint32Array.from(todo),
    rays: arg.quick ? 14 : 56,
    triangles: allTriangles,
    seen,
    used,
  };
  data.casters.set(casters);
  const workers = Array.from({ length: THREADS }, (_, id) => new Worker(new URL(import.meta.url), { workerData: { ...data, id } }));
  const all = (step?: string) =>
    Promise.all(
      workers.map(
        (w) =>
          new Promise<void>((done, fail) => {
            w.once('message', () => done());
            w.once('error', fail);
            if (step) w.postMessage(step);
          }),
      ),
    );
  await all();
  say('tree ready');
  await all('look');
  say('looked around');
  await all('visible');
  used.fill(0);
  // Nobody can ever look at the rest: backs, undersides, things behind things
  raws.forEach((r, i) => {
    const first = firsts[i] as number;
    const keep: number[] = [];
    for (let t = 0; t < r.index.length; t += 3)
      if (seen[first + t / 3]) {
        for (let k = 0; k < 3; k++) {
          const id = r.index[t + k] as number;
          keep.push(id);
          used[id + (starts[i] as number)] = 1;
        }
      }
    r.index = Uint32Array.from(keep);
  });
  say(`${seen.reduce((m, x) => m + x, 0).toLocaleString('en')} triangles can be seen`);
  await all('lamps');
  say('lamps done');
  await all('around');
  say('shade and bounce done');
  for (const w of workers) w.postMessage('end');

  const chunks = raws.map((raw, i): Chunk => {
    const base = starts[i] as number;
    const n = raw.vertices.length / STRIDE;
    const mine = new Float32Array(n * BOUNCE);
    mine.set(bounce.subarray(base * BOUNCE, (base + n) * BOUNCE));
    const lamp = new Float32Array(n * DIRECT);
    lamp.set(direct.subarray(base * DIRECT, (base + n) * DIRECT));
    heal(raw.index, mine, lamp, n);
    const baked = new Float32Array(n * BAKE_STRIDE);
    for (let k = 0; k < n; k++) {
      const s = k * STRIDE;
      const o = k * BAKE_STRIDE;
      const l = k * DIRECT;
      const b = k * BOUNCE;
      for (let c = 0; c < 3; c++) baked[o + c] = (lamp[l + c] as number) + (mine[b + c] as number);
      baked[o + 3] = Math.max(0.06, mine[b + 3] as number);
      const x = lamp[l + 3] as number;
      const y = lamp[l + 4] as number;
      const z = lamp[l + 5] as number;
      const soft = ((mine[b] as number) + (mine[b + 1] as number)) * 0.5;
      const dir = [0, 1, 2].map((c) => ([x, y, z][c] as number) + (raw.vertices[s + 3 + c] as number) * soft) as [number, number, number];
      const len = Math.hypot(...dir) || 1;
      for (let c = 0; c < 3; c++) baked[o + 4 + c] = (dir[c] as number) / len;
    }
    return order(pack(raw, baked));
  });

  mkdirSync('public/town', { recursive: true });
  for (const section of only === null ? [0, 1, 2, 3] : [only]) {
    const list = chunks.filter((c) => c.surface !== 'blocker' && c.index.length > 0 && sectionOf(c.slot) === section);
    const file = gzipSync(encodeSection(list, print, MeshoptEncoder), { level: 9 });
    writeFileSync(`public/town/s${section}.bin`, file);
    const tris = (k: 'index' | 'far') => list.reduce((n, c) => n + c[k].length / 3, 0);
    say(
      `s${section}.bin  ${(file.length / 1024).toFixed(0).padStart(5)} KB  ${list.length} chunks  ${tris('index')} triangles, ${tris('far')} far away`,
    );
  }
};

/** Corners buried in another object get the light of their neighbours, and noise is smoothed once along the surface. */
const heal = (index: Uint32Array, bounce: Float32Array, direct: Float32Array, n: number): void => {
  const sum = new Float32Array(n * (BOUNCE + DIRECT));
  const weight = new Float32Array(n);
  const width = BOUNCE + DIRECT;
  const pass = (fill: boolean) => {
    sum.fill(0);
    weight.fill(0);
    const give = (from: number, to: number) => {
      if (bounce[from * BOUNCE + 4]) return;
      weight[to] = (weight[to] as number) + 1;
      for (let k = 0; k < 4; k++) sum[to * width + k] = (sum[to * width + k] as number) + (bounce[from * BOUNCE + k] as number);
      for (let k = 0; k < DIRECT; k++)
        sum[to * width + 5 + k] = (sum[to * width + 5 + k] as number) + (direct[from * DIRECT + k] as number);
    };
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t], index[t + 1], index[t + 2]] as [number, number, number];
      give(a, b);
      give(b, a);
      give(b, c);
      give(c, b);
      give(a, c);
      give(c, a);
    }
    for (let i = 0; i < n; i++) {
      const w = weight[i] as number;
      if (w === 0) continue;
      const lost = bounce[i * BOUNCE + 4] === 1;
      if (fill && !lost) continue;
      const mix = lost ? 1 : 0.45;
      for (let k = 0; k < 4; k++)
        bounce[i * BOUNCE + k] = (bounce[i * BOUNCE + k] as number) * (1 - mix) + ((sum[i * width + k] as number) / w) * mix;
      if (lost) {
        for (let k = 0; k < DIRECT; k++) direct[i * DIRECT + k] = (sum[i * width + 5 + k] as number) / w;
        bounce[i * BOUNCE + 4] = 0;
      }
    }
  };
  pass(true);
  pass(true);
  pass(false);
};

/** Sorts for the graphics card and the packer, and makes the version for far away. */
const order = (c: Chunk): Chunk => {
  const n = c.position.length / 4;
  const flat = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) flat[i * 3 + k] = (c.position[i * 4 + k] as number) * c.scale;
  const index = new Uint32Array(c.index);
  let far: Uint32Array = index;
  if (c.surface === 'town') {
    const target = Math.floor((index.length * 0.3) / 3) * 3;
    [far] = MeshoptSimplifier.simplify(index, flat, 3, target, 0.05, ['ErrorAbsolute', 'Prune', 'Permissive']);
  }
  const [remap, used] = MeshoptEncoder.reorderMesh(index, true, true);
  const move = <T extends Int16Array | Int8Array | Uint8Array>(from: T, to: T): T => {
    for (let i = 0; i < n; i++) {
      const j = remap[i] as number;
      if (j === 0xffffffff) continue;
      for (let k = 0; k < 4; k++) to[j * 4 + k] = from[i * 4 + k] as number;
    }
    return to;
  };
  // reorderMesh already renumbered index itself; far still speaks the old numbers
  const farNew = far === index ? new Uint32Array(index) : far.map((i) => remap[i] as number);
  return {
    ...c,
    position: move(c.position, new Int16Array(used * 4)),
    normal: move(c.normal, new Int8Array(used * 4)),
    color: move(c.color, new Uint8Array(used * 4)),
    light: move(c.light, new Uint8Array(used * 4)),
    index,
    far: farNew,
  };
};

if (isMainThread) await main();
else work();
