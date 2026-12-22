import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';

const geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const material = new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
  vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader:
    'varying vec2 vP; void main() { float r = length(vP); gl_FragColor = vec4(0., 0., 0., pow(clamp(1. - r, 0., 1.), 1.1) * .95); }',
});

/** The dark where feet meet the ground. Without it, everyone floats. */
export const blob = (x: number, z: number, y = 0.04): Mesh => {
  const m = new Mesh(geometry, material);
  m.scale.set(x * 1.6, 1, z * 1.6);
  m.position.y = y;
  m.renderOrder = -1;
  return m;
};
