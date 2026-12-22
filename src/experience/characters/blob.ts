import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial } from 'three';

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

const glassLight = { value: 0 };
const glassMaterial = new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  uniforms: { uOn: glassLight },
  vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vP; uniform float uOn;
    float ring(float r, float at, float w) { float d = (r - at) / w; return exp(-d * d); }
    void main() {
      float r = length(vP);
      float edge = clamp((1. - r) * 4., 0., 1.);
      float lit = ring(r, .42, .05) * .5 + ring(r, .66, .03) * .24 + ring(r, .88, .02) * .1 + clamp(1. - r, 0., 1.) * .1;
      gl_FragColor = vec4(vec3(.42, .8, .3) * lit * edge * uOn, 1.);
    }`,
});

/** Over the open square a dark shadow has nothing to fall on. Wet rings show that the feet stand on glass. */
export const glassRings = (): { mesh: Mesh; set(on: number): void } => {
  const mesh = new Mesh(geometry, glassMaterial);
  mesh.scale.set(0.95, 1, 0.95);
  mesh.position.y = 0.045;
  mesh.visible = false;
  return {
    mesh,
    set(on) {
      glassLight.value = on;
      mesh.visible = on > 0.01;
    },
  };
};
