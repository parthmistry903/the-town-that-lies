import {
  AdditiveBlending,
  type BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, smoothstep } from '../../shared/math.ts';
import { applyReveal, BEAM } from '../../shared/reveal.ts';
import { COLOR } from '../../shared/tokens.ts';
import { type LampUniforms, lit, NOISE } from '../characters/lit.ts';
import { tinted } from '../characters/pole.ts';

/** The lantern is a little too big for its owner. It is the one thing everybody must see. */
export const LANTERN_SIZE = 1.36;
const SIZE = LANTERN_SIZE;
/** From the hook down to the flame, in the lantern's own measure and in the street's. */
const DROP = 0.27;
export const HANG = DROP * SIZE;
const RAD = Math.PI / 180;
const LIME = new Color(COLOR.lime);
const PALE = new Color(COLOR.limePale);
const WARM = new Color(COLOR.lamp);
const WARM_PALE = new Color('#FFF0D2');

const BLACK = '#2a2b30';
const BRASS = '#b08537';

/**
 * A hurricane lantern, the Indian fanas: a tank for the oil, two side tubes, a hood, a wire handle on a short chain.
 * Black metal, brass where hands have worn it. Origin at the hook, the flame sits at y = -DROP.
 */
export const lanternGeometry = (sides = 20): BufferGeometry => {
  const f = -DROP;
  const lathe = (points: readonly (readonly [number, number])[]) =>
    new LatheGeometry(
      points.map(([x, y]) => new Vector2(x, f + y)),
      sides,
    );
  const wire = (points: readonly (readonly [number, number])[], thick: number, steps: number) =>
    new TubeGeometry(
      new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, f + y, 0))),
      Math.round((steps * sides) / 20),
      thick,
      Math.max(4, Math.round(sides / 3)),
    );
  const ring = (radius: number, thick: number, y: number) =>
    new TorusGeometry(radius, thick, Math.max(4, Math.round(sides / 3)), sides).rotateX(Math.PI / 2).translate(0, f + y, 0);
  const black = [
    // Tank with a rolled foot
    lathe([
      [0, -0.094],
      [0.05, -0.094],
      [0.055, -0.088],
      [0.052, -0.083],
      [0.062, -0.076],
      [0.064, -0.056],
      [0.055, -0.043],
      [0.03, -0.037],
      [0, -0.036],
    ]),
    // Hood: a collar over the glass, a waist with air holes, a small hat
    lathe([
      [0.038, 0.076],
      [0.043, 0.079],
      [0.044, 0.088],
      [0.032, 0.097],
      [0.029, 0.112],
      [0.04, 0.116],
      [0.041, 0.121],
      [0.022, 0.133],
      [0.008, 0.137],
      [0, 0.138],
    ]),
    ...[-1, 1].map((x) =>
      wire(
        [
          [x * 0.052, -0.07],
          [x * 0.072, -0.055],
          [x * 0.077, -0.01],
          [x * 0.075, 0.05],
          [x * 0.064, 0.092],
          [x * 0.034, 0.105],
        ],
        0.0062,
        18,
      ),
    ),
    // Wire guard around the glass
    ring(0.0545, 0.0016, 0.03),
    wire(
      [
        [-0.074, 0.06],
        [-0.066, 0.13],
        [-0.036, 0.185],
        [0, 0.205],
        [0.036, 0.185],
        [0.066, 0.13],
        [0.074, 0.06],
      ],
      0.0022,
      22,
    ),
  ];
  const brass = [
    // Burner, the caps of tank and hood, and the short chain
    lathe([
      [0.034, -0.039],
      [0.036, -0.03],
      [0.026, -0.022],
      [0.012, -0.012],
      [0.006, -0.012],
    ]),
    ring(0.0415, 0.0026, 0.0765),
    ring(0.0635, 0.002, -0.066),
    new CylinderGeometry(0.011, 0.011, 0.012, Math.max(6, sides / 2)).translate(0.04, f - 0.041, 0),
    ...[0, 1, 2, 3].map((k) =>
      new TorusGeometry(0.0095, 0.0024, 5, Math.max(6, sides / 2))
        .scale(0.75, 1, 1)
        .rotateY((k % 2) * (Math.PI / 2))
        .translate(0, -0.008 - k * 0.0155, 0),
    ),
  ];
  return mergeGeometries([...black.map((g) => tinted(g, BLACK)), ...brass.map((g) => tinted(g, BRASS))]);
};

const glassGeometry = (): BufferGeometry =>
  new LatheGeometry(
    [
      [0.034, -0.03],
      [0.041, -0.016],
      [0.0515, 0.012],
      [0.052, 0.03],
      [0.046, 0.052],
      [0.038, 0.068],
      [0.036, 0.08],
    ].map(([x, y]) => new Vector2(x, y)),
    24,
  ).translate(0, -DROP, 0);

