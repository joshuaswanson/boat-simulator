import * as THREE from 'three'
import { BREAKER_GLSL } from './breaker.js'
import { weather } from './sea.js'
import { AFTER_A_LAP, CELL, CELLS, PERIOD, ice } from './ice-field.js'

export const FREEBOARD = 0.36, RIDGE_HEIGHT = 2.3
const f = v => v.toFixed(4)

/** the same waves the open water is drawn with, so that ice and water never part */
export const wavesGlsl = ({ uWave, uRolling }) => /* glsl */`
  uniform vec4 uWave[${uWave.value.length}];
  uniform float uPhase[${uWave.value.length}];
  uniform float uSteepness;
  uniform vec4 uRolling[${uRolling.value.length}];
  ${BREAKER_GLSL}
  vec3 ride(vec2 rest, out vec2 lean) {
    float reach = length(rest), spacing = max(2.0, (reach - 135.0) * 0.03);
    vec3 p = vec3(rest.x, 0.0, rest.y);
    lean = vec2(0.0);
    for (int i = 0; i < ${uWave.value.length}; i++) {
      vec4 w = uWave[i];
      float a = w.w * smoothstep(2.0, 5.0, 6.2832 / w.z / spacing), at = w.z * dot(w.xy, rest) + uPhase[i], s = sin(at);
      p.xz -= w.xy * s * a * uSteepness;
      p.y += cos(at) * a;
      lean += w.xy * w.z * a * s;
    }
    if (uBreakerSize.x > 0.01) {
      vec2 slope;
      float ahead, across, steepening;
      p.y += breaker(p.xz, slope, ahead, across);
      p.xz += uBreaker.zw * thrown(ahead, across, steepening);
      lean += slope;
    }
    for (int i = 0; i < ${uRolling.value.length}; i++) {
      float at = dot(uRolling[i].xy, p.xz) + uRolling[i].w;
      p.y += cos(at) * uRolling[i].z;
      lean += uRolling[i].xy * sin(at) * uRolling[i].z;
    }
    return p;
  }`

export const NOISE_GLSL = /* glsl */`
  float chance(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float drift_(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), f.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), f.x), f.y);
  }
  vec3 brokenFace(float down, vec2 along, float thick) {
    float layers = drift_(vec2(along.x * 0.9 + along.y * 0.7, down * thick * 13.0)) * 0.6 + drift_(vec2(along.x * 3.1 - along.y * 2.3, down * thick * 31.0)) * 0.4;
    vec3 blue = mix(vec3(0.42, 0.62, 0.68), vec3(0.17, 0.39, 0.46), smoothstep(0.10, 0.85, down));
    blue = mix(blue, vec3(0.27, 0.31, 0.24), 0.65 * smoothstep(0.80, 1.0, down));
    return mix(blue * (0.72 + 0.56 * layers), vec3(0.82, 0.87, 0.90), 1.0 - smoothstep(0.06, 0.16, down + 0.05 * (layers - 0.5)));
  }`

const FIELD_GLSL = /* glsl */`
  uniform sampler2D uSites, uIce, uRelief;
  uniform vec2 uDrift;
  vec2 siteOf(ivec2 c) { return (vec2(c) + 0.1 + 0.8 * texelFetch(uSites, c & ${CELLS - 1}, 0).rg) * ${f(CELL)}; }
  vec4 stateOf(ivec2 c) { return texelFetch(uIce, c & ${CELLS - 1}, 0); }
  bool frozen(ivec2 c, bool lapped) { vec4 s = stateOf(c); return s.r > 0.5 && (lapped || s.g < 0.5); }
  ivec2 cellAt(vec2 w) {
    ivec2 at = ivec2(floor(w / ${f(CELL)})), own = at;
    float nearest = 1e9;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      ivec2 c = at + ivec2(i, j);
      vec2 d = siteOf(c) - w;
      float far = dot(d, d);
      if (far < nearest) { nearest = far; own = c; }
    }
    return own;
  }
  float toEdge(vec2 w, ivec2 own, out float torn) {
    vec2 a = siteOf(own) - w;
    float edge = 1e9;
    torn = 0.0;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      if (i == 0 && j == 0) continue;
      ivec2 other = own + ivec2(i, j);
      vec2 b = siteOf(other) - w;
      float far = dot(0.5 * (a + b), normalize(b - a));
      if (far < edge) { edge = far; torn = fract(dot(texelFetch(uSites, own & 255, 0).ba + texelFetch(uSites, other & 255, 0).ba, vec2(7.13, 3.77))); }
    }
    return edge;
  }
  float ridgeAt(vec2 w) { return texture2D(uRelief, w / ${f(PERIOD)}).r; }`

