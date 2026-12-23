import { CatmullRomCurve3, DoubleSide, FrontSide, Group, Mesh, MeshStandardMaterial, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlayerPose } from '../../shared/api.ts';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../../shared/math.ts';
import { applyReveal } from '../../shared/reveal.ts';
import { blob, glassRings } from './blob.ts';
import {
  ArmPart,
  COLORS,
  collarGeometry,
  HEAD_Y,
  HIP,
  hairGeometry,
  headGeometry,
  jacketGeometry,
  kurtaGeometry,
  LEG_X,
  legGeometry,
  REST,
  SHOULDER,
  shoeGeometry,
} from './figure.ts';
import { type LampUniforms, lampUniforms, lit, NOISE } from './lit.ts';

const RIM = /* glsl */ `
    if (gl_FrontFacing) {
      float edgeLit = pow(clamp(1. - abs(dot(normal, normalize(vViewPosition))), 0., 1.), 2.6);
      vec3 upV = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
      vec3 lampV = normalize((viewMatrix * vec4(uLampDir, 0.)).xyz);
      totalEmissiveRadiance += min(vec3(.5), edgeLit * (vec3(.08, .12, .21) * (.45 + .55 * max(dot(normal, upV), 0.)) + uLampColor * max(dot(normal, lampV) + .2, 0.)));
    }`;

/** Denim: a diagonal weave, darker in the seams, worn pale beside them, tan stitches in double rows. */
const DENIM = /* glsl */ `
  float twill = sin((cloth.x + cloth.y) * 520.) * .5 + .5;
  float fade = ltNoise(cloth * 7.) * .6 + ltNoise(cloth * 26.) * .4;
  diffuseColor.rgb *= .74 + fade * .42 + twill * .1;`;
const seamAt = `
  float seamAt(float d) { return smoothstep(.0042, .0016, abs(d)); }
  float stitchAt(float d, float along) { return smoothstep(.0026, .0011, abs(d)) * step(.36, fract(along * 58.)); }`;
const TAN = 'vec3(.62, .36, .12)';

