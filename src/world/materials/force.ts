import type { Material } from 'three';

/**
 * Lets a thing change as a whole, without the beam on every part of it: it belongs to a lie next to it.
 * Call it after applyReveal. force runs 0..1 and burns across in patches. wave = force counts seconds, every piece has its own moment (aLag).
 */
export const withForce = <T extends Material>(m: T, force: { value: number }, name: string, wave = false): T => {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, renderer) => {
    before.call(m, s, renderer);
    s.uniforms['uForce'] = force;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uForce;')
      .replace(
        'float rvMask = revealMask(vRevealPos);',
        wave
          ? 'float rvMask = max(revealMask(vRevealPos), smoothstep(vLag, vLag + .16, uForce) * step(.001, uForce));'
          : 'float rvMask = max(revealMask(vRevealPos), clamp(uForce * 1.6 - .3 + (rvNoise(vRevealPos * 5.) - .5) * .5 * step(uForce, .99), 0., 1.) * step(.01, uForce));',
      );
  };
  m.customProgramCacheKey = () => `${name}:force:${wave}`;
  return m;
};
