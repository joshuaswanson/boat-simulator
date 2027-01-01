import * as THREE from 'three'
import { SHOCK_GLSL, arc, blast, engulf, shock, shockAt } from './blast.js'
import { BENEATH_GLSL, beneath, immersed, lookBeneath } from './beneath.js'
import { createField } from './field.js'
import { GREAT_SHIPS, greatShipGlsl } from './great-ship-water.js'
import { BREAKER_GLSL, breaker, breakerAt, thrownForward } from './breaker.js'

export const WIND = new THREE.Vector2(-0.64, 0.77).normalize()
export const TRAIL = 36
export const UPRIGHT = 0.35
const G = 9.81

const WAVES = [
  [41, 1.10, 0.00], [29, 0.78, 0.42], [21, 0.50, -0.38], [14.5, 0.33, 0.18], [10, 0.20, -0.62],
  [6.8, 0.115, 0.55], [4.7, 0.066, -0.25], [3.2, 0.036, 0.80], [2.2, 0.020, -0.75], [1.5, 0.011, 0.30],
].map(([length, amplitude, turn], i) => {
  const c = Math.cos(turn), s = Math.sin(turn), k = 2 * Math.PI / length
  return { x: WIND.x * c - WIND.y * s, z: WIND.x * s + WIND.y * c, length, height: amplitude, k, amplitude, phase: i * 2.4 + k * 9 }
})

const SWELL = [[268, 1, 0.16], [193, 0.62, -0.30]].map(([length, share, turn], i) => {
  const c = Math.cos(turn), s = Math.sin(turn)
  return { x: WIND.x * c - WIND.y * s, z: WIND.x * s + WIND.y * c, k: 2 * Math.PI / length, share, amplitude: 0, phase: 1.3 + 2.1 * i }
})
const SWELL_HEIGHT = [[0, 0.018], [1, 0.03], [4, 0.14], [7, 0.55], [9, 1.3], [11, 2.7], [12, 3.7]]
export const swell = { runs: false }
export const iced = { over: false, cover: 0.9 }
const DAMPED_BY_ICE = [[0, 1], [0.2, 0.90], [0.45, 0.62], [0.7, 0.32], [0.85, 0.17], [1, 0.11]]
export const calm = () => iced.over ? table(DAMPED_BY_ICE, iced.cover) : 1

export function swellAt(x, z) {
  return swell.runs ? SWELL.reduce((y, w) => y + w.amplitude * Math.cos(w.k * (w.x * x + w.z * z) + w.phase), 0) : 0
}

export const origin = new THREE.Vector2()
/** `at` tells the height of the water where it is a river that boats sail on and not the sea */
export const river = { at: null }
/** `sheltered` water has no wind to sail by and no sea to mirror */
export const weather = { sheltered: false, force: 7, gale: 1, fair: 0, hurricane: 0, farSight: 1, wind: 15.5, steepness: 0.82, uniforms: { uGale: { value: 1 }, uFair: { value: 0 }, uHurricane: { value: 0 }, uFarSight: { value: 1 }, uStill: { value: 0 }, uCalm: { value: 0 } } }

const table = (rows, x) => {
  const i = Math.max(1, rows.findIndex(row => row[0] >= x)), [a, u] = rows[i - 1], [b, v] = rows[i]
  return u + (v - u) * THREE.MathUtils.clamp((x - a) / (b - a), 0, 1)
}
const HEIGHT = [[0, 0.003], [1, 0.03], [3, 0.16], [5, 0.50], [7, 1], [9, 1.55], [11, 2.1], [12, 2.6]]
const LENGTH = [[0, 0.24], [1, 0.26], [3, 0.40], [5, 0.72], [7, 1], [9, 1.28], [11, 1.6], [12, 1.78]]

/** how much of the sea is frozen over, from open water at 0 to an unbroken sheet at 1 */
export function setIce(cover) {
  iced.cover = cover
  setForce(weather.force)
}

export function setForce(force) {
  const calmed = calm(), height = table(HEIGHT, force), stretch = table(LENGTH, force) * (1 + 0.6 * (1 - calmed))
  let fold = 0
  for (const w of WAVES) {
    w.k = 2 * Math.PI / (w.length * stretch)
    w.amplitude = w.height * height * calmed ** (w.length < 12 ? 1.8 : 1)
    fold += w.k * w.amplitude
  }
  for (const w of SWELL) w.amplitude = w.share * table(SWELL_HEIGHT, force) * calmed ** 0.6
  Object.assign(weather, {
    force, steepness: Math.min(0.82, 0.92 / fold), wind: 0.836 * force ** 1.5,
    gale: THREE.MathUtils.clamp((force - 3) / 4, 0, 2), fair: 1 - THREE.MathUtils.smoothstep(force, 2.5, 6.3),
    hurricane: THREE.MathUtils.smoothstep(force, 11, 12), farSight: 1 - THREE.MathUtils.smoothstep(force, 8, 11.5),
  })
  weather.uniforms.uGale.value = weather.gale
  weather.uniforms.uFair.value = weather.fair
  weather.uniforms.uHurricane.value = weather.hurricane
  weather.uniforms.uFarSight.value = weather.farSight
  weather.uniforms.uStill.value = THREE.MathUtils.clamp(1 - force, 0, 1)
  weather.uniforms.uCalm.value = THREE.MathUtils.clamp(1 - force / 3, 0, 1) ** 1.5
}

export function advanceSea(dx, dz, dt) {
  origin.x += dx
  origin.y += dz
  for (const w of [...WAVES, ...SWELL]) w.phase = (w.phase + w.k * (w.x * dx + w.z * dz) - Math.sqrt(G * w.k) * dt) % (2 * Math.PI)
}

export function waterHeight(x, z, shortest = 5) {
  if (river.at) return river.at(x, z)
  const thrown = thrownForward(x, z)
  x -= breaker.dx * thrown
  z -= breaker.dz * thrown
  let px = x, pz = z, y = 0
  for (let pass = 0; pass < 4; pass++) {
    let dx = 0, dz = 0
    y = 0
    for (const w of WAVES) {
      if (w.length < shortest) break
      const p = w.k * (w.x * px + w.z * pz) + w.phase, s = Math.sin(p) * w.amplitude * weather.steepness
      dx -= w.x * s
      dz -= w.z * s
      y += Math.cos(p) * w.amplitude
    }
    px = x - dx
    pz = z - dz
  }
  return y + breakerAt(x, z) + swellAt(x, z) + shockAt(x, z)
}

const FINELY_MESHED = 135
const meshSpacing = away => swell.runs ? Math.max(2, (away - FINELY_MESHED) * 0.03) : Math.max(away * 0.03, 1e-3)

export function seenHeight(x, z, secondsAhead = 0) {
  if (river.at) return river.at(x, z)
  const thrown = thrownForward(x, z)
  x -= breaker.dx * thrown
  z -= breaker.dz * thrown
  const { smoothstep } = THREE.MathUtils
  let px = x, pz = z, y = 0
  for (let pass = 0; pass < 4; pass++) {
    const spacing = meshSpacing(Math.hypot(px, pz))
    let dx = 0, dz = 0
    y = 0
    for (const w of WAVES) {
      const a = w.amplitude * smoothstep(w.length / spacing, 2, 5), p = w.k * (w.x * px + w.z * pz) + w.phase - Math.sqrt(G * w.k) * secondsAhead, s = Math.sin(p) * a * weather.steepness
      dx -= w.x * s
      dz -= w.z * s
      y += Math.cos(p) * a
    }
    px = x - dx
    pz = z - dz
  }
  return y + breakerAt(x, z) + swellAt(x, z) + shockAt(x, z)
}

export function crestSurge(x, z, surge) {
  const { smoothstep } = THREE.MathUtils
  let fold = 0, strongest = 0, pace = 0
  surge.set(0, 0, 0)
  for (const w of WAVES) {
    const steep = w.k * w.amplitude * Math.cos(w.k * (w.x * x + w.z * z) + w.phase)
    fold += steep
    if (steep <= 0 || w.length < 5) continue
    surge.x += w.x * steep
    surge.z += w.z * steep
    pace += Math.sqrt(G / w.k) * steep
    strongest += steep
  }
  const breaking = smoothstep(fold, 0.6, 0.98)
  if (breaking) surge.setLength(breaking * pace / strongest)
  return breaking
}

/** how the sea bears a stiff round plate: its height, slope and drift averaged over the whole plate */
export function carried(x, z, radius, out) {
  let y = 0, slopeX = 0, slopeZ = 0, dx = 0, dz = 0
  const bear = (w, thrown) => {
    const wide = (w.k * radius) ** 2
    if (wide > 60) return
    const p = w.k * (w.x * x + w.z * z) + w.phase, lift = w.amplitude * Math.exp(-wide / 8), tilt = -w.k * w.amplitude * Math.exp(-wide / 12) * Math.sin(p), shift = thrown * lift * Math.sin(p)
    y += lift * Math.cos(p)
    slopeX += w.x * tilt
    slopeZ += w.z * tilt
    dx -= w.x * shift
    dz -= w.z * shift
  }
  for (const w of WAVES) bear(w, weather.steepness)
  if (swell.runs) for (const w of SWELL) bear(w, 0)
  if (breaker.height > 0.01 && radius < 100) {
    const r = 0.6 * radius, east = breakerAt(x + r, z), west = breakerAt(x - r, z), south = breakerAt(x, z + r), north = breakerAt(x, z - r)
    y += (east + west + south + north) / 4
    slopeX += (east - west) / (2 * r)
    slopeZ += (south - north) / (2 * r)
  }
  Object.assign(out, { y, slopeX, slopeZ, dx, dz })
}

export function waterFlow(x, z, flow) {
  flow.set(0, 0, 0)
  for (const w of WAVES) {
    const p = w.k * (w.x * x + w.z * z) + w.phase, pace = Math.sqrt(G * w.k) * w.amplitude, forward = Math.cos(p) * pace * weather.steepness
    flow.x += w.x * forward
    flow.z += w.z * forward
    flow.y += Math.sin(p) * pace
  }
  return flow
}

export const submerged = { value: 0 }
const engulfed = { value: 0 }
const MURK = [0.016, 0.056, 0.057], CLARITY = 0.05
const SUNLIT = { up: [0.085, 0.285, 0.370], level: [0.012, 0.066, 0.108], down: [0.0010, 0.0062, 0.0135] }
export const clearness = { waterSeen: { value: new Float32Array([CLARITY, 1, 1]) }, waterHues: { value: new Float32Array(9) }, waterTakes: { value: new Float32Array(3) } }
export const sunlit = () => THREE.MathUtils.clamp((9 - weather.force) / 8, 0, 1) ** 1.25
export const MURK_GLSL = /* glsl */`
  uniform vec3 waterSeen;
  uniform mat3 waterHues;
  vec3 murk(vec3 d) { return waterSeen.z * (d.y > 0.0 ? mix(waterHues[1], waterHues[0], d.y) : mix(waterHues[1], waterHues[2], min(-2.3 * d.y, 1.0))); }`

function tint(depth) {
  const { lerp } = THREE.MathUtils, bright = sunlit(), gloomy = 1.25 - 0.65 * THREE.MathUtils.smoothstep(weather.force, 6, 12), left = Math.exp(-Math.max(depth, 0) / 42), hues = clearness.waterHues.value
  MURK.forEach((stormy, i) => [2.6 * stormy, stormy, 0.1 * stormy].forEach((storm, k) => {
    const clear = (1 + 0.20 * weather.uniforms.uStill.value) * [SUNLIT.up, SUNLIT.level, SUNLIT.down][k][i] * left ** [1.7, 1.1, 0.8][i]
    hues[3 * k + i] = lerp(storm * gloomy, clear, bright)
  }))
}
tint(0)

