import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  ShaderMaterial,
  type Texture,
  Vector3,
} from 'three';
import type { World } from '../../shared/api.ts';
import type { CastId } from '../../shared/ids.ts';
import { CAST, FOCUS } from '../../shared/layout.ts';
import { damp, lerp, smoothstep } from '../../shared/math.ts';
import { applyReveal, markMesh, REVEAL_GLSL, revealAt, revealUniforms } from '../../shared/reveal.ts';
import { COLOR } from '../../shared/tokens.ts';
import { blob } from './blob.ts';
import { ghostMesh } from './ghost.ts';
import { lacquer, limb, Person } from './kit.ts';
import { type LampUniforms, lampUniforms, lit, sampleLamps } from './lit.ts';
import { heir, postman, SELLER_SHOULDER, seller, TEA_SHOULDER, teaSeller, twin } from './people.ts';

interface Actor {
  id: CastId;
  root: Object3D;
  lamp: LampUniforms;
  update(dt: number, t: number, x: number, z: number): void;
}

const FRONT = new Vector3();
const LOAN = new Vector3(...FOCUS.loan);

/** Small turns of the body towards the composed picture. */
const TURN: Partial<Record<CastId, number>> = { seller: 0.62, postman: -0.1 };

/** Every person in the street. Built once, moved a little every frame. */
export class Cast {
  readonly group = new Group();
  private readonly actors: Actor[] = [];
  private readonly world: Pick<World, 'lightAt'>;
  private readonly scale: number;
  private eyeX = 0;
  private eyeZ = 0;
  private frame = 0;
  private lifted = 0;
  private lift = 0;
  private readonly postFace = { value: 0 };
  private postWish = 0;

  constructor(world: Pick<World, 'lightAt'>, low: boolean, only: readonly CastId[] | null = null) {
    this.world = world;
    this.scale = low ? 0.5 : 1;
    const make: Record<CastId, () => void> = {
      seller: () => this.addSeller(),
      heir: () => this.addHeir(),
      teaSeller: () => this.addTeaSeller(),
      twinA: () => this.addTwins(),
      twinB: () => {
        if (only && !only.includes('twinA')) this.addTwins();
      },
      postman: () => this.addPostman(),
    };
    for (const id of Object.keys(make) as CastId[]) if (!only || only.includes(id)) make[id]();
    for (const a of this.actors) this.light(a, 1);
  }

  /** The heir lifts the paper when somebody finally sees them. */
  heirFound(): void {
    this.lift = 1;
  }
  /** The postman's answer: 0 nobody, .5 a faint face, 1 a face. */
  setPostman(face: number): void {
    this.postWish = face;
  }

  /** x, z: the visitor. cx, cz: the camera. People look a little past the visitor, at you. */
  update(dt: number, t: number, vx: number, vz: number, cx = vx, cz = vz): void {
    this.eyeX = cx;
    this.eyeZ = cz;
    const x = lerp(vx, cx, 0.6);
    const z = lerp(vz, cz, 0.6);
    // Lamps change only while the intro lights them, so one person per frame is enough.
    this.frame++;
    if (this.actors.length > 0) this.light(this.actors[this.frame % this.actors.length] as Actor, dt > 0 ? 0.5 : 1);
    for (const a of this.actors) {
      // Nobody looks at people who are far away or behind the camera.
      const d = Math.abs(a.root.position.z - vz);
      a.root.visible = d < 34;
      if (d < 22) a.update(dt, t, x, z);
    }
  }

  private light(a: Actor, ease: number): void {
    const [x, y, z] = CAST[a.id].pos;
    // Wet stone and pale walls throw light back. Faces must be read from where you stand, also with the lamp behind them.
    const post = a.id === 'postman';
    FRONT.set(this.eyeX - x, 1.1, this.eyeZ - z).normalize();
    sampleLamps(a.lamp, this.world, x, y + 1, z, ease, { gain: post ? 1.55 : 1, front: FRONT, mix: post ? 0.62 : 0.3 });
  }
  private place(o: Object3D, id: CastId): void {
    const { pos, yaw } = CAST[id];
    o.position.set(...pos);
    o.rotation.y = yaw + (TURN[id] ?? 0);
    this.group.add(o);
  }

  private addSeller(): void {
    const lamp = lampUniforms();
    const made = seller('lie', this.scale);
    const smile = made.paint.texture();
    const caught = seller('truth', this.scale).paint.texture();
    const he = new Person(made.parts, smile, lamp, 'neutral', 1.3);
    const arm = new Mesh(made.arm, lacquer(smile, lamp, 'neutral'));
    arm.castShadow = arm.receiveShadow = true;
    arm.position.set(...SELLER_SHOULDER);
    he.group.add(arm, blob(0.44, 0.44));
    this.place(he.group, 'seller');
    // Half a step aside: nobody may stand in front of the heir.
    he.group.position.x += 0.05;
    he.group.position.z += 0.32;
    const face = he.face.material as MeshStandardMaterial;
    const door = new Vector3(...FOCUS.heir);
    let drop = 0;
    this.actors.push({
      id: 'seller',
      root: he.group,
      lamp,
      update: (dt, t, x, z) => {
        // The light found what he did not mention: the hand sinks, the smile is gone, the eyes look away.
        const seen = Math.max(revealAt(door), revealAt(LOAN)) > 0.5;
        drop = dt > 0 ? damp(drop, seen ? 1 : 0, seen ? 5 : 1.6, dt) : seen ? 1 : 0;
        face.map = drop > 0.35 ? caught : smile;
        arm.rotation.set(-0.12 * drop, 0.12 * drop, -0.6 * drop + Math.sin(t * 1.5 + 1.3) * 0.02);
        he.update(dt, t, x, z);
      },
    });
  }

