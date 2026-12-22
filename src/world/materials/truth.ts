import { Color, MeshBasicMaterial, ShaderMaterial, type Texture } from 'three';
import { applyReveal, REVEAL_GLSL, revealUniforms } from '../../shared/reveal.ts';
import { COLOR } from '../../shared/tokens.ts';

/** Thin glowing outlines, for things that turn out to be empty. Exists only in the beam. */
export const truthLine = (strength = 1.6): MeshBasicMaterial =>
  applyLight(new MeshBasicMaterial({ color: new Color(COLOR.lime).lerp(new Color(COLOR.limePale), 0.3).multiplyScalar(strength) }));

/** MeshBasicMaterial has no emissive part, so it gets only the cut from the effect. */
const applyLight = (m: MeshBasicMaterial): MeshBasicMaterial => applyReveal(m, 'truth');

/** Letters that glow by themselves on a surface that lets the wall through. The texture holds the letters in its red channel. */
export const truthText = (map: Texture, strength = 1.5): ShaderMaterial =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...revealUniforms, tWords: { value: map }, uStrength: { value: strength } },
    vertexShader: `varying vec2 vUv; varying vec3 vP;
      void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D tWords; uniform float uStrength; varying vec2 vUv; varying vec3 vP;
      ${REVEAL_GLSL}
      void main() {
        float m = revealMask(vP);
        if (m < .5) discard;
        float ink = texture2D(tWords, vUv).r;
        gl_FragColor = vec4(mix(uLime, vec3(.82, 1., .54), .5) * uStrength * smoothstep(.5, .8, m), ink);
      }`,
  });