/** Clear glass: only its edges, and one long gleam. */
const GLASS_VERT =
  'varying vec3 vN; varying vec3 vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }';
const GLASS_FRAG = /* glsl */ `
uniform vec3 uLime; uniform float uHot; varying vec3 vN; varying vec3 vV;
void main() {
  vec3 n = normalize(vN);
  float edge = pow(clamp(1. - abs(dot(n, normalize(vV))), 0., 1.), 3.);
  float gleam = smoothstep(.09, .02, abs(n.x + .5)) * .35;
  gl_FragColor = vec4(uLime * (edge * .2 + gleam * .16) * uHot + vec3(.07, .09, .1) * (edge + gleam), 1.);
}`;

const cone = (): BufferGeometry => {
  // A cone along -Z, radius 1 at z = -1, so the shader can shape it freely.
  const sides = 40;
  const rows = 12;
  const pos: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rows; r++)
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      pos.push(Math.cos(a), Math.sin(a), -((r / rows) ** 1.5));
    }
  for (let r = 0; r < rows; r++)
    for (let s = 0; s < sides; s++) {
      const a = r * (sides + 1) + s;
      index.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1);
    }
  const g = new PlaneGeometry();
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
};

const FLAME_FRAG = /* glsl */ `
uniform float uTime; uniform float uHot; uniform float uCalm; uniform vec3 uLime; uniform vec3 uPale;
varying vec2 vF;
${NOISE}
void main() {
  vec2 p = vF; // x -1..1, y 0..1
  float wild = 1. - uCalm;
  float n = ltNoise(vec2(p.x * 1.6 + 7., p.y * 2.4 - uTime * 2.6)) - .5;
  float n2 = ltNoise(vec2(p.x * 4., p.y * 5. - uTime * 4.8)) - .5;
  p.x += (n * .55 + n2 * .22) * p.y * wild;
  // A drop: round below, a long tip above
  float w = .56 * pow(clamp(p.y / .24, 0., 1.), .5) * pow(clamp(1. - p.y, 0., 1.), .85) * 1.25;
  float d = abs(p.x) / max(w, 1e-3);
  float body = 1. - smoothstep(.45, 1., d);
  body *= smoothstep(0., .05, p.y) * (1. - smoothstep(.88, 1., p.y));
  float heart = (1. - smoothstep(.0, .75, d)) * (1. - smoothstep(.35, .85, p.y));
  vec3 c = mix(uLime, uPale, heart * .8) * (1.1 + heart * 1.5) * uHot;
  gl_FragColor = vec4(c * body, body);
}`;

const HALO_FRAG = /* glsl */ `
uniform float uHot; uniform vec3 uLime; uniform float uSize;
varying vec2 vF;
void main() {
  float r = length(vec2(vF.x, vF.y * 2. - 1.));
  float g = pow(clamp(1. - r, 0., 1.), 3.);
  gl_FragColor = vec4(uLime * g * .34 * uHot, 1.);
}`;