  private addHeir(): void {
    const made = heir(this.scale);
    const map = made.paint.texture();
    const root = new Group();
    const head = ghostMesh(made.parts.head, map);
    const arms = ghostMesh(made.arms, map);
    head.position.set(...made.parts.neck);
    root.add(ghostMesh(made.parts.body, map), head, arms);
    // A little larger than life: this is the person everybody left out.
    root.scale.set(1.28, 1.02, 1.28);
    head.scale.set(1.06, 1.16, 1.06);
    this.place(root, 'heir');
    // A step to the side, clear of the carved column.
    root.position.z -= 0.2;
    this.actors.push({
      id: 'heir',
      root,
      lamp: lampUniforms(),
      update: (dt, t, x, z) => {
        const to = Math.atan2(-(x - root.position.x), -(z - root.position.z)) - root.rotation.y;
        head.rotation.y = Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(to), Math.cos(to))));
        head.rotation.z = 0.09;
        head.rotation.x = -0.1 + Math.sin(t * 0.8) * 0.015;
        this.lifted = damp(this.lifted, this.lift, 1.6, dt);
        arms.position.y = this.lifted * 0.055 + Math.sin(t * 1.1) * 0.004;
        arms.rotation.x = this.lifted * 0.05;
      },
    });
  }

  private addTeaSeller(): void {
    const lamp = lampUniforms();
    const made = teaSeller(this.scale);
    const map = made.paint.texture();
    const he = new Person(made.parts, map, lamp, 'neutral', 2.1);
    const arm = markMesh(new Mesh(made.pour, lacquer(map, lamp, 'lie')), 'lie');
    arm.position.set(...TEA_SHOULDER);
    const left = markMesh(new Mesh(made.left, lacquer(map, lamp, 'lie')), 'lie');
    const one = markMesh(new Mesh(made.one, lacquer(map, lamp, 'truth')), 'truth');
    const leftTruth = markMesh(new Mesh(made.leftTruth, lacquer(map, lamp, 'truth')), 'truth');
    // A long thin arc of tea, from the spout to the glass
    const tea = new Mesh(
      new CylinderGeometry(0.0045, 0.003, 1, 6).translate(0, -0.5, 0),
      applyReveal(lit(new MeshStandardMaterial({ color: '#8a4a1c', roughness: 0.2 }), lamp), 'lie'),
    );
    he.group.add(arm, left, one, leftTruth, tea);
    he.group.add(blob(0.34, 0.34));
    this.place(he.group, 'teaSeller');
    const spout = new Vector3();
    this.actors.push({
      id: 'teaSeller',
      root: he.group,
      lamp,
      update: (dt, t, x, z) => {
        he.update(dt, t, x, z);
        // Every seven seconds: lift the kettle high, pour, come down again
        const c = t % 7;
        const up = smoothstep(0.4, 1.5, c) * (1 - smoothstep(4.2, 5.2, c));
        arm.rotation.set(-0.35 + up * 0.35, 0, 0);
        arm.position.y = TEA_SHOULDER[1] - 0.12 + up * 0.12;
        const flow = smoothstep(1.2, 1.5, c) * (1 - smoothstep(3.9, 4.2, c));
        spout.set(-0.025, 0.06, -0.28).applyEuler(arm.rotation).add(arm.position);
        tea.visible = flow > 0.02;
        tea.position.copy(spout);
        const fall = spout.y - 1.02;
        tea.scale.set(flow, Math.max(0.01, fall * Math.min(1, smoothstep(1.2, 1.45, c))), flow);
        const dx = -0.015 - spout.x;
        const dz = -0.325 - spout.z;
        tea.rotation.set(-Math.atan2(dz, fall), 0, Math.atan2(dx, fall));
      },
    });
  }

  /** These two change as whole people, not where the light happens to end: two different ones, or twice the same one. */
  private addTwins(): void {
    const lampA = lampUniforms();
    const lampB = lampUniforms();
    const lie = { value: 1 };
    const truth = { value: 0 };
    const same = twin('truth', this.scale);
    const map: Texture = same.paint.texture();
    const sit = (person: Person, id: CastId): Person => {
      person.group.add(blob(0.36, 0.34));
      this.place(person.group, id);
      return person;
    };
    const other = (who: 'a' | 'b', id: CastId, lamp: LampUniforms, seed: number): Person => {
      const made = twin(who, this.scale);
      return sit(new Person(made.parts, made.paint.texture(), lamp, 'neutral', seed, 'neutral', lie), id);
    };
    const a = other('a', 'twinA', lampA, 0.4);
    const b = other('b', 'twinB', lampB, 3.1);
    const ta = sit(new Person(same.parts, map, lampA, 'neutral', 5, 'neutral', truth), 'twinA');
    const tb = sit(new Person(same.parts, map, lampB, 'neutral', 5, 'neutral', truth), 'twinB');
    // One thread of light from paper to paper
    const [ax, ay, az] = CAST.twinA.pos;
    const [bx, , bz] = CAST.twinB.pos;
    const thread = new Mesh(
      limb(
        [
          [ax - 0.37, ay + 0.42, az],
          [ax - 0.4, ay + 0.36, (az + bz) / 2],
          [bx - 0.37, ay + 0.42, bz],
        ],
        [0.017, 0.015, 0.017],
        0,
        8,
      ),
      new MeshBasicMaterial({ color: COLOR.lime }),
    );
    this.group.add(thread);
    const middle = new Vector3(...FOCUS.twins);
    const move = (dt: number, t: number, x: number, z: number): void => {
      const seen = revealAt(middle) > 0.5 ? 1 : 0;
      const step = dt > 0 ? dt / 0.3 : 1;
      truth.value = Math.min(1, Math.max(0, truth.value + (seen ? step : -step)));
      lie.value = 1 - truth.value;
      a.group.visible = b.group.visible = lie.value > 0.02;
      ta.group.visible = tb.group.visible = truth.value > 0.02;
      thread.visible = truth.value > 0.6;
      thread.material.color.set(COLOR.lime).multiplyScalar(1.6 + Math.sin(t * 3) * 0.3);
      a.update(dt, t, x, z);
      b.update(dt, t, x, z);
      // Exactly together: same rhythm, and both turn like the first one.
      ta.update(dt, t, x, z);
      tb.update(dt, t, x + (bx - ax), z + (bz - az));
    };
    const root = new Group();
    root.position.set(ax, ay, az);
    this.group.add(root);
    this.actors.push({ id: 'twinA', root, lamp: lampA, update: move });
    this.actors.push({ id: 'twinB', root, lamp: lampB, update: () => {} });
  }

  private addPostman(): void {
    const lamp = lampUniforms();
    const made = postman(this.scale);
    const map = made.paint.texture();
    const he = new Person(made.parts, map, lamp, 'neutral', 4.2, 'lie');
    he.addToHead(made.cap, lacquer(map, lamp, 'neutral'), 'neutral');
    // No face: bare wood, sanded down to the grain.
    he.addToHead(made.empty, blank(this.postFace, map), 'truth').castShadow = false;
    he.group.add(blob(0.4, 0.4));
    this.place(he.group, 'postman');
    this.actors.push({
      id: 'postman',
      root: he.group,
      lamp,
      update: (dt, t, x, z) => {
        he.update(dt, t, x, z);
        this.postFace.value = damp(this.postFace.value, this.postWish, 1.8, dt);
      },
    });
  }
}

