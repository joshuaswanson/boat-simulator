import * as THREE from 'three'
import { FALLS, TILE } from './canyon-land.js'
import { SHADED, shades } from './canyon-beds.js'
import { NOISE, ROCK_GLSL } from './canyon-noise.js'
import { CENTRE_GLSL, RIVER_GLSL, boatWater } from './canyon-wash.js'

/** where a wall would hide the boat it is lowered to the height of its bank, as far off as `uPast`, and whatever stands on it is taken away as far off as `uNearer`. `uOpened` is how far this has gone on either side of the river */
export const sight = { uOpened: { value: new THREE.Vector2() }, uNearer: { value: 0 }, uPast: { value: 0 } }
export const OPENED_GLSL = `uniform vec2 uOpened; uniform float uNearer, uPast;
  float opened_(vec3 at, float away, float until) { return (at.z > centre_(at.x) ? uOpened.y : uOpened.x) * (1.0 - smoothstep(until - 2.5, until, away)); }`

const loader = new THREE.TextureLoader(), scans = Object.fromEntries(await Promise.all([['uNearHue', 'near-hue'], ['uNearForm', 'near-form'], ['uFarHue', 'far-hue'], ['uFarForm', 'far-form']].map(async ([name, file]) =>
  [name, { value: Object.assign(await loader.loadAsync(`canyon/${file}.webp`), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }) }])))
const DROP = (FALLS / TILE).toFixed(6), NEAR = 3.4, FAR = 14

