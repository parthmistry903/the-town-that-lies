import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { NO_MIRROR_LAYER } from '../../engine/mirror.ts';
import type { Frame } from '../../shared/api.ts';
import type { Tier } from '../../shared/ids.ts';
import type { V3 } from '../../shared/layout.ts';
import { mulberry32 } from '../../shared/math.ts';
import { revealUniforms } from '../../shared/reveal.ts';
import { COLOR } from '../../shared/tokens.ts';
import type { Atlas, Word } from '../atlas/atlas.ts';
import { MeshBuilder, type P3, STRIDE } from '../kit/builder.ts';
import { MAT } from '../materials/ids.ts';
import { Machine, WORKERS } from './sim.ts';

const JOBS: Readonly<Record<Tier, number>> = { low: 20, medium: 40, high: 60 };
const LINKS = 18;
/** Size of the workers. */
const BIG = 1.32;

/** The belt: first in line at t = 0, next to the workers. New work arrives far left. */
const belt = (i: number, out: Vector3): Vector3 => {
  const s = i * 0.47;
  return out.set(-0.85 - s * 0.93, -1.02 + Math.sin(s * 0.5) * 0.1, -60.3 - Math.sin(s * 0.62) * 0.75 - s * 0.14);
};
const workerAt = (w: number, out: Vector3): Vector3 => out.set([0.15, 2.45, 3.85, 5.25][w] as number, -1.55, -61.6 - (w % 2) * 0.35);
/** Newest link at i = 0. The chain runs down to the right, into the dark. */
const linkAt = (i: number, out: Vector3): Vector3 =>
  out.set(-1.3 + i * 0.62, -2.15 - i * 0.045 - Math.max(0, i - 8) ** 2 * 0.03, -58.1 - i * 0.1 - Math.sin(i * 0.55) * 0.22);
const trayAt = (i: number, out: Vector3): Vector3 => out.set(6.35 + (i % 3) * 0.26 - 0.26, -1.42 + Math.floor((i % 9) / 3) * 0.22, -62.6);

const LIGHT = /* glsl */ `
vec3 under(vec3 p, vec3 n, vec3 base, float glow) {
  vec3 v = normalize(cameraPosition - p);
  float deep = clamp(-p.y / 5.2, 0., 1.);
  float top = max(n.y, 0.) * .55 + max(dot(n, normalize(vec3(-.4, .5, .75))), 0.) * .5;
  float rim = pow(1. - max(dot(n, v), 0.), 3.);
  vec3 h = normalize(v + normalize(vec3(-.3, .8, .4)));
  float shine = pow(max(dot(n, h), 0.), 40.);
  // Years of hands and dust
  vec3 w = floor(p * 26.);
  float wear = fract(sin(dot(w, vec3(12.99, 78.23, 37.7))) * 43758.5);
  float smudge = sin(p.x * 9. + sin(p.y * 7.) * 2.) * sin(p.z * 8. + p.y * 5.) * .5 + .5;
  base *= mix(1., mix(.62, 1.12, smudge) * mix(.86, 1.06, wear), step(glow, .7));
  vec3 c = base * (top + .1) * 1.15 + uLime * (rim * .16 + shine * .34);
  // A warm lamp somewhere above the workers
  c += base * vec3(1., .55, .22) * max(dot(n, normalize(vec3(.2, .6, .7))), 0.) * (1. - smoothstep(1.6, 4.6, length(p - vec3(2.8, -.9, -60.6)))) * 1.6;
  c = mix(c, c * vec3(.25, .42, .75), smoothstep(.3, 1., deep));
  c *= 1. - smoothstep(.55, 1.05, deep) * .85;
  return c + base * glow * mix(1., .45, deep);
}
`;
const HEAD = `uniform vec3 uLime; varying vec3 vP; varying vec3 vN; varying vec3 vC; varying float vG; ${LIGHT}`;
const ink = (instanced: boolean) =>
  new ShaderMaterial({
    uniforms: { uLime: revealUniforms.uLime, uTime: revealUniforms.uTime },
    vertexShader: `attribute vec4 aTint; ${instanced ? 'attribute vec3 aBase;' : ''} varying vec3 vP; varying vec3 vN; varying vec3 vC; varying float vG;
      void main() {
        ${instanced ? 'mat4 m = modelMatrix * instanceMatrix;' : 'mat4 m = modelMatrix;'}
        vec4 w = m * vec4(position, 1.);
        vP = w.xyz; vN = normalize(mat3(m) * normal); vC = aTint.rgb${instanced ? ' * aBase' : ''}; vG = aTint.a;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${HEAD} void main() { gl_FragColor = vec4(under(vP, normalize(vN), vC, vG), 1.); }`,
  });

