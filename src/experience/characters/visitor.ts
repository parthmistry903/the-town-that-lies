import {
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { PlayerPose } from '../../shared/api.ts';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../../shared/math.ts';
import { applyReveal } from '../../shared/reveal.ts';
import { blob, glassRings } from './blob.ts';
import { type LampUniforms, lampUniforms, lit, NOISE } from './lit.ts';

/**
 * The visitor: short, broad, woollen. An indigo shawl with a red end laid over the head, a crooked staff, a brass lantern.
 * Faces north (-Z), feet on y = 0. Only darkness inside the hood.
 */
export const HEIGHT = 1.25;

/** Shape of the shawl from the hem up: height, half width, half depth, how far the middle leans back. */
const ROWS: readonly (readonly [y: number, w: number, d: number, back: number])[] = [
  [0.075, 0.405, 0.365, 0.05],
  [0.13, 0.385, 0.345, 0.045],
  [0.24, 0.365, 0.33, 0.035],
  [0.42, 0.345, 0.305, 0.025],
  [0.6, 0.318, 0.272, 0.018],
  [0.74, 0.332, 0.255, 0.012],
  [0.835, 0.322, 0.228, 0.01],
  [0.895, 0.2, 0.192, 0.012],
  [0.96, 0.194, 0.206, 0.016],
  [1.04, 0.19, 0.214, 0.024],
  [1.12, 0.176, 0.206, 0.036],
  // Round on top, always: a shawl laid over a head. Never pointed and never white.
  [1.18, 0.145, 0.172, 0.05],
  [1.222, 0.103, 0.125, 0.062],
  [1.243, 0.052, 0.065, 0.072],
  // Closed. A hole here shows as a dark star from above.
  [1.25, 0.0004, 0.0004, 0.078],
];
/** Dark on purpose, see DECISIONS.md. */
export const WOOL_COLOR = '#1f2c57';
const SIDES = 48;

const rowAt = (v: number, i: 0 | 1 | 2 | 3): number => {
  const f = v * (ROWS.length - 1);
  const k = Math.min(ROWS.length - 2, Math.floor(f));
  const t = f - k;
  const p = (n: number) => (ROWS[clamp(n, 0, ROWS.length - 1)] as readonly number[])[i] as number;
  // Catmull-Rom, so the few rows become one soft line.
  const [a, b, c, d] = [p(k - 1), p(k), p(k + 1), p(k + 2)];
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
};

/**
 * The end of the shawl, thrown over the left shoulder: 1 where it lies, 0 elsewhere. Its edge runs from the right hip
 * up to the left shoulder. The shader below draws the same line in colour.
 */
const thrown = (u: number, y: number): number =>
  smoothstep(-0.012, 0.012, y - 0.47 - (u - 0.5) * 0.95) * smoothstep(0.905, 0.88, y) * smoothstep(0.1, 0.16, u);

/** One piece of cloth, open at the front: a dark oval for the face, edges that overlap a little further down. */
export const shawlGeometry = (rows = 44, sides = SIDES): BufferGeometry => {
  const pos: number[] = [];
  const uv: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const y = rowAt(v, 0);
    const w = rowAt(v, 1);
    const d = rowAt(v, 2);
    const back = rowAt(v, 3);
    // Half of the opening, as an angle. Widest at the eyes.
    const face = 0.92 * Math.exp(-(((y - 1.035) / 0.085) ** 2)) - 0.13 * smoothstep(0.98, 0.84, y);
    const loose = smoothstep(0.9, 0.05, y);
    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      // 0 is the front seam, PI the back.
      const a = lerp(face, Math.PI * 2 - face, u);
      const behind = 0.5 - 0.5 * Math.cos(a);
      const fold =
        (Math.sin(a * 7 + 0.6 + Math.sin(y * 4) * 0.5) * 0.034 + Math.sin(a * 11 + 2.1 + y * 2) * 0.017 + Math.sin(a * 4 - y * 3) * 0.02) *
          loose *
          (0.55 + behind * 0.8) +
        Math.sin(a * 5 + y * 9) * 0.004 * smoothstep(0.7, 0.95, y) * smoothstep(1.24, 1.1, y) +
        // Cloth gathers in the neck, and two folds run down the back of the head
        (Math.exp(-(((y - 0.925 - 0.012 * Math.cos(a)) / 0.017) ** 2)) * 0.02 +
          Math.exp(-(((y - 0.982 - 0.03 * Math.cos(a)) / 0.02) ** 2)) * 0.013) *
          behind +
        (Math.exp(-(((a - 2.7) / 0.16) ** 2)) + Math.exp(-(((a - 3.65) / 0.16) ** 2))) *
          0.011 *
          smoothstep(0.98, 1.06, y) *
          smoothstep(1.26, 1.16, y) +
        // Three heavy folds that run up to the shoulder with the staff
        (Math.exp(-(((a - 3.35 + (0.8 - y) * 1.15) / 0.17) ** 2)) * 0.078 +
          Math.exp(-(((a - 2.75 + (0.8 - y) * 0.75) / 0.13) ** 2)) * 0.055 -
          Math.exp(-(((a - 3.03 + (0.8 - y) * 0.95) / 0.12) ** 2)) * 0.05) *
          smoothstep(0.05, 0.25, y) *
          smoothstep(0.86, 0.72, y);
      // The rim of the hood is rolled outwards.
      const rim = Math.exp(-((Math.min(u, 1 - u) / 0.035) ** 2)) * smoothstep(0.88, 0.98, y) * smoothstep(1.24, 1.1, y);
      // Below the chin one edge lies over the other.
      const over = 0.07 * smoothstep(0.86, 0.97, u) * smoothstep(0.97, 0.84, y);
      const k = 1 + fold / w + rim * 0.12 + over + 0.075 * thrown(u, y);
      const lop = 0.02 * smoothstep(0.8, 1.2, y);
      // The hem hangs lower on the left.
      const hang = (0.022 * Math.sin(a + 0.4) + 0.012 * Math.sin(a * 3)) * smoothstep(0.35, 0.05, y);
      pos.push(
        Math.sin(a) * w * k + lop,
        y + fold * 0.6 * loose + hang + Math.sin(a) * 0.028 * smoothstep(0.55, 0.8, y) * smoothstep(0.98, 0.86, y),
        -Math.cos(a) * d * k + back,
      );
      uv.push(u, v);
      // Deep folds keep the dark.
      const deep = clamp(1 + fold * 11, 0.22, 1.35) * lerp(0.75, 1, smoothstep(0.86, 0.95, Math.abs(y - 0.9) + 0.86));
      shade.push(deep, deep, deep);
    }
  }
  const n = sides + 1;
  for (let r = 0; r < rows; r++)
    for (let s = 0; s < sides; s++) {
      const a = r * n + s;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(shade, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

const WOOL = {
  head: `${NOISE}`,
  color: /* glsl */ `
    float girth = 2.35;
    vec2 cloth = vec2(vSkin.x * girth, vObj.y);
    float thread = sin(cloth.x * 520.) * sin(cloth.y * 560.);
    float patchy = ltNoise(cloth * 5.) * .6 + ltNoise(cloth * 17.) * .4;
    // Indigo, tied and dyed: small rings of undyed dots, as in Kutch
    vec2 g = cloth * 15. + vec2(0., .5 * step(1., mod(floor(cloth.x * 15.), 2.)));
    vec2 q = fract(g) - .5;
    float ring = abs(length(q) - .27);
    float knots = smoothstep(.075, .035, ring) * step(.0, sin(atan(q.y, q.x) * 7.)) + smoothstep(.09, .05, length(q));
    // The other end of the cloth, madder red, over the left shoulder
    float line = vObj.y - .47 - (vSkin.x - .5) * .95;
    float over = step(0., line) * step(vObj.y, .895) * step(.13, vSkin.x);
    float border = step(0., line) * step(line, .045) * step(vObj.y, .895) * step(.13, vSkin.x);
    vec3 undyed = vec3(.66, .52, .33);
    diffuseColor.rgb = mix(diffuseColor.rgb, undyed, clamp(knots, 0., 1.) * .8 * (1. - over));
    vec3 madderRed = vec3(.33, .028, .02);
    diffuseColor.rgb = mix(diffuseColor.rgb, madderRed, over);
    float stripes = smoothstep(.0035, .0015, abs(fract(line * 9.) - .5) / 9.);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .33, .07), max(border * (.35 + .65 * step(.5, fract(cloth.x * 26.))), over * stripes * .7));
    diffuseColor.rgb *= .74 + patchy * .42 + thread * .05;
    // Two dark woven lines and, between them, a row of stitched triangles
    float band = step(.128, vObj.y) * step(vObj.y, .272);
    vec2 cell = vec2(fract(cloth.x * 12.) - .5, (vObj.y - .135) / .13);
    float tri = band * (1. - smoothstep(.0, .07, abs(cell.x) - (1. - cell.y) * .46)) * step(cell.y, 1.);
    float hollow = 1. - smoothstep(.0, .07, abs(cell.x) - (1. - cell.y) * .46 + .2);
    float stitched = .75 + .25 * step(.35, fract(vObj.y * 95.));
    float lines = smoothstep(.013, .009, abs(vObj.y - .108)) + smoothstep(.009, .006, abs(vObj.y - .288));
    vec3 maroon = vec3(.5, .035, .024);
    // A pale woven ground makes the pattern readable from far away
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .37, .22), band * .5);
    diffuseColor.rgb = mix(diffuseColor.rgb, maroon * stitched, clamp(tri * (1. - hollow * .8) + lines, 0., 1.) * .92);
    // A stitched seam down the back of the hood, and a red woven rim around the face
    float up = smoothstep(.93, .97, vObj.y);
    float seam = smoothstep(.0055, .0025, abs(vSkin.x - .5)) * (.45 + .55 * step(.4, fract(vObj.y * 60.)));
    float rimBand = smoothstep(.05, .044, min(vSkin.x, 1. - vSkin.x));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .07, .045), seam * up * .85);
    diffuseColor.rgb = mix(diffuseColor.rgb, maroon, rimBand * up * .9);
    // Wet and dusty at the hem, dark in the folds
    diffuseColor.rgb *= mix(.72, 1., smoothstep(.06, .3, vObj.y));
    if (!gl_FrontFacing) diffuseColor.rgb *= .1;`,
  normal: /* glsl */ `
    {
      vec2 w = vec2(vSkin.x * 2.35, vObj.y);
      float e = .004;
      float h = ltNoise(w * 60.) + ltNoise(w * 150.) * .5;
      float hx = ltNoise((w + vec2(e, 0.)) * 60.) + ltNoise((w + vec2(e, 0.)) * 150.) * .5;
      float hy = ltNoise((w + vec2(0., e)) * 60.) + ltNoise((w + vec2(0., e)) * 150.) * .5;
      // Less relief where the cloth turns away, or the outline sparkles
      float facing = clamp(dot(normal, normalize(vViewPosition)) * 1.6, 0., 1.);
      normal = normalize(normal + (vec3(hx - h, hy - h, 0.)) * .28 * facing);
    }`,
  // Loose fibres catch the light at the outline: moon from above, lamps from their side
  rim: /* glsl */ `
    if (gl_FrontFacing) {
      float edge = pow(clamp(1. - abs(dot(normal, normalize(vViewPosition))), 0., 1.), 2.6);
      vec3 upV = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
      vec3 lampV = normalize((viewMatrix * vec4(uLampDir, 0.)).xyz);
      totalEmissiveRadiance += min(vec3(.5), edge * (vec3(.08, .12, .21) * (.45 + .55 * max(dot(normal, upV), 0.)) + uLampColor * 1.0 * max(dot(normal, lampV) + .2, 0.)));
    }`,
} as const;

/** The staff bends over to the side, so the lantern hangs beside it and can be seen from behind. */
const CROOK = 0.17;
/** Raised, the lantern is held out to the side, clear of the hood. */
export const SIDE = 0.17;

const a3 = new Vector3();
const b3 = new Vector3();
const UP = new Vector3(0, 1, 0);

const elbow = new Vector3();
/** Lays a one metre long piece of cloth between two points. */
const stretch = (piece: Mesh, from: Vector3, to: Vector3, more: number): void => {
  b3.copy(to).sub(from);
  const long = b3.length();
  piece.position.copy(from);
  piece.scale.set(1, Math.max(0.05, long + more), 1);
  piece.quaternion.setFromUnitVectors(UP, b3.divideScalar(long || 1));
};

export class Visitor {
  private readonly glass = glassRings();
  readonly group = new Group();
  readonly lamp: LampUniforms = lampUniforms();
  /** Tip of the staff in the visitor's own space. The lantern hangs below it. */
  readonly tip = new Vector3();
  private readonly body = new Group();
  private readonly feet: Mesh[] = [];
  private readonly staff: Mesh;
  private readonly sleeve: Mesh;
  private readonly forearm: Mesh;
  private readonly joint: Mesh;
  private readonly hand: Mesh;
  private readonly move = { uDrag: { value: new Vector3() }, uHood: { value: 0 }, uBreath: { value: 0 }, uLift: { value: 0 } };
  private lastYaw = 0;
  private hood = 0;
  private walked = 0;
  private idle = 0;
  private glance = 0;

  constructor() {
    const sway = /* glsl */ `
      float low = 1. - smoothstep(0., .8, position.y);
      transformed += uDrag * low * low;
      // The raised arm lifts the cloth with it
      float pull = smoothstep(.1, .3, position.x) * smoothstep(.12, .7, position.y) * (1. - smoothstep(.82, .93, position.y));
      transformed += vec3(.035, .07, -.05) * pull * uLift;
      transformed.xz *= 1. + uBreath * smoothstep(.35, .75, position.y) * (1. - smoothstep(.8, .95, position.y));
      float ha = uHood * smoothstep(.84, 1., position.y);
      float hc = cos(ha), hs = sin(ha);
      transformed.xz = vec2(hc * transformed.x + hs * transformed.z, -hs * transformed.x + hc * transformed.z);`;
    const vertexHead = 'uniform float uLift; uniform vec3 uDrag; uniform float uHood; uniform float uBreath;';
    const wool = applyReveal(
      lit(new MeshStandardMaterial({ color: WOOL_COLOR, roughness: 0.96, side: DoubleSide, vertexColors: true }), this.lamp, {
        uniforms: this.move,
        vertexHead,
        vertex: sway,
        head: WOOL.head,
        color: WOOL.color,
        normal: WOOL.normal,
        cap: 0.92,
        emissive: WOOL.rim,
        wrap: 0.2,
      }),
      'neutral',
      0.1,
    );
    const shawl = new Mesh(shawlGeometry(), wool);
    shawl.castShadow = true;
    // Darkness under the hood. It hides the inside of the cloth completely.
    const dark = new Mesh(new SphereGeometry(1, 20, 16), new MeshBasicMaterial({ color: '#020203' }));
    dark.position.set(0.012, 1.035, 0.005);
    dark.scale.set(0.168, 0.165, 0.175);
    this.body.add(shawl, dark);

    const bare = applyReveal(
      lit(new MeshStandardMaterial({ color: '#6b4c33', roughness: 0.7 }), this.lamp, {
        head: NOISE,
        color: 'diffuseColor.rgb *= .6 + .7 * ltNoise(vec2(vSkin.x * 60., vSkin.y * 9.));',
        cap: 0.85,
      }),
      'neutral',
      0.1,
    );
    // Straight up from the origin, 1.45 m, crooked like a branch. The top bends over to hold the lantern.
    const curve = new CatmullRomCurve3(
      [
        [0, 0, 0],
        [0.018, 0.3, 0.012],
        [-0.014, 0.62, -0.008],
        [0.02, 0.95, 0.014],
        [0.006, 1.24, 0.03],
        [0.012, 1.4, 0.022],
        [0.075, 1.462, 0.004],
        [0.135, 1.452, -0.012],
        [CROOK, 1.405, -0.02],
      ].map(([x, y, z]) => new Vector3(x, y, z)),
    );
    this.staff = new Mesh(new TubeGeometry(curve, 40, 0.0155, 7), bare);
    this.staff.castShadow = true;

    const cuff = applyReveal(
      lit(new MeshStandardMaterial({ color: '#26356a', roughness: 0.96, side: DoubleSide }), this.lamp, {
        head: NOISE,
        color:
          'diffuseColor.rgb *= (.55 + .6 * ltNoise(vec2(vSkin.x * 16., vSkin.y * 3.))) * (gl_FrontFacing ? 1. : .12);\n          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .035, .024), smoothstep(.012, .008, abs(vObj.y - .93)) + smoothstep(.012, .008, abs(vObj.y - .87)));',
        emissive: WOOL.rim,
        cap: 0.92,
        wrap: 0.16,
      }),
      'neutral',
      0.1,
    );
    // From the shoulder (origin) along +Y, one metre long; stretched to the hand every frame.
    this.sleeve = new Mesh(new CylinderGeometry(0.098, 0.13, 1, 18, 8, true).translate(0, 0.5, 0), cuff);
    this.forearm = new Mesh(new CylinderGeometry(0.05, 0.1, 1, 18, 8, true).translate(0, 0.5, 0), cuff);
    this.joint = new Mesh(new SphereGeometry(0.103, 16, 12), cuff);
    this.sleeve.castShadow = this.forearm.castShadow = true;
    const skin = applyReveal(
      lit(new MeshStandardMaterial({ color: '#c08a60', roughness: 0.6 }), this.lamp, { wrap: 0.3, cap: 0.95 }),
      'neutral',
      0.1,
    );
    this.hand = new Mesh(new SphereGeometry(0.041, 12, 10).scale(1, 1.3, 1), skin);
    // Heels under the hem
    for (const x of [-1, 1]) {
      const foot = new Mesh(new SphereGeometry(1, 12, 8).scale(0.05, 0.036, 0.095), skin);
      foot.position.set(x * 0.115, 0.036, 0.2 - x * 0.03);
      foot.castShadow = true;
      this.feet.push(foot);
    }
    this.group.add(...this.feet, this.body, this.staff, this.sleeve, this.forearm, this.joint, this.hand, blob(0.62, 0.6), this.glass.mesh);
  }

  /** 1 while the ground under the feet is open. */
  onGlass(on: number): void {
    this.glass.set(on);
  }

  /** @param flame where the lantern's flame hangs, in the visitor's own space */
  update(dt: number, t: number, pose: Readonly<PlayerPose>, flame: Vector3, hang: number, lift = 0): void {
    const { group, body, move } = this;
    group.position.set(pose.x, lift, pose.z);
    group.rotation.y = pose.yaw;

    const turned = angleDelta(this.lastYaw, pose.yaw);
    this.lastYaw = pose.yaw;
    if (dt > 0) {
      // The hood follows a moment later, the hem hangs back.
      this.hood = clamp(damp(this.hood - turned, 0, 7, dt), -0.7, 0.7);
      this.walked += pose.speed * dt;
      this.idle = pose.speed > 0.1 || pose.raise > 0.05 ? 0 : this.idle + dt;
      // After standing still for a while: a look over the shoulder.
      const look = this.idle > 12 && (this.idle - 12) % 14 < 3.2 ? 1 : 0;
      this.glance = damp(this.glance, look, 2.5, dt);
      const drag = clamp(pose.speed / 5, 0, 1);
      const v = move.uDrag.value;
      v.x = damp(v.x, clamp((turned / dt) * 0.035, -0.12, 0.12), 6, dt);
      v.z = damp(v.z, drag * 0.17, 5, dt);
    }
    const stride = Math.PI / 0.62;
    const amount = smoothstep(0.2, 2.2, pose.speed);
    const beat = this.walked * stride;
    body.position.y = Math.abs(Math.sin(beat)) * 0.022 * amount;
    body.rotation.z = Math.sin(beat) * 0.028 * amount;
    body.rotation.x = -0.05 * amount;
    this.feet.forEach((f, i) => {
      const swing = Math.sin(beat + i * Math.PI) * amount;
      f.position.z = 0.2 + swing * 0.13;
      f.position.y = 0.036 + Math.max(0, Math.cos(beat + i * Math.PI)) * 0.05 * amount;
    });
    move.uHood.value = this.hood + this.glance * 1.25;
    move.uLift.value = pose.raise;
    move.uBreath.value = Math.sin(t * 1.7) * 0.012;

    // The staff ends right above the flame. Its foot trails behind when low and lifts when raised.
    const tip = this.tip.set(flame.x + SIDE * pose.raise, flame.y + hang, flame.z);
    const foot = a3.set(lerp(0.17, 0.4, pose.raise), 0, lerp(0.6, 0.1, pose.raise));
    // Keep the length: find the height of the foot.
    const flat = (tip.x - CROOK - foot.x) ** 2 + (tip.z + 0.02 - foot.z) ** 2;
    foot.y = tip.y - Math.sqrt(Math.max(0.2, 1.405 ** 2 - flat));
    this.staff.position.copy(foot);
    b3.set(tip.x - CROOK, tip.y, tip.z + 0.02)
      .sub(foot)
      .normalize();
    this.staff.quaternion.setFromUnitVectors(UP, b3);

    const grip = lerp(0.98, 0.6, pose.raise);
    this.hand.position.copy(foot).addScaledVector(b3, grip);
    this.hand.quaternion.copy(this.staff.quaternion);
    // Shoulder to elbow, elbow to hand: a bent arm under the cloth
    const bob = body.position.y;
    a3.set(0.17 + 0.03 * pose.raise, 0.75 + 0.04 * pose.raise + bob, 0);
    elbow.lerpVectors(a3, this.hand.position, 0.5);
    elbow.x += lerp(0.05, 0.13, pose.raise);
    elbow.y -= lerp(0.05, 0.1, pose.raise);
    elbow.z += 0.04;
    this.joint.position.copy(elbow);
    stretch(this.sleeve, a3, elbow, 0.05);
    stretch(this.forearm, elbow, this.hand.position, -0.02);
  }
}