const whiteout = { value: 0 }
export const haze = { hazeAir: { value: new Float32Array(4) }, hazeSun: { value: new Float32Array(3) }, hazeFlash: { value: new Float32Array(3) } }
const HAZE_GLSL = /* glsl */`
  uniform vec4 hazeAir;
  uniform vec3 hazeSun, hazeFlash;
  float seenThroughHaze(float far) { return exp(-pow(far / hazeAir.w, 1.35)); }
  vec3 hazeToward(vec3 d) {
    vec2 at = normalize(d.xz + 1e-5);
    return hazeAir.rgb + vec3(0.34, 0.32, 0.27) * hazeSun.z * pow(max(dot(at, hazeSun.xy), 0.0), 5.0) + vec3(0.50, 0.60, 0.88) * hazeFlash.z * (exp(14.0 * dot(at, hazeFlash.xy) - 14.0) + 0.10);
  }`
for (const { uniforms } of Object.values(THREE.ShaderLib)) if (uniforms.fogColor) Object.assign(uniforms, haze, clearness)

const FAINT_AT = 0.62
function thicken(light, clearing, farthest) {
  const { fair, gale } = weather, pour = squall.value, { lerp, smoothstep } = THREE.MathUtils, level = Math.hypot(light.x, light.z)
  const horizon = [[0.30, 0.60, 0.205], [0.335, 0.70, 0.228], [0.36, 0.78, 0.242]].map(([stormy, bright, rainy]) => lerp(lerp(stormy, bright, fair) * (1 - 0.38 * smoothstep(gale, 1, 2)), rainy, 0.75 * pour))
  const blizzard = iced.over ? smoothstep(weather.force, 8, 12) : 0
  whiteout.value = Math.max(blizzard, 0.9 * engulf.value)
  haze.hazeAir.value.set([...horizon.map((c, i) => lerp(c, [0.40, 0.425, 0.45][i], 0.7 * blizzard)), (1 - 0.93 * engulf.value) * Math.max(lerp(560 - 130 * gale, 1500, fair) * (1 - 0.74 * pour) * clearing(pour), FAINT_AT * farthest) * (1 - 0.56 * blizzard)])
  haze.hazeSun.value.set([light.x / level, light.z / level, Math.exp(-1) * (1 - 0.8 * pour)])
  haze.hazeFlash.value.set([flash.value.x, flash.value.y, flash.value.z])
}

const LOST_IN_HAZE = { glow: 'gl_FragColor *= hazeLeft;', veil: /* glsl */`
  vec4 hazeSeen = vec4(hazeAir.rgb, 1.0);
  #ifdef TONE_MAPPING
    hazeSeen.rgb = toneMapping(hazeSeen.rgb);
  #endif
  gl_FragColor.rgb = mix(linearToOutputTexel(hazeSeen).rgb, gl_FragColor.rgb, hazeLeft);` }
export function hazed(material, kind = 'veil') {
  const { fragmentShader } = material, end = fragmentShader.lastIndexOf('}')
  material.uniforms = Object.assign(material.uniforms ?? {}, haze)
  material.fragmentShader = `${HAZE_GLSL}\n${fragmentShader.slice(0, end)}\n  float hazeLeft = seenThroughHaze(1.0 / gl_FragCoord.w);\n  ${LOST_IN_HAZE[kind]}\n}`
  return material
}

const CLEAR_OF_THE_HULL = '7.0'
const BACKLIT = 0.75
const LOSS_PER_METRE = { stormy: [0.16, 0.035, 0.045], sunlit: [0.16, 0.050, 0.018] }
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: '#ifdef USE_FOG\nvarying vec3 vFogView;\n#endif',
  fog_vertex: '#ifdef USE_FOG\nvFogView = mvPosition.xyz;\n#endif',
  fog_pars_fragment: /* glsl */`
    #ifdef USE_FOG
      uniform vec3 fogColor;
      uniform float fogDensity;
      varying vec3 vFogView;
      uniform vec3 waterTakes;
      ${MURK_GLSL}
      ${HAZE_GLSL}
    #endif`,
  fog_fragment: /* glsl */`
    #ifdef USE_FOG
      float fogReach = length(vFogView);
      vec3 fogToward = transpose(mat3(viewMatrix)) * vFogView / fogReach;
      vec4 fogAir = vec4(hazeToward(fogToward), 1.0);
      #ifdef TONE_MAPPING
        fogAir.rgb = toneMapping(fogAir.rgb);
      #endif
      gl_FragColor.rgb = mix(linearToOutputTexel(fogAir).rgb, gl_FragColor.rgb, mix(seenThroughHaze(fogReach), 1.0, fogDensity / waterSeen.x));
      #ifndef DRY_INSIDE
      if (fogDensity > 0.0) {
        vec4 fogWater = vec4(murk(fogToward), 1.0);
        #ifdef TONE_MAPPING
          fogWater.rgb = toneMapping(fogWater.rgb);
        #endif
        fogWater = linearToOutputTexel(fogWater);
        vec3 fogSeen = gl_FragColor.rgb * mix(vec3(1.0), ${BACKLIT} * exp(-waterTakes * fogReach * waterSeen.y), fogDensity / waterSeen.x);
        gl_FragColor.rgb = mix(fogWater.rgb, fogSeen, exp(-pow(fogReach * fogDensity, 2.0)));
      }
      #endif
    #endif`,
})

export function createMurk() {
  const fog = new THREE.FogExp2(0, 0)
  return {
    fog,
    update(depth, { clarity = CLARITY, loss = 1, darkening = 0 } = {}) {
      const clearer = 1 - 0.3 * sunlit() - 0.25 * weather.uniforms.uStill.value
      clarity *= clearer
      tint(depth)
      clearness.waterTakes.value.set(LOSS_PER_METRE.stormy.map((loss, i) => THREE.MathUtils.lerp(loss, LOSS_PER_METRE.sunlit[i], sunlit())))
      clearness.waterSeen.value.set([clarity, loss * clearer, Math.exp(-darkening * Math.max(depth, 0))])
      submerged.value = THREE.MathUtils.smoothstep(depth, -0.2, -0.05)
      engulfed.value = THREE.MathUtils.smoothstep(depth, 0.3, 0.7)
      fog.density = clarity * THREE.MathUtils.smoothstep(depth, 0, 0.18)
    },
  }
}

export const squall = { value: 0 }

export function updateSquall(t, dt) {
  const { smoothstep } = THREE.MathUtils
  const passing = smoothstep(Math.sin(t * 0.055) + 0.5 * Math.sin(t * 0.131 + 2), -0.3, 0.6), steady = 0.4 * smoothstep(weather.force, 9.8, 10.8) + 0.5 * weather.hurricane
  const wanted = smoothstep(weather.force, 7.8, 9.5) * Math.max(passing, steady)
  squall.value += (wanted - squall.value) * (1 - Math.exp(-0.5 * dt))
}

export const flash = { value: new THREE.Vector3(1, 0, 0) }

export const SKY_GLSL = /* glsl */`
  uniform vec3 uLight;
  uniform float uGale, uFair, uPour;
  uniform vec3 uFlash;
  uniform vec4 uBlast;
  uniform float uFarSight;
  vec3 strewn(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 skyBase(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(vec3(0.30, 0.335, 0.36), vec3(0.055, 0.068, 0.082), pow(smoothstep(0.0, 0.75, h), 0.55));
    c = mix(c, mix(vec3(0.60, 0.70, 0.78), vec3(0.13, 0.29, 0.52), pow(smoothstep(0.0, 0.8, h), 0.6)), uFair);
    c *= 1.0 - 0.38 * smoothstep(1.0, 2.0, uGale);
    c = mix(c, vec3(0.205, 0.228, 0.242), uPour * 0.75 * exp(-h * 2.2));
    float toward = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uLight.x, 0.0, uLight.z))), 0.0);
    c += vec3(0.34, 0.32, 0.27) * pow(toward, 5.0) * exp(-pow((h - 0.13) / 0.13, 2.0)) * (1.0 - 0.8 * uPour);
    float off = 1.0 - dot(normalize(d.xz + 1e-5), uFlash.xy);
    c += vec3(0.50, 0.60, 0.88) * uFlash.z * (exp(-off * 14.0) * exp(-h * 4.5) + 0.10);
    if (uBlast.z > 0.0) {
      float beside = 1.0 - dot(normalize(d.xz + 1e-5), uBlast.xy);
      c += mix(vec3(1.0, 0.86, 0.66), vec3(1.0, 0.42, 0.13), uBlast.w) * uBlast.z * (mix(0.55 * exp(-beside * 5.0) * exp(-h * 2.6), 1.9 * exp(-beside * 30.0) * exp(-h * 4.5), uFarSight) + 0.40 * exp(-beside * 3.5) * exp(-h * 2.5) + 0.05);
    }
    return c;
  }
`

function tile(size, fill) {
  const data = new Uint8Array(size * size * 4)
  fill(data)
  const t = new THREE.DataTexture(data, size, size)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

function rippleSlopes() {
  const n = 256
  return tile(n, data => {
    const sx = new Float32Array(n * n), sy = new Float32Array(n * n), heading = Math.atan2(WIND.y, WIND.x)
    for (let i = 0; i < 90; i++) {
      const cycles = 2 + 26 * Math.random() ** 1.6, a = heading + (Math.random() - 0.5) * 2.4
      const kx = Math.round(Math.cos(a) * cycles), ky = Math.round(Math.sin(a) * cycles), k = Math.hypot(kx, ky)
      if (!k) continue
      const amp = k ** -0.55, phase = Math.random() * 7, step = 2 * Math.PI / n
      for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o++) {
        const v = Math.cos((kx * x + ky * y) * step + phase) * amp
        sx[o] += v * kx / k
        sy[o] += v * ky / k
      }
    }
    const rms = Math.sqrt(sx.reduce((a, v, i) => a + v * v + sy[i] ** 2, 0) / (n * n))
    for (let o = 0; o < n * n; o++) {
      data[o * 4] = 128 + 45 * sx[o] / rms
      data[o * 4 + 1] = 128 + 45 * sy[o] / rms
      data[o * 4 + 3] = 255
    }
  })
}

function foamLace() {
  const n = 512
  return tile(n, data => {
    const layers = [9, 21, 46].map(cells => ({ cells, points: Float32Array.from({ length: cells * cells * 2 }, Math.random) }))
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let lace = 0
      layers.forEach(({ cells, points }, l) => {
        const u = x / n * cells, v = y / n * cells, iu = Math.floor(u), iv = Math.floor(v)
        let a = 9, b = 9
        for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
          const c = ((iv + j + cells) % cells * cells + (iu + i + cells) % cells) * 2
          const d = Math.hypot(iu + i + points[c] - u, iv + j + points[c + 1] - v)
          if (d < a) { b = a; a = d } else if (d < b) b = d
        }
        lace += [0.5, 0.32, 0.18][l] * Math.max(0, 1 - (b - a) * 2.1)
      })
      const o = (y * n + x) * 4
      data[o] = data[o + 1] = data[o + 2] = 255 * lace
      data[o + 3] = 255
    }
  })
}

function farReachingRings() {
  const radii = [2]
  while (radii.at(-1) < 2600) radii.push(radii.at(-1) + Math.max(1.8, (radii.at(-1) - FINELY_MESHED) * 0.027))
  return ringGrid(radii.length, 640, i => radii[i])
}

