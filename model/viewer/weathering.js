import * as THREE from 'three'
import { everywhere } from './occlusion.js'
import { flash, squall, weather } from './sea.js'

const N = 512
let seed = 7
const random = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647 }

function clouds(cells, octaves, gain) {
  const out = new Float32Array(N * N)
  let strength = 1
  for (let o = 0; o < octaves; o++, cells *= 2, strength *= gain) {
    const lattice = Float32Array.from({ length: cells * cells }, random), scale = cells / N
    for (let y = 0; y < N; y++) {
      const v = y * scale, j = Math.floor(v), f = v - j, b = f * f * (3 - 2 * f), low = j % cells * cells, high = (j + 1) % cells * cells
      for (let x = 0; x < N; x++) {
        const u = x * scale, i = Math.floor(u), g = u - i, a = g * g * (3 - 2 * g), l = i % cells, r = (i + 1) % cells
        out[y * N + x] += strength * ((lattice[low + l] * (1 - a) + lattice[low + r] * a) * (1 - b) + (lattice[high + l] * (1 - a) + lattice[high + r] * a) * b)
      }
    }
  }
  return out
}

function evenedOut(values) {
  const sorted = values.slice().sort(), out = new Float32Array(values.length)
  for (let i = 0; i < values.length; i++) {
    let low = 0, high = sorted.length - 1
    while (low < high) { const m = low + high >> 1; sorted[m] < values[i] ? low = m + 1 : high = m }
    out[i] = low / sorted.length
  }
  return out
}

function texture(channels) {
  const data = new Uint8Array(N * N * 4)
  channels.forEach((values, c) => { for (let i = 0; i < N * N; i++) data[i * 4 + c] = 255 * THREE.MathUtils.clamp(values[i], 0, 1) })
  const t = new THREE.DataTexture(data, N, N)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

function slopes(height, strength) {
  const across = new Float32Array(N * N), up = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x
    across[i] = 0.5 + strength * (height[y * N + (x + 1) % N] - height[y * N + (x + N - 1) % N])
    up[i] = 0.5 + strength * (height[(y + 1) % N * N + x] - height[(y + N - 1) % N * N + x])
  }
  return [across, up]
}

function surfaces() {
  const broad = clouds(4, 7, 0.55), scabs = clouds(16, 5, 0.75), grain = clouds(64, 3, 0.8), veins = clouds(8, 6, 0.6)
  return {
    uGrime: { value: texture([evenedOut(broad), evenedOut(scabs), evenedOut(grain), evenedOut(veins)]) },
    uRough: { value: texture([...slopes(evenedOut(broad), 7), ...slopes(evenedOut(scabs), 2.4)]) },
  }
}

const skins = surfaces()
export const createWear = ({ from, span }) => ({
  ...skins, uFrom: { value: from }, uSpan: { value: span }, uOpen: { value: everywhere(128, 128, 128, 255) }, uLamplight: { value: everywhere(128, 128, 128, 0) }, uToRig: { value: new THREE.Matrix4() },
  uWet: { value: 0 }, uLit: { value: 0 }, uTime: { value: 0 }, uFlame: { value: new THREE.Vector4(0, 0, 0, 0) }, uRun: { value: [] },
  uFlash: flash, uPour: squall, uGale: weather.uniforms.uGale, uFair: weather.uniforms.uFair,
})

const VERTEX_HEAD = /* glsl */`#include <common>
  attribute vec4 paint, trait, skin;
  uniform mat4 uToRig;
  varying vec3 vOnRig, vOnPart, vFaces;
  varying vec4 vPaint, vTrait, vSkin;`

const LIGHT_HEAD = /* glsl */`
  uniform sampler3D uOpen, uLamplight;
  uniform mat4 uToRig;
  uniform float uWet, uLit, uTime, uPour, uGale, uFair;
  uniform vec4 uFlame;
  uniform vec3 uFlash;
  varying vec3 vOnRig, vFaces;
  uniform vec3 uFrom, uSpan;
  const vec3 LAMP = vec3(1.0, 0.74, 0.44), FIRE = vec3(1.0, 0.42, 0.12);`

const LIGHT_BODY = /* glsl */`
  vec3 onRig = normalize(mat3(uToRig) * inverseTransformDirection(normal, viewMatrix)), flatRig = normalize(mat3(uToRig) * inverseTransformDirection(nonPerturbedNormal, viewMatrix));
  vec3 cell = (vOnRig + flatRig * 0.95 - uFrom) / uSpan;
  vec4 open = texture(uOpen, cell), glow = texture(uLamplight, cell);
  float openness = clamp(open.w + 2.0 * dot((open.xyz - 0.5) / 1.6, onRig), 0.0, 1.0);
  if (any(lessThan(cell, vec3(0.0))) || any(greaterThan(cell, vec3(1.0)))) { openness = 1.0; glow = vec4(0.5, 0.5, 0.5, 0.0); }
  float shut = 0.10 + 0.90 * pow(openness, 1.35);
  reflectedLight.indirectDiffuse *= shut;
  reflectedLight.indirectSpecular *= shut * mix(1.0, openness, 0.6);
  vec3 toLamp = normalize(glow.xyz - 0.5 + 1e-4), seenFrom = normalize(mat3(uToRig) * inverseTransformDirection(normalize(vViewPosition), viewMatrix));
  float pool = min(glow.w / max(1.0 - glow.w, 0.04), 12.0) * uLit, focus = 2.0 * length(glow.xyz - 0.5);
  float sheen = 1.0 - material.roughness, tight = exp2(3.0 + 7.0 * sheen);
  vec3 lit = LAMP * pool * (max(dot(onRig, toLamp), 0.0) * focus + 0.25 * (1.0 - focus) + 0.05);
  vec3 shine = LAMP * pool * pow(max(dot(onRig, normalize(toLamp + seenFrom)), 0.0), tight) * (0.04 + 0.9 * sheen * sheen) * tight * 0.02;
  vec3 toFlame = uFlame.xyz - vOnRig;
  float reach = dot(toFlame, toFlame);
  toFlame /= sqrt(reach);
  float fire = uFlame.w * 420.0 / (reach + 60.0) * (0.35 + 0.65 * openness);
  lit += FIRE * fire * max(dot(onRig, toFlame), 0.0);
  shine += FIRE * fire * pow(max(dot(onRig, normalize(toFlame + seenFrom)), 0.0), tight) * sheen * sheen * tight * 0.05;
  reflectedLight.directDiffuse += lit * material.diffuseColor * 0.42;
  reflectedLight.directSpecular += shine;`

