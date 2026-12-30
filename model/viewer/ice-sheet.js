import * as THREE from 'three'
import { BREAKER_GLSL } from './breaker.js'
import { weather } from './sea.js'
import { AFTER_A_LAP, CELL, CELLS, ICE_GLSL, PERIOD, ice } from './ice-field.js'

export const FREEBOARD = 0.36, RIDGE_HEIGHT = 2.3
const SHEET_THICK = 1.15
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

/** the worn, crooked outline of the floes */
const FRAYED_GLSL = /* glsl */`
  vec2 frayed(vec2 w) {
    vec2 bent = vec2(drift_(w * 0.23), drift_(w * 0.23 + 47.0)) - 0.5, nicked = vec2(drift_(w * 0.71 + 13.0), drift_(w * 0.71 + 71.0)) - 0.5;
    w += 2.7 * bent + 1.4 * nicked;
    return w + 0.10 * vec2(drift_(w * 1.7), drift_(w * 1.7 + 31.0)) - 0.05;
  }`

/** ice holds the water beneath it down, right out to its worn edge */
export const UNDER_THE_ICE_GLSL = /* glsl */`${NOISE_GLSL}${FRAYED_GLSL}
  float heldDown(vec2 rest, float water) {
    float gives = pliant(rest);
    ivec2 c = ivec2(floor((rest + uDrift) / ${f(CELL)}));
    vec4 state = stateOf(c);
    if (gives >= 1.0 || (state.a < 0.5 && state.b < 0.5)) return water;
    float most = floeHeight(floeAt(c), rest) + ${f(FREEBOARD - 0.20)};
    if (state.a < 0.5) {
      if (water < most - 0.25) return water;
      c = cellAt(frayed(rest + uDrift));
      state = stateOf(c);
      if (state.r < 0.5 || state.g > 0.5) return water;
      most = floeHeight(floeAt(c), rest) + ${f(FREEBOARD - 0.20)};
    }
    return mix(min(water, most), water, gives);
  }`

/** carries whatever lies at one place, on the given cell of ice or, once that has gone, on the water */
export const BORNE_GLSL = /* glsl */`
  vec3 borne(vec2 rest, ivec2 c, bool evenBroken, out vec2 lean) {
    float gives = pliant(rest);
    if (c.x < 0 || gives >= 1.0) return ride(rest, lean);
    vec4 state = stateOf(c);
    if (state.r < 0.5 || (state.g > 0.5 && !evenBroken)) return ride(rest, lean);
    int id = floeAt(c);
    vec4 plane = floeSpan(id, 1);
    vec3 stiff = vec3(rest.x + plane.z, floeHeight(id, rest), rest.y + plane.w);
    lean = -plane.xy;
    if (gives <= 0.0) return stiff;
    vec3 water = ride(rest, lean);
    lean = mix(-plane.xy, lean, gives);
    return mix(stiff, water, gives);
  }`