/** sandstone skinned with two scanned cliffs: one seen close to, with its layers and its grain, and one from further off, with its great cracks */
export function sandstone() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, NOISE, boatWater, sight, scans, { uShades: shades })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vRock; varying vec2 vStrata; varying float vStands, vLowered;
      ${RIVER_GLSL}
      ${OPENED_GLSL}
      #ifndef USE_INSTANCING
        attribute vec2 strata;
      #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vRock = position;
      #ifdef USE_INSTANCING
        vRock = (instanceMatrix * vec4(position, 1.0)).xyz;
      #endif
      vStands = vLowered = 0.0; vRock.y += ${DROP} * vRock.x;
      #ifdef USE_INSTANCING
        vStrata = vec2(vRock.y * 0.8 + 37.0 * fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61), 0.0);
      #else
        vStrata = strata;
      #endif
      if (uOpened.x + uOpened.y > 0.0) {
        vec3 foot = position;
        #ifdef USE_INSTANCING
          foot = instanceMatrix[3].xyz;
        #endif
        vec2 by = onRiver_(outFrom_(foot.xz, 1.3));
        float shelf = texture2D(uRiver, by).z + texture2D(uLean, by).w + 0.5;
        #ifdef USE_INSTANCING
          float high = foot.y + ${DROP} * foot.x;
          vStands = high > 1.3 ? opened_(foot, -(modelViewMatrix * vec4(foot, 1.0)).z, high > shelf ? uPast : uNearer) : 0.0;
        #else
          vLowered = opened_(position, -(modelViewMatrix * vec4(position, 1.0)).z, uPast);
          float falls = 0.97 * max(vRock.y - shelf, 0.0) * vLowered;
          transformed.y -= falls;
          vRock.y -= falls;
          vStrata.x -= falls;
        #endif
      }`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRock; varying vec2 vStrata; varying float vStands, vLowered;
      uniform sampler2D uNearHue, uNearForm, uFarHue, uFarForm, uShades;
      ${ROCK_GLSL}
      ${RIVER_GLSL}
      vec3 lean_; float wet_;
      float toss_(float k) { return fract(sin(k * 91.17) * 4375.85); }
      /** each course of the scan is shifted along the one below, so that it never stacks up in a pattern */
      vec2 course_(vec2 p, float size, float seed) { vec2 q = p / size; q.x += toss_(floor(q.y) + seed) * 7.0; return q; }
      void scan_(sampler2D hues, sampler2D forms, vec2 p, float size, float seed, out vec3 hue, out vec3 form) {
        vec2 q = course_(p, size, seed), dx = dFdx(p) / size, dy = dFdy(p) / size;
        hue = textureGrad(hues, q, dx, dy).rgb;
        form = textureGrad(forms, q, dx, dy).rgb;
      }`).replace('#include <color_fragment>', `
      if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vStands) discard;
      vec3 sheer = cross(dFdx(vRock), dFdy(vRock));
      vec2 off_ = onRiver_(outFrom_(vRock.xz, 1.3));
      vec4 runs_ = texture2D(uRiver, off_), leans_ = texture2D(uLean, off_);
      float over_ = vRock.y - runs_.z - leans_.w;
      if (over_ < -1.5) { gl_FragColor = vec4(0.055, 0.040, 0.022, 1.0); return; }
      vec3 N = inverseTransformDirection(normalize(vNormal), viewMatrix);
      if (vLowered > 0.01 && dot(sheer, sheer) > 1e-14) { sheer = normalize(sheer); N = dot((viewMatrix * vec4(sheer, 0.0)).xyz, vViewPosition) < 0.0 ? -sheer : sheer; }
      float away = length(vViewPosition), turned = smoothstep(0.35, 0.65, abs(N.x) / (abs(N.x) + abs(N.z) + 1e-4)), level_ = smoothstep(0.62, 0.86, N.y), wobble = n_(vRock * 0.23) - 0.5;
      #ifdef USE_INSTANCING
        level_ *= 0.35;
      #endif
      vec2 p = vec2(0.0, vStrata.x + 0.5 * wobble), px = vec2(vRock.z, p.y), pz = vec2(vRock.x, p.y);
      vec3 ha, fa, hb, fb, hc, fc, hd, fd, he, fe;
      scan_(uNearHue, uNearForm, pz, ${NEAR.toFixed(2)}, 3.0, ha, fa);
      scan_(uNearHue, uNearForm, px, ${NEAR.toFixed(2)}, 8.0, hb, fb);
      scan_(uFarHue, uFarForm, pz, ${FAR.toFixed(2)}, 5.0, hc, fc);
      scan_(uFarHue, uFarForm, px, ${FAR.toFixed(2)}, 9.0, hd, fd);
      vec2 flat_ = vRock.xz + 1.3 * vec2(n_(vRock * 0.11), n_(vRock * 0.11 + 9.0)), other_ = mat2(0.80, 0.60, -0.60, 0.80) * flat_;
      vec3 hf, ff;
      he = texture2D(uFarHue, flat_ / 4.3).rgb; fe = texture2D(uFarForm, flat_ / 4.3).rgb;
      hf = texture2D(uFarHue, other_ / 9.7).rgb; ff = texture2D(uFarForm, other_ / 9.7).rgb;
      float washed = 1.0 - smoothstep(3.6, 5.2, vRock.y);
      level_ *= 1.0 - 0.72 * washed * (1.0 - smoothstep(0.88, 0.97, N.y));
      he = mix(he, texture2D(uNearHue, other_ / 2.9).rgb, washed); fe = mix(fe, texture2D(uNearForm, other_ / 2.9).rgb, washed);
      float which = (1.0 - washed) * smoothstep(0.35, 0.65, n_(vRock * 0.19 + 4.0)) * 0.7;
      he = mix(he, hf, which); fe = mix(fe, ff, which);
      vec3 closeHue = mix(ha, hb, turned), closeForm = mix(fa, fb, turned), farHue = mix(hc, hd, turned), farForm = mix(fc, fd, turned);
      float grit = closeForm.b, hollow = clamp(vStrata.y, -1.0, 1.0);
      vec4 shade = texture2D(uShades, vec2(0.5, (p.y + 0.12 * (grit - 0.5) - ${SHADED[0].toFixed(1)}) / ${SHADED[1].toFixed(1)}));
      vec3 hue = shade.rgb * shade.rgb;
      hue *= mix(0.80, 1.16, n_(vRock * vec3(0.045, 0.03, 0.045))) * mix(0.88, 1.12, n_(vec3(vRock.x * 0.3, p.y * 1.4, vRock.z * 0.3)));
      float flatness = 1.0 - level_;
      hue *= mix(vec3(1.0), closeHue * closeHue * 3.6 + 0.10, 0.90 * flatness);
      hue *= mix(vec3(1.0), vec3(dot(farHue, vec3(0.33))) * 1.7 + 0.12, 0.75 * flatness);
      float along = mix(vRock.x, vRock.z, turned), run = vRock.y + 1.5 * n_(vec3(along * 0.7, 3.0, 8.0));
      float streaks = 0.55 * n_(vec3(along * 1.1, run * 0.030, 3.0)) + 0.30 * n_(vec3(along * 3.7, run * 0.05, 9.0)) + 0.15 * n_(vec3(along * 9.1, run * 0.09, 14.0)), varnish = smoothstep(0.50, 0.70, streaks + 0.62 * (n_(vec3(along * 0.055, run * 0.045, 21.0)) - 0.56) + 0.14 * (farForm.b - 0.5)) * (1.0 - smoothstep(0.15, 0.55, N.y));
      hue = mix(hue, vec3(0.060, 0.042, 0.038) * (0.6 + 0.9 * closeHue.g), 0.62 * varnish);
      vec3 dust = mix(vec3(0.36, 0.175, 0.095), vec3(0.45, 0.27, 0.17), n_(vRock * 0.6)) * (0.45 + 1.1 * he.g) * mix(0.72, 1.06, smoothstep(0.1, 0.6, fe.b)) * mix(0.75, 1.15, n_(vRock * 1.7)) * (0.82 + 0.36 * n_(vRock * 31.0));
      dust = mix(dust, mix(vec3(0.15, 0.108, 0.08), vec3(0.34, 0.245, 0.18), fe.b) * (0.25 + 1.5 * he.g), washed);
      hue = mix(hue, dust, level_ * 0.85);
      hue = mix(hue, mix(vec3(0.16, 0.115, 0.085), vec3(0.31, 0.235, 0.175), grit) * (0.5 + closeHue.g), 0.62 * (1.0 - smoothstep(1.8, 4.6, vRock.y + 0.8 * wobble)));
      float throws_ = (0.10 + 0.09 * min(length(runs_.xy), 5.0) + 0.85 * leans_.z) * (0.35 + 1.3 * n_(vec3(vRock.x * 0.8, vRock.z * 0.8, 40.0))), ragged = over_ + 0.22 * (grit - 0.5) + 0.16 * (n_(vRock * 5.0) - 0.5);
      wet_ = 1.0 - smoothstep(0.75 * throws_, 1.15 * throws_ + 0.05, ragged);
      float damp_ = 1.0 - smoothstep(throws_, 2.2 * throws_ + 0.35, ragged), slime = (1.0 - smoothstep(0.0, 0.16 + 0.35 * throws_, ragged)) * smoothstep(0.25, 0.6, n_(vRock * 1.3));
      hue = mix(hue, vec3(0.050, 0.052, 0.026) * (0.5 + closeHue.g), 0.5 * slime);
      hue *= (1.0 - 0.50 * wet_) * (1.0 - 0.22 * damp_);
      hue *= mix(1.0, smoothstep(0.05, 0.55, grit), 0.55 * flatness) * mix(1.0, smoothstep(0.02, 0.45, farForm.b), 0.55 * flatness);
      hue *= 1.0 - 0.42 * max(hollow, 0.0) + 0.14 * max(-hollow, 0.0);
      hue *= 1.0 - 0.40 * smoothstep(0.05, 0.7, -N.y);
      diffuseColor.rgb = mix(vec3(dot(hue, vec3(0.3, 0.5, 0.2))), hue, 0.90);
      vec3 across_ = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), turned);
      vec2 small = (closeForm.rg * 2.0 - 1.0) * mix(1.25, 0.8, smoothstep(10.0, 80.0, away)), big = farForm.rg * 2.0 - 1.0, top = (fe.rg * 2.0 - 1.0) * mix(0.5, 1.2, washed) * (1.0 - smoothstep(25.0, 90.0, away));
      lean_ = mix(across_ * (small.x + 1.0 * big.x) + vec3(0.0, 1.0, 0.0) * (small.y + 1.0 * big.y), vec3(top.x, 0.0, top.y), level_);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, 0.8 * wet_);')
      .replace('#include <normal_fragment_maps>', `
      { vec3 over = N + lean_ - N * dot(lean_, N); normal = normalize((viewMatrix * vec4(over, 0.0)).xyz); }`)
  }
  return material
}