const HAZE = /* glsl */`
  #ifdef RIG_HAZE
  float away = length(vViewPosition), veil = 1.0 - exp(-pow(away / (mix(1500.0 - 330.0 * uGale, 4200.0, uFair) * (1.0 - 0.62 * uPour) * SEEN_FOR), 1.25));
  vec3 grey = mix(mix(vec3(0.30, 0.335, 0.36) * (1.0 - 0.38 * smoothstep(1.0, 2.0, uGale)), vec3(0.205, 0.228, 0.242), uPour * 0.7), vec3(0.56, 0.66, 0.74), uFair) + vec3(0.05, 0.06, 0.088) * uFlash.z;
  outgoingLight = mix(outgoingLight, grey, veil);
  #endif
  #include <opaque_fragment>`

const PATTERNS = /* glsl */`
  uniform sampler2D uGrime, uRough;
  #ifdef NAVAL
  uniform sampler2D uMarks;
  uniform float uSoak;
  #else
  uniform vec4 uRun[8];
  #endif
  varying vec3 vOnPart;
  varying vec4 vPaint, vTrait, vSkin;
  float scatter(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec4 grime(vec2 p) { return texture2D(uGrime, p); }
  vec4 rough(vec2 p) { return texture2D(uRough, p) * 2.0 - 1.0; }
  bool is(float kind) { return abs(vPaint.w - kind) < 0.5; }
  vec2 ringed(vec2 p, float speed) {
    vec2 id = floor(p), at = fract(p) - 0.5, sum = vec2(0.0);
    float chance = scatter(id), age = fract(uTime * speed + chance), spin = floor(uTime * speed + chance);
    at -= (vec2(scatter(id + spin * 7.1), scatter(id + spin * 3.7 + 9.0)) - 0.5) * 0.5;
    float r = length(at), wave = sin((r - age * 0.5) * 60.0) * exp(-pow((r - age * 0.5) * 14.0, 2.0)) * (1.0 - age);
    return at / max(r, 0.01) * wave;
  }`

