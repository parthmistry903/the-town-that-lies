import {
  BloomEffect,
  Effect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { HalfFloatType, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { Tier } from '../shared/ids.ts';

const SAMPLES: Readonly<Record<Tier, number>> = { low: 0, medium: 2, high: 4 };

/** Film grain, weaker in the dark. It also hides the steps in the night sky. */
class GrainEffect extends Effect {
  constructor() {
    super(
      'Grain',
      `void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        float n = rand(uv + fract(time) * .37) - .5;
        outputColor = vec4(max(inputColor.rgb + n * (.05 * sqrt(max(inputColor.rgb, vec3(0.))) * .35 + .0012), 0.), inputColor.a);
      }`,
    );
  }
}

/** Scene, then everything else in one single pass. */
export const createPost = (renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, tier: Tier): EffectComposer => {
  const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType, multisampling: SAMPLES[tier] });
  composer.addPass(new RenderPass(scene, camera));
  const effects: Effect[] = [
    new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.2, intensity: 1.15, radius: 0.72 }),
    new VignetteEffect({ offset: 0.28, darkness: 0.62 }),
    new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    new GrainEffect(),
  ];
  // SMAA reads the picture around each pixel, so it must come first.
  if (tier === 'low') effects.unshift(new SMAAEffect());
  const pass = new EffectPass(camera, ...effects);
  pass.dithering = true;
  composer.addPass(pass);
  return composer;
};