const CLOTH = {
  jacket: /* glsl */ `
    vec2 cloth = vec2((vSkin.x - .5) * 1.22, vObj.y);
    ${DENIM}
    float side = abs(cloth.x);
    // Yoke across the shoulders, lowest in the middle of the back
    float yoke = vObj.y - .706 - .1 * min(side, .22);
    // Two long seams that run together towards the waist
    float panel = (side - .055 - (vObj.y - .47) * .18);
    float below = step(yoke, 0.) * step(.476, vObj.y);
    float waist = vObj.y - .476;
    float front = min(vSkin.x, 1. - vSkin.x) * 1.22;
    float dark = max(max(seamAt(yoke), seamAt(panel) * below), seamAt(waist));
    float worn = max(max(smoothstep(.03, .004, abs(yoke)), smoothstep(.022, .004, abs(panel)) * below), smoothstep(.022, .004, abs(waist)));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .03, worn * (.35 + .65 * fade) * .6);
    // Sun and rain on the shoulders
    diffuseColor.rgb *= 1. + .28 * smoothstep(.72, .8, vObj.y);
    diffuseColor.rgb *= 1. - .62 * dark;
    float thread = stitchAt(yoke + .009, cloth.x) + stitchAt(yoke + .0165, cloth.x + .004);
    thread += (stitchAt(panel - .009, cloth.y) + stitchAt(panel - .0165, cloth.y + .004)) * below;
    thread += stitchAt(waist + .009, cloth.x) + stitchAt(vObj.y - .434, cloth.x) + stitchAt(front - .014, cloth.y);
    // Two short tabs with a button at the sides of the waistband
    vec2 tab = abs(vec2(side - .18, vObj.y - .453)) - vec2(.034, .011);
    float edge = smoothstep(.0035, .0015, abs(max(tab.x, tab.y)));
    diffuseColor.rgb *= 1. - .4 * edge;
    diffuseColor.rgb = mix(diffuseColor.rgb, ${TAN}, clamp(thread, 0., 1.) * .85);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .33, .13), smoothstep(.0075, .0055, length(vec2(side - .16, vObj.y - .453))));
    if (!gl_FrontFacing) diffuseColor.rgb *= .35;`,
  collar: /* glsl */ `
    vec2 cloth = vec2(vSkin.x * .8, vSkin.y * .16);
    ${DENIM}
    diffuseColor.rgb *= 1.12;
    diffuseColor.rgb = mix(diffuseColor.rgb, ${TAN}, stitchAt((vSkin.y - .6) * .16, cloth.x) * .85);`,
  sleeve: /* glsl */ `
    vec2 cloth = vec2(vSkin.x * .5, vSkin.y * .3);
    ${DENIM}
    float top = (vSkin.y - .1) * .3;
    float cuff = (vSkin.y - .88) * .3;
    diffuseColor.rgb *= 1. - .55 * max(seamAt(top), seamAt(cuff));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.4 + .02, smoothstep(.02, .004, abs(top)) * fade * .6);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${TAN}, clamp(stitchAt(top - .009, cloth.x) + stitchAt(cuff - .008, cloth.x) + stitchAt(cuff - .028, cloth.x), 0., 1.) * .85);`,
  kurta: /* glsl */ `
    vec2 cloth = vec2(vSkin.x * 1.2, vObj.y);
    diffuseColor.rgb *= .82 + .2 * ltNoise(cloth * 9.) + .05 * sin(cloth.x * 700.) * sin(cloth.y * 700.);
    // Slits at both sides and a stitched hem
    float slit = abs(abs(vSkin.x - .5) - .25) * 1.2;
    diffuseColor.rgb *= 1. - .75 * smoothstep(.005, .002, slit) * step(vObj.y, .41);
    diffuseColor.rgb *= 1. - .3 * smoothstep(.0025, .001, abs(vObj.y - .342));
    diffuseColor.rgb *= mix(.8, 1., smoothstep(.32, .37, vObj.y));`,
  jeans: /* glsl */ `
    vec2 cloth = vec2(vSkin.x * .42, vObj.y);
    ${DENIM}
    float turned = step(vObj.y, -.316);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 2.1 + .02, turned);
    // Worn paler at the back of the knee, seam on the outside
    diffuseColor.rgb *= 1. + .5 * smoothstep(.1, 0., abs(vObj.y + .17)) * fade;
    diffuseColor.rgb = mix(diffuseColor.rgb, ${TAN} * .7, stitchAt((abs(vSkin.x - .5) - .25) * .42, cloth.y) * .7);`,
  sneaker: /* glsl */ `
    float sole = step(vObj.y, -.404);
    diffuseColor.rgb *= .86 + .16 * ltNoise(vObj.xz * 50.);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74, .7, .62), sole);
    diffuseColor.rgb *= 1. - .5 * smoothstep(.004, .0015, abs(vObj.y + .404));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .47, .42), smoothstep(.0035, .0015, abs(vObj.y + .372)) * .6);`,
  // A painted face, like everybody else's here. Seen only when they look over the shoulder, or in other people.
  skin: /* glsl */ `
    diffuseColor.rgb *= .93 + .1 * ltNoise(vObj.xy * 40.);
    float faceSide = step(vObj.z, -.05) * step(-.11, vObj.y);
    vec2 e = vec2(abs(vObj.x) - .05, vObj.y - .004);
    float white = smoothstep(1.08, .95, length(e / vec2(.022, .0125))) * faceSide;
    float iris = smoothstep(1.1, .9, length(e / vec2(.0105, .0118))) * faceSide;
    float brow = smoothstep(.0055, .003, abs(vObj.y - .036 + 9. * (abs(vObj.x) - .05) * (abs(vObj.x) - .05))) * step(abs(abs(vObj.x) - .05), .026) * faceSide;
    float mouth = smoothstep(.0045, .0022, abs(vObj.y + .078 - 6. * vObj.x * vObj.x)) * step(abs(vObj.x), .03) * faceSide;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .63, .48), white);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02, .012, .008), max(iris, brow));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .035, .02), mouth);`,
  hair: /* glsl */ `
    float strand = ltNoise(vec2((vObj.x * 1.2 + vObj.z * .7) * 190., vObj.y * 26. + vObj.z * 14.));
    diffuseColor.rgb *= .5 + strand * 1.1;`,
  weave: /* glsl */ `
    {
      vec2 w = vObj.xy + vObj.z;
      float e = .004;
      float h = ltNoise(w * 90.);
      float facing = clamp(dot(normal, normalize(vViewPosition)) * 1.6, 0., 1.);
      normal = normalize(normal + (vec3(ltNoise((w + vec2(e, 0.)) * 90.) - h, ltNoise((w + vec2(0., e)) * 90.) - h, 0.)) * .16 * facing);
    }`,
} as const;