const SURFACE = /* glsl */`
  vec2 m = vSkin.xy, size = vSkin.zw, uv = m + vec2(vTrait.x * 91.0, vTrait.w * 57.0);
  float wear = vTrait.y, broad = step(0.5, vTrait.z), upness = vFaces.y / max(length(vFaces), 1e-3), upright = 1.0 - smoothstep(0.35, 0.85, abs(upness));
  if (upness > 0.8 && broad > 0.5) uv = vOnPart.xz;
  float px = max(length(dFdx(m)), length(dFdy(m))), fine = 1.0 - smoothstep(0.004, 0.05, px), medium = 1.0 - smoothstep(0.05, 0.4, px);
  vec4 wide = grime(uv * 0.037), mid = grime(uv * 0.17), near = grime(uv * 0.83 + 0.3), tiny = grime(uv * 4.1);
  vec2 gap = mix(vec2(9.0), min(m, size - m), step(0.001, size));
  float edge = min(gap.x, gap.y), below = size.y > 0.001 ? size.y - m.y : 3.0;
  vec3 base = pow(vPaint.rgb / 255.0, vec3(2.2)), tint = base;
  vec2 bump = vec2(0.0);
  float gloss = 0.52, metal = 0.0, rust = 0.0, puddled = 0.0;
  bool glazed = is(1.0), painted = is(0.0) || is(8.0) || is(4.0) || is(9.0) || is(11.0) || is(19.0);
  float grainy = near.b - 0.5;

  if (is(2.0)) { vec2 mesh = abs(fract(vOnPart.xz * 2.2) - 0.5); if (max(mesh.x, mesh.y) < 0.42) discard; }
  if (is(3.0)) {
    vec2 bars = abs(fract(vec2(vOnPart.x / 0.05, vOnPart.z / 0.12)) - 0.5);
    float thin = 1.0 - smoothstep(0.012, 0.045, px);
    if (thin > 0.02 && bars.x < 0.5 - mix(0.5, 0.14, thin) && bars.y < 0.5 - mix(0.5, 0.06, thin)) discard;
    tint = base * mix(0.45, 0.85, thin);
    metal = 0.15; gloss = 0.7;
  }
  if (is(8.0)) {
    float rib = m.x / 0.26 * 6.2832, seenRib = 1.0 - smoothstep(0.06, 0.14, px);
    bump.x += clamp(sin(rib) * 2.4, -1.0, 1.0) * 0.55 * seenRib * upright;
    tint *= 1.0 - 0.28 * seenRib * upright * smoothstep(0.1, -0.9, cos(rib));
  }
  if (is(4.0)) {
    bump += (rough(uv * 5.0).xy * 0.5 + rough(uv * 1.3).xy * 0.25) * fine;
    tint *= 0.78 + 0.30 * mid.r + 0.16 * grainy;
    float trodden = smoothstep(0.55, 0.9, grime(uv * 0.055 + 0.6).a);
    tint = mix(tint, vec3(0.115, 0.115, 0.108), trodden * 0.5 * (0.5 + near.g));
    float oil = smoothstep(0.90, 0.955, grime(uv * 0.11 + 0.17).r) * smoothstep(0.2, 0.5, mid.g + 0.2);
    tint *= 1.0 - 0.62 * oil;
    gloss = mix(0.74, 0.34, oil);
    puddled = smoothstep(0.52 - 0.30 * uWet, 0.68 - 0.30 * uWet, wide.a * 0.65 + mid.a * 0.35) * smoothstep(0.15, 0.55, uWet);
  }
  if (is(9.0)) {
    float plank = abs(fract(vOnPart.z / 0.5) - 0.5) * 0.5;
    tint *= (0.80 + 0.28 * mid.r + 0.10 * grainy) * (1.0 - 0.45 * (1.0 - smoothstep(0.004, 0.012 + px, plank)) * medium);
    float skid = smoothstep(0.80, 0.98, grime(vec2(uv.x * 0.02, uv.y * 0.33)).a) * smoothstep(9.0, 3.0, length(vOnRig.xz - vec2(53.0, -16.0)));
    tint = mix(tint, vec3(0.02), skid * 0.6);
    bump += rough(uv * 6.0).xy * 0.4 * fine;
    gloss = 0.7;
    puddled = smoothstep(0.60 - 0.3 * uWet, 0.75 - 0.3 * uWet, wide.a) * uWet;
  }
  if (is(5.0) || is(14.0)) {
    metal = 0.75; gloss = 0.42 + 0.25 * near.r;
    tint *= 0.75 + 0.4 * near.a;
    bump += rough(uv * 2.2).xy * 0.12 * fine;
    rust = smoothstep(0.62 - 0.42 * wear, 0.95 - 0.30 * wear, mid.g * 0.55 + near.r * 0.45) * 0.85;
    if (is(14.0)) { rust = max(rust, 0.25 + 0.5 * smoothstep(0.3, 0.8, grime(vec2(uv.x * 0.09, uv.y * 1.1)).r)); metal = 0.5; }
  }
  if (is(6.0)) {
    metal = 0.92; gloss = 0.26 + 0.18 * near.r;
    float band = min(abs(fract(max(m.x, m.y) / 0.9) - 0.5), 1.0) * 0.9;
    tint = vec3(0.60, 0.61, 0.61) * (0.8 + 0.25 * mid.r) * (1.0 - 0.5 * (1.0 - smoothstep(0.008, 0.02 + px, band)) * medium);
    bump += (rough(uv * 0.7).xy * 0.35 + rough(uv * 2.1).zw * 0.16) * medium;
  }
  if (is(7.0)) { gloss = 0.75; tint *= 0.8 + 0.5 * near.r; bump += rough(uv * 3.0).zw * 0.2 * fine; }
  if (is(11.0)) { float stripe = fract((vOnPart.x + vOnPart.z + vOnPart.y) / 0.34); tint = mix(vec3(0.012), base, smoothstep(0.5 - px * 2.0, 0.5 + px * 2.0, abs(stripe - 0.5) * 2.0)); }
  if (is(12.0)) { float along = size.x > size.y ? uv.y : uv.x, by = size.x > size.y ? uv.x : uv.y; tint *= 0.6 + 0.7 * grime(vec2(along * 6.0, by * 0.4)).r; gloss = 0.85; }
  if (is(13.0)) { gloss = 0.8; tint *= 0.78 + 0.35 * mid.r; bump += rough(uv * 0.9).xy * 0.30 * medium; }

  if (is(15.0)) {
    gloss = 0.20 + 0.16 * near.r;
    tint *= 0.90 + 0.16 * wide.r;
    tint = mix(tint, vec3(dot(tint, vec3(0.3, 0.6, 0.1))) * 1.5, 0.10 * wide.a + 0.10 * max(upness, 0.0));
    float weep = grime(vec2(vOnPart.x * 1.5, vOnPart.y * 0.10)).r * 0.6 + grime(vec2(vOnPart.x * 5.3, vOnPart.y * 0.22)).g * 0.4;
    tint *= 1.0 - 0.34 * smoothstep(0.58, 0.92, weep) * upright;
    tint = mix(tint, vec3(0.50), 0.13 * smoothstep(0.62, 0.95, mid.a) * (1.0 - uWet));
    gloss += 0.22 * smoothstep(0.55, 0.9, weep) * upright;
    bump += rough(uv * 0.23).xy * 0.035 + rough(uv * 6.0).xy * 0.012 * fine;
  }

  #ifdef NAVAL
  if (is(16.0)) { tint = vec3(0.020, 0.023, 0.024); metal = 0.35; gloss = 0.05; }
  if (is(17.0)) {
    float girth = (m.y + 0.22 * sin(m.y * 2.3 + vTrait.x * 9.0)) / 0.92, row = floor(girth), span = 0.7 + 1.9 * scatter(vec2(row, vTrait.x * 17.0));
    vec2 panel = vec2(m.x / span + 7.0 * scatter(vec2(row, 3.0)), girth), at = fract(panel);
    vec2 off = min(at, 1.0 - at) * vec2(span, 0.92);
    float line = min(off.x, off.y), shown = 1.0 - smoothstep(0.006, 0.05, px);
    float soiled = grime(vec2(m.x * 0.11, m.y * 1.3) + vTrait.x).a * 0.6 + mid.r * 0.4;
    tint *= 0.94 + 0.07 * scatter(floor(panel) + vTrait.x * 31.0) + 0.08 * (near.r - 0.5);
    tint *= 1.0 - 0.38 * exp(-line * line / 4.0e-5) * shown - 0.09 * exp(-line / 0.06) * shown;
    tint = mix(tint, tint * vec3(0.52, 0.50, 0.46), 0.55 * smoothstep(0.50, 0.95, soiled));
    vec2 rivet = fract(vec2(m.x, m.y) / 0.055) - 0.5;
    tint *= 1.0 - 0.14 * step(line, 0.034) * step(0.016, line) * (1.0 - smoothstep(0.12, 0.22, length(rivet))) * (1.0 - smoothstep(0.003, 0.014, px));
    gloss = 0.42 + 0.16 * near.r + 0.1 * soiled;
    bump += rough(uv * 0.5).xy * 0.03 + rough(uv * 5.0).xy * 0.02 * fine;
  }
  if (is(18.0)) {
    vec2 p = vOnRig.xz, strip = vec2(p.x + 128.0, p.y + 0.9);
    strip = vec2(dot(strip, vec2(0.9901, -0.1406)), dot(strip, vec2(0.1406, 0.9901)));
    vec3 paintOn = texture2D(uMarks, (p + vec2(168.0, 44.0)) / vec2(336.0, 88.0)).rgb;
    float iron = min(paintOn.r, paintOn.b), black = min(paintOn.g, paintOn.b), white = paintOn.r - iron, yellow = paintOn.g - black, red = paintOn.b - iron - black;
    vec2 patchAt = p / vec2(18.7, 9.3) + 0.35 * vec2(scatter(floor(p.yy / 9.3)), 0.0);
    float relaid = scatter(floor(patchAt)), traffic = smoothstep(0.35, 0.8, wide.r * 0.6 + wide.a * 0.4);
    tint *= (0.80 + 0.36 * relaid * relaid) * (0.78 + 0.34 * mid.r + 0.22 * grainy * fine);
    tint = mix(tint, vec3(0.105, 0.088, 0.070), 0.34 * traffic * (0.5 + 0.7 * near.a));
    float tread = grime(vec2(strip.x * 0.0042, strip.y * 0.36)).a * 0.55 + grime(vec2(strip.x * 0.011, strip.y * 1.35) + 0.4).r * 0.45;
    float landed = exp(-strip.y * strip.y / 56.0) * smoothstep(-30.0, 12.0, strip.x) * (1.0 - smoothstep(60.0, 190.0, strip.x));
    float skid = smoothstep(0.62 - 0.22 * landed, 0.92 - 0.12 * landed, tread) * landed;
    float roamed = smoothstep(0.80, 0.98, grime(p * vec2(0.013, 0.16) + 0.2).a) * 0.4;
    float worn_ = smoothstep(0.44, 0.80, tiny.g * 0.35 + near.g * 0.40 + mid.g * 0.35 + 0.22 * traffic + 0.35 * skid), keeps = 1.0 - 0.72 * worn_;
    tint = mix(tint, vec3(0.020), clamp(0.72 * skid + roamed, 0.0, 0.85));
    tint = mix(tint, vec3(0.16, 0.155, 0.145) * (0.7 + 0.5 * near.r), iron * 0.9);
    tint = mix(tint, vec3(0.028, 0.024, 0.021) * (0.7 + 0.6 * near.r), black * 0.92);
    tint = mix(tint, vec3(0.62, 0.61, 0.57) * (0.72 + 0.34 * mid.r), white * keeps * (1.0 - 0.45 * skid));
    tint = mix(tint, vec3(0.60, 0.33, 0.035) * (0.72 + 0.34 * mid.r), yellow * keeps * (1.0 - 0.45 * skid));
    tint = mix(tint, vec3(0.42, 0.045, 0.022) * (0.72 + 0.34 * mid.r), red * keeps);
    vec2 ring = fract((p + vec2(0.0, 0.9 * floor(p.x / 1.83))) / 1.83) - 0.5;
    float cup = length(ring) * 1.83, seenCup = 1.0 - smoothstep(0.012, 0.05, px);
    tint = mix(tint, vec3(0.012), (1.0 - smoothstep(0.075, 0.085, cup)) * seenCup * (1.0 - iron) * 0.9);
    tint = mix(tint, vec3(0.13, 0.115, 0.10), smoothstep(0.075, 0.085, cup) * (1.0 - smoothstep(0.105, 0.115, cup)) * seenCup * (1.0 - iron) * 0.7);
    tint = mix(tint, vec3(0.13, 0.115, 0.10), step(min(abs(ring.x), abs(ring.y)) * 1.83, 0.012) * step(cup, 0.08) * seenCup * (1.0 - iron) * 0.8);
    float oil = 0.7 * smoothstep(0.88, 0.96, grime(uv * 0.09 + 0.17).r) * smoothstep(0.2, 0.5, mid.g + 0.2);
    tint *= 1.0 - 0.5 * oil;
    bump += (rough(uv * 7.0).xy * 0.62 + rough(uv * 2.3).xy * 0.22) * fine * (1.0 - 0.8 * iron);
    gloss = mix(0.86, 0.42, iron);
    metal = 0.5 * iron;
    puddled = smoothstep(0.58 - 0.30 * uWet, 0.74 - 0.30 * uWet, wide.a * 0.65 + mid.a * 0.35) * smoothstep(0.15, 0.55, uWet) * 0.85;
  }
  if (is(19.0)) {
    float drawnLine = vOnRig.y + 0.02 * (near.r - 0.5);
    tint = mix(mix(vec3(0.20, 0.026, 0.016), vec3(0.016, 0.017, 0.018), smoothstep(-0.95, -0.91, drawnLine)), tint, smoothstep(1.02, 1.06, drawnLine));
    float scum = (1.0 - smoothstep(0.6, 3.4, vOnRig.y + 2.2 * (mid.a - 0.5))) * smoothstep(0.25, 0.8, near.r * 0.5 + mid.g * 0.5);
    tint = mix(tint, vec3(0.075, 0.074, 0.050), 0.5 * scum);
  }
  #endif

  if (painted) {
    tint *= 0.86 + 0.20 * wide.r + 0.10 * (mid.a - 0.5) + 0.05 * grainy * fine;
    tint = mix(tint, vec3(dot(tint, vec3(0.3, 0.6, 0.1))) * 1.12 + 0.012, 0.16 * wide.a + 0.12 * max(upness, 0.0));
    float seam = 0.0, fall = 0.0;
    if (broad > 0.5 && (is(0.0) || is(19.0))) {
      float course = floor(m.y / 2.4), slide = m.x + course * 2.1;
      vec2 plate = vec2(fract(slide / 5.8) * 5.8, fract(m.y / 2.4) * 2.4), id = vec2(floor(slide / 5.8), course) + vTrait.x * 40.0;
      vec2 off = min(plate, vec2(5.8, 2.4) - plate);
      float weld = min(off.x, off.y), bead = exp(-pow(weld / 0.022, 2.0)) * fine, across = step(off.x, off.y);
      seam = exp(-weld / 0.10);
      fall = 1.0 - (2.4 - plate.y) / 2.4;
      tint *= 0.95 + 0.10 * scatter(id);
      vec2 dish = cos(plate / vec2(5.8, 2.4) * vec2(6.2832 * 8.0, 6.2832 * 1.0) ) * vec2(1.0, 0.7);
      bump += dish * 0.022 * (0.4 + scatter(id + 3.0)) * upright + rough(uv * 0.09).xy * 0.05;
      vec2 lean = plate - 0.5 * vec2(5.8, 2.4);
      bump += mix(vec2(0.0, 1.0), vec2(1.0, 0.0), across) * -sign(mix(lean.y, lean.x, across)) * bead * (0.55 + 0.4 * sin((across > 0.5 ? m.y : m.x) * 420.0) * fine);
      tint *= 1.0 - 0.25 * bead;
    }
    bump += rough(uv * 1.9).xy * 0.035 * medium + rough(uv * 7.0).xy * 0.05 * fine;
    float corner = 1.0 - smoothstep(0.0, 0.03 + 0.09 * mid.g, edge), low = 1.0 - smoothstep(1.0, 15.0, vOnRig.y);
    float patchy = smoothstep(0.35, 0.95, wide.g * 0.55 + wide.a * 0.45), eaten = near.g * 0.36 + mid.g * 0.40 + tiny.g * 0.24 + 0.26 * corner + 0.13 * seam + 0.05 * low + 0.10 * patchy, limit = 1.03 - 0.24 * wear;
    float chip = smoothstep(limit, limit + 0.035, eaten), stain = smoothstep(limit - 0.16, limit + 0.05, eaten);
    vec2 drip = vec2(uv.x * 0.62, uv.y * 0.018);
    float runs = grime(drip).r * 0.5 + grime(vec2(uv.x * 2.7, uv.y * 0.05)).g * 0.32 + grime(vec2(uv.x * 9.0, uv.y * 0.11)).b * 0.18;
    float top = exp(-below * 0.55), bleed = smoothstep(0.84 - 0.24 * wear - 0.06 * low, 1.03 - 0.20 * wear, runs + 0.20 * fall * broad + 0.16 * top) * upright;
    vec3 brown = mix(vec3(0.225, 0.080, 0.022), vec3(0.105, 0.036, 0.013), near.r);
    tint = mix(tint, tint * vec3(0.86, 0.62, 0.42) + brown * 0.35, clamp(bleed * 0.85 + stain * 0.42, 0.0, 0.9));
    rust = max(chip, bleed * smoothstep(0.62, 0.95, runs) * 0.45) * (is(9.0) ? 0.25 : 1.0);
    float soot = smoothstep(0.55, 1.05, grime(vec2(uv.x * 1.3, uv.y * 0.028) + 0.4).a * 0.75 + 0.45 * top) * upright;
    tint *= 1.0 - 0.34 * soot * (0.4 + wear);
    tint *= 1.0 - 0.20 * (1.0 - smoothstep(0.0, 0.16, edge)) * medium;
    float salt = smoothstep(0.72, 1.0, grime(vec2(uv.x * 1.9, uv.y * 0.08) + 0.7).r) * upright * (1.0 - uWet);
    tint = mix(tint, vec3(0.55), salt * 0.10);
    bump += rough(uv * 1.9 + 0.2).zw * 0.30 * smoothstep(0.0, 0.5, stain) * medium;
  }
  if (!glazed) {
    vec3 scab = mix(vec3(0.150, 0.050, 0.017), vec3(0.052, 0.021, 0.011), smoothstep(0.25, 0.8, near.g));
    scab = mix(scab, vec3(0.30, 0.125, 0.035), smoothstep(0.75, 1.0, tiny.r) * 0.6);
    tint = mix(tint, scab, rust * 0.92);
    gloss = mix(gloss, 0.92, rust);
    metal *= 1.0 - rust;
    bump += rough(uv * 2.6).zw * 0.45 * rust * fine;
  }
  if (is(10.0)) tint = vec3(0.7);

  float film = 0.0;
  #ifdef NAVAL
  float dunked = 0.0;
  if (is(19.0)) {
    float under = uSoak - vOnRig.y + 5.0 * (wide.r - 0.5) + 2.5 * (mid.a - 0.5), slide = uTime * 2.3;
    dunked = smoothstep(-1.0, 1.5, under);
    float strands = grime(vec2(uv.x * 0.21, (m.y + slide) * 0.03)).a * 0.42 + grime(vec2(uv.x * 0.9, (m.y + slide * 1.4) * 0.07)).g * 0.33 + grime(vec2(uv.x * 3.1, (m.y + slide * 1.8) * 0.17)).r * 0.25;
    film = smoothstep(0.66, 0.92, strands + 0.10 * smoothstep(0.0, 4.0, under)) * dunked * smoothstep(2.0, 9.0, uSoak) * 0.85;
  }
  #else
  if (vOnRig.y < 13.4 && !glazed && !is(3.0)) {
    float ragged = (mid.r - 0.5) * 1.5 + (near.r - 0.5) * 0.7, tide = vOnRig.y + ragged;
    float weed = 1.0 - smoothstep(0.1, 2.1, tide), shells = (1.0 - smoothstep(-1.9, -0.4, tide)) * smoothstep(0.45, 0.7, near.g * 0.6 + tiny.g * 0.4);
    tint = mix(tint, mix(vec3(0.016, 0.028, 0.010), vec3(0.060, 0.078, 0.020), near.r * 0.6 + tiny.r * 0.4), weed * 0.92);
    tint = mix(tint, vec3(0.27, 0.25, 0.205) * (0.6 + 0.6 * tiny.b), shells * 0.75);
    bump += rough(uv * 3.0).zw * (0.5 * weed + 0.6 * shells) * fine;
    for (int i = 0; i < 8; i++) {
      float gapToLeg = length(vOnRig.xz - uRun[i].xy) - 7.0;
      if (gapToLeg > 0.0) continue;
      float under = uRun[i].z - vOnRig.y, slide = uTime * 2.6;
      float strands = grime(vec2(uv.x * 0.42, (m.y + slide) * 0.035)).a * 0.45 + grime(vec2(uv.x * 1.6, (m.y + slide * 1.4) * 0.09)).g * 0.33 + grime(vec2(uv.x * 4.6, (m.y + slide * 1.8) * 0.21)).r * 0.22;
      film = max(film, smoothstep(0.72 - 0.42 * uRun[i].w, 0.98 - 0.32 * uRun[i].w, strands) * smoothstep(0.0, 1.6, under + 1.6 * (strands - 0.5)) * uRun[i].w);
    }
  }
  #endif
  float splashed = 1.0 - smoothstep(1.5, 5.0 + 6.0 * uWet, vOnRig.y + 2.0 * (mid.r - 0.5));
  #ifdef NAVAL
  splashed = max(splashed, dunked);
  #endif
  float wet = clamp(max(splashed, uWet * (0.62 + 0.5 * mid.r)), 0.0, 1.0) * (glazed ? 0.0 : 1.0);
  tint *= 1.0 - 0.32 * wet * (1.0 - metal);
  if (uWet > 0.05 && upright > 0.2 && medium > 0.0) {
    vec2 fallen = vec2(uv.x * 1.6, (m.y + uTime * 0.9) * 0.10);
    bump += vec2(rough(fallen).x, 0.0) * 0.34 * wet * upright * medium;
    bump += rough(vec2(uv.x * 4.0, (m.y + uTime * 1.7) * 0.4)).xy * 0.10 * wet * upright * fine;
  }
  if (puddled > 0.0) {
    tint *= 1.0 - 0.24 * puddled;
    bump *= 1.0 - 0.92 * puddled;
    float close = 1.0 - smoothstep(0.02, 0.09, px);
    vec2 blown = rough(vOnRig.xz * 0.35 + uTime * 0.21).xy + rough(vOnRig.zx * 0.9 - uTime * 0.33).yx * 0.7;
    bump += puddled * uWet * ((ringed(vOnRig.xz * 3.0, 1.6) + ringed(vOnRig.xz * 4.3 + 7.0, 2.1)) * 0.6 * close + blown * 0.09);
  }
  if (uWet > 0.1 && upness > 0.9 && !glazed) {
    vec2 q = vOnRig.xz * 7.0, id = floor(q);
    float beat = floor(uTime * 9.0 + scatter(id) * 9.0), hit = step(1.0 - 0.10 * uWet, scatter(id + beat * 1.7)) * (1.0 - smoothstep(0.10, 0.34, length(fract(q) - 0.5)));
    film = max(film, max(hit * (1.0 - smoothstep(0.03, 0.12, px)), 0.10 * uWet * smoothstep(0.03, 0.12, px)) * 0.55);
  }
  tint = mix(tint, vec3(0.62, 0.68, 0.69), film * 0.85);
  gloss = mix(mix(gloss, 0.20 + 0.20 * near.r, wet * 0.88), 0.035, puddled);
  gloss = mix(gloss, 0.6, film);
  if (glazed) { gloss = 0.05; tint = vec3(0.012, 0.018, 0.022); metal = 0.0; }
  diffuseColor.rgb = tint;`

