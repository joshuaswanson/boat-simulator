import * as THREE from 'three'
import { FALLS, TILE } from './canyon-land.js'
import { SHADED, shades } from './canyon-beds.js'
import { SUNWARD } from './canyon-scale.js'
import { NOISE, ROCK_GLSL } from './canyon-noise.js'
import { CENTRE_GLSL, RIVER_GLSL, boatWater } from './canyon-wash.js'

/** where a wall would hide the boat it is lowered to the height of its bank, as far off as `uPast`, and whatever stands on it is taken away as far off as `uNearer`. `uOpened` is how far this has gone on either side of the river */
export const sight = { uOpened: { value: new THREE.Vector2() }, uNearer: { value: 0 }, uPast: { value: 0 } }
export const OPENED_GLSL = `uniform vec2 uOpened; uniform float uNearer, uPast;
  float opened_(vec3 at, float away, float until) { return (at.z > centre_(at.x) ? uOpened.y : uOpened.x) * (1.0 - smoothstep(until - 2.5, until, away)); }`

/** where shot has burst on the rock, as a place on one tile and how wide */
export const scars = { uScars: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) }, uScarred: { value: 0 } }

const loader = new THREE.TextureLoader(), scans = Object.fromEntries(await Promise.all([['uNearHue', 'near-hue'], ['uNearForm', 'near-form'], ['uFarHue', 'far-hue'], ['uFarForm', 'far-form']].map(async ([name, file]) =>
  [name, { value: Object.assign(await loader.loadAsync(`canyon/${file}.webp`), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }) }])))
const SHARPER = '0.62', DEPTH = '0.10', GRAIN = '0.71', MEAN = '0.5'
const DROP = (FALLS / TILE).toFixed(6), NEAR = 3.4, FAR = 14