function ringsAboutAShip() {
  const radii = [0.5]
  while (radii.at(-1) < 2600) radii.push(radii.at(-1) + 0.36 + Math.max(0, radii.at(-1) - 36) * 0.026)
  return ringGrid(radii.length, 600, i => radii[i])
}

const growingRings = (rings, outer) => i => 0.4 * (outer / 0.4) ** (i / (rings - 1))
function ringGrid(rings, spokes, radius) {
  const position = new Float32Array((rings * spokes + 1) * 3), index = []
  for (let i = 0; i < rings; i++) {
    const r = radius(i)
    for (let j = 0; j < spokes; j++) {
      const a = 2 * Math.PI * (j + (i % 2) / 2) / spokes, o = (i * spokes + j + 1) * 3
      position[o] = r * Math.cos(a)
      position[o + 2] = r * Math.sin(a)
    }
  }
  const at = (i, j) => i * spokes + j % spokes + 1
  for (let j = 0; j < spokes; j++) index.push(0, at(0, j + 1), at(0, j))
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < spokes; j++) {
    index.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(position, 3))
  g.setIndex(index)
  return g
}

export const nearby = {
  uPond: { value: null }, uPondAt: { value: new THREE.Vector4() }, uMirror: { value: null }, uMirrored: { value: 0 }, uOverhead: { value: null }, uOverheadView: { value: new THREE.Matrix4() },
  uEddies: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 1, 1)) }, uEddySpin: { value: new Array(10).fill(1) },
}
const NEARBY_GLSL = /* glsl */`
  uniform sampler2D uPond, uMirror, uOverhead;
  uniform mat4 uOverheadView;
  uniform vec4 uPondAt, uEddies[10];
  uniform float uMirrored, uEddySpin[10];
  vec4 pondAt(vec2 world) {
    vec2 uv = (world - uPondAt.xy) * uPondAt.z, off = abs(uv - 0.5);
    return texture2D(uPond, uv) * uPondAt.w * (1.0 - smoothstep(0.42, 0.49, max(off.x, off.y)));
  }
  float eddies(vec2 world) {
    float h = 0.0;
    for (int i = 0; i < 10; i++) {
      float age = uEddies[i].w;
      if (age >= 1.0) continue;
      vec2 d = world - uEddies[i].xy;
      float size = uEddies[i].z * (1.0 + 0.9 * age), r = length(d) / size;
      if (r > 3.0) continue;
      float turn = atan(d.y, d.x) * uEddySpin[i], fade = (1.0 - age) * (1.0 - age) * smoothstep(0.0, 0.04, age);
      h -= fade * size * (0.17 * exp(-r * r * 2.6) - 0.028 * sin(turn * 2.0 + r * 7.0 - age * 26.0) * exp(-(r - 0.95) * (r - 0.95) * 3.0) - 0.014 * sin(turn * 3.0 - r * 11.0 + age * 31.0) * exp(-(r - 1.3) * (r - 1.3) * 4.0));
    }
    return h;
  }`
const legsGlsl = count => /* glsl */`
  uniform vec4 uBlaze;
  uniform float uDeckLit;
  vec3 rigLight(vec3 p, vec3 r, float foam, float inSight) {
    vec3 toFire = uBlaze.xyz - p, q = (uToBoat * vec4(p, 1.0)).xyz;
    float d = length(toFire);
    vec3 c = vec3(1.0, 0.42, 0.12) * inSight * uBlaze.w * (1.0 - 0.8 * uFair) * (0.40 * pow(max(dot(toFire / d, r), 0.0), 90.0) + (0.02 + 0.32 * foam) * 200.0 / (d * d + 500.0));
    vec2 beyond = abs(q.xz) - vec2(44.0, 37.0);
    float outside = max(beyond.x, beyond.y), near = outside > 0.0 ? exp(-outside / 7.0) : exp(outside / 11.0);
    return c + vec3(1.0, 0.74, 0.44) * uDeckLit * near * (0.030 + 0.22 * foam + 0.10 * pow(max(r.y, 0.0), 6.0));
  }
  uniform vec4 uLeg[${count}];
  uniform vec2 uSet;
  float piledUp(vec2 p, out vec2 grade) {
    float lift = 0.0;
    vec2 downstream = normalize(uSet + 1e-4);
    grade = vec2(0.0);
    for (int i = 0; i < ${count}; i++) {
      vec2 d = p - uLeg[i].xy;
      float r = uLeg[i].z, gap = max(length(d) - r, 0.0);
      if (gap > 3.0 * r) continue;
      vec2 out_ = d / max(length(d), 0.01);
      float facing = -dot(out_, downstream), tall = uLeg[i].w * r * 0.24 * (facing > 0.0 ? facing : 0.45 * facing) * exp(-gap / (0.42 * r));
      lift += tall;
      grade += out_ * tall / (0.42 * r);
    }
    return lift;
  }
  float churned(vec2 p, float web) {
    float foam = 0.0;
    vec2 downstream = normalize(uSet + 1e-4);
    for (int i = 0; i < ${count}; i++) {
      vec2 d = p - uLeg[i].xy;
      float r = uLeg[i].z, w = uLeg[i].w, gap = length(d) - r, along = dot(d, downstream), aside = abs(dot(d, vec2(-downstream.y, downstream.x))), reach = r * (2.0 + 5.0 * w);
      if (gap > reach + r) continue;
      float wobble = vnoise(p * 0.55 + uTime * 0.4) - 0.5;
      float collar = (1.0 - smoothstep(0.1, 0.5 + 1.5 * w, gap + 1.4 * wobble)) * min(w * 1.6, 1.0);
      float spread = r * (0.95 + 0.09 * along / r) + 1.6 * wobble, tail = along < 0.0 ? 0.0 : (1.0 - smoothstep(0.45 * spread, spread, aside)) * (1.0 - smoothstep(0.25 * reach, reach, along)) * min(w, 1.0);
      foam = max(foam, max(collar * smoothstep(0.34, 0.66, web + 0.26 * collar), tail * 0.85 * smoothstep(0.62 - 0.22 * tail, 0.90 - 0.20 * tail, web + 0.10 * tail + 0.45 * (vnoise(p * 0.35 - downstream * uTime * 0.5) - 0.5))));
    }
    return foam;
  }
  bool meetsRig(vec3 from, vec3 way, out vec3 seen) {
    vec3 p = (uToBoat * vec4(from, 1.0)).xyz, v = mat3(uToBoat) * way;
    float nearest = 1e4;
    seen = vec3(0.0);
    for (int i = 0; i < ${count}; i++) {
      vec2 d = from.xz - uLeg[i].xy;
      float a = dot(way.xz, way.xz), b = dot(d, way.xz), c = dot(d, d) - uLeg[i].z * uLeg[i].z, root = b * b - a * c;
      if (root < 0.0 || b > 0.0) continue;
      float t = (-b - sqrt(root)) / a, high = p.y + v.y * t;
      if (t < 0.0 || t > nearest || high > 13.5) continue;
      nearest = t;
      vec2 out_ = (d + way.xz * t) / uLeg[i].z;
      seen = mix(vec3(0.05, 0.035, 0.02), vec3(0.42, 0.27, 0.03), smoothstep(1.0, 2.6, high)) * (0.45 + 0.55 * max(dot(out_, normalize(uLight.xz)), 0.0) * (0.5 + 0.5 * uFair));
    }
    float t = (13.0 - p.y) / max(v.y, 1e-3);
    vec2 under = p.xz + v.xz * t;
    if (t > 0.0 && t < nearest && abs(under.x) < 44.0 && abs(under.y) < 37.0) { nearest = t; seen = vec3(0.045, 0.05, 0.05); }
    vec2 side = (vec2(44.0, 37.0) * sign(-v.xz) - p.xz) / (abs(v.xz) + 1e-4) * sign(v.xz);
    for (int k = 0; k < 2; k++) {
      float s = k == 0 ? side.x : side.y;
      vec3 hit = p + v * s;
      if (s > 0.0 && s < nearest && hit.y > 13.0 && hit.y < 20.0 && abs(hit.x) < 44.1 && abs(hit.z) < 37.1) { nearest = s; seen = vec3(0.34, 0.35, 0.34) * (0.55 + 0.45 * uFair); }
    }
    return nearest < 9e3;
  }`
const RAIN_GLSL = /* glsl */`
  vec3 rainOn(vec2 at) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      float layer = float(i), a = 0.53 + 2.17 * layer;
      mat2 turned = mat2(cos(a), sin(a), -sin(a), cos(a));
      vec2 p = turned * at / (0.21 - 0.08 * layer), cell = floor(p), f = p - cell;
      for (int k = -1; k < 2; k++) for (int j = -1; j < 2; j++) {
        vec2 o = vec2(j, k), id = mod(cell + o, 512.0);
        vec3 pace = strewn(vec3(id, 7.0 + layer));
        float clock = uTime * (1.2 + 1.1 * pace.x) + pace.y * 10.0, age = fract(clock);
        vec3 drop = strewn(vec3(id.yx, mod(floor(clock), 256.0) + 300.0 * (layer + 1.0)));
        if (drop.z > 0.75 * uPour) continue;
        vec2 d = f - o - drop.xy;
        float r = length(d), strength = 0.35 + 0.65 * pace.z, off = r - (0.04 + 0.76 * age) * (0.55 + 0.45 * strength);
        sum.xy += (d / max(r, 0.02)) * turned * sin(off * 30.0) * exp(-off * off * 90.0) * (1.0 - age) * (1.0 - age) * strength * 0.42;
        sum.z = max(sum.z, (1.0 - smoothstep(0.02, 0.07 + 0.05 * strength, r)) * (1.0 - smoothstep(0.0, 0.10, age)) * 0.20 * strength);
      }
    }
    return sum;
  }`
export const FROTH_GLSL = /* glsl */`
  float lacy(vec2 p, float turn, float size) { return texture2D(uLace, mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p / size).r; }
  float fizz(vec2 p, float amount, float far) {
    p += 0.05 * vec2(vnoise(p * 7.0), vnoise(p.yx * 7.0 + 40.0)) + 0.014 * vec2(vnoise(p * 31.0 + 9.0), vnoise(p.yx * 31.0));
    float ragged = clamp(amount * (0.35 + 1.0 * vnoise(p * 5.0 + 3.0)) * (0.55 + 0.75 * vnoise(p * 17.0)), 0.0, 1.0);
    float web = lacy(p, 0.6, 0.83) * 0.42 + lacy(p, 2.3, 0.31) * 0.34 + lacy(p, 4.1, 0.12) * 0.24 * (1.0 - smoothstep(4.0, 12.0, far)) + 0.05 * smoothstep(4.0, 12.0, far);
    float film = smoothstep(0.78 - 0.62 * ragged, 1.02 - 0.50 * ragged, web + 0.12 * ragged);
    return clamp(film * smoothstep(0.02, 0.35, ragged) * 0.85 + 0.22 * ragged * ragged, 0.0, 1.0);
  }`

export const RAIL_STATIONS = 17
export const hullGlsl = apart => /* glsl */`
  uniform sampler2D uSheer, uHalf;
  uniform vec3 uHull;
  uniform mat4 uToBoat;
  float offKeel(float z) { return ${apart ? `abs(abs(z) - ${apart.toFixed(4)})` : 'abs(z)'}; }
  float rail(float x) { return texture2D(uSheer, vec2(x / uHull.x, 0.5)).r - 0.05; }
  float halfBreadth(vec3 b) {
    vec2 uv = vec2(b.x / uHull.x, (b.y - uHull.y) / (uHull.z - uHull.y));
    if (uv.x < 0.0 || uv.x > 1.0) return -1.0;
    return texture2D(uHalf, clamp(uv, 0.01, 0.99)).r;
  }`

