import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { MOON_DIR } from '../../shared/layout.ts';
import { revealUniforms } from '../../shared/reveal.ts';
import { COLOR } from '../../shared/tokens.ts';

/**
 * Night, stars, thin clouds and the moon, all in one dome that travels with the camera.
 * In the light the moon turns out to be a circle of lines. Its mask is an angle, because it is too far for the beam's range.
 */
export const createSky = (): Mesh => {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      ...revealUniforms,
      uTop: { value: new Color(COLOR.skyTop) },
      uLow: { value: new Color(COLOR.skyLow) },
      uMoonColor: { value: new Color(COLOR.moon) },
      uMoonDir: { value: new Vector3(...MOON_DIR) },
    },
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position.z = gl_Position.w * .9999;
      }`,
    fragmentShader: `varying vec3 vDir;
      uniform vec3 uTop, uLow, uMoonColor, uMoonDir, uBeamDir, uLime;
      uniform vec4 uBeam;
      uniform float uTime;
      float h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float n3(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) { return n3(p) * .5 + n3(p * 2.1 + 3.) * .27 + n3(p * 4.3 + 7.) * .15 + n3(p * 8.9) * .08; }
      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0., 1.);
        vec3 c = mix(uLow * .85, uTop, pow(smoothstep(-.05, .62, up), .6));
        float toMoon = dot(d, uMoonDir);
        float angle = acos(clamp(toMoon, -1., 1.)) * 57.2958;
        c += vec3(.05, .07, .13) * exp(-angle * .085) + vec3(.16, .17, .19) * exp(-angle * .5) * .5;
        // Stars: few, small, uneven
        vec3 g = d * 210., cell = floor(g);
        float s = h3(cell);
        if (s > .9965) {
          vec3 off = (vec3(h3(cell + 1.), h3(cell + 2.), h3(cell + 3.)) - .5) * .5;
          float r = length(fract(g) - .5 - off);
          float tw = .7 + .3 * sin(uTime * (1. + s * 3.) + s * 900.);
          c += vec3(.8, .87, 1.) * smoothstep(.22, .02, r) * (.25 + 1.1 * h3(cell + 5.)) * tw * smoothstep(.05, .4, up);
        }
        // Clouds, thin and slow, lit from the moon's side
        vec3 q = vec3(d.xz / (max(d.y, .02) + .32) * 1.15, uTime * .006);
        q.x += uTime * .008;
        float cloud = smoothstep(.44, .78, fbm(q * vec3(1.1, 2.1, 1.)));
        float lit = .22 + 1.5 * exp(-angle * .1);
        c = mix(c, vec3(.022, .032, .06) * (1. + lit * 1.5), cloud * .75 * smoothstep(0., .12, up));
        // The moon
        const float R = 2.2;
        float truth = smoothstep(cos(.1396), cos(.0873), dot(uBeamDir, uMoonDir)) * uBeam.w;
        // Before the branch: neighbours outside it would give wrong differences, and a dashed ring
        float px = max(fwidth(angle) / R, 1e-4);
        if (angle < R * 1.4) {
          vec3 e1 = normalize(cross(vec3(0., 1., 0.), uMoonDir)), e2 = cross(uMoonDir, e1);
          vec2 m = vec2(dot(d, e1), dot(d, e2)) * 57.2958 / R;
          float r = length(m);
          float disc = 1. - smoothstep(1. - px, 1. + px, r);
          vec3 n = vec3(m, sqrt(max(0., 1. - r * r)));
          float seas = smoothstep(.42, .62, fbm(n * 1.7 + 4.));
          float pits = 0.;
          for (int i = 0; i < 7; i++) {
            float k = float(i);
            vec2 at = vec2(sin(k * 2.4), cos(k * 2.4)) * (.18 + .1 * k);
            float w = .07 + .05 * h3(vec3(k, 2., 1.));
            float l = length(m - at) / w;
            pits += (smoothstep(1.25, 1., l) - smoothstep(1., .7, l)) * .5 - smoothstep(.9, .2, l) * .22;
          }
          vec3 face = uMoonColor * (1.05 - seas * .38 + pits * .3) * (.72 + .28 * n.z);
          vec3 real = mix(c, face * 1.12, disc * (1. - cloud * .3));
          // What it is: a sphere of lines with a seam and three small axes
          float turn = uTime * .12;
          vec3 b = vec3(n.x * cos(turn) + n.z * sin(turn), n.y, n.z * cos(turn) - n.x * sin(turn));
          float lon = atan(b.x, b.z) / 6.28318 * 16., lat = asin(clamp(b.y, -1., 1.)) / 3.14159 * 10.;
          float wl = min(fwidth(lon), .5), wt = min(fwidth(lat), .5);
          float grid = max(1. - smoothstep(0., wl * 1.4, abs(fract(lon - .5) - .5)), 1. - smoothstep(0., wt * 1.4, abs(fract(lat - .5) - .5)));
          float rim = 1. - smoothstep(px, px * 2.6, abs(r - 1. + px));
          float seam = 1. - smoothstep(wl, wl * 3., abs(fract(lon / 16. - .5) - .5) * 16.);
          vec3 lines = uLime * (grid * .55 * disc + rim * 1.3 + seam * disc * 1.4);
          lines += vec3(1., .75, .5) * (1. - smoothstep(px, px * 2., abs(m.y))) * step(0., m.x) * step(m.x, .3) * .8;
          lines += uLime * (1. - smoothstep(px, px * 2., abs(m.x))) * step(0., m.y) * step(m.y, .3);
          vec3 shown = c * .55 + lines;
          c = mix(real, shown, smoothstep(.35, .65, truth + (n3(vec3(m * 3., uTime * .4)) - .5) * .5 * step(.01, truth) * step(truth, .99)));
        }
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const dome = new Mesh(new SphereGeometry(1, 32, 16), material);
  dome.frustumCulled = false;
  // After all solid things: only the pixels that really show sky are worth the clouds
  dome.renderOrder = 5;
  dome.name = 'sky';
  return dome;
};