const TILT = /* glsl */`
  vec3 pdx = dFdx(-vViewPosition), pdy = dFdy(-vViewPosition);
  vec2 sdx = dFdx(vSkin.xy), sdy = dFdy(vSkin.xy);
  vec3 across = cross(pdy, normal) * sdx.x + cross(normal, pdx) * sdy.x, rise = cross(pdy, normal) * sdx.y + cross(normal, pdx) * sdy.y;
  float stretch = inversesqrt(max(max(dot(across, across), dot(rise, rise)), 1e-20));
  normal = normalize(normal - (across * bump.x + rise * bump.y) * stretch);`

const ROOMS = /* glsl */`
  if (glazed) {
    vec3 looking = -normalize(vViewPosition), sdxv = across * stretch, riseV = rise * stretch;
    vec3 inward = vec3(dot(looking, normalize(sdxv)), dot(looking, normalize(riseV)), max(-dot(looking, nonPerturbedNormal), 0.08));
    vec2 pane = vSkin.xy - 0.5 * vSkin.zw;
    vec3 room = vec3(1.15, 1.35, 3.0), start = vec3(pane, 0.0);
    vec3 reachWall = (sign(inward) * room - start) / (inward + sign(inward) * 1e-4);
    float t = min(min(reachWall.x, reachWall.y), reachWall.z);
    vec3 hit = start + inward * t;
    float home = scatter(vTrait.xw * 91.0 + 3.0), awake = step(0.32, home);
    vec3 wall = hit.y > room.y - 0.02 ? vec3(0.9) : hit.y < 0.02 - room.y ? vec3(0.20, 0.17, 0.14) : mix(vec3(0.62, 0.58, 0.50), vec3(0.45, 0.52, 0.55), step(0.7, home));
    float bulb = hit.y > room.y - 0.02 ? 5.0 * (1.0 - smoothstep(0.12, 0.22, abs(hit.x))) * step(abs(hit.z - 1.4), 0.7) : 0.0;
    float shelf = step(hit.z, 2.98) + step(2.98, hit.z) * (1.0 - 0.6 * step(abs(hit.y + 0.55), 0.35) * step(scatter(floor(hit.xy * vec2(2.0, 3.0)) + home), 0.6));
    vec3 inside = wall * shelf * (0.28 + 0.9 / (1.0 + dot(hit - vec3(0.0, 1.2, 1.4), hit - vec3(0.0, 1.2, 1.4)))) + bulb;
    float blind = step(0.62, fract(home * 7.0)) * step(vSkin.y / max(vSkin.w, 0.01), 1.0);
    vec3 slats = vec3(0.62, 0.58, 0.48) * (0.55 + 0.35 * smoothstep(0.2, 0.6, fract(vSkin.y * 22.0)));
    inside = mix(inside, slats, blind * step(1.0 - fract(home * 13.0), vSkin.y / max(vSkin.w, 0.01)));
    vec3 lampshade = mix(vec3(1.0, 0.70, 0.40), vec3(0.80, 0.92, 1.0), step(0.78, home));
    totalEmissiveRadiance += inside * lampshade * (0.03 + awake * (0.10 + 0.85 * uLit));
  }
  if (is(10.0)) totalEmissiveRadiance += base * (0.35 + 3.2 * uLit);`