/** One ledger volume: leather, pages, raised bands on the spine, a stamp on the cover. White = keeps the colour it is given. */
const book = (): BufferGeometry => {
  const b = new MeshBuilder(mulberry32(3));
  b.paint(MAT.paper, '#ffffff', 0);
  b.at(0, -0.12, -0.01, () => b.box(0.4, 0.24, 0.27, { maxEdge: 9 }));
  b.paint(MAT.cloth, '#8c9a6a', 0);
  for (const y of [-0.15, 0.12]) b.at(0, y, 0, () => b.box(0.47, 0.035, 0.34, { bevel: 0.008, maxEdge: 9 }));
  b.at(0, -0.15, 0.155, () => b.box(0.47, 0.3, 0.035, { bevel: 0.01, maxEdge: 9 }));
  b.paint(MAT.cloth, '#ffffff', 0);
  for (const x of [-0.15, 0, 0.15]) b.at(x, -0.15, 0.172, () => b.box(0.022, 0.3, 0.014, { maxEdge: 9 }));
  b.at(0, 0.156, 0, () =>
    b.lathe(
      [
        [0.08, 0],
        [0.08, 0.008],
        [0.06, 0.008],
        [0.055, 0.003],
        [0, 0.003],
      ],
      14,
      20,
    ),
  );
  const part = b.parts.get('neutral|town');
  if (!part) throw new Error('No book');
  const read = (from: number) => {
    const out: number[] = [];
    for (let i = 0; i < part.vertices.length; i += STRIDE) for (let k = 0; k < 3; k++) out.push(part.vertices[i + from + k] as number);
    return new Float32BufferAttribute(out, 3);
  };
  const g = new BufferGeometry();
  g.setAttribute('position', read(0));
  g.setAttribute('normal', read(3));
  g.setAttribute('aBase', read(6));
  g.setIndex(part.indices);
  return g;
};