/** sandstone skinned with two scanned cliffs: one seen close to, with its layers and its grain, and one from further off, with its great cracks */
export function sandstone() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, NOISE, boatWater, sight, scans, scars, { uShades: shades, uSunward: { value: SUNWARD } })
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
      uniform sampler2D uNearHue, uNearForm, uFarHue, uFarForm, uShades; uniform vec3 uSunward; uniform vec4 uScars[24]; uniform int uScarred;
      ${ROCK_GLSL}
      ${RIVER_GLSL}
      vec3 lean_; float wet_;
      float toss_(float k) { return fract(sin(k * 91.17) * 4375.85); }
      /** each course of the scan is shifted along the one below, so that it never stacks up in a pattern */
      vec2 course_(vec2 p, float size, float seed) { vec2 q = p / size; q.x += toss_(floor(q.y) + seed) * 7.0; return q; }
      /** the walls are seen from the nearest two of four sides, so that the stone is hardly drawn out wherever it faces */
      vec2 side_(float k) { float a = ${(Math.PI / 4).toFixed(7)} * k; return vec2(-sin(a), cos(a)); }
      void scan_(sampler2D hues, sampler2D forms, vec2 p, vec4 by, float size, float seed, out vec3 hue, out vec3 form) {
        vec2 q = course_(p, size, seed);
        by *= ${SHARPER} / size;
        hue = textureGrad(hues, q, by.xy, by.zw).rgb;
        form = textureGrad(forms, q, by.xy, by.zw).rgb;
      }
      float stands_near_(vec2 p, vec4 by, float seed) { by *= 1.0 / ${NEAR.toFixed(2)}; return textureGrad(uNearForm, course_(p, ${NEAR.toFixed(2)}, seed), by.xy, by.zw).b; }
      /** how much of the sun gets past the chips and cracks standing between it and this spot */
      float past_(vec2 p, vec4 by, float seed, float own, vec2 sunward) {
        float hides = max(stands_near_(p + 0.016 * sunward, by, seed) - own - 0.05, stands_near_(p + 0.045 * sunward, by, seed) - own - 0.14);
        return 1.0 - smoothstep(0.0, 0.16, hides);
      }`).replace('#include <color_fragment>', `
      if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vStands) discard;
      vec3 sheer = cross(dFdx(vRock), dFdy(vRock));
      vec2 off_ = onRiver_(outFrom_(vRock.xz, 1.3));
      vec4 runs_ = texture2D(uRiver, off_), leans_ = texture2D(uLean, off_);
      float over_ = vRock.y - runs_.z - leans_.w;
      vec2 own_ = onRiver_(vRock.xz);
      if (max(over_, vRock.y - texture2D(uRiver, own_).z - texture2D(uLean, own_).w) < -3.5) { gl_FragColor = vec4(0.16, 0.13, 0.08, 1.0); return; }
      vec3 N = inverseTransformDirection(normalize(vNormal), viewMatrix);
      if (vLowered > 0.01 && dot(sheer, sheer) > 1e-14) { sheer = normalize(sheer); N = dot((viewMatrix * vec4(sheer, 0.0)).xyz, vViewPosition) < 0.0 ? -sheer : sheer; }
      vec3 along_x = dFdx(vRock), along_y = dFdy(vRock), faces = N;
      if (dot(sheer, sheer) > 1e-14) { vec3 flatly = normalize(sheer); faces = normalize(N + 0.8 * (dot(flatly, N) < 0.0 ? -flatly : flatly)); }
      float away = length(vViewPosition), level_ = smoothstep(0.58, 0.82, abs(faces.y)), wobble = n_(vRock * 0.23) - 0.5;
      #ifdef USE_INSTANCING
        level_ *= 0.35;
      #endif
      float around = mod(atan(faces.z, faces.x) / ${(Math.PI / 4).toFixed(7)} + 8.0, 4.0), lower = floor(around), turned = smoothstep(0.35, 0.65, around - lower), upper = mod(lower + 1.0, 4.0);
      vec2 sideA = side_(lower), sideB = side_(upper), p = vec2(0.0, vStrata.x + 0.5 * wobble), pa = vec2(dot(vRock.xz, sideA), p.y), pb = vec2(dot(vRock.xz, sideB), p.y);
      vec2 rises = vec2(dFdx(p.y), dFdy(p.y));
      vec4 byA = vec4(dot(along_x.xz, sideA), rises.x, dot(along_y.xz, sideA), rises.y), byB = vec4(dot(along_x.xz, sideB), rises.x, dot(along_y.xz, sideB), rises.y);
      float seedA = 3.0 + 5.0 * lower, seedB = 3.0 + 5.0 * upper, close_ = 1.0 - smoothstep(14.0, 46.0, away), closest = 1.0 - smoothstep(5.0, 24.0, away);
      vec3 gaze = inverseTransformDirection(normalize(vViewPosition), viewMatrix), ha, fa, hb, fb, hc, fc, hd, fd, he, fe;
      float meets = 0.35 + abs(dot(gaze, N));
      bool isA = turned < 1.0 && level_ < 1.0, isB = turned > 0.0 && level_ < 1.0;
      ha = hb = hc = hd = he = vec3(0.5); fa = fb = fc = fd = fe = vec3(0.5);
      if (isA) {
        if (close_ > 0.0) pa += close_ * ${DEPTH} * (stands_near_(pa, byA, seedA) - 0.5) * vec2(dot(gaze.xz, sideA), gaze.y) / meets;
        scan_(uNearHue, uNearForm, pa, byA, ${NEAR.toFixed(2)}, seedA, ha, fa);
        scan_(uFarHue, uFarForm, pa, byA, ${FAR.toFixed(2)}, seedA + 2.0, hc, fc);
      }
      if (isB) {
        if (close_ > 0.0) pb += close_ * ${DEPTH} * (stands_near_(pb, byB, seedB) - 0.5) * vec2(dot(gaze.xz, sideB), gaze.y) / meets;
        scan_(uNearHue, uNearForm, pb, byB, ${NEAR.toFixed(2)}, seedB, hb, fb);
        scan_(uFarHue, uFarForm, pb, byB, ${FAR.toFixed(2)}, seedB + 2.0, hd, fd);
      }
      vec3 grainHue = vec3(${MEAN}), grainForm = vec3(0.5);
      float shaded = 1.0;
      if (close_ > 0.0) {
        vec2 sunA = vec2(dot(uSunward.xz, sideA), uSunward.y), sunB = vec2(dot(uSunward.xz, sideB), uSunward.y);
        shaded = mix(1.0, mix(isA ? past_(pa, byA, seedA, fa.b, sunA) : 1.0, isB ? past_(pb, byB, seedB, fb.b, sunB) : 1.0, turned), close_ * (1.0 - level_));
      }
      if (closest > 0.0) {
        vec3 ga = vec3(0.5), ka = ga, gb = ga, kb = ga;
        if (isA) scan_(uNearHue, uNearForm, pa.yx * vec2(1.0, -1.0) + 3.7, vec4(byA.y, -byA.x, byA.w, -byA.z), ${GRAIN}, 31.0, ga, ka);
        if (isB) scan_(uNearHue, uNearForm, pb.yx * vec2(1.0, -1.0) + 9.1, vec4(byB.y, -byB.x, byB.w, -byB.z), ${GRAIN}, 37.0, gb, kb);
        grainHue = mix(grainHue, mix(ga, gb, turned), closest);
        grainForm = mix(ka, kb, turned);
        grainForm = mix(vec3(0.5), vec3(1.0 - grainForm.g, grainForm.r, grainForm.b), closest);
      }
      vec2 flat_ = vRock.xz + 1.3 * vec2(n_(vRock * 0.11), n_(vRock * 0.11 + 9.0)), other_ = mat2(0.80, 0.60, -0.60, 0.80) * flat_;
      vec3 hf, ff;
      float washed = 1.0 - smoothstep(3.6, 5.2, vRock.y);
      level_ *= 1.0 - 0.72 * washed * (1.0 - smoothstep(0.88, 0.97, N.y));
      vec2 flatX = along_x.xz, flatY = along_y.xz, otherX = mat2(0.80, 0.60, -0.60, 0.80) * flatX, otherY = mat2(0.80, 0.60, -0.60, 0.80) * flatY;
      if (level_ > 0.0) {
        he = textureGrad(uFarHue, flat_ / 4.3, flatX / 4.3, flatY / 4.3).rgb; fe = textureGrad(uFarForm, flat_ / 4.3, flatX / 4.3, flatY / 4.3).rgb;
        hf = textureGrad(uFarHue, other_ / 9.7, otherX / 9.7, otherY / 9.7).rgb; ff = textureGrad(uFarForm, other_ / 9.7, otherX / 9.7, otherY / 9.7).rgb;
        he = mix(he, textureGrad(uNearHue, other_ / 2.9, otherX / 2.9, otherY / 2.9).rgb, washed); fe = mix(fe, textureGrad(uNearForm, other_ / 2.9, otherX / 2.9, otherY / 2.9).rgb, washed);
        float which = (1.0 - washed) * smoothstep(0.35, 0.65, n_(vRock * 0.19 + 4.0)) * 0.7;
        he = mix(he, hf, which); fe = mix(fe, ff, which);
      }
      vec3 closeHue = mix(ha, hb, turned), closeForm = mix(fa, fb, turned), farHue = mix(hc, hd, turned), farForm = mix(fc, fd, turned);
      float grit = closeForm.b, hollow = clamp(vStrata.y, -1.0, 1.0);
      vec4 shade = texture2D(uShades, vec2(0.5, (p.y + 0.12 * (grit - 0.5) - ${SHADED[0].toFixed(1)}) / ${SHADED[1].toFixed(1)}));
      vec3 hue = shade.rgb * shade.rgb;
      hue *= mix(0.80, 1.16, n_(vRock * vec3(0.045, 0.03, 0.045))) * mix(0.88, 1.12, n_(vec3(vRock.x * 0.3, p.y * 1.4, vRock.z * 0.3)));
      float flatness = 1.0 - level_;
      hue *= mix(vec3(1.0), closeHue * closeHue * 3.6 + 0.10, 0.90 * flatness);
      hue *= mix(vec3(1.0), vec3(dot(farHue, vec3(0.33))) * 1.7 + 0.12, 0.75 * flatness);
      float along = mix(pa.x, pb.x, turned), run = vRock.y + 1.5 * n_(vec3(along * 0.7, 3.0, 8.0));
      float streaks = 0.55 * n_(vec3(along * 1.1, run * 0.030, 3.0)) + 0.30 * n_(vec3(along * 3.7, run * 0.05, 9.0)) + 0.15 * n_(vec3(along * 9.1, run * 0.09, 14.0)), varnish = smoothstep(0.50, 0.70, streaks + 0.62 * (n_(vec3(along * 0.055, run * 0.045, 21.0)) - 0.56) + 0.14 * (farForm.b - 0.5)) * (1.0 - smoothstep(0.15, 0.55, N.y));
      hue = mix(hue, vec3(0.060, 0.042, 0.038) * (0.6 + 0.9 * closeHue.g), 0.62 * varnish);
      vec3 dust = mix(vec3(0.36, 0.175, 0.095), vec3(0.45, 0.27, 0.17), n_(vRock * 0.6)) * (0.45 + 1.1 * he.g) * mix(0.72, 1.06, smoothstep(0.1, 0.6, fe.b)) * mix(0.75, 1.15, n_(vRock * 1.7)) * (0.82 + 0.36 * n_(vRock * 31.0));
      dust = mix(dust, mix(vec3(0.15, 0.108, 0.08), vec3(0.34, 0.245, 0.18), fe.b) * (0.25 + 1.5 * he.g), washed);
      hue = mix(hue, dust, level_ * 0.85 * smoothstep(-0.1, 0.3, N.y));
      hue *= mix(1.0, clamp(grainHue.g * grainHue.g / ${(0.25).toFixed(3)}, 0.35, 1.9), 0.55) * mix(1.0, 0.55 + 0.9 * grainForm.b, closest * 0.6);
      hue *= mix(0.50, 1.0, shaded);
      hue = mix(hue, mix(vec3(0.16, 0.115, 0.085), vec3(0.31, 0.235, 0.175), grit) * (0.5 + closeHue.g), 0.62 * (1.0 - smoothstep(1.8, 4.6, vRock.y + 0.8 * wobble)));
      float throws_ = (0.10 + 0.09 * min(length(runs_.xy), 5.0) + 0.85 * leans_.z) * (0.35 + 1.3 * n_(vec3(vRock.x * 0.8, vRock.z * 0.8, 40.0))), ragged = over_ + 0.22 * (grit - 0.5) + 0.16 * (n_(vRock * 5.0) - 0.5);
      wet_ = 1.0 - smoothstep(0.75 * throws_, 1.15 * throws_ + 0.05, ragged);
      float damp_ = 1.0 - smoothstep(throws_, 2.2 * throws_ + 0.35, ragged), slime = (1.0 - smoothstep(0.0, 0.16 + 0.35 * throws_, ragged)) * smoothstep(0.25, 0.6, n_(vRock * 1.3));
      hue = mix(hue, vec3(0.050, 0.052, 0.026) * (0.5 + closeHue.g), 0.5 * slime);
      hue *= (1.0 - 0.50 * wet_) * (1.0 - 0.22 * damp_);
      hue *= mix(1.0, smoothstep(0.05, 0.55, grit), 0.55 * flatness) * mix(1.0, smoothstep(0.02, 0.45, farForm.b), 0.55 * flatness);
      hue *= 1.0 - 0.42 * max(hollow, 0.0) + 0.14 * max(-hollow, 0.0);
      hue *= 1.0 - 0.40 * smoothstep(0.05, 0.7, -N.y);
      float burst_ = 9.0;
      for (int i = 0; i < uScarred; i++) burst_ = min(burst_, distance(vRock, uScars[i].xyz) / uScars[i].w);
      if (burst_ < 2.2) {
        float ragged_ = burst_ + 0.55 * (n_(vRock * 4.1) - 0.5) + 0.35 * (n_(vRock * 11.0) - 0.5), fresh_ = 1.0 - smoothstep(0.86, 0.98, ragged_), dusted_ = 1.0 - smoothstep(0.9, 2.0, ragged_);
        hue = mix(hue, vec3(0.52, 0.31, 0.20), 0.30 * dusted_);
        hue = mix(hue, vec3(0.60, 0.33, 0.20) * (0.55 + 0.8 * n_(vRock * 17.0)) * (1.0 - 0.62 * smoothstep(0.62, 0.05, ragged_)), fresh_);
        wet_ *= 1.0 - fresh_;
      }
      diffuseColor.rgb = mix(vec3(dot(hue, vec3(0.3, 0.5, 0.2))), hue, 0.90);
      vec3 acrossA = vec3(sideA.x, 0.0, sideA.y), acrossB = vec3(sideB.x, 0.0, sideB.y);
      vec2 small = (closeForm.rg * 2.0 - 1.0) * mix(1.25, 0.8, smoothstep(10.0, 80.0, away)), big = farForm.rg * 2.0 - 1.0, top = (fe.rg * 2.0 - 1.0) * mix(0.5, 1.2, washed) * (1.0 - smoothstep(25.0, 90.0, away));
      small += (grainForm.rg * 2.0 - 1.0) * 0.8;
      vec3 across_ = mix(acrossA * (fa.r + fc.r - 1.0), acrossB * (fb.r + fd.r - 1.0), turned) * 2.0 + mix(acrossA, acrossB, turned) * (grainForm.r * 2.0 - 1.0) * 0.8;
      lean_ = mix(across_ + vec3(0.0, 1.0, 0.0) * (small.y + 1.0 * big.y), vec3(top.x + grainForm.r - 0.5, 0.0, top.y + grainForm.g - 0.5), level_);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, 0.8 * wet_);')
      .replace('#include <normal_fragment_maps>', `
      { vec3 over = N + lean_ - N * dot(lean_, N); normal = normalize((viewMatrix * vec4(over, 0.0)).xyz); }`)
  }
  return material
}
