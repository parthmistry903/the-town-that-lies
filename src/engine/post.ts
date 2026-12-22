import {
  BufferGeometry,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  type PerspectiveCamera,
  RGBFormat,
  type Scene,
  ShaderMaterial,
  type Texture,
  UnsignedInt101111Type,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { Tier } from '../shared/ids.ts';
import { revealUniforms } from '../shared/reveal.ts';

/**
 * The picture pipeline: scene, a small bloom chain that starts at half size, and one last pass for everything else.
 * Written by hand because the library's version took 8 ms a frame at 4 million pixels. This one takes about 2.
 */
export interface Post {
  /** The scene is drawn into this. Shaders must be compiled for it. */
  readonly inputBuffer: WebGLRenderTarget;
  render(): void;
  setSize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

const SAMPLES: Readonly<Record<Tier, number>> = { low: 2, medium: 2, high: 4 };
const LEVELS = 6;

const VERTEX = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>): ShaderMaterial =>
  new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending });

/** Only what is brighter than white glows. Four soft samples, bright single pixels count less, so nothing sparkles. */
const BRIGHT = `
uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
vec3 pick(vec2 uv) {
  vec3 c = min(texture2D(tMap, uv).rgb, vec3(24.));
  float l = dot(c, vec3(.2126, .7152, .0722));
  return c * smoothstep(1., 1.2, l);
}
void main() {
  vec3 sum = vec3(0.); float total = 0.;
  for (int i = 0; i < 4; i++) {
    vec3 c = pick(vUv + (vec2(i % 2, i / 2) * 2. - 1.) * uTexel);
    float w = 1. / (1. + max(c.r, max(c.g, c.b)) * .25);
    sum += c * w; total += w;
  }
  gl_FragColor = vec4(sum / total, 1.);
}`;
const DOWN = `
uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 4.;
  c += texture2D(tMap, vUv + uTexel * vec2(1.)).rgb + texture2D(tMap, vUv - uTexel * vec2(1.)).rgb;
  c += texture2D(tMap, vUv + uTexel * vec2(1., -1.)).rgb + texture2D(tMap, vUv + uTexel * vec2(-1., 1.)).rgb;
  gl_FragColor = vec4(c / 8., 1.);
}`;
/** Wide glow from the smaller picture, laid over the sharper one. */
const UP = `
uniform sampler2D tMap; uniform sampler2D tSharp; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv + uTexel * vec2(-1., 0.)).rgb + texture2D(tMap, vUv + uTexel * vec2(1., 0.)).rgb
    + texture2D(tMap, vUv + uTexel * vec2(0., -1.)).rgb + texture2D(tMap, vUv + uTexel * vec2(0., 1.)).rgb;
  c += (texture2D(tMap, vUv + uTexel * vec2(-.5, .5)).rgb + texture2D(tMap, vUv + uTexel * vec2(.5, .5)).rgb
    + texture2D(tMap, vUv + uTexel * vec2(.5, -.5)).rgb + texture2D(tMap, vUv + uTexel * vec2(-.5, -.5)).rgb) * 2.;
  gl_FragColor = vec4(mix(texture2D(tSharp, vUv).rgb, c / 12., .72), 1.);
}`;
const FINAL = `
uniform sampler2D tMap; uniform sampler2D tBloom; uniform float uTime; varying vec2 vUv;
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Khronos PBR Neutral: keeps the lime lime, where other curves bend it to yellow or white
vec3 neutral(vec3 c) {
  float x = min(c.r, min(c.g, c.b));
  c -= x < .08 ? x - 6.25 * x * x : .04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < .76) return c;
  float now = 1. - .0576 / (peak + .24 - .76);
  c *= now / peak;
  return mix(c, vec3(now), 1. - 1. / (.15 * (peak - now) + 1.));
}
void main() {
  vec3 c = texture2D(tMap, vUv).rgb + texture2D(tBloom, vUv).rgb * 1.15;
  // Vignette
  c *= smoothstep(.8, .28 * .799, distance(vUv, vec2(.5)) * (.62 + .28));
  c = neutral(max(c, 0.));
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  // Film grain. It also hides the steps in the night sky
  float n = rnd(gl_FragCoord.xy + fract(uTime) * 311.) - .5;
  gl_FragColor = vec4(c + n * (.012 + .02 * sqrt(c)), 1.);
}`;

