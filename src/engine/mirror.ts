import {
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  PerspectiveCamera,
  Plane,
  type Scene,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { Tier } from '../shared/ids.ts';

/** Things on this layer are drawn, but not reflected: the ground itself, dust, the machine below, small props. */
export const NO_MIRROR_LAYER = 1;

/** Shared by reference with the ground material, like revealUniforms. */
export const mirrorUniforms = {
  tMirror: { value: null as WebGLRenderTarget['texture'] | null },
  uMirrorMat: { value: new Matrix4() },
  /** 1 when this quality level has a mirror. 0 = the ground paints streaks instead. */
  uMirrorOn: { value: 0 },
  /** 1 while the reflection itself is being drawn. */
  uPlain: { value: 0 },
};

const SCALE: Readonly<Record<Tier, number>> = { low: 0.4, medium: 0.35, high: 0.42 };
const EVERY: Readonly<Record<Tier, number>> = { low: 3, medium: 2, high: 1 };

const up = new Vector3(0, 1, 0);
const origin = new Vector3();
const rotation = new Matrix4();
const eye = new Vector3();
const look = new Vector3();
const plane = new Plane();
const clip = new Vector4();
const corner = new Vector4();

export interface Mirror {
  /** Draws the street upside down into the texture. Call before the main picture. */
  render(): void;
  resize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

/** A flat mirror at y = 0, with mip levels so that rough stone can read a blurred copy. */
export const createMirror = (renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, tier: Tier): Mirror => {
  const scale = SCALE[tier];
  mirrorUniforms.uMirrorOn.value = scale > 0 ? 1 : 0;
  if (scale === 0) return { render() {}, resize() {}, dispose() {} };

  const target = new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    // Smooth edges: without them the small mirror of a phone turns every roof into dots. A laptop has more pixels, two are enough
    samples: tier === 'low' ? 4 : 2,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
  });
  mirrorUniforms.tMirror.value = target.texture;
  const mirrored = new PerspectiveCamera();
  let count = 0;

  const aim = () => {
    rotation.extractRotation(camera.matrixWorld);
    eye.setFromMatrixPosition(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rotation).add(eye);
    mirrored.position.set(eye.x, -eye.y, eye.z);
    mirrored.up.copy(up).applyMatrix4(rotation).reflect(up);
    mirrored.lookAt(look.x, -look.y, look.z);
    mirrored.near = camera.near;
    mirrored.far = camera.far;
    mirrored.updateMatrixWorld();
    mirrored.projectionMatrix.copy(camera.projectionMatrix);
    const p = mirrored.projectionMatrix.elements;
    p[8] = -(p[8] as number);
    p[12] = -(p[12] as number);
    mirrorUniforms.uMirrorMat.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirrored.projectionMatrix)
      .multiply(mirrored.matrixWorldInverse);
    // Tilt the near plane onto the ground, so nothing below it is drawn.
    plane.setFromNormalAndCoplanarPoint(up, origin).applyMatrix4(mirrored.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    corner.set(
      (Math.sign(clip.x) + (p[8] as number)) / (p[0] as number),
      (Math.sign(clip.y) + (p[9] as number)) / (p[5] as number),
      -1,
      (1 + (p[10] as number)) / (p[14] as number),
    );
    clip.multiplyScalar(2 / clip.dot(corner));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1 - 0.003;
    p[14] = clip.w;
    mirrored.projectionMatrixInverse.copy(mirrored.projectionMatrix).invert();
  };

  return {
    render() {
      if (count++ % EVERY[tier] !== 0) return;
      camera.updateMatrixWorld();
      aim();
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      mirrorUniforms.uPlain.value = 1;
      renderer.render(scene, mirrored);
      mirrorUniforms.uPlain.value = 0;
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadows;
    },
    resize(width, height, pixelRatio) {
      target.setSize(Math.max(4, Math.round(width * pixelRatio * scale)), Math.max(4, Math.round(height * pixelRatio * scale)));
      count = 0;
    },
    dispose() {
      target.dispose();
      mirrorUniforms.tMirror.value = null;
    },
  };
};