export const createWash = () => ({ uFoundered: { value: false }, uToCabin: { value: new THREE.Matrix4() }, uCabin: { value: new THREE.Vector4() }, uPanes: { value: null }, uOpenBow: { value: 1e6 }, uSwell: { value: null }, uSwellAt: { value: new THREE.Vector4() }, uDrowned: { value: null }, uOverRail: { value: Array.from({ length: RAIL_STATIONS }, () => new THREE.Vector3(-1, -1, -1)) } })

function decks(deck) {
  return createField(Float32Array.from({ length: deck.top.length * 2 }, (_, i) => (i % 2 && deck.hooded[i >> 1] ? deck.below : deck.top)[i >> 1] / 1000), deck.columns, deck.rows, THREE.RGFormat)
}

function keelOf({ length, bottom, top, columns, rows, half }) {
  return Array.from({ length: 28 }, (_, i) => {
    const c = Math.round((columns - 1) * (1 - i / 27))
    let r = 0
    while (r < rows - 1 && half[r * columns + c] < 0.05) r++
    return { x: length * c / (columns - 1), y: bottom + (top - bottom) * r / (rows - 1) }
  })
}

export const lace = { value: foamLace() }

export const ripples = { value: null }
export const WINDBORNE_GLSL = /* glsl */`
  float windborneFoam(vec2 world, float patchy, float far, out float fine, out float close) {
    vec2 along = vec2(dot(world, vec2(${WIND.x.toFixed(4)}, ${WIND.y.toFixed(4)})), dot(world, vec2(-${WIND.y.toFixed(4)}, ${WIND.x.toFixed(4)})));
    float drawn = along.y + (vnoise(along * vec2(0.021, 0.045)) - 0.5) * 7.0 + (vnoise(along * vec2(0.09, 0.17) + 9.0) - 0.5) * 1.6;
    float torn = texture2D(uLace, vec2(along.x / 9.5, drawn / 2.3)).r * 0.55 + texture2D(uLace, vec2(along.x / 4.1 + 0.4, drawn / 1.15 + 0.2)).r * 0.45;
    float row = 1.0 - abs(2.0 * vnoise(vec2(along.x * 0.055, drawn * 0.33)) - 1.0), broken = vnoise(vec2(along.x * 0.13 + 20.0, drawn * 0.5));
    float gathered = pow(row, 3.0) * smoothstep(0.30, 0.62, broken) * smoothstep(0.15, 0.6, patchy), near = 1.0 - smoothstep(35.0, 140.0, far);
    float streak = mix(gathered * 0.30, smoothstep(0.62 - 0.34 * gathered, 0.92 - 0.30 * gathered, torn + 0.22 * gathered) * smoothstep(0.02, 0.35, gathered), near);
    float mottled = texture2D(uLace, vec2(along.x / 31.0, drawn / 8.7) + 0.6).r * 0.5 + vnoise(vec2(along.x * 0.35, drawn * 1.1)) * 0.3 + torn * 0.2;
    float veil = uHurricane * (0.12 + 0.38 * smoothstep(0.32, 0.68, mottled) * (0.45 + 0.55 * patchy));
    close = 1.0 - smoothstep(7.0, 26.0, far); fine = texture2D(uLace, vec2(along.x / 1.9, drawn / 0.71) + 0.15).r * 0.5 + texture2D(uLace, vec2(along.x / 0.67, drawn / 0.29) + 0.55).r * 0.3 + vnoise(vec2(along.x * 2.3, drawn * 6.0)) * 0.2;
    veil *= mix(1.0, 1.5 * smoothstep(0.24, 0.66, fine), close);
    return streak * smoothstep(0.7, 2.0, uGale) * 0.85 + veil * (1.0 - streak);
  }`

export const SEA_SKIN_GLSL = /* glsl */`
  const vec2 WINDWARD = vec2(${WIND.x.toFixed(4)}, ${WIND.y.toFixed(4)});
  vec2 rippling(vec2 world, float far) {
    vec2 wind = WINDWARD, ripple = (texture2D(uRipples, world / 9.0 - wind * uTime * 0.14).xy - 0.502) * 0.8
                + (texture2D(uRipples, world.yx / 3.1 - wind.yx * uTime * 0.30).yx - 0.502) * 0.7
                + (texture2D(uRipples, world / 31.0 - wind * uTime * 0.06).xy - 0.502) * 0.6;
    float gust = vnoise(world * 0.045 - wind * uTime * 0.5), detail = 1.0 - smoothstep(4.0, 16.0, far);
    ripple *= mix(0.55, 1.25, gust) * mix(0.42, 1.0, min(uGale, 1.0));
    vec2 fineRipple = (texture2D(uRipples, world / 1.07 - wind * uTime * 0.21).xy - 0.502) * 0.55 + (texture2D(uRipples, world.yx / 0.43 + wind.yx * uTime * 0.33).yx - 0.502) * 0.38;
    ripple += fineRipple * detail * (0.22 + 0.9 * gust) * mix(0.85, 1.3, min(uGale, 1.0));
    return ripple * mix(1.0, mix(0.05, 0.40, smoothstep(0.62, 0.95, gust)), uStill);
  }
  vec3 depths(float height, float facing, vec3 toEye, vec2 leaning) {
    float crest = smoothstep(0.2, 2.6, height / max(uGale, 1.0));
    vec3 deep = mix(vec3(0.010, 0.030, 0.038), vec3(0.022, 0.072, 0.074), crest);
    deep = mix(deep, vec3(0.008, 0.050, 0.078), uFair * 0.8);
    deep = mix(deep, vec3(0.009, 0.094, 0.168) * (0.70 + 0.62 * facing), uCalm);
    deep *= clamp(1.0 + 3.2 * dot(leaning, uLight.xz), 0.5, 1.8);
    float through = pow(max(dot(-toEye, normalize(vec3(uLight.x, 0.12, uLight.z))), 0.0), 2.0);
    return deep + vec3(0.02, 0.115, 0.095) * crest * crest * (0.35 + 1.4 * through) * (1.0 - facing * 0.5);
  }`