const blank = (face: { value: number }, map: Texture): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { ...revealUniforms, uFace: face, tMap: { value: map } },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vN; varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.);
        vP = w.xyz;
        vN = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFace; uniform sampler2D tMap;
      varying vec3 vP; varying vec3 vN; varying vec2 vUv;
      ${REVEAL_GLSL}
      void main() {
        float m = revealMask(vP);
        if (m < .5) discard;
        vec3 v = normalize(cameraPosition - vP);
        float edge = pow(clamp(1. - abs(dot(normalize(vN), v)), 0., 1.), 5.);
        vec3 n = normalize(vN);
        vec3 toFlame = normalize(uLanternPos - vP);
        // Bare wood, sanded down. The painted face came off, only a breath of it is left in the grain.
        float light = .34 + .66 * max(dot(n, toFlame), 0.);
        float grain = rvNoise(vP * vec3(95., 7., 95.)) * .65 + rvNoise(vP * vec3(230., 16., 230.)) * .35;
        vec3 wood = mix(vec3(.68, .38, .11), vec3(.98, .66, .26), smoothstep(.2, .8, grain));
        vec3 paint = texture2D(tMap, vUv).rgb;
        float trace = clamp((.42 - dot(paint, vec3(.3, .6, .1))) * 2.6, 0., 1.) * smoothstep(.2, .55, grain) * .6;
        wood = mix(wood, vec3(.24, .1, .03), trace);
        vec3 c = wood * light + uLime * edge * .1;
        // The answer of the check paints a face on the dark, from the middle outwards.
        float there = smoothstep(.0, .35, uFace * 1.5 - distance(vUv, vec2(.5, .38)) * 3. + (rvNoise(vP * 60.) - .5) * .5);
        vec3 lit = texture2D(tMap, vUv).rgb * vec3(1.5, 1.9, .8) * light;
        c = mix(c, lit, there * min(1., uFace * 1.15));
        gl_FragColor = vec4(c + uLime * revealEdge(m) * 1.2, 1.);
      }`,
  });
