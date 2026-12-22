import { AdditiveBlending, type BufferGeometry, Group, Mesh, MeshBasicMaterial, ShaderMaterial, type Texture } from 'three';
import { applyReveal, REVEAL_GLSL, revealUniforms } from '../../shared/reveal.ts';

/** A person made of light: bright at the edges, almost empty inside, drawn with a few lines. Exists only in the beam. */
const material = (map: Texture): ShaderMaterial =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { ...revealUniforms, tLines: { value: map } },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying float vH;
      void main() {
        vUv = uv;
        vH = position.y;
        vec4 w = modelMatrix * vec4(position, 1.);
        vP = w.xyz;
        vN = mat3(modelMatrix) * normal;
        // The same maths as the built-in materials, or the two passes would fight.
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tLines;
      varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying float vH;
      ${REVEAL_GLSL}
      void main() {
        float m = revealMask(vP);
        if (m < .5) discard;
        vec3 v = normalize(cameraPosition - vP);
        float rim = pow(clamp(1. - abs(dot(normalize(vN), v)), 0., 1.), 1.9);
        float lines = texture2D(tLines, vUv).r;
        // Fine grain that rises, like dust in a warm draught
        float grain = rvNoise(vec3(vP.x * 130., vP.y * 90. - uTime * 2.4, vP.z * 130.));
        float mist = rvNoise(vec3(vP.x * 5., vP.y * 4. - uTime * .35, vP.z * 5.));
        vec3 c = mix(uLime, vec3(.86, 1., .66), .5);
        float light = rim * 1.5 + lines * 1.35 + .1 + smoothstep(.55, .95, grain) * .13 + mist * .06;
        light *= mix(.45, 1., smoothstep(-.1, .55, vH + mist * .3));
        gl_FragColor = vec4(c * light + uLime * revealEdge(m) * 1.2, 1.);
      }`,
  });

/** First the near surface as a dark shape, so the light stands out even in front of a bright door. Then the light on top. */
export const ghostMesh = (geometry: BufferGeometry, map: Texture): Group => {
  const g = new Group();
  const front = applyReveal(
    new MeshBasicMaterial({ color: '#050a04', opacity: 0.8, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }),
    'truth',
  );
  const first = new Mesh(geometry, front);
  first.renderOrder = 4;
  front.transparent = true;
  const light = new Mesh(geometry, material(map));
  light.renderOrder = 5;
  g.add(first, light);
  return g;
};