/** Everything that stands still, as one mesh. */
const still = (): BufferGeometry => {
  const b = new MeshBuilder(mulberry32(41));
  const metal = '#3C4440';
  const dark = '#232A2A';
  const p = new Vector3();
  const line = (a: P3, c: P3, r = 0.008) => b.paint(MAT.glow, COLOR.lime, 0).tube([a, c], r, 4);

  // Legs that hold up the street, going down until the light ends
  for (const [x, z] of [
    [-4.4, -56],
    [-4.4, -64.8],
    [7.2, -56.4],
    [7.2, -65],
    [1.4, -66],
    [-1.6, -64.4],
    [4.4, -65.6],
  ] as const) {
    b.paint(MAT.iron, dark, 0.05);
    b.at(x, -6, z, () => b.box(0.24, 5.8, 0.24, { bevel: 0.03, maxEdge: 3 }));
    for (const y of [-1.2, -2.8, -4.4]) b.at(x, y, z, () => b.box(0.36, 0.09, 0.36, { bevel: 0.02 }));
    line([x + 0.125, -0.3, z + 0.125], [x + 0.125, -5, z + 0.125], 0.006);
  }
  b.paint(MAT.iron, dark, 0.05);
  for (const [a, c] of [
    [
      [-4.4, -3.4, -64.8],
      [7.2, -4.2, -65],
    ],
    [
      [-4.4, -4.4, -56],
      [-4.4, -3.1, -64.8],
    ],
    [
      [7.2, -4.4, -56.4],
      [7.2, -3.6, -65],
    ],
  ] as [P3, P3][])
    b.tube([a, c], 0.05, 6);
  // Slow deep floor with big pipes
  for (let i = 0; i < 5; i++)
    b.tube(
      [
        [-6, -4.9 - (i % 2) * 0.3, -57 - i * 1.9],
        [9, -5.2 + (i % 2) * 0.25, -57.6 - i * 1.9],
      ],
      0.11 + (i % 3) * 0.05,
      8,
    );

  // The belt: rollers, rails and a glowing edge
  for (let i = -1; i < 27; i++) {
    belt(i * 0.5, p);
    b.paint(MAT.iron, metal, 0.05);
    b.at(
      p.x,
      p.y - 0.17,
      p.z,
      () =>
        b.tube(
          [
            [0, 0, -0.24],
            [0, 0, 0.24],
          ],
          0.042,
          7,
          { caps: true },
        ),
      { y: 0.14 },
    );
  }
  for (const s of [-0.27, 0.27]) {
    const rail: P3[] = [];
    for (let i = -1; i <= 26; i++) {
      belt(i * 0.5, p);
      rail.push([p.x, p.y - 0.13, p.z + s]);
    }
    b.paint(MAT.iron, metal, 0.05).tube(rail, 0.03, 6);
    b.paint(MAT.glow, COLOR.lime, 0).tube(
      rail.map(([x, y, z]) => [x, y + 0.033, z] as P3),
      0.008,
      4,
    );
  }
  for (const i of [0, 4, 8, 12]) {
    belt(i, p);
    b.paint(MAT.iron, dark, 0.05);
    b.at(p.x, -5, p.z, () => b.box(0.1, 5 + p.y - 0.2, 0.1, { maxEdge: 3 }));
  }
  // Four machines: a foot, a body with a window, a shoulder for the arms, a table for one job
  for (let w = 0; w < WORKERS; w++) {
    workerAt(w, p);
    b.at(
      p.x,
      p.y,
      p.z,
      () => {
        b.paint(MAT.iron, dark, 0.05);
        b.at(0, -3.4, 0, () => b.box(0.22, 3.1, 0.22, { maxEdge: 3 }));
        b.at(0, -0.34, 0, () =>
          b.lathe(
            [
              [0.2, 0],
              [0.44, 0.06],
              [0.46, 0.12],
              [0.42, 0.16],
              [0, 0.16],
            ],
            16,
            40,
          ),
        );
        b.paint(MAT.brass, '#9A6A34', 0.05);
        b.at(0, -0.18, 0, () =>
          b.lathe(
            [
              [0.3, 0],
              [0.31, 0.1],
              [0.27, 0.42],
              [0.31, 0.5],
              [0.28, 0.62],
              [0.14, 0.72],
              [0.1, 0.78],
            ],
            18,
            40,
          ),
        );
        b.at(0, 0.02, 0.27, () => b.box(0.3, 0.2, 0.05, { bevel: 0.02 }));
        // Bands with rivets, a soot-black collar, a small gauge
        for (const [y, rad] of [
          [-0.05, 0.305],
          [0.3, 0.3],
        ] as const) {
          b.paint(MAT.brass, '#6e4a22', 0.05);
          b.at(0, y, 0, () =>
            b.lathe(
              [
                [rad, 0],
                [rad + 0.012, 0.006],
                [rad + 0.012, 0.04],
                [rad, 0.046],
              ],
              18,
              30,
            ),
          );
          b.paint(MAT.brass, '#d9a65a', 0.05);
          for (let i = 0; i < 12; i++) {
            const a = ((i + 0.5) / 12) * Math.PI * 2;
            b.at(Math.sin(a) * (rad + 0.012), y + 0.023, Math.cos(a) * (rad + 0.012), () => b.box(0.018, 0.018, 0.018, { maxEdge: 9 }), {
              y: a,
            });
          }
        }
        b.paint(MAT.iron, '#14110e', 0.05);
        b.at(0, 0.44, 0, () =>
          b.lathe(
            [
              [0.292, 0],
              [0.24, 0.09],
              [0.15, 0.1],
            ],
            18,
            60,
          ),
        );
        b.paint(MAT.iron, dark, 0.05);
        b.at(0, -0.12, 0.62, () =>
          b.lathe(
            [
              [0, 0],
              [0.22, 0],
              [0.24, 0.03],
              [0.22, 0.06],
              [0, 0.06],
            ],
            14,
            40,
          ),
        );
        b.at(0, -0.6, 0.62, () => b.box(0.07, 0.5, 0.07));
        const ring = Array.from(
          { length: 24 },
          (_, i): P3 => [Math.sin((i / 24) * Math.PI * 2) * 0.225, -0.062, 0.62 + Math.cos((i / 24) * Math.PI * 2) * 0.225],
        );
        b.paint(MAT.glow, COLOR.lime, 0).tube(ring, 0.007, 4, { closed: true });
      },
      { s: BIG },
    );
  }
  // The bed of the ledger, and the side tray for jobs that always fail
  const rail: P3[] = [];
  for (let i = -1; i <= LINKS + 2; i++) {
    linkAt(i, p);
    rail.push([p.x, p.y - 0.24, p.z]);
  }
  for (const s of [-0.2, 0.2])
    b.paint(MAT.iron, metal, 0.05).tube(
      rail.map(([x, y, z]) => [x, y, z + s] as P3),
      0.028,
      6,
    );
  trayAt(1, p);
  b.paint(MAT.iron, dark, 0.05);
  b.at(p.x, p.y - 0.17, p.z, () => {
    b.box(0.95, 0.05, 0.5, { bevel: 0.01 });
    for (const s of [-0.47, 0.47]) b.at(s, 0, 0, () => b.box(0.03, 0.3, 0.5));
    b.at(0, 0, -0.25, () => b.box(0.95, 0.5, 0.03));
    b.at(0, -3, 0, () => b.box(0.12, 3, 0.12, { maxEdge: 3 }));
  });
  // Small warm lamps along the belt, over the ledger and on the posts: somebody works here
  const bulb = (x: number, y: number, z: number) => {
    b.paint(MAT.iron, dark, 0.05).tube(
      [
        [x, y + 0.2, z],
        [x, y + 0.045, z],
      ],
      0.008,
      4,
    );
    b.paint(MAT.glow, '#FFB05A', 0);
    b.at(x, y - 0.03, z, () =>
      b.lathe(
        [
          [0, 0],
          [0.03, 0.02],
          [0.032, 0.045],
          [0, 0.08],
        ],
        8,
        90,
      ),
    );
  };
  for (const i of [2, 6, 10]) {
    belt(i, p);
    bulb(p.x, p.y + 0.55, p.z - 0.3);
  }
  for (const i of [1, 5, 9, 13]) {
    linkAt(i, p);
    bulb(p.x, p.y + 0.62, p.z - 0.35);
  }
  for (let w = 0; w < WORKERS; w++) {
    workerAt(w, p);
    bulb(p.x + 0.6, p.y + 0.95, p.z - 0.2);
  }
  // Pipes from the workers down to the ledger
  for (let w = 0; w < WORKERS; w++) {
    workerAt(w, p);
    b.paint(MAT.iron, metal, 0.05);
    b.tube(
      [
        [p.x + 0.2, p.y - 0.3, p.z + 0.3],
        [p.x + 0.1, p.y - 0.75, p.z + 1.0],
        [p.x - 0.6, p.y - 0.85, p.z + 2.2],
        [-0.8, -2.25, -58.5],
      ],
      0.035,
      6,
    );
  }

  const g = new BufferGeometry();
  const part = b.parts.get('neutral|town');
  if (!part) throw new Error('The machine is empty');
  const position: number[] = [];
  const normal: number[] = [];
  const tint: number[] = [];
  for (let i = 0; i < part.vertices.length; i += STRIDE) {
    const at = (k: number) => part.vertices[i + k] as number;
    position.push(at(0), at(1), at(2));
    normal.push(at(3), at(4), at(5));
    tint.push(at(6), at(7), at(8), at(9) === MAT.glow ? 1.1 : 0);
  }
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('aTint', new Float32BufferAttribute(tint, 4));
  g.setIndex(part.indices);
  return g;
};

