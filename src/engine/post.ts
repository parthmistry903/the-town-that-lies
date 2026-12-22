import {
  BloomEffect,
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

/** Scene, then everything else in one single pass. */
export const createPost = (renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, tier: Tier): EffectComposer => {
  const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType, multisampling: SAMPLES[tier] });
  composer.addPass(new RenderPass(scene, camera));
  const effects = [
    new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.2, intensity: 1.15, radius: 0.72 }),
    new VignetteEffect({ offset: 0.28, darkness: 0.62 }),
    new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
  ];
  composer.addPass(new EffectPass(camera, ...effects, ...(tier === 'low' ? [new SMAAEffect()] : [])));
  return composer;
};