/** The pole bends over towards the body, so it stands clear outside and the lantern hangs where one can see it. */
const CROOK = 0.15;
const POLE = 1.2;
/** Raised, the lantern is held out to the side, clear of the head. */
export const SIDE = 0.08;

const a3 = new Vector3();
const b3 = new Vector3();
const UP = new Vector3(0, 1, 0);
const out = new Vector3();

export class Visitor {
  private readonly glass = glassRings();
  readonly group = new Group();
  readonly lamp: LampUniforms = lampUniforms();
  /** Tip of the staff in the visitor's own space. The lantern hangs below it. */
  readonly tip = new Vector3();
  private readonly body = new Group();
  private readonly legs: Group[] = [];
  private readonly staff: Mesh;
  private readonly head = new Group();
  private readonly arms = { left: [new ArmPart('sleeve'), new ArmPart('forearm')], right: [new ArmPart('sleeve'), new ArmPart('forearm')] };
  private readonly hands: Mesh[] = [];
  private readonly move = { uDrag: { value: new Vector3() }, uBreath: { value: 0 }, uLift: { value: 0 } };
  /** The pieces, for the tests. */
  readonly parts: { arms: { left: [Mesh, Mesh]; right: [Mesh, Mesh] }; hands: [Mesh, Mesh]; legs: readonly Group[]; pole: Mesh };
  private lastYaw = 0;
  private look = 0;
  private walked = 0;
  private idle = 0;
  private glance = 0;