const inject = (shader, vertex, fragment) => {
  for (const [from, to] of vertex) shader.vertexShader = shader.vertexShader.replace(from, to)
  for (const [from, to] of fragment) shader.fragmentShader = shader.fragmentShader.replace(from, to)
}

export function weatheredSteel(worn, defines) {
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })
  material.defines = { RIG_HAZE: 1, SEEN_FOR: '1.0', ...defines }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn)
    inject(shader, [
      ['#include <common>', VERTEX_HEAD],
      ['#include <begin_vertex>', '#include <begin_vertex>\nvOnRig = (uToRig * modelMatrix * vec4(position, 1.0)).xyz;\nvOnPart = position;\nvFaces = mat3(uToRig) * mat3(modelMatrix) * normal;\nvPaint = paint;\nvTrait = trait;\nvSkin = skin / 200.0;'],
    ], [
      ['#include <common>', `#include <common>\n${LIGHT_HEAD}\n${PATTERNS}`],
      ['#include <color_fragment>', SURFACE],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = gloss;'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = metal;'],
      ['#include <normal_fragment_maps>', TILT],
      ['#include <emissivemap_fragment>', ROOMS],
      ['#include <aomap_fragment>', LIGHT_BODY],
      ['#include <opaque_fragment>', HAZE],
    ])
  }
  return material
}

