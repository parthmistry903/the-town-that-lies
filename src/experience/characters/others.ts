import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { World } from '../../shared/api.ts';
import { PLAYER } from '../../shared/layout.ts';
import { clamp, lerp, smoothstep } from '../../shared/math.ts';
import { applyReveal, revealUniforms } from '../../shared/reveal.ts';
import type { Other } from '../net/feed.ts';
import { somebodyGeometry } from './somebody.ts';

const MOST = 24;
const UP = new Vector3(0, 1, 0);
const m = new Matrix4();
const q = new Quaternion();
const p = new Vector3();
const one = new Vector3(1, 1, 1);
const color = new Color();
/** Denim blue, olive, rust, mustard, plum, grey: whoever comes gets one and keeps it. */
const JACKETS = ['#4b6a92', '#5d6b3a', '#a1502c', '#b98a2e', '#6d3f5c', '#7d7f86'].map((c) => new Color(c));

/** Other people in the street right now: somebody in a jacket and a light. Never invented. */
export class Others {
  readonly group = new Group();
  private readonly bodies: InstancedMesh;
  private readonly lights: InstancedMesh;
  private readonly fade = new InstancedBufferAttribute(new Float32Array(MOST), 1);
  private readonly tint = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
  private readonly lifted = new InstancedBufferAttribute(new Float32Array(MOST), 1);
  private readonly glow = new InstancedBufferAttribute(new Float32Array(MOST), 1);
  private readonly near: Other[] = [];
  private readonly world: Pick<World, 'lightAt'>;

  constructor(world: Pick<World, 'lightAt'>) {
    this.world = world;
    const shape = somebodyGeometry();
    shape.setAttribute('aFade', this.fade);
    shape.setAttribute('aTint', this.tint);
    shape.setAttribute('aRaise', this.lifted);
    const wool = new MeshStandardMaterial({ roughness: 0.96, side: DoubleSide, vertexColors: true });
    wool.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aFade; attribute float aJacket; attribute vec3 aTint; attribute vec3 aUp; attribute float aRaise; varying float vFade; varying vec3 vTint;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvFade = aFade; transformed += aUp * aRaise; vTint = mix(vec3(1.), aTint, aJacket);',
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade; varying vec3 vTint;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint;')
        // The street's lamps are baked, so this light arrives through the instance colour.
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (.3 + .5 * max(dot(normal, (viewMatrix * vec4(.35, .85, .4, 0.)).xyz), 0.));',
        )
        // Grain instead of real transparency: no sorting, no extra pass
        .replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\nif (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= vFade) discard;',
        );
    };
    wool.customProgramCacheKey = () => 'others';
    this.bodies = new InstancedMesh(shape, applyReveal(wool, 'neutral', 0.1), MOST);
    const sheet = new PlaneGeometry(2, 2);
    sheet.setAttribute('aGlow', this.glow);
    this.lights = new InstancedMesh(
      sheet,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uLime: revealUniforms.uLime },
        vertexShader: /* glsl */ `
          attribute float aGlow; varying vec2 vF; varying float vG;
          void main() {
            vF = position.xy; vG = aGlow;
            vec4 c = modelViewMatrix * (instanceMatrix * vec4(0., 0., 0., 1.));
            // Far away it stays a small star, so a raised lantern can be seen down the whole street.
            c.xy += position.xy * (.26 + .3 * step(1.5, aGlow)) * max(1., -c.z / 22.);
            gl_Position = projectionMatrix * c;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uLime; varying vec2 vF; varying float vG;
          void main() {
            float r = length(vF);
            gl_FragColor = vec4(uLime * vG * (pow(clamp(1. - r, 0., 1.), 3.) * .5 + (1. - smoothstep(.05, .13, r)) * 1.8), 1.);
          }`,
      }),
      MOST,
    );
    this.bodies.count = this.lights.count = 0;
    this.bodies.frustumCulled = this.lights.frustumCulled = false;
    this.group.add(this.bodies, this.lights);
    this.group.visible = false;
  }

  /** x, z: my own place. Whoever stands closer than four metres fades, so nobody stands in your picture. */
  update(all: ReadonlyMap<number, Other>, x: number, z: number): void {
    this.group.visible = all.size > 0;
    if (all.size === 0) return;
    const { near } = this;
    near.length = 0;
    for (const o of all.values()) near.push(o);
    if (near.length > MOST) {
      near.sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z));
      near.length = MOST;
    }
    near.forEach((o, i) => {
      const seen = o.here * smoothstep(1.6, 4, Math.hypot(o.x - x, o.z - z));
      q.setFromAxisAngle(UP, o.yaw);
      this.bodies.setMatrixAt(i, m.compose(p.set(o.x, 0, o.z), q, one));
      const l = this.world.lightAt(o.x, 0.9, o.z);
      const w = (c: number) => clamp(0.12 + c * 0.9, 0, 1.6);
      this.bodies.setColorAt(i, color.setRGB(w(l.color[0]), w(l.color[1]), w(l.color[2])));
      const coat = JACKETS[Math.abs(o.id) % JACKETS.length] as Color;
      this.tint.setXYZ(i, coat.r, coat.g, coat.b);
      this.lifted.setX(i, o.raise);
      this.fade.setX(i, seen);
      p.set(
        lerp(PLAYER.lanternLow[0], PLAYER.lanternHigh[0], o.raise),
        lerp(PLAYER.lanternLow[1], PLAYER.lanternHigh[1], o.raise),
        lerp(PLAYER.lanternLow[2], PLAYER.lanternHigh[2], o.raise),
      ).applyQuaternion(q);
      this.lights.setMatrixAt(i, m.makeTranslation(o.x + p.x, p.y, o.z + p.z));
      this.glow.setX(i, seen * lerp(0.7, 2.2, o.raise));
    });
    this.bodies.count = this.lights.count = near.length;
    this.bodies.instanceMatrix.needsUpdate = this.lights.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
    this.fade.needsUpdate = this.glow.needsUpdate = this.tint.needsUpdate = this.lifted.needsUpdate = true;
  }
}