let rings, farRings, shipRings
export function createSea(hull, deck, light, washed, aboard, farthest) {
  ripples.value ??= rippleSlopes()
  rings ??= ringGrid(330, 420, growingRings(330, 2600))
  const small = hull.length < 6 && !GREAT_SHIPS[hull.kind], vast = hull.length > 100, ship = GREAT_SHIPS[hull.kind] ?? (vast ? GREAT_SHIPS.carrier : undefined)
  if (vast) farRings ??= farReachingRings()
  else if (ship) shipRings ??= ringsAboutAShip()
  const half = createField(Float32Array.from(hull.half), hull.columns, hull.rows, THREE.RedFormat)
  const sheer = createField(Float32Array.from(hull.sheer), hull.columns, 1, THREE.RedFormat)
  const uniforms = {
    ...haze, ...clearness, ...hull.frozen?.uniforms,
    ...washed, ...beneath, ...(small || ship ? nearby : {}), uImmersed: immersed, uSolid: { value: decks(deck) }, uSolidSpan: { value: new THREE.Vector4(deck.start - deck.cell / 2, -deck.cell * deck.rows / 2, 1 / (deck.cell * deck.columns), 1 / (deck.cell * deck.rows)) },
    uFlash: flash, uBlast: blast, uFarSight: weather.uniforms.uFarSight, uShock: shock, uArc: arc, uPour: squall, uTime: { value: 0 }, uGale: { value: 1 }, uFair: { value: 0 }, uSteepness: { value: 0.82 }, uHurricane: weather.uniforms.uHurricane, uStill: weather.uniforms.uStill, uCalm: weather.uniforms.uCalm, uLight: { value: light }, uRipples: ripples, uLace: lace, uHalf: { value: half },
    uHull: { value: new THREE.Vector3(hull.length, hull.bottom, hull.top) }, uToBoat: { value: new THREE.Matrix4() }, uSlam: { value: 0 }, uLifted: { value: 0 }, uGirth: { value: Math.min(hull.length / 12.4, 1) },
    uWave: { value: WAVES.map(w => new THREE.Vector4(w.x, w.z, w.k, w.amplitude)) },
    uBreaker: { value: new THREE.Vector4() }, uBreakerSize: { value: new THREE.Vector3(0, 6, 0) },
    uPhase: { value: WAVES.map(() => 0) }, uDrift: { value: origin }, uSheer: { value: sheer },
    uWakeBounds: { value: new THREE.Vector4() }, uWakeWay: { value: 0 }, uWakeAhead: { value: Math.min(hull.length * 0.5, 14) }, uRolling: { value: SWELL.map(() => new THREE.Vector4()) }, uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector4()) },
  }
  const keel = ship?.lifts ? keelOf(hull) : undefined, spot = new THREE.Vector3()
  function liftedClear(boat) {
    let ahead
    for (const { x, y } of keel) {
      boat.localToWorld(spot.set(x, y, 0))
      const dry = spot.y - seenHeight(spot.x, spot.z)
      if (dry < 0) return hull.length - (ahead ? THREE.MathUtils.lerp(x, ahead.x, dry / (dry - ahead.dry)) : x)
      ahead = { x, dry }
    }
    return hull.length
  }
  const legs = hull.legs ? { LEGS: hull.legs } : {}, LEGS_GLSL = legsGlsl(hull.legs ?? 1)
  const greatShip = ship ? greatShipGlsl(TRAIL, ship) : '', HULL_GLSL = hullGlsl(ship?.apart)
  const water = defines => new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, transparent: true, defines,
    vertexShader: /* glsl */`
      #ifdef SMALL
      ${NEARBY_GLSL}
      uniform vec2 uDrift;
      #endif
      ${HULL_GLSL}
      uniform sampler2D uDrowned;
      uniform vec4 uSolidSpan;
      uniform vec3 uOverRail[${RAIL_STATIONS}];
      varying float vPour;
      uniform bool uFoundered;
      float fallen(float from, float head) { return head > 0.004 ? from * from / (4.0 * head) : 1e3; }
      #define N ${WAVES.length}
      uniform vec4 uWave[N];
      uniform float uPhase[N];
      uniform float uSteepness;
      ${BREAKER_GLSL}
      ${SHOCK_GLSL}
      uniform sampler2D uSwell;
      uniform vec4 uSwellAt;
      float swell(vec2 at) { vec2 uv = (at - uSwellAt.xy) * uSwellAt.z; vec2 off = abs(uv - 0.5); return max(off.x, off.y) > 0.49 ? 0.0 : texture2D(uSwell, uv).r * (1.0 - smoothstep(0.40, 0.49, max(off.x, off.y))); }
      centroid varying vec3 vPos;
      varying vec3 vSlope;
      varying vec2 vRest;
      varying float vFold;
      varying float vTrail;
      #ifdef LEGS
      uniform vec3 uLight;
      uniform float uFair, uTime;
      float vnoise(vec2 p) { return 0.5; }
      ${LEGS_GLSL}
      #endif
      #ifdef VAST
      uniform vec4 uRolling[${SWELL.length}];
      #endif
      #ifdef SHIP
      uniform vec3 uLight;
      uniform float uFair, uTime, uSlam, uStill;
      uniform vec4 uWakeBounds;
      uniform vec2 uDrift;
      #ifdef SKIMMER
      uniform vec4 uTrail[${TRAIL}];
      uniform sampler2D uLace;
      #endif
      float vnoise(vec2 p) { return 0.5; }
      ${greatShip}
      #endif
      ${hull.frozen?.glsl ?? ''}
      #ifdef ABOARD
      attribute vec3 body;
      varying vec3 vBody;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vPos = world.xyz;
        vRest = world.xz;
        vSlope = mat3(modelMatrix) * normal;
        vBody = body;
        vFold = vTrail = 0.0;
        vPour = 0.0;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
      #else
      void main() {
        vec3 p = position;
        #ifdef VAST
        float reach = length(p.xz), spacing = max(2.0, (reach - ${FINELY_MESHED.toFixed(1)}) * 0.03);
        #else
        float reach = length(p.xz), spacing = reach * 0.03;
        #endif
        vec3 slope = vec3(0.0);
        float fold = 0.0, trail = 0.0;
        vRest = p.xz;
        for (int i = 0; i < N; i++) {
          vec4 w = uWave[i];
          float a = w.w * smoothstep(2.0, 5.0, 6.2832 / w.z / max(spacing, 1e-3));
          float f = w.z * dot(w.xy, vRest) + uPhase[i], s = sin(f), c = cos(f);
          p.xz -= w.xy * s * a * uSteepness;
          p.y += c * a;
          slope.xz += w.xy * w.z * a * s;
          slope.y += uSteepness * w.z * a * c;
          fold += w.z * a * c;
          trail += w.z * a * cos(f + 0.75);
        }
        if (reach < 20.0) {
          float lift = swell(p.xz), d = uSwellAt.w;
          slope.x -= (swell(p.xz + vec2(d, 0.0)) - swell(p.xz - vec2(d, 0.0))) / (2.0 * d);
          slope.z -= (swell(p.xz + vec2(0.0, d)) - swell(p.xz - vec2(0.0, d))) / (2.0 * d);
          p.y += lift;
          fold += 1.5 * max(lift - 0.06, 0.0);
        }
        if (uBreakerSize.x > 0.01) {
          vec2 lean;
          float ahead, across, lift = breaker(p.xz, lean, ahead, across), tall = smoothstep(0.5, 2.5, uBreakerSize.x), front = uBreakerSize.y;
          p.y += lift;
          slope.xz += lean;
          float steepening, forward = thrown(ahead, across, steepening);
          p.xz += uBreaker.zw * forward;
          slope.y -= steepening / 0.6;
          float curling = (1.3 * smoothstep(-0.30, 0.02, ahead / front) * (1.0 - smoothstep(0.10, 0.34, ahead / front)) + 0.55 * smoothstep(0.8, 1.1, ahead / front) * (1.0 - smoothstep(1.3, 1.8, ahead / front)));
          float spilling = 1.5 * smoothstep(-0.35, 0.05, ahead / front) * (1.0 - smoothstep(0.7, 1.7, ahead / front));
          fold += tall * across * mix(spilling, curling, uBreakerSize.z);
          trail += 1.1 * tall * across * smoothstep(-5.0, -0.3, ahead / front) * (1.0 - smoothstep(0.0, 0.5, ahead / front));
        }
        #ifdef SMALL
        if (reach < 7.0) p.y += pondAt(p.xz + uDrift).r;
        #endif
        #ifdef LEGS
        vec2 leaning;
        p.y += piledUp(p.xz, leaning);
        slope.xz += leaning;
        #endif
        #ifdef SKIMMER
        vec2 leans;
        p.y += wakeRelief(p.xz, leans);
        slope.xz -= leans;
        #elif defined(SHIP)
        vec2 level = (uToBoat * vec4(p, 1.0)).xz;
        float heap = heaped(level);
        vec2 leans = heapedGrade(level, heap);
        p.y += heap;
        slope.xz -= vec2(leans.x * uToBoat[0].x + leans.y * uToBoat[0].z, leans.x * uToBoat[2].x + leans.y * uToBoat[2].z);
        #endif
        #ifdef VAST
        if (uShock.w > 0.0) {
          vec2 lean;
          p.y += shockLift(p.xz, lean);
          slope.xz += lean;
        }
        vec3 rolling = vec3(0.0);
        for (int i = 0; i < ${SWELL.length}; i++) {
          float at = dot(uRolling[i].xy, p.xz) + uRolling[i].w;
          rolling += vec3(-uRolling[i].xy * sin(at), cos(at)) * uRolling[i].z;
        }
        p.y += rolling.z;
        slope.xz -= rolling.xy;
        #endif
        vPour = 1.0;
        #ifndef UNDECKED
        vec3 b = (uToBoat * vec4(p, 1.0)).xyz;
        if (!uFoundered && uToBoat[1].y > ${UPRIGHT} && b.y > uHull.y && b.x > 0.0 && b.x < uHull.x) {
          float beam = halfBreadth(vec3(b.x, rail(b.x), 0.0)), station = b.x / uHull.x * ${(16).toFixed(1)};
          if (offKeel(b.z) < beam) {
            vec3 head = mix(uOverRail[int(station)], uOverRail[min(int(station) + 1, ${16})], fract(station));
            vec3 from = vec3(beam + b.z, beam - b.z, b.x), falls = vec3(fallen(from.x, head.x), fallen(from.y, head.y), fallen(from.z, uOverRail[0].z));
            vec3 nearness = 1.0 / (falls * falls + 1e-4);
            float fall = 1.0 / sqrt(nearness.x + nearness.y + nearness.z);
            if (fall < 2.0) {
              vec3 pull = pow(fall / (falls + 0.01), vec3(3.0)) * min(2.0 * falls / max(from, vec3(0.02)), vec3(3.0));
              float flooded = texture2D(uDrowned, (b.xz - uSolidSpan.xy) * uSolidSpan.zw).a;
              float upright = smoothstep(0.45, 0.8, uToBoat[1].y) * (1.0 - smoothstep(0.2, 0.9, flooded)), steep = length(vec2(pull.z, pull.x - pull.y)) * upright;
              p.y -= fall * upright;
              slope += upright * (vec3(pull.z, 0.0, pull.x - pull.y) * mat3(uToBoat)) * vec3(1.0, 0.0, 1.0);
              fold += 1.25 * smoothstep(0.35, 1.6, steep);
            } else vPour = -1.0;
          }
        }
        #endif
        #ifdef SNOWED_ON
        p.y = heldDown(vRest, p.y);
        #endif
        vPos = p;
        vSlope = slope;
        vFold = fold;
        vTrail = trail;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
      #endif`,
    fragmentShader: /* glsl */`
      ${SKY_GLSL}
      ${HAZE_GLSL}
      uniform float uTime;
      ${RAIN_GLSL}
      #ifdef SMALL
      ${NEARBY_GLSL}
      #endif
      uniform vec4 uShock;
      uniform mat4 projectionMatrix;
      ${BENEATH_GLSL}
      uniform bool uImmersed;
      uniform float uHurricane, uStill, uCalm, uOpenBow, uWakeWay, uWakeAhead;
      ${MURK_GLSL}
      uniform sampler2D uRipples, uLace, uSolid, uDrowned;
      ${SEA_SKIN_GLSL}
      ${HULL_GLSL}
      uniform vec4 uSolidSpan;
      uniform vec4 uTrail[${TRAIL}];
      uniform vec4 uWakeBounds;
      uniform vec2 uDrift;
      uniform float uSlam, uGirth;
      uniform bool uFoundered;
      varying float vPour;
      #ifdef SMALL
      ${FROTH_GLSL}
      #endif
      ${WINDBORNE_GLSL}
      #ifdef LEGS
      ${LEGS_GLSL}
      #endif
      #ifdef SHIP
      uniform sampler2D uMirror, uOverhead;
      uniform mat4 uOverheadView;
      uniform float uMirrored;
      ${greatShip}
      #endif
      centroid varying vec3 vPos;
      varying vec3 vSlope;
      varying vec2 vRest;
      varying float vFold;
      varying float vTrail;
      #ifdef ABOARD
      varying vec3 vBody;
      #endif

      float trailing(vec2 at) {
        float nearest = 1e3, aft = 0.0, power = 0.0;
        for (int i = 0; i < ${TRAIL - 1}; i++) {
          vec2 from = uTrail[i].xy, along = uTrail[i + 1].xy - from;
          float h = clamp(dot(at - from, along) / max(dot(along, along), 1e-4), 0.0, 1.0);
          float d = length(at - from - along * h);
          if (d < nearest) { nearest = d; aft = mix(uTrail[i].z, uTrail[i + 1].z, h); power = mix(uTrail[i].w, uTrail[i + 1].w, h); }
        }
        float body = 1.85 * smoothstep(-1.0, 5.0, aft) * (1.0 - 0.3 * smoothstep(6.0, 11.0, aft)) + max(aft - 9.0, 0.0) * 0.06;
        float edge = 1.0 - smoothstep(0.25, 1.1, abs(nearest - body - aft * 0.055));
        float core = (1.0 - smoothstep(body * 0.55, body, nearest)) * smoothstep(8.5, 11.5, aft);
        return max(edge * 0.75, core) * exp(-aft / 26.0) * power * smoothstep(0.0, 1.5, aft);
      }
      #ifndef ABOARD
      vec2 wakeLean(vec2 at) {
        float nearest = 1e4, aft = 0.0, power = 0.0, side = 1.0;
        vec2 back = vec2(1.0, 0.0);
        for (int i = 0; i < ${TRAIL - 1}; i++) {
          vec2 from = uTrail[i].xy, along = uTrail[i + 1].xy - from;
          float long_ = length(along);
          if (long_ < 1e-3) continue;
          along /= long_;
          float h = clamp(dot(at - from, along), 0.0, long_), d = length(at - from - along * h);
          if (d < nearest) {
            nearest = d;
            aft = mix(uTrail[i].z, uTrail[i + 1].z, h / long_);
            power = mix(uTrail[i].w, uTrail[i + 1].w, h / long_);
            back = along;
            side = dot(at - from, vec2(-along.y, along.x)) < 0.0 ? -1.0 : 1.0;
          }
        }
        float s = aft + uWakeAhead, q = max(nearest / s, 0.012);
        if (q > 0.50) return vec2(0.0);
        float k = 9.81 / max(uWakeWay * uWakeWay, 0.2), root = sqrt(max(1.0 - 8.0 * q * q, 0.0)), steep = (1.0 + root) / (4.0 * q), flat_ = 2.0 * q / (1.0 + root);
        float spreading = k * sqrt(1.0 + steep * steep) * (s - nearest * steep), following = k * sqrt(1.0 + flat_ * flat_) * (s - nearest * flat_);
        vec2 raised = smoothstep(vec2(0.8), vec2(3.0), 2.0 * uWakeAhead * k * (1.0 + vec2(steep * steep, flat_ * flat_)));
        vec2 outward = vec2(-back.y, back.x) * side;
        float arm = q > 0.3536 ? exp(-pow((q - 0.3536) / 0.035, 2.0)) : exp(-pow((0.3536 - q) / 0.13, 2.0));
        float feather = 0.30 * raised.x * arm * (1.0 - smoothstep(0.7, 2.4, fwidth(spreading))), rolling = 0.075 * raised.y * smoothstep(0.36, 0.22, q) * (1.0 - smoothstep(0.7, 2.4, fwidth(following)));
        vec2 lean = feather * sin(spreading) * (back - outward * steep) / sqrt(1.0 + steep * steep) + rolling * sin(following) * (back - outward * flat_) / sqrt(1.0 + flat_ * flat_);
        float swirling = exp(-pow(nearest / (0.25 * uWakeAhead + 0.03 * aft + 0.3), 2.0)) * exp(-aft / 45.0);
        vec2 still = (at + uDrift) * 1.7;
        lean += 0.16 * swirling * (vec2(vnoise(still), vnoise(still + 31.0)) - 0.5 + 0.5 * (vec2(vnoise(still * 2.9), vnoise(still * 2.9 + 17.0)) - 0.5));
        return uCalm * lean * smoothstep(0.25, 1.4, uWakeWay) * smoothstep(0.0, 0.35, power) * smoothstep(-0.5, 4.0, aft) * (1.0 - smoothstep(0.35, 0.92, aft / max(uTrail[${TRAIL - 1}].z, 1.0))) * inversesqrt(1.0 + s / 30.0);
      }
      #endif
      const float ABOVE_THE_CABIN = 1.1;
      #ifdef ABOARD
      vec2 tilt(vec2 at) { return (texture2D(uRipples, at / 1.9 - uTime * vec2(0.09, 0.06)).xy - 0.502) * 1.5 + (texture2D(uRipples, at.yx / 1.3 + uTime * vec2(0.07, 0.11)).yx - 0.502) * 1.2; }
      #endif
      uniform mat4 uToCabin;
      uniform vec4 uCabin;
      uniform highp sampler2D uPanes;
      bool paneBehind = false;
      bool insideTheCabin() {
        if (uCabin.w < 0.5) return false;
        float pane = texelFetch(uPanes, ivec2(gl_FragCoord.xy), 0).r;
        paneBehind = pane < 0.999999 && texelFetch(uSounding, ivec2(gl_FragCoord.xy), 0).r > pane;
        return pane < 0.999999 ? gl_FragCoord.z < pane : all(lessThan(abs((uToCabin * vec4(vPos, 1.0)).xyz), uCabin.xyz));
      }
      void main() {
        if (insideTheCabin()) {
          if (!paneBehind || uCabin.w < 1.5) discard;
          gl_FragColor = vec4(0.085, 0.215, 0.215, 1.0);
          return;
        }
        vec3 b = (uToBoat * vec4(vPos, 1.0)).xyz;
        bool upright = uToBoat[1].y > ${UPRIGHT};
        float over = b.y - rail(b.x), hb = uFoundered || !upright && over > ABOVE_THE_CABIN || uGirth < 0.9 && (!upright || over > 0.12 || b.y < -0.15) ? -1.0 : halfBreadth(upright && over > 0.0 ? vec3(b.x, rail(b.x), b.z) : b), gap = offKeel(b.z) - hb;
        vec2 deckAt = (b.xz - uSolidSpan.xy) * uSolidSpan.zw;
        float held = 1.0;
        #if defined(VAST)
        if (!uFoundered && upright && b.y > uHull.y && b.y < uHull.z && b.x > 5.7 && offKeel(b.z) < halfBreadth(b) - 0.35) discard;
        hb = -1.0;
        #elif defined(SHIP)
        if (!uFoundered && upright && b.x < uOpenBow && b.y > uHull.y && b.x > 0.0 && b.x < uHull.x && offKeel(b.z) < halfBreadth(vec3(b.x, min(b.y, rail(b.x)), 0.0)) + (uOpenBow < 1e5 ? 0.05 : -${(ship?.planking ?? 0.03).toFixed(4)})) {
          float floor_ = texture2D(uSolid, deckAt).r;
          #ifdef UNDECKED
          #ifdef DIVES
          float poured = smoothstep(0.02, 0.12, over);
          #else
          float poured = 0.0;
          #endif
          #else
          float poured = vPour > 0.9 ? smoothstep(0.0, 0.10, b.y - floor_) : 0.0;
          #endif
          held = max(poured, smoothstep(0.2, 0.7, texture2D(uDrowned, deckAt).a) * step(floor_, b.y));
          if (held < 0.01) discard;
        }
        hb = -1.0;
        #endif
        float solid = uToBoat[1].y > 0.8 ? texture2D(uSolid, deckAt).r : texture2D(uSolid, deckAt).g, clear = 1.0 - smoothstep(-0.08, 0.14, over);
        if (!upright) clear = 1.0 - smoothstep(0.4 * ABOVE_THE_CABIN, ABOVE_THE_CABIN, over);
        bool fromTheDeep = uImmersed && length(cameraPosition.xz) > ${CLEAR_OF_THE_HULL};
        #ifdef ABOARD
          float beam = halfBreadth(over > 0.0 ? vec3(b.x, rail(b.x), b.z) : b), clearOf = offKeel(b.z) - beam;
          if (beam < 0.0 ? over < 0.0 : over < 0.0 && clearOf > -0.004) discard;
          if ((!upright || over > 0.0 || beam < 0.0 || clearOf > -0.02 * uGirth) && vBody.z > -0.012) discard;
        #else
        bool pouring = upright && vPour > 0.9, holed = false;
        #ifdef SMALL
          float away = -(viewMatrix * vec4(vPos, 1.0)).z;
          holed = soundingAt(gl_FragCoord.xy / vec2(textureSize(uBeneath, 0))) - away > uHull.x;
          if (upright && over > 0.0 && vPour < 0.0 && !fromTheDeep && offKeel(b.z) < halfBreadth(vec3(b.x, rail(b.x), b.z)) - 0.01) discard;
        #endif
        if (hb > 0.02 && gap < -0.02 * uGirth && !fromTheDeep && !holed) {
          float drowned = upright ? texture2D(uDrowned, deckAt).a : 1.0;
          if (b.y < solid - 0.02 || over < 0.0 && drowned < 0.5 && !pouring) discard;
          held = pouring ? 1.0 : smoothstep(0.2, 0.7, drowned);
          if (held < 0.01) discard;
        }
        #endif

        vec2 world = vRest + uDrift, wind = vec2(${WIND.x.toFixed(4)}, ${WIND.y.toFixed(4)});
        vec3 toEye = cameraPosition - vPos;
        float far = length(toEye);
        toEye /= far;

        vec2 ripple;
        vec2 wakes = vec2(0.0);
        #ifdef ABOARD
          vec2 place = b.xz + 0.7 * b.yy;
          ripple = (texture2D(uRipples, place / 1.3 - uTime * vec2(0.17, 0.11)).xy - 0.502) * 0.62 + (texture2D(uRipples, place.yx / 0.61 + uTime * vec2(0.19, 0.27)).yx - 0.502) * 0.48 + (texture2D(uRipples, place / 0.23 - uTime * vec2(0.41, -0.33)).xy - 0.502) * 0.30;
        #else
          ripple = rippling(world, far);
          if (uCalm > 0.0 && uWakeWay > 0.25) wakes = wakeLean(vPos.xz);
          ripple += wakes;
        #endif
        #if defined(SMALL) && !defined(ABOARD)
          vec2 place = vPos.xz + uDrift;
          vec4 pond = vec4(0.0);
          if (far < 40.0 && max(abs(vPos.x), abs(vPos.z)) < 5.2) {
            pond = pondAt(place);
            float e = 0.02, whirl = eddies(place);
            vec2 push = vec2(pondAt(place + vec2(e, 0.0)).r - pondAt(place - vec2(e, 0.0)).r, pondAt(place + vec2(0.0, e)).r - pondAt(place - vec2(0.0, e)).r) / (2.0 * e);
            push += vec2(eddies(place + vec2(0.012, 0.0)) - whirl, eddies(place + vec2(0.0, 0.012)) - whirl) / 0.012;
            ripple = ripple * (1.0 - 0.45 * clamp(-whirl * 30.0, 0.0, 1.0)) - push * 1.15 / (1.0 + 0.7 * length(push));
          }
        #endif
        #ifdef SNOWED_ON
        const bool raining = false;
        #else
        bool raining = uPour > 0.01;
        #endif
        vec3 rain = raining && far < 18.0 ? rainOn(world) * (1.0 - smoothstep(5.0, 18.0, far)) : vec3(0.0);
        ripple += rain.xy;
        #ifdef ABOARD
        vec3 n = normalize(normalize(vSlope) + vec3(ripple.x, 0.0, ripple.y) * 0.6);
        #else
        vec3 n = normalize(vec3(vSlope.x + ripple.x, 1.0 - vSlope.y * 0.6, vSlope.z + ripple.y));
        #endif
        if (!gl_FrontFacing && !uImmersed) n = -n;
        if (!gl_FrontFacing && uImmersed) {
          float rise = max(dot(-toEye, n), 0.0), escape = 1.0 - 1.777 * (1.0 - rise * rise);
          vec3 leaving = -toEye * 1.333 + n * (sqrt(max(escape, 0.0)) - 1.333 * rise);
          vec3 outward = normalize(vec3(leaving.x, abs(leaving.y) + 0.05, leaving.z)), above = skyBase(outward), mirrored = reflect(-toEye, -n);
          if (escape > 0.0) {
            vec2 high = outward.xz / (outward.y + 0.16) * 1.15 - wind * uTime * 0.045;
            float cloud = 0.0, share = 0.5;
            vec2 at = high + 0.8 * (vnoise(high * 0.7 + 4.0) * 0.5 + vnoise(high * 1.7) * 0.25);
            for (int i = 0; i < 5; i++) { cloud += share * vnoise(at); at = mat2(1.6, 1.2, -1.2, 1.6) * at + 3.1; share *= 0.5; }
            above = mix(above * mix(1.0, 0.7 + 0.7 * cloud, 1.0 - uFair), vec3(0.74, 0.77, 0.80), uFair * 0.85 * smoothstep(0.46, 0.80, cloud) * smoothstep(0.02, 0.2, outward.y));
            float sun = max(dot(outward, normalize(uLight)), 0.0);
            above += vec3(1.0, 0.93, 0.80) * uFair * (3.5 * smoothstep(0.9990, 0.9998, sun) + 0.9 * pow(sun, 420.0) + 0.30 * pow(sun, 24.0));
          }
          above *= vec3(0.72, 0.95, 0.94) * mix(1.0, 1.25, uStill);
          vec3 below = murk(normalize(vec3(mirrored.x, 0.16 * mirrored.y, mirrored.z))) * mix(1.15, 1.45, uStill);
          #if defined(SMALL) || defined(SHIP) && !defined(VAST)
          if (uMirrored > 0.0 && far < 120.0) {
            vec2 look = gl_FragCoord.xy / vec2(textureSize(uBeneath, 0)), sway = (viewMatrix * vec4(n.x, 0.0, n.z, 0.0)).xy, inward = normalize(-cameraPosition.xz + 1e-4);
            vec4 double_ = texture2D(uMirror, clamp(look + sway * vec2(0.30, 0.55) * clamp(3.0 / far, 0.03, 0.5), 0.001, 0.999));
            below = mix(below, double_.rgb / max(double_.a, 1e-3) * vec3(0.36, 0.54, 0.56), double_.a * uMirrored * exp(-1.5 * far * waterSeen.x));
            vec3 ray = normalize(leaving);
            float nearing = dot(ray.xz, inward), run = -dot(vPos.xz, inward) / max(nearing, 1e-3);
            vec4 spot = uOverheadView * vec4(vPos + ray * run, 1.0);
            if (escape > 0.0 && nearing > 0.0 && run > 0.0 && spot.w > 0.0 && all(lessThan(abs(spot.xy), vec2(spot.w)))) {
              vec4 over = texture2D(uOverhead, spot.xy / spot.w * 0.5 + 0.5);
              above = mix(above, over.rgb / max(over.a, 1e-3) * vec3(0.78, 0.96, 0.95), over.a * uMirrored);
            }
          }
          #endif
          vec3 c = mix(below, above, smoothstep(0.0, 0.3, escape));
          float bubbles = texture2D(uLace, world / 2.7).r * 0.6 + texture2D(uLace, world.yx / 1.1 + 0.3).r * 0.4;
          c = mix(c, murk(vec3(0.0, 1.0, 0.0)) * 1.5, smoothstep(0.45, 0.95, vFold) * smoothstep(0.35, 0.7, bubbles) * 0.75);
          #ifdef VAST
          if (uShock.w > 0.0) {
            float past = uShock.z - length(vPos.xz - uShock.xy), torn = smoothstep(-3.0, 10.0, past) * exp(-max(past, 0.0) / 420.0) * uShock.w;
            float boiling = vnoise(world * 0.16) * 0.45 + vnoise(world * 0.55 + 7.0) * 0.30 + bubbles * 0.35;
            c = mix(c, murk(vec3(0.0, 1.0, 0.0)) * vec3(1.9, 1.6, 1.5) + 0.07, clamp(torn * smoothstep(0.62 - 0.55 * torn, 0.95 - 0.35 * torn, boiling), 0.0, 1.0) * 0.92);
            c += vec3(0.30, 0.38, 0.38) * uShock.w * exp(-pow((past + 4.0) / 16.0, 2.0));
          }
          #endif
          #ifndef ABOARD
          if (far < 260.0) {
            vec2 astray = world + 0.9 * vec2(vnoise(world * 0.7), vnoise(world * 0.7 + 19.0)) + 0.25 * vec2(vnoise(world * 2.9), vnoise(world * 2.9 + 7.0));
            float web = texture2D(uLace, astray / 4.3).r * 0.26 + texture2D(uLace, astray.yx / 1.3 + 0.3).r * 0.24 + texture2D(uLace, astray / 0.61 + 0.7).r * 0.14 + 0.36 * (vnoise(astray * 0.8) * 0.45 + vnoise(astray * 2.3) * 0.33 + vnoise(astray * 6.1) * 0.22), hanging = 0.0, thinning = 0.55, slope = 1.0 / max(-toEye.y, 0.16), plume = clamp(uHull.x * 0.0125, 0.5, 3.0);
            float froth = 0.0;
            for (int i = 0; i < 4; i++) {
              vec3 down = toEye * slope * plume * float(i * i) / 9.0;
              vec2 under = vPos.xz + down.xz;
              #ifdef SHIP
              float cloudy, found = shipFoam(b + mat3(uToBoat) * down, under, web, uTrail, far, cloudy);
              #else
              float cloudy = all(greaterThan(under, uWakeBounds.xy)) && all(lessThan(under, uWakeBounds.zw)) ? trailing(under) : 0.0, found = smoothstep(0.36, 0.85, web * 0.85 + cloudy * 0.42) * smoothstep(0.02, 0.3, cloudy);
              #endif
              #ifdef SMALL
              if (max(abs(under.x), abs(under.y)) < 5.0) { float stirred = clamp(pondAt(under + uDrift).b, 0.0, 1.0); cloudy = max(cloudy, stirred); found = max(found, stirred * web * 1.6); }
              #endif
              if (i < 2) froth += (i == 0 ? 0.62 : 0.38) * clamp(found, 0.0, 1.0);
              hanging += thinning * clamp(cloudy, 0.0, 1.0) * (0.55 + 0.9 * vnoise((under + uDrift) * 0.9 / plume + float(i) * 3.7));
              thinning *= 0.62;
            }
            vec3 aglow = murk(vec3(0.0, 1.0, 0.0)) * vec3(1.25, 1.12, 1.05) + 0.035;
            c = mix(c, aglow * 0.86, 0.80 * (1.0 - exp(-1.5 * hanging)));
            c = mix(c, aglow * 1.40, 0.78 * froth);
          }
          #endif
          c = mix(murk(-toEye), c, exp(-pow(far * waterSeen.x, 2.0)));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        vec2 screen = gl_FragCoord.xy / vec2(textureSize(uBeneath, 0));
        float ahead = -(viewMatrix * vec4(vPos, 1.0)).z, slant = far / ahead, path = max(soundingAt(screen) - ahead, 0.0) * slant, lap = exp(-path * 7.0 / uGirth);
        #ifdef ABOARD
        path = min(path, vBody.y / max(dot(normalize(vSlope), toEye), 0.25));
        #endif
        if (dot(n, toEye) < 0.04) n = normalize(n + toEye * (0.04 - dot(n, toEye)));

        float facing = max(dot(n, toEye), 0.0);
        float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0) * mix(1.0, 0.55, smoothstep(20.0, 300.0, far));
        #ifdef UNDECKED
        if (!gl_FrontFacing && far < 20.0) fresnel *= 0.15;
        #endif
        vec3 r = reflect(-toEye, n);
        r.y = abs(r.y) + 0.06;
        vec3 mirror = skyBase(normalize(r)) * 0.95;

        #ifdef ABOARD
          vec3 bounce = mat3(uToBoat) * r;
          float toSide = (max(halfBreadth(vec3(b.x, rail(b.x), b.z)), 0.05) - b.z * sign(bounce.z)) / max(abs(bounce.z), 1e-3), toEnd = (bounce.x > 0.0 ? uHull.x - b.x : b.x) / max(abs(bounce.x), 1e-3);
          float climbs = b.y + bounce.y * min(toSide, toEnd) - rail(b.x);
          mirror = mix(vec3(0.060, 0.040, 0.024) * (0.7 + 0.5 * uFair), mirror, smoothstep(-0.15, 0.12, climbs));
        #elif defined(SMALL)
          if (uMirrored > 0.0 && far < 60.0) {
            vec2 look = gl_FragCoord.xy / vec2(textureSize(uBeneath, 0)), sway = (viewMatrix * vec4(n.x, 0.0, n.z, 0.0)).xy;
            vec4 double_ = texture2D(uMirror, clamp(look + vec2(sway.x * 0.30, (sway.y - 0.25 * abs(sway.x)) * 0.55) * clamp(2.2 / far, 0.05, 0.6), 0.001, 0.999));
            mirror = mix(mirror, double_.rgb / max(double_.a, 1e-3), double_.a * uMirrored);
          }
        #endif
        #ifdef LEGS
          vec3 steel;
          float shaded = 0.0;
          if (far < 700.0) {
            if (meetsRig(vPos, normalize(r), steel)) mirror = steel * 0.9;
            vec3 blocked;
            if (meetsRig(vPos, uLight, blocked)) shaded = 1.0;
          }
          float hidden = shaded;
        #endif
        #ifdef SHIP
          vec3 plating;
          float shaded = 0.0, sketched = mix(1.0, 0.28, smoothstep(0.45, 1.2, uGale));
          #ifdef SKIMMER
          sketched *= 1.0 - uMirrored;
          #endif
          if (far < 900.0) {
            if (uToBoat[1].y > 0.0 && meetsShip(vPos, normalize(r), plating)) mirror = mix(mirror, plating, sketched);
            vec3 blocked;
            if (uToBoat[1].y > 0.0 && meetsShip(vPos, normalize(uLight + 0.30 * vec3(n.x, 0.0, n.z)), blocked)) shaded = 1.0;
          }
          float hidden = shaded;
          #ifndef VAST
          if (uMirrored > 0.0 && far < 400.0) {
            vec2 look = gl_FragCoord.xy / vec2(textureSize(uBeneath, 0)), sway = (viewMatrix * vec4(n.x, 0.0, n.z, 0.0)).xy;
            vec4 double_ = texture2D(uMirror, clamp(look + vec2(sway.x * 0.30, (sway.y - 0.25 * abs(sway.x)) * 0.55) * clamp(9.0 / far, 0.03, 0.5), 0.001, 0.999));
            mirror = mix(mirror, double_.rgb / max(double_.a, 1e-3), double_.a * uMirrored);
            hidden = mix(shaded, double_.a, uMirrored);
          }
          #endif
        #endif
        vec3 deep = depths(vPos.y, facing, toEye, wakes);
        vec3 c = mix(deep, mirror, fresnel);
        float glint = pow(max(dot(normalize(uLight + toEye), n), 0.0), 220.0);
        #if defined(LEGS) || defined(SHIP)
          glint *= 1.0 - hidden;
          c *= 1.0 - 0.30 * shaded * uFair * (1.0 - 0.8 * uCalm);
        #endif
        c += vec3(0.9, 0.86, 0.75) * glint * mix(0.55 * (1.0 - 0.9 * uHurricane), 2.4, uFair);

        float lace = texture2D(uLace, (world + ripple * 1.4) / 4.3).r * 0.45 + texture2D(uLace, (world.yx + ripple) / 1.9 + 0.3).r * 0.33 + texture2D(uLace, world / 0.83 + 0.7).r * 0.22;
        float patchy = vnoise(world * 0.075 + 7.0) * 0.6 + vnoise(world * 0.21) * 0.4;
        float breaking = smoothstep(0.60, 0.98, vFold + (patchy - 0.5) * 0.85);
        float spent = smoothstep(0.32, 0.95, vTrail + (patchy - 0.5) * 0.9);
        float fine, close, windborne = windborneFoam(world, patchy, far, fine, close);
        breaking *= mix(1.0, 0.45 + 0.75 * smoothstep(0.2, 0.55, fine), close);
        float foam = breaking * smoothstep(0.40, 0.74, lace + breaking * 0.24);
        foam = max(foam, spent * smoothstep(0.34, 0.66, lace) * 0.62);
        foam = max(foam, windborne);

        float side = offKeel(b.z);
        #ifdef ABOARD
        const bool aboard = true;
        breaking = spent = 0.0;
        foam = 0.0;
        #elif defined(SHIP)
        const bool aboard = true;
        float milky, washing = shipFoam(b, vPos.xz, lace, uTrail, far, milky);
        c = mix(c, vec3(0.075, 0.215, 0.215) * (0.55 + 0.45 * uFair), 0.62 * milky * (1.0 - 0.7 * fresnel));
        foam = max(foam, washing);
        #else
        bool aboard = hb > 0.02 && gap < -0.02 * uGirth;
        #endif
        if (!aboard && b.x > -0.5 && b.x < uHull.x + 1.5 && (uGirth > 0.9 || upright && abs(over + 0.3) < 0.6)) {
          float reachOut = max(hb < 0.0 ? length(vec2((b.x - clamp(b.x, 0.0, uHull.x)) * 2.6, side)) : gap, 0.0) / uGirth;
          float bow = smoothstep(3.0, 12.0, b.x);
          float width = mix(0.30, 0.55, bow) + uSlam * bow * (0.5 + 1.1 * vnoise(vec2(b.x * 2.3 + b.z, b.z * 2.3 + uTime * 2.0))) + 0.45 * vnoise(vec2(b.x * 1.6 + uTime * 5.0, uTime * 1.7));
          float collar = (1.0 - smoothstep(width * 0.2, width, reachOut)) * smoothstep(0.12, 0.55, vnoise(b.xz * 3.7 + vec2(uTime * 4.0, 0.0)) * 0.6 + lace * 0.7);
          collar *= clear * smoothstep(0.0, 0.12, halfBreadth(vec3(clamp(b.x - 0.7, 0.1, uHull.x - 0.7), b.yz)));
          collar *= mix(1.0, smoothstep(2.0, 6.0, uWakeWay), 0.85 * uStill);
          #ifndef SMALL
          foam = max(foam, collar * smoothstep(0.22, 0.62, lace * 1.1 + collar * 0.26) * 0.9);
          #endif
          c *= mix(1.0, mix(0.55, 1.0, smoothstep(0.0, 1.8, reachOut)), smoothstep(-0.5, 1.5, b.x) * clear);
        }
        if (!aboard && all(greaterThan(vPos.xz, uWakeBounds.xy)) && all(lessThan(vPos.xz, uWakeBounds.zw))) {
          float wake = trailing(vPos.xz);
          foam = max(foam, smoothstep(0.36, 0.85, lace * 0.85 + wake * 0.42) * smoothstep(0.02, 0.3, wake));
        }
        #ifdef LEGS
        if (far < 600.0) foam = max(foam, churned(vPos.xz, lace) * 0.95);
        #endif
        foam = max(foam, rain.z);
        #ifdef VAST
        if (uShock.w > 0.0) {
          float past = uShock.z - length(vPos.xz - uShock.xy), torn = smoothstep(-3.0, 10.0, past) * exp(-max(past, 0.0) / 520.0) * uShock.w;
          vec2 away = normalize(vPos.xz - uShock.xy), run = vec2(dot(world, away), dot(world, vec2(-away.y, away.x)));
          float streaks = texture2D(uLace, vec2(run.x / 38.0, run.y / 4.1)).r * 0.5 + texture2D(uLace, vec2(run.x / 13.0, run.y / 1.3) + 0.4).r * 0.5;
          foam = max(foam, torn * (0.16 + 0.84 * smoothstep(0.34, 0.74, streaks + 0.30 * torn * patchy)));
          foam = max(foam, uShock.w * exp(-pow((past - 6.0) / 13.0, 2.0)) * (0.72 + 0.28 * lace));
        }
        #endif
        foam = max(foam, lap * smoothstep(0.30, 0.62, lace * 0.75 + 0.32 * lap) * min(uGale, 1.0) * 0.85 * step(0.9, uGirth));
        #ifdef ABOARD
          vec3 faces = pow(abs(mat3(uToBoat) * normalize(vSlope)), vec3(4.0));
          faces /= faces.x + faces.y + faces.z;
          foam = max(foam, (faces.x * fizz(b.zy, vBody.x * 0.95, far) + faces.y * fizz(b.xz, vBody.x * 0.95, far) + faces.z * fizz(b.xy, vBody.x * 0.95, far)) * 0.92);
        #elif defined(SMALL)
          float churned = clamp(pond.b, 0.0, 1.2), froth = churned > 0.01 ? fizz(place, churned, far) : 0.0;
          c += vec3(0.012, 0.055, 0.052) * min(churned, 1.0) * (1.0 - fresnel);
          foam = max(foam, froth * 0.92);
        #endif
        vec3 white = vec3(0.60, 0.64, 0.655) * (0.72 + 0.28 * n.y) + vec3(0.12, 0.11, 0.09) * max(dot(n, uLight), 0.0);
        c = mix(c, white * (0.82 + 0.25 * lace), clamp(foam, 0.0, 0.95));

        #ifdef LEGS
          if (far < 500.0) {
            vec3 between;
            c += rigLight(vPos, normalize(r), foam, meetsRig(vPos, normalize(uBlaze.xyz - vPos), between) ? 0.0 : 1.0);
          }
        #endif
        #ifdef SHIP
          if (far < 200.0) c += shipGlow(b, foam);
        #endif
        c = mix(hazeToward(-toEye), c, seenThroughHaze(far));
        gl_FragColor = vec4(c, held);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float reach = mix(4.0, 26.0, uCalm);
        if (path < reach) {
          vec3 still = texture2D(uBeneath, screen).rgb;
          vec4 landed = projectionMatrix * viewMatrix * vec4(vPos + refract(-toEye, n, 0.75) * min(path, 0.8), 1.0);
          vec2 shift = landed.xy / landed.w * 0.5 + 0.5 - screen, room = mix(screen, 1.0 - screen, step(0.0, shift)) + 1e-4, held_ = room / sqrt(room * room + 1.5 * shift * shift), bent = clamp(screen + shift * min(held_.x, held_.y), 0.002, 0.998);
          float beyond = (soundingAt(bent) - ahead) * slant;
          bool landsOnHull = beyond > 0.0 && beyond < 2.0 * reach;
          vec3 seen = landsOnHull ? texture2D(uBeneath, bent).rgb : still;
          float run = landsOnHull ? mix(path, min(beyond, reach), smoothstep(0.0, 0.3, path)) : path;
          #ifndef ABOARD
          run = mix(run, reach, step(2.0 * reach, beyond) * smoothstep(0.0, 0.3, path));
          #endif
          #ifdef ABOARD
          run = run * 0.55;
          float focus = clamp(vBody.y, 0.0, 0.35) * 0.30 + 0.012, lit = smoothstep(0.10, 0.42, dot(seen, vec3(0.3333)));
          vec2 here = tilt(place), across = (tilt(place + vec2(0.03, 0.0)) - here) / 0.03, along_ = (tilt(place + vec2(0.0, 0.03)) - here) / 0.03;
          float squeezed = abs((1.0 + focus * across.x) * (1.0 + focus * along_.y) - focus * focus * across.y * along_.x);
          seen *= mix(1.0, clamp(0.78 / (squeezed + 0.22), 0.72, 2.3), (0.25 + 0.75 * uFair) * lit * smoothstep(0.004, 0.06, path) * float(landsOnHull));
          #elif defined(SMALL)
          run = run * 2.4 + 0.12 * smoothstep(0.0, 0.05, path);
          #endif
          vec3 through = seenThrough(run, min(uGale * 0.5, 1.0), uCalm) * (1.0 - fresnel) * (1.0 - clamp(foam, 0.0, 0.95));
          #if defined(SMALL) || defined(SHIP) && !defined(VAST)
          through = mix(through, vec3(dot(through, vec3(0.3333))), smoothstep(0.25, 0.65, gl_FragColor.r));
          #endif
          gl_FragColor.rgb = mix(still, mix(gl_FragColor.rgb, seen, through), smoothstep(0.0, 0.03, path));
        }
      }`,
  })
  if (aboard) aboard.material = water({ SMALL: 1, ABOARD: 1 })
  const surface = new THREE.Mesh(vast ? farRings : ship ? shipRings : rings, water({ ...small && { SMALL: 1 }, ...vast && { VAST: 1 }, ...hull.frozen && { SNOWED_ON: 1 }, ...ship && { SHIP: 1 }, ...ship?.skims && { SKIMMER: 1 }, ...ship?.dives && { DIVES: 1 }, ...deck.undecked && { UNDECKED: 1 }, ...legs }))
  surface.frustumCulled = false
  surface.renderOrder = -1
  surface.onBeforeRender = lookBeneath
  if (hull.frozen) surface.add(...hull.frozen.lay(uniforms, surface.geometry))
  return {
    mesh: surface,
    update(t, boat, slam, trail, speed = 0) {
      const steady = uniforms.uWakeWay.value, sinceLast = THREE.MathUtils.clamp(t - uniforms.uTime.value, 0, 0.1)
      uniforms.uWakeWay.value += (Math.abs(speed) - steady) * (1 - Math.exp(-(Math.abs(speed) > steady + 1.5 ? 1.5 : 0.25) * sinceLast))
      swell.runs = vast
      if (iced.over !== Boolean(hull.frozen)) {
        iced.over = Boolean(hull.frozen)
        setForce(weather.force)
      }
      thicken(light, pour => (vast ? 2 + 3 * pour : 1) * (hull.legs ? 1 + 1.6 * pour : 1), farthest)
      if (vast) SWELL.forEach((w, i) => { uniforms.uRolling.value[i].set(w.x * w.k, w.z * w.k, w.amplitude, w.phase) })
      uniforms.uGale.value = weather.gale * calm()
      uniforms.uFair.value = weather.fair
      uniforms.uSteepness.value = weather.steepness
      uniforms.uTime.value = t
      trail.forEach((p, i) => uniforms.uTrail.value[i].copy(p))
      const xs = trail.map(p => p.x), zs = trail.map(p => p.y), margin = vast ? 45 : ship ? 14 : 9
      uniforms.uWakeBounds.value.set(Math.min(...xs) - margin, Math.min(...zs) - margin, Math.max(...xs) + margin, Math.max(...zs) + margin)
      WAVES.forEach((w, i) => {
        uniforms.uPhase.value[i] = w.phase
        uniforms.uWave.value[i].set(w.x, w.z, w.k, w.amplitude)
      })
      uniforms.uBreaker.value.set(breaker.x, breaker.z, breaker.dx, breaker.dz)
      uniforms.uBreakerSize.value.set(breaker.height, breaker.front, breaker.curl)
      uniforms.uToBoat.value.copy(boat.matrixWorld).invert()
      uniforms.uSlam.value = slam
      if (keel) uniforms.uLifted.value = THREE.MathUtils.damp(uniforms.uLifted.value, liftedClear(boat), 14, sinceLast)
    },
  }
}

