import {
  type BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { World } from '../../shared/api.ts';
import { clamp, damp, mulberry32, smoothstep } from '../../shared/math.ts';
import { applyReveal } from '../../shared/reveal.ts';

/** The bird tower of the square (numbers from src/world/places/square.ts). Pigeons sit on the ledge under the arches and on the ground around it. */
const TOWER = { x: -3.6, z: -61, rim: 0.97, height: 3.18 } as const;
const COUNT = 12;
const ON_GROUND = 4;
const GREY = new Color('#6d7480');

/** aPart: 0 body, 1 left wing, -1 right wing. Looks along -Z, 26 cm long. */
const bird = (): BufferGeometry => {
  const tag = (g: BufferGeometry, part: number, shade: number): BufferGeometry => {
    const n = g.getAttribute('position').count;
    g.setAttribute('aPart', new Float32BufferAttribute(new Array(n).fill(part), 1));
    g.setAttribute('color', new Float32BufferAttribute(new Array(n * 3).fill(shade), 3));
    g.deleteAttribute('uv');
    return g.index ? g.toNonIndexed() : g;
  };
  const wing = (side: number) => new PlaneGeometry(0.15, 0.1, 3, 1).rotateX(-Math.PI / 2).translate(side * 0.1, 0.095, 0.015);
  return mergeGeometries([
    tag(new SphereGeometry(1, 10, 7).scale(0.052, 0.05, 0.095).rotateX(0.25).translate(0, 0.075, 0), 0, 1),
    tag(new SphereGeometry(1, 8, 6).scale(0.026, 0.028, 0.03).translate(0, 0.142, -0.085), 0, 0.62),
    tag(new SphereGeometry(1, 6, 5).scale(0.031, 0.045, 0.034).translate(0, 0.11, -0.07), 0, 0.75),
    tag(new SphereGeometry(1, 5, 4).scale(0.007, 0.006, 0.016).translate(0, 0.138, -0.12), 0, 0.3),
    tag(new SphereGeometry(1, 6, 4).scale(0.028, 0.008, 0.065).translate(0, 0.062, 0.115), 0, 0.55),
    tag(wing(-1), 1, 0.85),
    tag(wing(1), -1, 0.85),
  ]);
};

interface Bird {
  home: Vector3;
  turn: number;
  seed: number;
  /** Seconds in the air, or -1 while sitting. */
  fly: number;
  reach: number;
}

const FLIGHT = 5.5;
const m = new Matrix4();
const q = new Quaternion();
const e = new Euler(0, 0, 0, 'YXZ');
const p = new Vector3();
const one = new Vector3(1, 1, 1);
const c = new Color();

export class Pigeons {
  readonly mesh: InstancedMesh;
  private readonly birds: Bird[] = [];
  private readonly spread = new InstancedBufferAttribute(new Float32Array(COUNT), 1);
  private readonly time = { value: 0 };
  private readonly world: Pick<World, 'lightAt'>;
  private lit = false;

  constructor(world: Pick<World, 'lightAt'>) {
    this.world = world;
    const r = mulberry32(61);
    for (let i = 0; i < COUNT; i++) {
      const ground = i < ON_GROUND;
      const a = (i / COUNT) * Math.PI * 2 + r() * 0.35;
      const d = ground ? 2.05 + r() * 0.8 : TOWER.rim;
      const home = new Vector3(TOWER.x + Math.sin(a) * d, ground ? 0 : TOWER.height, TOWER.z + Math.cos(a) * d);
      this.birds.push({ home, turn: r() * Math.PI * 2, seed: r() * 10, fly: -1, reach: 2.6 + r() * 1.2 });
    }
    const shape = bird();
    shape.setAttribute('aSpread', this.spread);
    const material = new MeshStandardMaterial({ roughness: 0.7, vertexColors: true, side: 2 });
    material.onBeforeCompile = (s) => {
      s.uniforms['uFlap'] = this.time;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPart; attribute float aSpread; uniform float uFlap;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          if (aPart != 0.) {
            // Folded: the wing lies along the body. In the air: it beats.
            float out1 = abs(position.x) - .03;
            float beat = sin(uFlap * 34. + instanceMatrix[3].x * 9.) * .95 * aSpread;
            transformed.x = -aPart * mix(.045, .03 + out1 * cos(beat), aSpread);
            transformed.y += mix(-.02, out1 * sin(beat), aSpread);
            transformed.z = position.z * mix(1.35, 1., aSpread) + mix(.02, 0., aSpread);
          }`,
        );
    };
    const vertexOnly = material.onBeforeCompile;
    material.onBeforeCompile = (s, r) => {
      vertexOnly.call(material, s, r);
      s.fragmentShader = s.fragmentShader
        // The street's lamps are baked, so this light arrives through the instance colour.
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (.3 + .5 * max(dot(normal, (viewMatrix * vec4(.35, .85, .4, 0.)).xyz), 0.));',
        );
    };
    material.customProgramCacheKey = () => 'pigeon';
    this.mesh = new InstancedMesh(shape, applyReveal(material, 'neutral', 0.1), COUNT);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < COUNT; i++) this.mesh.setColorAt(i, GREY);
    this.update(0, 0, 0, 0);
  }

  update(dt: number, t: number, x: number, z: number): void {
    // Only the square can see them.
    this.mesh.visible = z < -44 && z > -80;
    if (!this.mesh.visible && this.lit) return;
    this.time.value = t;
    this.birds.forEach((b, i) => {
      const near = Math.hypot(x - b.home.x, z - b.home.z) < (b.home.y > 1 ? b.reach + 0.6 : b.reach);
      if (b.fly < 0 && near && dt > 0) b.fly = 0;
      if (b.fly >= 0) {
        b.fly += dt;
        // Not home while somebody stands there.
        if (b.fly > FLIGHT) b.fly = near ? FLIGHT * 0.55 : -1;
      }
      const f = b.fly < 0 ? 0 : clamp(b.fly / FLIGHT, 0, 1);
      const air = smoothstep(0, 0.16, f) * (1 - smoothstep(0.82, 1, f));
      const round = b.turn + f * Math.PI * 2 * (i % 2 ? 1 : -1);
      p.copy(b.home);
      p.x += (Math.sin(round) - Math.sin(b.turn)) * 2.6 * air;
      p.z += (Math.cos(round) - Math.cos(b.turn)) * 2.6 * air;
      p.y += (2.4 + (i % 3) * 0.7) * air;
      // Sitting: small turns, a peck now and then
      const peck = b.home.y < 1 ? Math.max(0, Math.sin(t * 1.9 + b.seed * 5) - 0.72) * 2.6 : 0;
      const look = Math.sin(Math.floor(t * 0.7 + b.seed) * 12.9) * 0.6;
      e.set(-peck * 0.55 * (1 - air), air > 0.02 ? round + (i % 2 ? Math.PI / 2 : -Math.PI / 2) : b.turn + look, 0);
      this.mesh.setMatrixAt(i, m.compose(p, q.setFromEuler(e), one));
      this.spread.setX(i, dt > 0 ? damp(this.spread.getX(i), air > 0.02 ? 1 : 0, 12, dt) : 0);
      const l = this.world.lightAt(p.x, p.y + 0.1, p.z);
      this.mesh.setColorAt(i, c.setRGB(GREY.r * (0.18 + l.color[0]), GREY.g * (0.2 + l.color[1]), GREY.b * (0.28 + l.color[2])));
    });
    this.lit = true;
    this.mesh.instanceMatrix.needsUpdate = this.spread.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