const SURFACE_GLSL = /* glsl */`
  float snowAt(vec2 w, float ridge, float fine) {
    vec2 blown = vec2(dot(w, vec2(-0.64, 0.77)), dot(w, vec2(0.77, 0.64)));
    float dunes = drift_(blown * vec2(0.035, 0.11)) * 0.20 + drift_(blown * vec2(0.13, 0.42) + 7.0) * 0.10;
    float ribs = drift_(blown * vec2(0.55, 2.1) + 3.0) * 0.045 * fine + drift_(blown * vec2(2.3, 7.7)) * 0.012 * fine;
    float rubble = (1.0 - abs(2.0 * drift_(w * 0.55 + 4.0) - 1.0)) * 0.7 + (1.0 - abs(2.0 * drift_(w * 1.4) - 1.0)) * 0.35 * fine + drift_(w * 3.9) * 0.12 * fine;
    return dunes + ribs + ridge * (0.55 * ${f(RIDGE_HEIGHT)} + rubble * smoothstep(0.08, 0.5, ridge));
  }`

export function createIceSheet(sea, geometry) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0 }), waves = wavesGlsl(sea)
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, ice, { uBlowing: weather.uniforms.uGale })
    for (const name of ['uWave', 'uPhase', 'uSteepness', 'uRolling', 'uBreaker', 'uBreakerSize', 'uDrift', 'uToBoat', 'uHull', 'uHalf', 'uFair', 'uTime']) shader.uniforms[name] = sea[name]
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
        ${waves}
        uniform sampler2D uRelief;
        uniform vec2 uDrift;
        varying vec2 vRest, vLean;
        varying vec3 vPlace;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', /* glsl */`
        vRest = position.xz;
        vec3 transformed = ride(vRest, vLean);
        transformed.y += ${f(FREEBOARD)} + ${f(0.55 * RIDGE_HEIGHT)} * texture2D(uRelief, (vRest + uDrift) / ${f(PERIOD)}).r;
        vPlace = transformed;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying vec2 vRest, vLean;
        varying vec3 vPlace;
        uniform mat4 uToBoat;
        uniform vec3 uHull;
        uniform sampler2D uHalf;
        uniform float uFair, uTime, uBlowing;
        ${NOISE_GLSL}${FIELD_GLSL}${SURFACE_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */`
        vec3 b_ = (uToBoat * vec4(vPlace, 1.0)).xyz;
        if (b_.x > 0.5 && b_.x < uHull.x - 0.5 && b_.y < uHull.z && abs(b_.z) < texture2D(uHalf, vec2(b_.x / uHull.x, clamp((b_.y - uHull.y) / (uHull.z - uHull.y), 0.01, 0.99))).r - 0.1) discard;
        vec2 lying_ = vRest + uDrift, world = lying_;
        vec2 bent_ = vec2(drift_(world * 0.23), drift_(world * 0.23 + 47.0)) - 0.5, nicked_ = vec2(drift_(world * 0.71 + 13.0), drift_(world * 0.71 + 71.0)) - 0.5;
        world += 2.7 * bent_ + 1.4 * nicked_ + 0.10 * vec2(drift_(world * 1.7), drift_(world * 1.7 + 31.0)) - 0.05;
        vec3 looking = vPlace - cameraPosition;
        float far_ = length(looking), wall_ = -1.0;
        looking /= far_;
        bool lapped = max(abs(vRest.x), abs(vRest.y)) > ${f(AFTER_A_LAP)};
        ivec2 cell_ = cellAt(world);
        vec4 state_ = stateOf(cell_);
        vec2 toward_ = vec2(0.0);
        if (!frozen(cell_, lapped)) {
          if (far_ > 420.0 || looking.y > -0.004) discard;
          vec2 run_ = looking.xz / -looking.y * ${f(FREEBOARD)};
          run_ *= min(1.0, 5.0 / max(length(run_), 1e-3));
          float low = 0.0, high = -1.0;
          int most = far_ < 140.0 ? 10 : 5;
          for (int i = 1; i <= most; i++) {
            float t = float(i) / float(most);
            if (frozen(cellAt(world + run_ * t), lapped)) { high = t; break; }
            low = t;
          }
          if (high < 0.0) discard;
          for (int i = 0; i < 4; i++) { float t = 0.5 * (low + high); if (frozen(cellAt(world + run_ * t), lapped)) high = t; else low = t; }
          wall_ = high;
          world += run_ * high;
          lying_ += run_ * high;
          toward_ = -normalize(run_);
        }
        float fine_ = 1.0 - smoothstep(20.0, 110.0, far_), ridge_ = ridgeAt(lying_), e_ = max(0.05, far_ * 0.0012);
        float high_ = snowAt(lying_, ridge_, fine_);
        vec2 grade_ = vec2(snowAt(lying_ + vec2(e_, 0.0), ridgeAt(lying_ + vec2(e_, 0.0)), fine_), snowAt(lying_ + vec2(0.0, e_), ridgeAt(lying_ + vec2(0.0, e_)), fine_)) - high_;
        grade_ = clamp(grade_ / e_, -1.6, 1.6) * mix(1.0, 0.35, smoothstep(150.0, 900.0, far_));
        float patch_ = drift_(lying_ * 0.021) * 0.6 + drift_(lying_ * 0.083 + 5.0) * 0.4, bare_ = smoothstep(0.60, 0.78, patch_ + 0.10 * drift_(lying_ * 0.9)) * (1.0 - smoothstep(0.03, 0.12, ridge_));
        diffuseColor.rgb = mix(vec3(0.80, 0.845, 0.885), vec3(0.50, 0.64, 0.72), 0.55 * bare_) * (0.94 + 0.10 * drift_(lying_ * 0.35));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.66, 0.74), 0.45 * smoothstep(0.25, 0.8, ridge_) * smoothstep(0.55, 0.8, drift_(lying_ * 0.9)));
        if (state_.b > 0.5 && wall_ < 0.0 && far_ < 260.0) {
          float torn_, edge_ = toEdge(world, cell_, torn_), hair_ = 1.0 - smoothstep(0.012, 0.035 + far_ * 0.0012, edge_);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.24, 0.29), 0.60 * hair_ * step(0.72, torn_) * (0.4 + 0.6 * drift_(lying_ * 1.3)));
        }
        float wet_ = 0.0;
        if (uBlowing > 0.6 && wall_ < 0.0) {
          vec2 gust_ = vec2(dot(vRest + uDrift, vec2(-0.64, 0.77)), dot(vRest + uDrift, vec2(0.77, 0.64)));
          gust_.y += 1.6 * sin(gust_.x * 0.045 + 0.6 * uTime) + 0.5 * sin(gust_.x * 0.19 - 1.7 * uTime);
          float strand_ = drift_(vec2(gust_.x * 0.045 - uTime * 0.75, gust_.y * 0.34)) * 0.55 + drift_(vec2(gust_.x * 0.11 - uTime * 2.1, gust_.y * 1.15 + 9.0)) * 0.45;
          float gusting_ = drift_(vec2(gust_.x * 0.011 - uTime * 0.17, gust_.y * 0.02));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.12, 1.15, 1.18), 0.75 * smoothstep(0.6, 2.0, uBlowing) * smoothstep(0.44, 0.80, strand_ + 0.22 * (gusting_ - 0.5)));
        }
        if (wall_ >= 0.0) { wet_ = 1.0; diffuseColor.rgb = brokenFace(wall_ * 0.42, lying_, 1.1) * mix(1.0, 0.62, smoothstep(0.55, 1.0, wall_)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, 0.66, bare_), 0.30, wet_);')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        normal = normalize(mat3(viewMatrix) * (wall_ >= 0.0 ? vec3(toward_.x + 0.5 * (drift_(lying_ * 3.1) - 0.5), 0.10, toward_.y + 0.5 * (drift_(lying_ * 3.1 + 7.0) - 0.5)) : vec3(vLean.x - grade_.x, 1.0, vLean.y - grade_.y)));`)
  }
  const sheet = new THREE.Mesh(geometry, material)
  sheet.frustumCulled = false
  sheet.receiveShadow = true
  return sheet
}