export function createSky(light) {
  const uniforms = { uFlash: flash, uBlast: blast, uFarSight: weather.uniforms.uFarSight, uShock: shock, uArc: arc, uPour: squall, uLight: { value: light }, uTime: { value: 0 }, uGale: { value: 1 }, uFair: { value: 0 }, uSubmerged: submerged, uEngulfed: engulfed, uWhiteout: whiteout, hazeAir: haze.hazeAir, ...clearness }
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }`,
    fragmentShader: /* glsl */`
      ${SKY_GLSL}
      ${MURK_GLSL}
      uniform vec4 uArc;
      uniform float uTime, uSubmerged, uEngulfed, uWhiteout;
      uniform vec4 hazeAir;
      varying vec3 vDir;
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = skyBase(d);
        float h = max(d.y, 0.0);
        vec2 p = d.xz / (h + 0.16) * 1.15 - vec2(${WIND.x.toFixed(3)}, ${WIND.y.toFixed(3)}) * uTime * 0.045;
        float warp = fbm(p * 0.7 + 4.0);
        float cloud = fbm(p + warp * 0.8), under = fbm(p + warp * 0.8 + uLight.xz * 0.22);
        float body = smoothstep(mix(0.28, 0.46, uFair), mix(0.72, 0.80, uFair), cloud), lit = clamp((under - cloud) * 3.2 + 0.5, 0.0, 1.0);
        vec3 shade = mix(vec3(0.48), vec3(1.55), lit) * mix(1.22, 0.78, body);
        vec3 stormy = c * shade, broken = mix(c, vec3(0.74, 0.77, 0.80) * mix(0.75, 1.12, lit), body * 0.9);
        c = mix(c, mix(stormy, broken, uFair), smoothstep(0.015, 0.2, h));
        c = mix(c, skyBase(d), uPour * 0.7);
        if (uArc.w > 0.0) {
          float beyond = acos(clamp(dot(d, vec3(uArc.x, 0.0, uArc.y)), -1.0, 1.0)) - asin(uArc.z), clouds = mix(0.45, 1.0, body);
          c *= 1.0 + uArc.w * clouds * (0.34 * exp(-pow(beyond / 0.009, 2.0)) - 0.16 * exp(-pow((beyond + 0.030) / 0.022, 2.0)) + 0.10 * smoothstep(0.0, -0.10, beyond));
        }
        c = mix(c, hazeAir.rgb, smoothstep(0.0, 0.35, uWhiteout) * mix(exp(-h * 7.0), 1.0, 0.72 * uWhiteout));
        c = mix(c, murk(d), uSubmerged * (1.0 - smoothstep(-0.02, 0.03, d.y - 0.3 * max(uEngulfed, smoothstep(0.8, 3.0, -cameraPosition.y)))));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  return { mesh, update: t => {
    uniforms.uTime.value = t
    uniforms.uGale.value = weather.gale
    uniforms.uFair.value = weather.fair
  } }
}