/** The sheet always turns to the camera around its own leaning axis. */
const FLAME_VERT = /* glsl */ `
uniform vec3 uLean; uniform vec2 uShape;
varying vec2 vF;
void main() {
  vF = vec2(position.x, position.y);
  vec3 root = (modelMatrix * vec4(0., 0., 0., 1.)).xyz;
  vec3 axis = normalize(vec3(0., 1., 0.) + uLean);
  vec3 side = normalize(cross(axis, cameraPosition - root));
  // It bends: the foot stays, the tip goes
  vec3 up = mix(vec3(0., 1., 0.), axis, smoothstep(0., .6, position.y));
  vec3 w = root + side * position.x * uShape.x + up * (position.y - .12) * uShape.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;

const HALO_VERT = /* glsl */ `
uniform float uSize;
varying vec2 vF;
void main() {
  vF = position.xy;
  vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
  c.xy += vec2(position.x, position.y * 2. - 1.) * uSize;
  c.z += .08;
  gl_Position = projectionMatrix * c;
}`;

const CONE_VERT = /* glsl */ `
uniform vec2 uCone; // length, tan of the angle
varying vec3 vW; varying vec3 vN; varying float vD;
void main() {
  float z = -position.z;
  vD = z;
  vec3 p = vec3(position.xy * (.02 + z * uCone.x * uCone.y), -z * uCone.x);
  vec4 w = modelMatrix * vec4(p, 1.);
  vW = w.xyz;
  vN = mat3(modelMatrix) * normalize(vec3(position.xy, uCone.y));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const CONE_LENGTH = BEAM.range * 0.82;
const CONE_FRAG = /* glsl */ `
uniform float uRaise; uniform float uTime; uniform vec3 uLime;
varying vec3 vW; varying vec3 vN; varying float vD;
${NOISE}
void main() {
  vec3 v = normalize(cameraPosition - vW);
  // Thick in the middle, nothing at the outline: a volume, not a paper cone
  float soft = pow(clamp(abs(dot(normalize(vN), v)), 1e-4, 1.), 2.4);
  float far = pow(clamp(1. - vD, 0., 1.), 1.7);
  float near = smoothstep(0., .02, vD);
  float haze = .55 + .9 * ltNoise(vec2(vW.x * 1.3 + vW.z * .9 + uTime * .12, vW.y * 1.6 - uTime * .07));
  float close = smoothstep(.4, 1.6, distance(cameraPosition, vW));
  gl_FragColor = vec4(uLime * soft * far * near * haze * close * uRaise * .15, 1.);
}`;

const quad = (): BufferGeometry => new PlaneGeometry(2, 1, 4, 10).translate(0, 0.5, 0);
const ahead = new Vector3(0, 0, -1);

/** What the flame knows: which way the nearest hidden thing lies, and how close it is. */
export interface FlameSense {
  /** Towards the hidden thing, on the ground plane, unit length. */
  x: number;
  z: number;
  /** 0 nothing near, 1 right beside it. */
  pull: number;
  /** 1 at the last door: no lean, no flicker at all. */
  still: number;
  /** 1 where nothing is hidden: the lantern is an ordinary warm lamp. */
  plain: number;
}

export class Lantern {
  /** Put this at the hook of the staff, in the world. */
  readonly swing = new Group();
  readonly cone: Mesh;
  /** Where the flame really is: it swings with the lantern, and its light comes from here. */
  readonly burn = new Vector3();
  /** How far away the lit thing is. The haze ends in front of it: where it cut into a wall, its outline showed. */
  reach = 9;
  private readonly tint = new Color(COLOR.lime);
  private readonly pale = new Color(COLOR.limePale);
  private readonly lean = new Vector3();
  private readonly flameU = {
    uTime: { value: 0 },
    uHot: { value: 1 },
    uCalm: { value: 0 },
    uLime: { value: this.tint },
    uPale: { value: this.pale },
    uLean: { value: this.lean },
    uShape: { value: new Vector2(0.03, 0.08) },
    uSize: { value: 0.3 },
  };
  private readonly coneU = {
    uCone: { value: new Vector2(CONE_LENGTH, Math.tan(BEAM.outer * 0.92)) },
    uRaise: { value: 0 },
    uTime: { value: 0 },
    uLime: { value: this.tint },
  };
  private readonly last = new Vector3();
  private readonly bent = new Euler();
  private fresh = true;
  private vx = 0;
  private vz = 0;
  private ax = 0;
  private az = 0;
  private px = 0;
  private pz = 0;

  constructor(lamp: LampUniforms) {
    const metal = applyReveal(
      lit(new MeshStandardMaterial({ roughness: 0.42, metalness: 0.35, vertexColors: true }), lamp, {
        uniforms: { uHot: this.flameU.uHot, uTint: { value: this.tint } },
        head: `${NOISE}\nuniform float uHot; uniform vec3 uTint;`,
        // Black paint, rubbed through to the brass on the edges
        color: `float rub = ltNoise(vec2(vObj.x + vObj.z, vObj.y) * 90.) * ltNoise(vec2(vObj.z - vObj.x, vObj.y) * 41.);
          diffuseColor.rgb = mix(diffuseColor.rgb * (.8 + .4 * ltNoise(vObj.xy * 60.)), vec3(.32, .2, .06), smoothstep(.5, .62, rub) * .8);`,
        // The flame lights its own frame from inside.
        emissive: `vec3 toFlame = vec3(0., ${(-DROP + 0.02).toFixed(3)}, 0.) - vObj;
          totalEmissiveRadiance += (diffuseColor.rgb + .012) * uTint * .8 * uHot * .007 / (dot(toFlame, toFlame) + .0035);`,
        // The light sits inside this frame. It must stay black iron, not become a neon sign.
        cap: 0.2,
        wrap: 0.3,
      }),
      'neutral',
      0,
    );
    const frame = new Mesh(lanternGeometry(), metal);
    const sheet = (vertexShader: string, fragmentShader: string) =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        uniforms: this.flameU,
        vertexShader,
        fragmentShader,
      });
    const flame = new Mesh(quad(), sheet(FLAME_VERT, FLAME_FRAG));
    flame.position.y = -DROP;
    flame.renderOrder = 3;
    flame.frustumCulled = false;
    const halo = new Mesh(quad(), sheet(HALO_VERT, HALO_FRAG));
    halo.position.y = -DROP;
    halo.renderOrder = 2;
    halo.frustumCulled = false;
    const glass = new Mesh(glassGeometry(), sheet(GLASS_VERT, GLASS_FRAG));
    glass.renderOrder = 4;
    this.swing.add(frame, flame, halo, glass);
    this.swing.scale.setScalar(SIZE);

    this.cone = new Mesh(
      cone(),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        uniforms: this.coneU,
        vertexShader: CONE_VERT,
        fragmentShader: CONE_FRAG,
      }),
    );
    this.cone.frustumCulled = false;
    this.cone.renderOrder = 1;
  }

  /**
   * @param hook the end of the staff, in the world
   * @param dir direction of the beam
   */
  update(dt: number, t: number, hook: Vector3, dir: Vector3, raise: number, sense: Readonly<FlameSense>, calm: boolean): void {
    this.pendulum(dt, hook, raise, calm);
    this.tint.lerpColors(LIME, WARM, sense.plain);
    this.pale.lerpColors(PALE, WARM_PALE, sense.plain);
    this.swing.position.copy(hook);
    this.swing.rotation.set(this.ax, 0, this.az);
    this.burn
      .set(0, -HANG, 0)
      .applyEuler(this.bent.set(this.ax, 0, this.az))
      .add(hook);

    const u = this.flameU;
    u.uTime.value = t;
    u.uCalm.value = dt > 0 ? damp(u.uCalm.value, sense.still, 2.2, dt) : sense.still;
    const loose = 1 - u.uCalm.value;
    // A slightly nervous flame, most of all when it wants something.
    const nervous = Math.sin(t * 9.1) * 0.05 + Math.sin(t * 14.7 + 1.3) * 0.03;
    const strength = Math.tan(35 * RAD) * sense.pull * (1 + nervous * 1.6);
    const wx = (sense.x * strength + nervous * 0.35 - this.az * 0.5) * loose;
    const wz = (sense.z * strength + Math.sin(t * 7.3 + 2) * 0.02 + this.ax * 0.5) * loose;
    const k = dt > 0 ? 1 - Math.exp(-4.5 * dt) : 1;
    this.lean.x = lerp(this.lean.x, wx, k);
    this.lean.z = lerp(this.lean.z, wz, k);
    const flicker = 1 + (Math.sin(t * 11.3) * 0.05 + Math.sin(t * 23.1) * 0.03) * loose;
    u.uHot.value = lerp(1.25, 2.4, raise) * flicker;
    u.uShape.value.set(lerp(0.04, 0.05, raise), lerp(0.116, 0.134, raise));
    u.uSize.value = lerp(0.34, 0.46, raise);

    const c = this.coneU;
    c.uRaise.value = smoothstep(0, 1, raise);
    c.uTime.value = t;
    this.cone.visible = raise > 0.01;
    this.cone.position.copy(this.burn);
    this.cone.quaternion.setFromUnitVectors(ahead, dir);
    c.uCone.value.x = clamp(this.reach * 0.82, 1.2, CONE_LENGTH);
    c.uCone.value.y = Math.tan(BEAM.outer * 0.92 * clamp(raise, 0.05, 1));
  }

  /** A weight on a chain: every push of the hook makes it swing, heavy and calm. Held up high it comes to rest sooner. */
  private pendulum(dt: number, hook: Vector3, raise: number, calm: boolean): void {
    if (this.fresh || dt <= 0) {
      this.last.copy(hook);
      this.fresh = false;
      return;
    }
    const vx = (hook.x - this.last.x) / dt;
    const vz = (hook.z - this.last.z) / dt;
    this.last.copy(hook);
    const push = calm ? 0.1 : 1;
    // Teleports are not pushes.
    const jump = Math.abs(vx) + Math.abs(vz) > 20;
    const ix = jump ? 0 : clamp(vx - this.px, -1.2, 1.2) * push;
    const iz = jump ? 0 : clamp(vz - this.pz, -1.2, 1.2) * push;
    this.px = jump ? 0 : vx;
    this.pz = jump ? 0 : vz;
    // Angle around X swings along Z, angle around Z swings along X.
    this.vx += iz * 1.25 - this.ax * 30 * dt;
    this.vz += -ix * 1.25 - this.az * 30 * dt;
    const drag = Math.exp(-lerp(1.5, 3.4, raise) * dt);
    this.vx *= drag;
    this.vz *= drag;
    this.ax = clamp(this.ax + this.vx * dt, -0.5, 0.5);
    this.az = clamp(this.az + this.vz * dt, -0.5, 0.5);
  }
}
