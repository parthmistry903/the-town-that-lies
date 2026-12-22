import {
  AdditiveBlending,
  Color,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { LIE_IDS, type LieId } from '../../shared/ids.ts';
import { applyReveal, revealUniforms } from '../../shared/reveal.ts';
import { COLOR } from '../../shared/tokens.ts';

/** Where the small oil lamp of each found lie burns. On the ground or on the step, a little in front of it, out of the way. */
const SPOTS: Readonly<Record<Exclude<LieId, 'moon'>, readonly [number, number, number]>> = {
  sign: [1.95, 0, -4.3],
  heir: [3.62, 0.45, -23.85],
  loan: [3.62, 0.45, -27.75],
  coins: [-2.3, 1.0, -32.45],
  ink: [1.45, 0, -39.6],
  twins: [2.05, 0.45, -44.5],
  street: [2.4, 0, -58.4],
  face: [4.55, 0, -69.05],
};
const IDS = LIE_IDS.filter((id): id is Exclude<LieId, 'moon'> => id !== 'moon');

/** Clay lamps that burn lime. They stay lit: what was found stays found. */
export class Marks {
  readonly group = new Group();
  private readonly bowls: InstancedMesh;
  private readonly flames: InstancedMesh;
  private readonly uniforms = { uTime: { value: 0 }, uLime: revealUniforms.uLime, uPale: { value: new Color(COLOR.limePale) } };

  constructor() {
    const profile: readonly (readonly [number, number])[] = [
      [0, 0],
      [0.03, 0],
      [0.052, 0.014],
      [0.062, 0.032],
      [0.056, 0.032],
      [0.04, 0.02],
      [0, 0.016],
    ];
    this.bowls = new InstancedMesh(
      new LatheGeometry(
        profile.map(([x, y]) => new Vector2(x, y)),
        16,
      ),
      applyReveal(
        new MeshStandardMaterial({ color: COLOR.terracotta, roughness: 0.85, emissive: '#2c3a08', emissiveIntensity: 0.7 }),
        'neutral',
        0.1,
      ),
      IDS.length,
    );
    this.flames = new InstancedMesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          varying vec2 vF; varying float vSeed;
          void main() {
            vF = position.xy;
            vec4 c = modelViewMatrix * (instanceMatrix * vec4(0., 0., 0., 1.));
            float s = length(instanceMatrix[0].xyz);
            vSeed = instanceMatrix[3].z;
            c.xy += position.xy * .3 * s;
            gl_Position = projectionMatrix * c;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uLime; uniform vec3 uPale; varying vec2 vF; varying float vSeed;
          void main() {
            float t = uTime + vSeed;
            vec2 p = vF * vec2(9., 7.);
            p.x += sin(t * 5.1 + p.y * 2.) * .07 * max(p.y, 0.);
            float w = .5 * sqrt(clamp((p.y + .1) * 3., 0., 1.)) * clamp(1.15 - p.y, 0., 1.);
            float body = (1. - smoothstep(w * .5, w + .02, abs(p.x))) * step(-.1, p.y) * step(p.y, 1.15);
            float halo = pow(clamp(1. - length(vF), 0., 1.), 3.2) * (.3 + .03 * sin(t * 9.));
            gl_FragColor = vec4(mix(uLime, uPale, body * .7) * body * 2.6 + uLime * halo, 1.);
          }`,
      }),
      IDS.length,
    );
    this.flames.frustumCulled = this.bowls.frustumCulled = false;
    this.group.add(this.bowls, this.flames);
    this.set([]);
  }

  set(found: readonly LieId[]): void {
    const m = new Matrix4();
    const p = new Vector3();
    let n = 0;
    for (const id of IDS) {
      if (!found.includes(id)) continue;
      p.set(...SPOTS[id]);
      this.bowls.setMatrixAt(n, m.makeTranslation(p.x, p.y, p.z));
      this.flames.setMatrixAt(n, m.makeTranslation(p.x, p.y + 0.055, p.z));
      n++;
    }
    this.bowls.count = this.flames.count = n;
    this.bowls.instanceMatrix.needsUpdate = this.flames.instanceMatrix.needsUpdate = true;
    this.group.visible = n > 0;
  }

  update(t: number): void {
    this.uniforms.uTime.value = t;
  }
}
