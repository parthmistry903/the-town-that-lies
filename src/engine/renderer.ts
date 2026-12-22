import { NoToneMapping, PCFShadowMap, WebGLRenderer } from 'three';

/** Anti-aliasing, depth and tone mapping all happen in the composer's own buffers, so the canvas needs none of them. */
export const createRenderer = (stage: HTMLElement): WebGLRenderer => {
  const renderer = new WebGLRenderer({ antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NoToneMapping;
  renderer.info.autoReset = false;
  stage.append(renderer.domElement);
  return renderer;
};

/** Calls back once at the start and after every size change of the stage, in CSS pixels. */
export const watchSize = (stage: HTMLElement, onSize: (width: number, height: number) => void): void => {
  const measure = () => onSize(Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight));
  new ResizeObserver(measure).observe(stage);
  measure();
};