export const depthFirst = () => new THREE.ShaderMaterial({
  colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
  vertexShader: `attribute vec4 paint;
    void main() {
      bool hasHoles = paint.w > 1.5 && paint.w < 3.5;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = hasHoles ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;
    }`,
  fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
})

export function clearCanopies(worn, defines) {
  const material = new THREE.MeshStandardMaterial({ color: 0x2b2b22, transparent: true, opacity: 0.46, roughness: 0.04, metalness: 0.75, depthWrite: false })
  material.defines = { RIG_HAZE: 1, SEEN_FOR: '1.0', ...defines }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn)
    inject(shader, [
      ['#include <common>', '#include <common>\nuniform mat4 uToRig;\nvarying vec3 vOnRig, vFaces;'],
      ['#include <begin_vertex>', '#include <begin_vertex>\nvOnRig = (uToRig * modelMatrix * vec4(position, 1.0)).xyz;\nvFaces = normal;'],
    ], [
      ['#include <common>', `#include <common>\n${LIGHT_HEAD}`],
      ['#include <aomap_fragment>', LIGHT_BODY],
      ['#include <opaque_fragment>', HAZE],
    ])
  }
  return material
}

export function craftSkin(map, relief, worn, defines) {
  const material = new THREE.MeshStandardMaterial({ map, normalMap: relief, vertexColors: true })
  material.defines = { RIG_HAZE: 1, SEEN_FOR: '1.0', ...defines }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn)
    inject(shader, [
      ['#include <common>', '#include <common>\nuniform mat4 uToRig;\nvarying vec3 vOnRig, vFaces;'],
      ['#include <begin_vertex>', '#include <begin_vertex>\nvOnRig = (uToRig * modelMatrix * vec4(position, 1.0)).xyz;\nvFaces = mat3(uToRig) * mat3(modelMatrix) * normal;'],
    ], [
      ['#include <common>', `#include <common>\n${LIGHT_HEAD}\nuniform sampler2D uGrime, uRough;`],
      ['#include <map_fragment>', /* glsl */`
        vec4 skin = texture2D(map, vMapUv);
        vec3 facing = normalize(vFaces);
        vec2 spot = abs(facing.y) > 0.6 ? vOnRig.xz : vec2(vOnRig.x + vOnRig.z, vOnRig.y + 0.25 * uTime * uWet);
        float beads = texture2D(uGrime, spot * 3.1).g, soaked = uWet * (0.72 + 0.28 * beads), fresh = 1.0 - smoothstep(0.004, 0.02, length(fwidth(spot)));
        float handled = texture2D(uGrime, spot * 1.7).r;
        diffuseColor.rgb = skin.rgb * (0.955 + 0.075 * handled) * (1.0 - 0.26 * soaked * skin.a);`],
      ['#include <color_fragment>', 'float crevice = vColor.r;'],
      ['#include <normal_fragment_maps>', /* glsl */`
        vec3 surface = texture2D(normalMap, vNormalMapUv).xyz, tilt = vec3(surface.xy * 2.0 - 1.0, 0.0);
        tilt.xy += (texture2D(uRough, spot * 2.3).zw - 0.5) * 0.16 * soaked * fresh;
        tilt.z = sqrt(max(1.0 - dot(tilt.xy, tilt.xy), 0.05));
        normal = normalize(tbn * tilt);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(texture2D(normalMap, vNormalMapUv).b * (0.82 + 0.34 * handled), 0.16, 0.8 * soaked);'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = 1.0 - skin.a;'],
      ['#include <aomap_fragment>', `${LIGHT_BODY.replace('* uLit', '* max(uLit - 0.08, 0.0)')}
        reflectedLight.indirectDiffuse *= crevice;
        reflectedLight.indirectSpecular *= mix(crevice, 1.0, 0.25);
        reflectedLight.directDiffuse *= 0.55 + 0.45 * crevice;`],
      ['#include <opaque_fragment>', HAZE],
    ])
  }
  return material
}

export function paintedSigns(map, worn, defines) {
  const material = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  material.defines = { RIG_HAZE: 1, SEEN_FOR: '1.0', ...defines }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn)
    inject(shader, [
      ['#include <common>', '#include <common>\nuniform mat4 uToRig;\nvarying vec3 vOnRig, vFaces;'],
      ['#include <begin_vertex>', '#include <begin_vertex>\nvOnRig = (uToRig * modelMatrix * vec4(position, 1.0)).xyz;\nvFaces = normal;'],
    ], [
      ['#include <common>', `#include <common>\n${LIGHT_HEAD}\nuniform sampler2D uGrime;`],
      ['#include <color_fragment>', /* glsl */`
        vec2 spot = abs(vFaces.y) > 0.5 ? vOnRig.xz : vec2(vOnRig.x + vOnRig.z, vOnRig.y);
        vec4 worn = texture2D(uGrime, spot * 0.9), old = texture2D(uGrime, vec2(spot.x * 1.4, spot.y * 0.05));
        diffuseColor.rgb *= 0.78 + 0.25 * worn.r;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.07, 0.03), 0.35 * smoothstep(0.8, 1.0, old.r));
        diffuseColor.a *= 1.0 - 0.75 * smoothstep(0.86, 0.95, worn.g * 0.7 + 0.3 * texture2D(uGrime, spot * 5.0).g);
        diffuseColor.rgb *= 1.0 - 0.3 * uWet;`],
      ['#include <aomap_fragment>', LIGHT_BODY],
      ['#include <opaque_fragment>', HAZE],
    ])
  }
  return material
}
