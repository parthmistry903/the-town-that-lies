import { DoubleSide, FrontSide, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { PlayerPose } from '../../shared/api.ts';
import { angleDelta, clamp, damp, smoothstep } from '../../shared/math.ts';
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
import { carry, fistGeometry, held, openHandGeometry, POLE_LOOK, poleGeometry } from './pole.ts';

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
    // The jaw throws a little shadow on the neck
    float neck = step(length(vObj.xz - vec2(0., .016)), .067) * step(vObj.y, -.1);
    diffuseColor.rgb *= 1. - .5 * neck * smoothstep(-.215, -.15, vObj.y);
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

const a3 = new Vector3();
const b3 = new Vector3();
const bob = new Vector3();
const out = new Vector3();

export class Visitor {
  private readonly glass = glassRings();
  readonly group = new Group();
  readonly lamp: LampUniforms = lampUniforms();
  private readonly holds = held();
  /** End of the hook in the visitor's own space. The lantern hangs below it. */
  readonly tip = this.holds.tip;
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

    this.staff = add(this.group, new Mesh(poleGeometry(), paint('#ffffff', POLE_LOOK, { shaded: true, rough: 0.6, cap: 0.55 })));
    for (const shape of [openHandGeometry(), fistGeometry()]) this.hands.push(add(this.group, new Mesh(shape, bareSkin)));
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

    // Every step shakes the hook a little.
    bob.set(Math.sin(beat) * 0.013, Math.abs(Math.sin(beat)) * 0.012 - 0.006, Math.cos(beat * 2) * 0.012).multiplyScalar(amount);
    carry(flame, hang, pose.raise, this.holds, bob);
    this.staff.position.copy(this.holds.foot);
    this.staff.quaternion.copy(this.holds.turn);
    const [left, right] = this.hands as [Mesh, Mesh];
    right.position.copy(this.holds.hand);
    right.quaternion.copy(this.holds.turn);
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