const FIELD_GLSL = /* glsl */`
  uniform sampler2D uRelief;
  bool frozen(ivec2 c, bool lapped) { vec4 s = stateOf(c); return s.r > 0.5 && (lapped || s.g < 0.5); }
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
        varying vec3 vPlace;
        varying float vTop, vWater;
        ${NOISE_GLSL}${ICE_GLSL}${FRAYED_GLSL}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', /* glsl */`
        vRest = position.xz;
        vec3 transformed = ride(vRest, vLean);
        vWater = transformed.y;
        float gives_ = pliant(vRest);
        int floe_ = gives_ < 1.0 ? floeNear(frayed(vRest + uDrift)) : -1;
        if (floe_ >= 0) {
          vec2 moved_ = floeSpan(floe_, 1).zw;
          if (length(vRest) < 90.0) vWater = ride(2.0 * vRest + moved_ - transformed.xz, vLean).y;
          transformed = mix(vec3(vRest.x + moved_.x, floeHeight(floe_, vRest), vRest.y + moved_.y), transformed, gives_);
        }
        vTop = transformed.y;
        transformed.y += ${f(FREEBOARD)} + ${f(0.55 * RIDGE_HEIGHT)} * texture2D(uRelief, (vRest + uDrift) / ${f(PERIOD)}).r;
        vPlace = transformed;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying vec2 vRest, vLean;
        varying vec3 vPlace;
        varying float vTop, vWater;
        uniform vec2 uDrift;
        uniform mat4 uToBoat;
        uniform vec3 uHull;
        uniform sampler2D uHalf;
        uniform float uFair, uTime, uBlowing;
        ${NOISE_GLSL}${ICE_GLSL}${FRAYED_GLSL}${FIELD_GLSL}${SURFACE_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */`
        vec3 b_ = (uToBoat * vec4(vPlace, 1.0)).xyz;
        if (b_.x > 0.5 && b_.x < uHull.x - 0.5 && b_.y < uHull.z && abs(b_.z) < texture2D(uHalf, vec2(b_.x / uHull.x, clamp((b_.y - uHull.y) / (uHull.z - uHull.y), 0.01, 0.99))).r - 0.1) discard;
        vec2 lying_ = vRest + uDrift, world = frayed(lying_), lean_ = vLean;
        vec3 looking = vPlace - cameraPosition;
        float far_ = length(looking), wall_ = -1.0;
        looking /= far_;
        bool lapped = max(abs(vRest.x), abs(vRest.y)) > ${f(AFTER_A_LAP)};
        ivec2 cell_ = cellAt(world);
        bool stiff_ = pliant(vRest) <= 0.0;
        if (stiff_ && frozen(cell_, lapped) && looking.y < -0.004) {
          float over_ = vTop - floeHeight(floeAt(cell_), vRest);
          if (abs(over_) > 0.015) {
            vec2 on_ = looking.xz / -looking.y * over_;
            lying_ += on_ * min(1.0, 3.0 / max(length(on_), 1e-3));
            world = frayed(lying_);
            cell_ = cellAt(world);
          }
        }
        vec4 state_ = stateOf(cell_);
        vec2 toward_ = vec2(0.0);
        float deep_ = 0.0, clear_ = 1.0;
        if (!frozen(cell_, lapped)) {
          if (far_ > 420.0 || looking.y > -0.004 || state_.b < 0.5) discard;
          vec2 run_ = looking.xz / -looking.y * ${f(SHEET_THICK)};
          float share_ = min(1.0, 5.0 / max(length(run_), 1e-3));
          run_ *= share_;
          float low = 0.0, high = -1.0;
          int most = far_ < 140.0 ? 10 : 5;
          for (int i = 1; i <= most; i++) {
            float t = float(i) / float(most);
            if (frozen(cellAt(world + run_ * t), lapped)) { high = t; break; }
            low = t;
          }
          if (high < 0.0) discard;
          for (int i = 0; i < 4; i++) { float t = 0.5 * (low + high); if (frozen(cellAt(world + run_ * t), lapped)) high = t; else low = t; }
          world += run_ * high;
          lying_ += run_ * high;
          cell_ = cellAt(world + run_ * 0.002);
          state_ = stateOf(cell_);
          float ray_ = vPlace.y - ${f(SHEET_THICK)} * share_ * high, top_ = stiff_ ? floeHeight(floeAt(cell_), lying_ - uDrift) + ${f(FREEBOARD)} + ${f(0.55 * RIDGE_HEIGHT)} * ridgeAt(lying_) : vPlace.y;
          clear_ = ray_ - (vWater - dot(vLean, run_ * high));
          deep_ = top_ - ray_;
          if (clear_ < -0.03 || deep_ > ${f(SHEET_THICK)}) discard;
          if (deep_ > 0.0) wall_ = deep_ / ${f(SHEET_THICK)};
          toward_ = -normalize(run_);
        }
        if (stiff_) lean_ = -floeSpan(floeAt(cell_), 1).xy;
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
        if (wall_ >= 0.0) { wet_ = 1.0; diffuseColor.rgb = brokenFace(wall_, lying_, 1.1) * mix(0.62, 1.0, smoothstep(0.0, 0.16, clear_)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, 0.66, bare_), 0.30, wet_);')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        normal = normalize(mat3(viewMatrix) * (wall_ >= 0.0 ? vec3(toward_.x + 0.5 * (drift_(lying_ * 3.1) - 0.5), 0.10, toward_.y + 0.5 * (drift_(lying_ * 3.1 + 7.0) - 0.5)) : vec3(lean_.x - grade_.x, 1.0, lean_.y - grade_.y)));`)
  }
  const sheet = new THREE.Mesh(geometry, material)
  sheet.frustumCulled = false
  sheet.receiveShadow = true
  return sheet
}