  constructor() {
    const sway = /* glsl */ `
      float low = 1. - smoothstep(.3, .62, position.y);
      transformed += uDrag * low * .3;
      // The raised arm lifts the shoulder with it
      float pull = smoothstep(.07, .18, position.x) * smoothstep(.5, .76, position.y) * (1. - smoothstep(.8, .85, position.y));
      transformed.y += .032 * pull * uLift;
      transformed.xz *= 1. + uBreath * smoothstep(.48, .62, position.y) * (1. - smoothstep(.76, .84, position.y));`;
    /** @param shaded the cloth brings the depth of its folds along */
    const paint = (
      color: string,
      look: string,
      o: { sway?: boolean; both?: boolean; shaded?: boolean; cap?: number; rough?: number; rim?: boolean } = {},
    ) =>
      applyReveal(
        lit(
          new MeshStandardMaterial({
            color,
            roughness: o.rough ?? 0.9,
            side: o.both ? DoubleSide : FrontSide,
            vertexColors: o.shaded ?? false,
          }),
          this.lamp,
          {
            ...(o.sway
              ? { uniforms: this.move, vertexHead: 'uniform float uLift; uniform vec3 uDrag; uniform float uBreath;', vertex: sway }
              : {}),
            head: NOISE + seamAt,
            color: look,
            normal: CLOTH.weave,
            // Right beside the lantern a colour still has to look like that colour.
            cap: o.cap ?? 0.5,
            emissive: o.rim === false ? '' : RIM,
            wrap: 0.24,
          },
        ),
        'neutral',
        0,
      );
    const add = (to: Group, mesh: Mesh): Mesh => {
      mesh.castShadow = true;
      to.add(mesh);
      return mesh;
    };
    const denim = { sway: true, both: true, shaded: true, cap: 0.6 };
    add(this.body, new Mesh(kurtaGeometry(), paint(COLORS.kurta, CLOTH.kurta, { sway: true, shaded: true, cap: 0.8 })));
    add(this.body, new Mesh(jacketGeometry(), paint(COLORS.denim, CLOTH.jacket, denim)));
    add(this.body, new Mesh(collarGeometry(), paint(COLORS.denim, CLOTH.collar, { both: true, cap: 0.42 })));

    const skin = paint(COLORS.skin, CLOTH.skin, { rough: 0.6, cap: 0.7 });
    const hairy = paint(COLORS.hair, CLOTH.hair, { rough: 0.62, cap: 0.22, rim: false });
    this.head.position.set(0, HEAD_Y, 0);
    add(this.head, new Mesh(headGeometry(), skin));
    add(this.head, new Mesh(hairGeometry(), hairy));
    this.body.add(this.head);

    const sleeve = paint(COLORS.denim, CLOTH.sleeve, { cap: 0.6 });
    const bareSkin = paint(COLORS.skin, '', { rough: 0.6, cap: 0.7 });
    const limb = ([cloth, arm]: readonly ArmPart[]): [Mesh, Mesh] => {
      const pair: [Mesh, Mesh] = [new Mesh((cloth as ArmPart).geometry, sleeve), new Mesh((arm as ArmPart).geometry, bareSkin)];
      for (const m of pair) add(this.group, m).frustumCulled = false;
      return pair;
    };
    const arms = { left: limb(this.arms.left), right: limb(this.arms.right) };

    const jeans = paint(COLORS.jeans, CLOTH.jeans, { cap: 0.4 });
    const sneaker = paint(COLORS.sneakers, CLOTH.sneaker, { rough: 0.7, cap: 0.85 });
    for (const x of [-1, 1]) {
      const leg = new Group();
      add(leg, new Mesh(legGeometry(), jeans));
      // Feet turned out a little: nobody stands like a tin soldier.
      add(leg, new Mesh(shoeGeometry(), sneaker)).rotation.y = -x * 0.2;
      leg.position.set(x * LEG_X, HIP, 0);
      this.legs.push(leg);
      this.group.add(leg);
    }

    const bare = applyReveal(
      lit(new MeshStandardMaterial({ color: '#6b4c33', roughness: 0.7 }), this.lamp, {
        head: NOISE,
        color: 'diffuseColor.rgb *= .6 + .7 * ltNoise(vec2(vSkin.x * 60., vSkin.y * 9.));',
        cap: 0.85,
      }),
      'neutral',
      0,
    );
    // Straight up from the origin, crooked like a branch. The top bends over to hold the lantern.
    const curve = new CatmullRomCurve3(
      [
        [0, 0, 0],
        [-0.012, 0.28, 0.01],
        [0.012, 0.56, -0.008],
        [-0.014, 0.84, 0.01],
        [-0.004, 1.06, 0.02],
        [-0.012, 1.19, 0.016],
        [-0.065, 1.252, 0.004],
        [-0.12, 1.244, -0.008],
        [-CROOK, POLE, -0.02],
      ].map(([x, y, z]) => new Vector3(x, y, z)),
    );
    this.staff = new Mesh(new TubeGeometry(curve, 40, 0.0155, 7), bare);
    this.staff.castShadow = true;
    this.group.add(this.staff);

    for (const x of [-1, 1]) {
      const part = (px: number, py: number, pz: number, sx: number, sy: number, sz: number) =>
        new SphereGeometry(1, 14, 10).scale(sx, sy, sz).translate(px, py, pz);
      const parts =
        x > 0
          ? [
              // A fist around the pole, which runs along its own Y: four fingers and a thumb across them
              part(0, 0, 0, 0.034, 0.045, 0.034),
              ...[0, 1, 2, 3].map((k) => part(0.006, 0.03 - k * 0.019, -0.012, 0.031, 0.0115, 0.031)),
              part(-0.02, 0.02, 0.018, 0.014, 0.026, 0.017),
            ]
          : [
              part(0, -0.02, 0, 0.026, 0.042, 0.034),
              part(0.012, -0.05, -0.004, 0.018, 0.03, 0.029),
              part(0.016, -0.018, -0.03, 0.012, 0.026, 0.012),
            ];
      // One piece per hand: every separate finger would be drawn again in the mirror.
      const hand = new Mesh(mergeGeometries(parts), bareSkin);
      this.hands.push(hand);
      this.group.add(hand);
    }
    this.group.add(this.body, blob(0.42, 0.4), this.glass.mesh);
    this.parts = { arms, hands: this.hands as [Mesh, Mesh], legs: this.legs, pole: this.staff };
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
      // The head follows a moment later, the hem hangs back.
      this.look = clamp(damp(this.look - turned, 0, 7, dt), -0.7, 0.7);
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
    const swing = Math.sin(beat) * amount * 0.62;
    // Both legs open like a pair of compasses, so the hips sink a little and the feet stay on the stones.
    const sink = (HIP - 0.03) * (1 - Math.cos(swing));
    body.position.y = -sink * 0.9;
    body.rotation.z = Math.sin(beat) * 0.022 * amount;
    body.rotation.x = -0.05 * amount;
    this.legs.forEach((leg, i) => {
      const side = i === 0 ? 1 : -1;
      leg.rotation.x = swing * side + (1 - amount) * (i === 0 ? 0.07 : -0.05);
      // The leg that comes forward leaves the ground
      leg.position.y = HIP - sink + Math.max(0, Math.cos(beat) * side) * 0.035 * amount;
    });
    // He looks where he goes, a moment before the body follows, and up when the lantern goes up.
    this.head.rotation.set(0.05 + 0.12 * pose.raise, this.look + this.glance * 1.05, -0.5 * body.rotation.z);
    move.uLift.value = pose.raise;
    move.uBreath.value = Math.sin(t * 1.7) * 0.012;

    // The pole ends right above the flame and stands outside of the body. Low, its foot trails behind; raised, it leaves the ground.
    const tip = this.tip.set(flame.x + SIDE * pose.raise, flame.y + hang, flame.z);
    const foot = a3.set(tip.x + CROOK + lerp(0.02, -0.03, pose.raise), 0, lerp(0.34, 0.02, pose.raise));
    // Keep the length: find the height of the foot.
    const flat = (tip.x + CROOK - foot.x) ** 2 + (tip.z + 0.02 - foot.z) ** 2;
    foot.y = tip.y - Math.sqrt(Math.max(0.2, POLE ** 2 - flat));
    this.staff.position.copy(foot);
    b3.set(tip.x + CROOK, tip.y, tip.z + 0.02)
      .sub(foot)
      .normalize();
    this.staff.quaternion.setFromUnitVectors(UP, b3);

    const [left, right] = this.hands as [Mesh, Mesh];
    right.position.copy(foot).addScaledVector(b3, lerp(0.64, 0.42, pose.raise));
    right.quaternion.copy(this.staff.quaternion);
    left.position.set(REST.left[0], REST.left[1] - sink, REST.left[2] - swing * 0.3);
    left.rotation.set(0.25 - swing * 0.6, 0, -0.1);

    for (const x of [-1, 1]) {
      const hand = x < 0 ? left : right;
      a3.set(x * SHOULDER[0], SHOULDER[1] + (x > 0 ? 0.03 * pose.raise : 0), SHOULDER[2]).applyEuler(body.rotation);
      a3.y += body.position.y;
      // The sleeve ends at the wrist, a little before the hand.
      b3.copy(hand.position);
      if (x > 0) b3.lerp(a3, 0.05);
      out.set(x * 0.35, -0.75, x > 0 ? 0.55 - 0.35 * pose.raise : 0.7);
      for (const part of x < 0 ? this.arms.left : this.arms.right) part.lay(a3, b3, out);
    }
  }
}