const labels = (atlas: Atlas): Mesh => {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const q = new Quaternion();
  const v = new Vector3();
  const put = (word: Word, at: V3, w: number) => {
    const [u0, v0, u1, v1] = atlas.spot(word);
    const h = (w * 72) / 256;
    q.setFromEuler(new Euler(-0.55, 0, 0));
    const n = position.length / 3;
    for (const [x, y, a, b] of [
      [-1, -1, u0, v0],
      [1, -1, u1, v0],
      [1, 1, u1, v1],
      [-1, 1, u0, v1],
    ] as const) {
      v.set((x * w) / 2, (y * h) / 2, 0).applyQuaternion(q);
      position.push(at[0] + v.x, at[1] + v.y, at[2] + v.z);
      uv.push(a, b);
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  put('queue', [-1.05, -0.34, -61.0], 1.9);
  put('workers', [3.85, -0.3, -62.6], 2.4);
  put('ledger', [3.8, -1.66, -58.95], 2.15);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return new Mesh(
    g,
    new MeshBasicMaterial({
      map: atlas.texture,
      fog: false,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      color: new Color(1.25, 1.25, 1.25),
    }),
  );
};

const LIME = new Color(COLOR.lime);
const PALE = new Color(COLOR.limePale);
const AMBER = new Color('#FF9A3C');
const STEEL = new Color('#4a554d');

const tinted = (geometry: BufferGeometry, count: number): { mesh: InstancedMesh; tint: InstancedBufferAttribute } => {
  const tint = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  geometry.setAttribute('aTint', tint);
  if (!geometry.hasAttribute('aBase')) {
    const white = new Float32Array(geometry.getAttribute('position').count * 3).fill(1);
    geometry.setAttribute('aBase', new Float32BufferAttribute(white, 3));
  }
  const mesh = new InstancedMesh(geometry, ink(true), count);
  mesh.frustumCulled = false;
  return { mesh, tint };
};

export interface Underground {
  group: Group;
  update(f: Frame): void;
}

/** The picture of the simulation. It only reads. Six draw calls. */
export const createUnderground = (atlas: Atlas, tier: Tier): Underground => {
  const machine = new Machine(JOBS[tier]);
  const group = new Group();
  const jobs = tinted(new BoxGeometry(0.2, 0.2, 0.2), JOBS[tier]);
  const links = tinted(book(), LINKS);
  const arms = tinted(new BoxGeometry(0.055, 0.4, 0.055).translate(0, -0.2, 0), WORKERS * 4);
  const lamps = tinted(new BoxGeometry(0.13, 0.09, 0.13), WORKERS * 2);
  group.add(new Mesh(still(), ink(false)), jobs.mesh, links.mesh, arms.mesh, lamps.mesh);
  // The pit: no sky down there
  // Before the glass is laid over them
  const words = labels(atlas);
  words.renderOrder = -20;
  const pit = new Mesh(
    new BoxGeometry(14.2, 8, 14.6).translate(1.3, -4.1, -59.4),
    new ShaderMaterial({
      side: BackSide,
      uniforms: { uLime: revealUniforms.uLime },
      vertexShader:
        'varying vec3 vP; varying vec3 vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uLime; varying vec3 vP; varying vec3 vN;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          // Old foundation: rough courses of brick near the top, earth further down
          vec2 q = abs(vN.x) > .5 ? vP.zy : vP.xy;
          vec2 b = vec2(q.x / .34 + step(.5, fract(q.y / .26)) * .5, q.y / .13);
          vec2 f = fract(b);
          float px = max(fwidth(b.x), fwidth(b.y));
          float joint = max(1. - smoothstep(.02, .06 + px, min(f.x, 1. - f.x) * 2.6), 1. - smoothstep(.04, .12 + px, min(f.y, 1. - f.y)));
          float id = h(floor(b));
          vec3 brick = mix(vec3(.2, .075, .04), vec3(.3, .14, .075), id) * mix(.6, 1.15, n(q * 7.));
          brick = mix(brick, vec3(.05, .04, .034), joint);
          vec3 earth = vec3(.1, .062, .038) * mix(.5, 1.3, n(q * 3.) * .6 + n(q * 11.) * .4);
          vec3 c = mix(brick, earth, smoothstep(-1.5, -2.1, q.y + (n(q * 1.7) - .5) * 1.3 + (id - .5) * .3));
          float lamp = exp(-length((vP - vec3(3., -1., -64.)) * vec3(.42, .8, .4)) * .9);
          float fall = smoothstep(-5.2, -.1, vP.y);
          if (abs(vN.y) > .5) c = vec3(.01, .012, .014);
          gl_FragColor = vec4(c * (fall * .34 + lamp * 1.6 * vec3(1., .72, .42)) + uLime * .012 * smoothstep(-.7, 0., vP.y), 1.);
        }`,
    }),
  );
  group.add(pit, words);
  group.traverse((o) => {
    o.layers.set(NO_MIRROR_LAYER);
  });

  const place = Array.from({ length: JOBS[tier] }, () => new Vector3(0, -50, 0));
  const lastId = new Int32Array(JOBS[tier]).fill(-1);
  const target = new Vector3();
  const m = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  const one = new Vector3(1, 1, 1);
  const large = new Vector3(BIG, BIG, BIG);
  const size = new Vector3();
  const p = new Vector3();
  const c = new Color();
  const order = new Int16Array(JOBS[tier]);
  const set = (t: InstancedBufferAttribute, i: number, color: Color, glow: number) => t.setXYZW(i, color.r, color.g, color.b, glow);
  let ledgerSeen = 0;
  let ledgerAt = -10;

  const step = (dt: number, snap: boolean) => {
    const now = machine.time;
    order.fill(-1);
    for (let i = 0; i < machine.queued; i++) order[machine.queue[i] as number] = i;
    if (machine.ledger !== ledgerSeen) {
      ledgerSeen = machine.ledger;
      ledgerAt = now;
    }
    machine.jobs.forEach((job, i) => {
      const at = place[i] as Vector3;
      const age = now - job.since;
      let scale = 1;
      c.copy(PALE);
      let glow = 1.5;
      if (job.state === 'free') {
        at.y = -50;
      } else {
        if (lastId[i] !== job.id) {
          lastId[i] = job.id;
          belt(13, at);
        }
        if (job.state === 'queued') belt(order[i] as number, target);
        else if (job.state === 'leased') {
          workerAt(job.worker, target);
          target.y += 0.08;
          target.z += 0.62 * BIG;
          const worker = machine.workers[job.worker];
          // Its worker is gone, but only the clock knows: the job goes dim until the lease ends
          if (worker && worker.job !== i) glow = 0.35;
        } else if (job.state === 'done') {
          linkAt(0, target);
          scale = Math.max(0, 1 - Math.max(0, age - 0.55) * 4);
        } else trayAt(job.link, target);
        if (job.attempt > 1 && job.state !== 'done') c.copy(AMBER);
        if (job.state === 'tray') glow = 0.5;
        if (snap) at.copy(target);
        else {
          const k = 1 - Math.exp(-(job.state === 'done' ? 5 : 7) * dt);
          const far = at.distanceTo(target);
          at.lerp(target, k);
          // Jobs hop from place to place instead of sliding through things
          at.y += Math.min(0.5, far) * k * 0.55;
        }
      }
      m.compose(at, q.identity(), size.copy(one).multiplyScalar(scale));
      jobs.mesh.setMatrixAt(i, m);
      set(jobs.tint, i, c, glow);
    });
    const slide = Math.min(1, (now - ledgerAt) / 0.45);
    const shift = snap ? 1 : slide * slide * (3 - 2 * slide);
    for (let i = 0; i < LINKS; i++) {
      linkAt(i - 1 + shift, p);
      const exists = i < machine.ledger;
      m.compose(
        p,
        q.setFromEuler(e.set(0, 0.12 * Math.sin(i), -0.05)),
        size.setScalar(exists ? (i === 0 ? Math.max(0.01, shift) : 1) : 0.0001),
      );
      links.mesh.setMatrixAt(i, m);
      c.copy(STEEL).lerp(LIME, i === 0 ? 1 - 0.6 * shift : 0.22);
      set(links.tint, i, c, i === 0 ? 1.6 - shift : 0.5);
    }
    for (let w = 0; w < WORKERS; w++) {
      const worker = machine.workers[w] as (typeof machine.workers)[number];
      const down = now < worker.downUntil;
      const busy = worker.job >= 0;
      workerAt(w, p);
      for (const s of [0, 1]) {
        const side = s ? 1 : -1;
        const swing = down ? 0.1 : busy ? 0.95 + Math.sin(now * 7 + s * 2.2 + w) * 0.3 : 0.5;
        const i = w * 4 + s * 2;
        const [x, y, z] = [p.x + side * 0.27 * BIG, p.y + 0.36 * BIG, p.z + 0.02];
        m.compose(target.set(x, y, z), q.setFromEuler(e.set(-swing, 0, side * (down ? 0.05 : 0.18))), large);
        arms.mesh.setMatrixAt(i, m);
        // Forearm from the end of the upper arm
        target.set(0, -0.4 * BIG, 0).applyQuaternion(q);
        target.x += x;
        target.y += y;
        target.z += z;
        m.compose(
          target,
          q.setFromEuler(
            e.set(-(down ? 0.1 : swing * 0.55 + 0.35 + Math.sin(now * 9 + s * 3) * (busy ? 0.25 : 0)), 0, -side * (down ? 0 : 0.35)),
          ),
          large,
        );
        arms.mesh.setMatrixAt(i + 1, m);
        c.set(down ? '#1d2222' : '#C79A5A');
        set(arms.tint, i, c, 0);
        set(arms.tint, i + 1, c, 0);
      }
      // Head lamp, and the small window in the body
      const blink = down && Math.sin(now * 9) > 0 ? 1 : 0;
      c.copy(down ? AMBER : LIME);
      m.compose(target.set(p.x, p.y + 0.66 * BIG, p.z), q.identity(), large);
      lamps.mesh.setMatrixAt(w * 2, m);
      set(lamps.tint, w * 2, c, down ? blink * 2.4 : busy ? 2 : 0.7);
      m.compose(target.set(p.x, p.y + 0.12 * BIG, p.z + 0.27 * BIG), q, size.set(2.4, 1.7, 0.8));
      lamps.mesh.setMatrixAt(w * 2 + 1, m);
      set(lamps.tint, w * 2 + 1, c, down ? 0.05 : busy ? 0.8 : 0.25);
    }
    for (const t of [jobs, links, arms, lamps]) {
      t.mesh.instanceMatrix.needsUpdate = true;
      t.tint.needsUpdate = true;
    }
  };
  // Already running when the first visitor looks down
  machine.step(13.5);
  step(0, true);
  return {
    group,
    update(f) {
      if (f.dt === 0) return;
      machine.step(f.dt);
      step(f.dt, false);
    },
  };
};