export const createPost = (renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, tier: Tier): Post => {
  // 11 bits red, 11 green, 10 blue: half the memory traffic of half floats, and nobody needs alpha
  const light = renderer.extensions.has('EXT_color_buffer_float');
  const kind = light ? { type: UnsignedInt101111Type, format: RGBFormat } : { type: HalfFloatType };
  const inputBuffer = new WebGLRenderTarget(4, 4, { ...kind, samples: SAMPLES[tier], minFilter: LinearFilter, magFilter: LinearFilter });
  const make = () => new WebGLRenderTarget(4, 4, { ...kind, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
  const down = Array.from({ length: LEVELS }, make);
  const up = Array.from({ length: LEVELS - 1 }, make);

  const texel = () => ({ value: new Vector2() });
  const bright = pass(BRIGHT, { tMap: { value: inputBuffer.texture }, uTexel: texel() });
  const shrink = pass(DOWN, { tMap: { value: null }, uTexel: texel() });
  const grow = pass(UP, { tMap: { value: null }, tSharp: { value: null }, uTexel: texel() });
  const last = pass(FINAL, { tMap: { value: inputBuffer.texture }, tBloom: { value: up[0]?.texture }, uTime: revealUniforms.uTime });

  // One large triangle covers the screen without a seam
  const triangle = new BufferGeometry();
  triangle.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const screen = new Mesh(triangle, last);
  screen.frustumCulled = false;
  const flat = new OrthographicCamera();
  const draw = (material: ShaderMaterial, to: WebGLRenderTarget | null) => {
    screen.material = material;
    renderer.setRenderTarget(to);
    renderer.render(screen, flat);
  };
  const feed = (material: ShaderMaterial, from: WebGLRenderTarget, texture: Texture = from.texture) => {
    (material.uniforms['tMap'] as { value: Texture }).value = texture;
    (material.uniforms['uTexel'] as { value: Vector2 }).value.set(1 / from.width, 1 / from.height);
  };

  return {
    inputBuffer,
    render() {
      renderer.setRenderTarget(inputBuffer);
      renderer.clear();
      renderer.render(scene, camera);
      const clears = renderer.autoClear;
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.autoClear = false;
      renderer.shadowMap.autoUpdate = false;
      feed(bright, inputBuffer);
      draw(bright, down[0] as WebGLRenderTarget);
      for (let i = 1; i < LEVELS; i++) {
        feed(shrink, down[i - 1] as WebGLRenderTarget);
        draw(shrink, down[i] as WebGLRenderTarget);
      }
      let from = down[LEVELS - 1] as WebGLRenderTarget;
      for (let i = LEVELS - 2; i >= 0; i--) {
        feed(grow, from);
        (grow.uniforms['tSharp'] as { value: Texture }).value = (down[i] as WebGLRenderTarget).texture;
        from = up[i] as WebGLRenderTarget;
        draw(grow, from);
      }
      draw(last, null);
      renderer.autoClear = clears;
      renderer.shadowMap.autoUpdate = shadows;
    },
    setSize(width, height, pixelRatio) {
      const w = Math.round(width * pixelRatio);
      const h = Math.round(height * pixelRatio);
      inputBuffer.setSize(w, h);
      for (let i = 0; i < LEVELS; i++) {
        const k = 2 ** (i + 1);
        const size = [Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))] as const;
        down[i]?.setSize(...size);
        up[i]?.setSize(...size);
      }
    },
    dispose() {
      for (const t of [inputBuffer, ...down, ...up]) t.dispose();
      for (const m of [bright, shrink, grow, last]) m.dispose();
      triangle.dispose();
    },
  };
};
