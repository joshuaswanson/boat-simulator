import * as THREE from 'three'
import { BENEATH_GLSL, beneath, lookBeneath } from './beneath.js'
import { createField, updateField } from './field.js'
import { FROTH_GLSL, SEA_SKIN_GLSL, SKY_GLSL, WINDBORNE_GLSL, flash, hazed, hullGlsl, lace, origin, ripples, squall, weather } from './sea.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const G = 9.81
const WET = 0.002
const CARRIED = 1.25
const LAPS = 0.13
const EVENS_OUT = 0.6
const DRAINS = 0.5
const HEAPED = 0.1
const LIFTED = 0.04
const HIDDEN = 0.02
const SOFTLY = 0.035
const FADES = 0.5

const smoothMax = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.max(a, b) + h * h * k * 0.25
}

const vertexShader = /* glsl */`
  uniform sampler2D uLie, uStir;
  uniform vec4 uGrid;
  varying vec3 vBoat, vWorld;
  varying vec2 vGrade;
  varying vec4 vLie, vStir;
  vec4 weights(float t) { float s = 1.0 - t; return vec4(s * s * s, 3.0 * t * t * t - 6.0 * t * t + 4.0, 3.0 * s * s * s - 6.0 * s * s + 4.0, t * t * t) / 6.0; }
  vec4 slopes(float t) { float s = 1.0 - t; return vec4(-s * s, 3.0 * t * t - 4.0 * t, -3.0 * s * s + 4.0 * s, t * t) * 0.5; }
  void main() {
    vec2 cell = (position.xz - uGrid.xy) * uGrid.z, whole = floor(cell), part = cell - whole;
    vec4 wx = weights(part.x), wz = weights(part.y), gx = slopes(part.x), gz = slopes(part.y);
    ivec2 last = textureSize(uLie, 0) - 1, from = ivec2(whole) - 1;
    vLie = vStir = vec4(0.0);
    vGrade = vec2(0.0);
    for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
      ivec2 at = clamp(from + ivec2(i, j), ivec2(0), last);
      vec4 lie = texelFetch(uLie, at, 0);
      float w = wx[i] * wz[j];
      vLie += lie * w;
      vStir += texelFetch(uStir, at, 0) * w;
      vGrade += lie.r * vec2(gx[i] * wz[j], wx[i] * gz[j]) * uGrid.z;
    }
    vBoat = vec3(position.x, vLie.r, position.z);
    vec4 world = modelMatrix * vec4(vBoat, 1.0);
    vWorld = world.xyz;
    vec3 nearer = normalize(cameraPosition - world.xyz) * 0.05 * max(smoothstep(0.02, -0.02, position.y) * smoothstep(0.02, 0.2, vLie.b), smoothstep(0.02, 0.2, vStir.w));
    gl_Position = projectionMatrix * viewMatrix * vec4(world.xyz + nearer, 1.0);
  }`

const fragmentShader = /* glsl */`
  ${SKY_GLSL}
  uniform mat4 modelMatrix, projectionMatrix;
  uniform float uTime, uStill, uCalm, uHurricane;
  uniform vec2 uDrift;
  uniform vec3 uUp;
  uniform sampler2D uRipples, uLace;
  ${SEA_SKIN_GLSL}
  ${FROTH_GLSL}
  ${WINDBORNE_GLSL}
  ${BENEATH_GLSL}
  ${hullGlsl()}
  varying vec3 vBoat, vWorld;
  varying vec2 vGrade;
  varying vec4 vLie, vStir;
  vec2 dimples(vec2 at) { return (texture2D(uRipples, at / 1.3).xy - 0.502) * 0.62 + (texture2D(uRipples, at.yx / 0.61 + 0.4).yx - 0.502) * 0.48 + (texture2D(uRipples, at / 0.29 + 0.7).xy - 0.502) * 0.12; }
  vec2 rolling(vec2 at) { return (texture2D(uRipples, at / 1.9 - uTime * vec2(0.09, 0.06)).xy - 0.502) * 1.5 + (texture2D(uRipples, at.yx / 1.3 + uTime * vec2(0.07, 0.11)).yx - 0.502) * 1.2; }
  vec3 onScreen(vec3 at) { vec4 seen = viewMatrix * vec4(at, 1.0), clip = projectionMatrix * seen; return vec3(clip.xy / clip.w * 0.5 + 0.5, -seen.z); }
  void main() {
    float over = vBoat.y - rail(vBoat.x), room = halfBreadth(vec3(vBoat.x, min(vBoat.y, rail(vBoat.x)), 0.0)) - abs(vBoat.z), pouring = clamp(vLie.b, 0.0, 1.0);
    if (room < 0.012 && pouring < 0.02) discard;
    vec3 toEye = cameraPosition - vWorld;
    float far = length(toEye);
    toEye /= far;
    vec2 screen = gl_FragCoord.xy / vec2(textureSize(uBeneath, 0));
    vec3 lie = normalize(mat3(modelMatrix) * vec3(-vGrade.x, 1.0, -vGrade.y));

    vec2 stream = vStir.xy * min(1.0, 1.1 / max(length(vStir.xy), 1e-3));
    float beat = uTime * 2.6, a = fract(beat), b = fract(beat + 0.5), blend = abs(a * 2.0 - 1.0), pace = length(vStir.xy);
    vec2 place = vBoat.xz + 0.45 * vBoat.y * vec2(sign(vGrade.x), sign(vGrade.y)) * smoothstep(0.3, 1.5, abs(vGrade));
    vec2 first = place - stream * (a - 0.5) / 2.6 + floor(beat) * 0.37, second = place - stream * (b - 0.5) / 2.6 + floor(beat + 0.5) * 0.37 + 0.19;
    float held = smoothstep(0.0, 0.35, room), depth = max(vLie.g, 0.0);
    vec2 own = mix(dimples(first), dimples(second), blend) * (0.14 + 0.34 * min(pace, 1.4)) * mix(0.35, 1.0, smoothstep(0.0, 0.08, depth)) + 0.10 * rolling(place);
    vec2 ripple = mix(rippling(vWorld.xz + uDrift, far), own, held);
    vec3 n = normalize(lie + vec3(ripple.x, 0.0, ripple.y));
    if (dot(n, toEye) < 0.0 && !gl_FrontFacing) n = -n;
    if (dot(n, toEye) < 0.04) n = normalize(n + toEye * (0.04 - dot(n, toEye)));

    float ahead = -(viewMatrix * vec4(vWorld, 1.0)).z, slant = far / ahead, sounded = (soundingAt(screen) - ahead) * slant;
    float thick = (depth + 0.03) / max(abs(dot(lie, toEye)), 0.22), path = clamp(sounded, 0.0, thick);

    float facing = max(dot(n, toEye), 0.0), fresnel = mix(0.02, 0.05, held) + 0.95 * pow(1.0 - facing, mix(5.0, 4.0, held));
    vec3 r = reflect(-toEye, n);
    r.y = abs(r.y) + 0.06;
    r = normalize(r);
    vec3 bounce = r * mat3(modelMatrix);
    float aside = max(halfBreadth(vec3(vBoat.x, min(vBoat.y + 0.1, rail(vBoat.x)), 0.0)) - vBoat.z * sign(bounce.z), 0.02) / max(abs(bounce.z), 1e-3), end = (bounce.x > 0.0 ? uHull.x - vBoat.x : vBoat.x) / max(abs(bounce.x), 1e-3);
    float reaches = min(aside, end), clears = vBoat.y + bounce.y * reaches - rail(vBoat.x), walled = held * (1.0 - smoothstep(-0.10, 0.08, clears));
    vec3 mirror = skyBase(r) * 0.95, side = vec3(0.0);
    float met = 0.0;
    if (fresnel > 0.03 && walled > 0.01) {
      vec3 spot = onScreen(vWorld + r * reaches);
      float edge = min(min(spot.x, spot.y), min(1.0 - spot.x, 1.0 - spot.y)), miss = abs(soundingAt(spot.xy) - spot.z);
      met = walled * smoothstep(0.0, 0.06, edge) * (1.0 - smoothstep(0.10, 0.35, miss));
      if (met > 0.0) side = texture2D(uBeneath, spot.xy).rgb;
    }
    vec3 deep = depths(vWorld.y, facing, toEye, vec2(0.0));
    mirror = mix(mirror, vec3(0.060, 0.044, 0.030) * (0.7 + 0.5 * uFair), walled);

    float churned = clamp(vStir.z, 0.0, 1.2);
    vec3 c = mix(deep + vec3(0.050, 0.085, 0.080) * min(churned, 1.0) * held, mirror, fresnel);
    c += vec3(0.9, 0.86, 0.75) * pow(max(dot(normalize(uLight + toEye), n), 0.0), 220.0) * mix(0.55, 2.4, uFair) * (1.0 - walled);
    float foam = churned > 0.01 ? mix(fizz(first, churned, far), fizz(second, churned, far), blend) * 0.94 : 0.0;
    vec2 world = vWorld.xz + uDrift;
    float fine, close, seaborne = smoothstep(0.0, 0.08, pouring) * (1.0 - 0.6 * held);
    if (seaborne > 0.01) foam = max(foam, seaborne * windborneFoam(world, vnoise(world * 0.075 + 7.0) * 0.6 + vnoise(world * 0.21) * 0.4, far, fine, close));
    vec3 white = vec3(0.60, 0.64, 0.655) * (0.72 + 0.28 * n.y) + vec3(0.12, 0.11, 0.09) * max(dot(n, uLight), 0.0);
    white *= 0.80 + 0.30 * mix(vnoise(first * 38.0) * 0.6 + vnoise(first * 11.0) * 0.4, vnoise(second * 38.0) * 0.6 + vnoise(second * 11.0) * 0.4, blend);
    c = mix(c, white, foam);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb = mix(gl_FragColor.rgb, side, met * fresnel * (1.0 - foam));

    vec3 still = texture2D(uBeneath, screen).rgb, landed = onScreen(vWorld + refract(-toEye, n, 0.75) * min(path, 0.8)), level = onScreen(vWorld + refract(-toEye, dot(lie, toEye) < 0.0 ? -lie : lie, 0.75) * min(path, 0.8));
    vec2 shift = (landed.xy - level.xy) * 0.6, space = mix(screen, 1.0 - screen, step(0.0, shift)) + 1e-4, limit = space / sqrt(space * space + 1.5 * shift * shift), bent = clamp(screen + shift * min(limit.x, limit.y), 0.002, 0.998);
    float beyond = (soundingAt(bent) - ahead) * slant;
    bool lands = beyond > 0.0 && beyond < 30.0;
    vec3 seen = lands ? texture2D(uBeneath, bent).rgb : still;
    float run = mix(path, min(lands ? beyond : path, thick), smoothstep(0.0, 0.2, path));
    vec2 here = rolling(place), across = (rolling(place + vec2(0.03, 0.0)) - here) / 0.03, along = (rolling(place + vec2(0.0, 0.03)) - here) / 0.03;
    float focus = clamp(depth, 0.0, 0.35) * 0.30 + 0.012, squeezed = abs((1.0 + focus * across.x) * (1.0 + focus * along.y) - focus * focus * across.y * along.x), lit = smoothstep(0.10, 0.42, dot(seen, vec3(0.3333)));
    seen *= mix(1.0, clamp(0.78 / (squeezed + 0.22), 0.72, 2.3), held * (0.2 + 0.8 * uFair) * lit * smoothstep(0.004, 0.06, path));
    vec3 through = seenThrough(run * mix(1.0, 0.42, held) + 0.10 * churned * smoothstep(0.0, 0.1, path), mix(min(uGale * 0.5, 1.0), 0.0, held), uCalm) * (1.0 - fresnel) * (1.0 - foam);
    gl_FragColor.rgb = mix(still, mix(gl_FragColor.rgb, seen, through), smoothstep(0.0, 0.014, path));
    gl_FragColor.a = smoothstep(0.42, 0.62, uUp.y) * (1.0 - smoothstep(0.5, 0.95, vStir.w)) * mix(smoothstep(0.03, 0.55, pouring), 1.0, smoothstep(-0.02, 0.012, room));
  }`

const bodyVertex = /* glsl */`
  attribute float sunk;
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world.xyz + mix(0.32, 0.55, sunk) * normalize(world.xyz - cameraPosition), 1.0);
  }`
const bodyFragment = /* glsl */`
  ${SKY_GLSL}
  uniform float uTime, uStill, uCalm;
  uniform sampler2D uRipples;
  ${SEA_SKIN_GLSL}
  varying vec3 vWorld;
  void main() {
    gl_FragColor = vec4(depths(vWorld.y, 0.9, normalize(cameraPosition - vWorld), vec2(0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

/** one unbroken surface over an open boat: what lies aboard, and the sea falling in over the rail or the flood falling out */
export function createOverflow(flow, hull, light, time, uUp) {
  const { cell, start, columns, rows, n, bed, depth, froth, inside } = flow, fine = cell / 2, margin = Math.ceil(Math.max(0.45, 2 * cell) / fine)
  const wide = 2 * (columns - 1) + 1 + 2 * margin, high = 2 * (rows - 1) + 1 + 2 * margin, count = wide * high, left = start - margin * fine, near = -fine * (high - 1) / 2
  const topAt = x => {
    const along = clamp(x / hull.length, 0, 1) * (hull.sheer.length - 1), i = Math.min(Math.floor(along), hull.sheer.length - 2)
    return lerp(hull.sheer[i], hull.sheer[i + 1], along - i)
  }
  const beamAt = x => {
    if (x < 0 || x > hull.length) return -1
    const u = clamp(x / hull.length, 0, 0.9999) * (hull.columns - 1), v = clamp((topAt(x) - 0.03 - hull.bottom) / (hull.top - hull.bottom), 0, 0.9999) * (hull.rows - 1), i = Math.floor(u), j = Math.floor(v), o = j * hull.columns + i, { half } = hull
    return lerp(lerp(half[o], half[o + 1], u - i), lerp(half[o + hull.columns], half[o + hull.columns + 1], u - i), v - j)
  }

  const rim = [], outline = []
  for (let x = 0; x <= hull.length + 1e-6; x += fine / 2) if (beamAt(x) > 0.02) outline.push([x, beamAt(x)])
  const [first, last] = [outline[0], outline.at(-1)]
  const walk = [...outline.map(([x, z]) => [x, z]), ...outline.map(([x, z]) => [x, -z])]
  for (const [x, beam] of [first, last]) for (let z = -beam; z <= beam; z += fine / 2) walk.push([x, z])
  const kept = new Set()
  for (const [x, z] of walk) {
    const key = `${Math.round(x / fine)},${Math.round(z / fine)}`
    if (kept.has(key)) continue
    kept.add(key)
    rim.push({ x, z, top: topAt(x) })
  }

  const X = new Float32Array(count), Z = new Float32Array(count), within = new Uint8Array(count), from = new Int32Array(count), across = new Float32Array(count), down = new Float32Array(count), nearest = new Int32Array(count), away = new Float32Array(count).fill(1e3)
  for (let g = 0; g < count; g++) {
    const x = X[g] = left + fine * (g % wide), z = Z[g] = near + fine * Math.floor(g / wide)
    within[g] = beamAt(x) > Math.abs(z) ? 1 : 0
    const u = clamp((x - start) / cell, 0, columns - 1.001), v = clamp(z / cell + (rows - 1) / 2, 0, rows - 1.001)
    from[g] = Math.floor(v) * columns + Math.floor(u)
    across[g] = u % 1
    down[g] = v % 1
    rim.forEach((r, i) => {
      const d = (r.x - x) ** 2 + (r.z - z) ** 2
      if (d < away[g]) { away[g] = d; nearest[g] = i }
    })
    away[g] = Math.sqrt(away[g])
  }
  const blend = (values, g) => {
    const o = from[g], a = across[g], b = down[g]
    return (values[o] * (1 - a) + values[o + 1] * a) * (1 - b) + (values[o + columns] * (1 - a) + values[o + columns + 1] * a) * b
  }
  for (const r of rim) r.at = Math.round((r.z - near) / fine) * wide + Math.round((r.x - left) / fine)

  const around = g => {
    const x = g % columns, y = Math.floor(g / columns), found = []
    for (let j = Math.max(y - 1, 0); j <= Math.min(y + 1, rows - 1); j++) for (let i = Math.max(x - 1, 0); i <= Math.min(x + 1, columns - 1); i++) if (i !== x || j !== y) found.push(j * columns + i)
    return found
  }
  const holds = Uint8Array.from({ length: n }, (_, g) => inside[g] && bed[g] < topAt(flow.x[g]) - 0.07 ? 1 : 0), about = Array.from({ length: n }, (_, g) => around(g).filter(h => holds[h]))
  const holding = [...holds.keys()].filter(g => holds[g]), walls = [], reached = Uint8Array.from(holds)
  for (let ring = [...holds.keys()].filter(g => !holds[g]); ring.length;) {
    const next = ring.filter(g => around(g).some(h => reached[h]))
    if (!next.length) break
    for (const g of next) walls.push([g, around(g).filter(h => reached[h])])
    for (const g of next) reached[g] = 1
    ring = ring.filter(g => !reached[g])
  }

  const still = new Float32Array(n), deep = new Float32Array(n), milk = new Float32Array(n), drowned = new Float32Array(n), wetness = new Uint8Array(n), motion = createField(new Float32Array(n * 4), columns, rows, THREE.RGBAFormat)
  const lie = createField(new Float32Array(count * 4), wide, high, THREE.RGBAFormat), stir = createField(new Float32Array(count * 4), wide, high, THREE.RGBAFormat)
  const falls = new Float32Array(count), sheet = new Float32Array(count), dropped = new Float32Array(count), runX = new Float32Array(count), runZ = new Float32Array(count)
  let foam = new Float32Array(count), spare = new Float32Array(count)

  const spacing = fine / 2, index = [], position = [], numbered = new Map(), beyond = Math.max(0.42, 2 * fine)
  const corner = (i, j) => {
    const key = j * 2 * wide + i, x = left + i * spacing, z = near + j * spacing
    if (!numbered.has(key)) {
      numbered.set(key, position.length / 3)
      position.push(x, beamAt(x) - Math.abs(z), z)
    }
    return numbered.get(key)
  }
  for (let j = 0; j < 2 * (high - 1); j++) for (let i = 0; i < 2 * (wide - 1); i++) {
    const g = (j + 1 >> 1) * wide + (i + 1 >> 1)
    if (!within[g] && away[g] > beyond) continue
    const [a, b, c, d] = [corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)]
    index.push(a, c, b, b, c, d)
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setIndex(index)
  const sheer = createField(Float32Array.from(hull.sheer), hull.columns, 1, THREE.RedFormat), half = createField(Float32Array.from(hull.half), hull.columns, hull.rows, THREE.RedFormat)
  const { uGale, uFair, uStill, uCalm, uHurricane } = weather.uniforms
  const mesh = new THREE.Mesh(geometry, hazed(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader, fragmentShader,
    uniforms: {
      uFlash: flash, uPour: squall, uLight: { value: light }, uGale, uFair, uStill, uCalm, uHurricane, uTime: time, uUp, uDrift: { value: origin }, uRipples: ripples, uLace: lace, ...beneath,
      uLie: { value: lie }, uStir: { value: stir }, uGrid: { value: new THREE.Vector4(left, near, 1 / fine, fine) }, uSheer: { value: sheer }, uHalf: { value: half }, uHull: { value: new THREE.Vector3(hull.length, hull.bottom, hull.top) },
    },
  })))
  mesh.onBeforeRender = lookBeneath

  const shores = [outline.map(([x, z]) => [x, z]), outline.map(([x, z]) => [x, -z]), ...[first, last].map(([x, beam]) => Array.from({ length: Math.ceil(2 * beam / fine) + 1 }, (_, i, all = Math.ceil(2 * beam / fine)) => [x, beam * (2 * i / all - 1)]))]
  const stood = [], joins = []
  for (const shore of shores) shore.forEach(([x, z], i) => {
    if (i) joins.push(2 * stood.length - 2, 2 * stood.length - 1, 2 * stood.length, 2 * stood.length, 2 * stood.length - 1, 2 * stood.length + 1)
    stood.push({ x, z, top: topAt(x), at: rim.reduce((best, r, k) => Math.hypot(r.x - x, r.z - z) < Math.hypot(rim[best].x - x, rim[best].z - z) ? k : best, 0) })
  })
  const heights = new THREE.Float32BufferAttribute(stood.flatMap(({ x, z, top }) => [x, top, z, x, top, z]), 3).setUsage(THREE.DynamicDrawUsage)
  const body = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', heights).setAttribute('sunk', new THREE.Float32BufferAttribute(stood.flatMap(() => [1, 0]), 1)).setIndex(joins), hazed(new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, vertexShader: bodyVertex, fragmentShader: bodyFragment,
    uniforms: { uFlash: flash, uPour: squall, uLight: { value: light }, uGale, uFair, uStill, uCalm, uTime: time, uRipples: ripples },
  })))
  body.frustumCulled = mesh.frustumCulled = false

  function standAgainstTheRail() {
    stood.forEach(({ top, at }, i) => {
      const rises = rim[at].sea - top
      heights.setY(2 * i, top - (rises > 0 ? 0.04 : 0))
      heights.setY(2 * i + 1, top + Math.max(rises, 0))
    })
    heights.needsUpdate = true
  }

  function lieStill(sea, up, dt) {
    const { overcome } = flow, ease = 1 - Math.exp(-9 * dt), leanX = up.x / up.y, leanZ = up.z / up.y
    let brim = Infinity
    for (const r of rim) brim = Math.min(brim, Math.max(r.top, sea.at(r.x, r.z)) + r.x * leanX + r.z * leanZ)
    for (const g of holding) {
      deep[g] = depth[g] > WET ? Math.min(depth[g], Math.max(brim - flow.x[g] * leanX - flow.z[g] * leanZ - bed[g], 0) + HEAPED) : 0
      milk[g] = deep[g] ? froth[g] : 0
      still[g] = bed[g] + deep[g]
      wetness[g] = deep[g] ? 1 : 0
    }
    for (let ring = 1; ring < 3; ring++) for (const g of holding) {
      if (wetness[g]) continue
      let sum = 0, wet = 0
      for (const h of about[g]) if (wetness[h] && wetness[h] <= ring) { sum += still[h]; wet++ }
      still[g] = wet ? Math.min(sum / wet, bed[g] - HIDDEN / 2) : bed[g] - HIDDEN
      if (wet) wetness[g] = ring + 1
    }
    for (const g of holding) if (wetness[g] > 1) wetness[g] = 0
    for (const [g, near] of walls) {
      still[g] = deep[g] = milk[g] = 0
      for (const h of near) { still[g] += still[h] / near.length; deep[g] += deep[h] / near.length; milk[g] += milk[h] / near.length }
    }
    for (let g = 0; g < n; g++) {
      const level = sea.at(flow.x[g], flow.z[g]), sunk = Math.max(overcome, smoothstep(level - topAt(flow.x[g]), 0.25, 0.60), smoothstep(level - topAt(flow.x[g]), 0.02, 0.15) * (1 - smoothstep(level - still[g], 0.05, 0.18)))
      drowned[g] += (sunk - drowned[g]) * ease
      motion.values.set([flow.u[g], flow.v[g], 0, drowned[g]], g * 4)
    }
  }

  const broadest = 1.3 * Math.max(...outline.map(([, beam]) => beam)) + fine, lowest = Math.min(...holding.map(g => bed[g])), crest = new Float32Array(count), level = new Float32Array(count)
  function pourOver(sea, up) {
    const tilt = (x, z) => (x * up.x + z * up.z) / up.y
    for (let g = 0; g < count; g++) level[g] = tilt(X[g], Z[g])
    falls.fill(-1e3)
    sheet.fill(0)
    dropped.fill(0)
    for (let g = 0; g < count; g++) crest[g] = within[g] ? sea.at(X[g], Z[g]) + LIFTED : Infinity
    for (const r of rim) {
      const roughly = sea.at(r.x, r.z)
      r.sea = roughly > r.top - 0.5 ? sea.exactly(r.x, r.z, roughly) : roughly
      r.offset = r.sea - roughly
      r.pool = blend(still, r.at)
      r.wet = blend(deep, r.at) > 0.01
      const inward = r.sea - r.top, outward = r.wet ? r.pool - r.top - 0.015 : 0
      if (inward < 0.004 && outward < 0.004) continue
      const head = Math.max(inward, outward), source = Math.max(r.sea, r.pool), least = Math.min(lowest, r.sea) - 0.1, reach = Math.min(Math.sqrt(4 * CARRIED * head * (source - least)), 3.5 * head + 0.9, broadest), span = Math.ceil(reach / fine), i0 = r.at % wide, j0 = Math.floor(r.at / wide), speed = Math.sqrt(2 * G * head * CARRIED)
      for (let j = Math.max(j0 - span, 0); j <= Math.min(j0 + span, high - 1); j++) for (let i = Math.max(i0 - span, 0); i <= Math.min(i0 + span, wide - 1); i++) {
        const g = j * wide + i, own = within[g] ? inward : outward * DRAINS
        if (own < 0.004) continue
        const dx = X[g] - r.x, dz = Z[g] - r.z, far2 = dx * dx + dz * dz
        if (far2 > reach * reach) continue
        const d2 = Math.max(far2 - fine * fine * 0.5, 0), fall = d2 / (4 * CARRIED * own), y = Math.min((within[g] ? r.sea : r.top + outward) + tilt(r.x, r.z) - level[g] - fall, crest[g])
        if (y <= falls[g]) continue
        falls[g] = y
        dropped[g] = fall
        sheet[g] = own * 0.7 / Math.sqrt(1 + fall / own)
        const d = Math.sqrt(far2) || 1
        runX[g] = dx / d * speed
        runZ[g] = dz / d * speed
      }
    }
  }

  function carryFoam(dt) {
    const fades = Math.exp(-FADES * dt), at = (g, dx, dz) => {
      const u = clamp(g % wide - dx / fine, 0, wide - 1.001), v = clamp(Math.floor(g / wide) - dz / fine, 0, high - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * wide + i
      return (foam[o] * (1 - a) + foam[o + 1] * a) * (1 - b) + (foam[o + wide] * (1 - a) + foam[o + wide + 1] * a) * b
    }
    for (let g = 0; g < count; g++) spare[g] = at(g, stir.values[g * 4] * dt, stir.values[g * 4 + 1] * dt) * fades
    ;[foam, spare] = [spare, foam]
  }

  function update(sea, up, dt) {
    lieStill(sea, up, dt)
    pourOver(sea, up)
    carryFoam(dt)
    const L = lie.values, S = stir.values
    for (let g = 0; g < count; g++) {
      const o = g * 4, r = rim[nearest[g]], under = blend(drowned, within[g] ? g : r.at), pool = blend(still, g), full = blend(deep, g)
      let y = pool, pour = 0, thick = full
      if (within[g]) {
        if (falls[g] > pool - 0.2) {
          y = smoothMax(pool, falls[g], SOFTLY)
          pour = smoothstep(falls[g] - pool, -0.02, 0.05)
          thick = lerp(full, Math.max(sheet[g], full * 0.3), pour)
          const lands = Math.exp(-(((falls[g] - pool) / 0.07) ** 2)) * smoothstep(dropped[g], 0.05, 0.3)
          foam[g] = Math.min(foam[g] + 9 * lands * dt, 1.1)
          foam[g] = Math.max(foam[g], pour * 0.62 * smoothstep(dropped[g], 0.12, 0.5))
        }
        if (under > 0.05) y = lerp(y, sea.at(X[g], Z[g]) + r.offset * (1 - smoothstep(away[g], 0, EVENS_OUT)), smoothstep(under, 0.1, 0.5))
      } else {
        const rises = r.sea - r.top
        if (rises > -0.08) {
          const level = sea.at(X[g], Z[g]) + r.offset * (1 - smoothstep(away[g], 0, EVENS_OUT))
          y = lerp(pool, level, smoothstep(rises, -0.08, 0))
          pour = (1 - smoothstep(away[g], 0.3 * LAPS, LAPS)) * smoothstep(rises, 0, 0.03)
          thick = sheet[r.at] + away[g] * 6
        }
        if (falls[g] > -1e2 && r.pool > r.sea) {
          y = Math.max(falls[g], rises > -0.08 ? y : falls[g])
          pour = 1 - smoothstep(away[g], 0.16, 0.34)
          thick = sheet[g]
          foam[g] = Math.max(foam[g], 0.4 * smoothstep(dropped[g], 0.05, 0.4))
        }
      }
      L[o] = y
      L[o + 1] = thick
      L[o + 2] = pour
      L[o + 3] = blend(milk, g)
      S[o] = lerp(blend(flow.u, g) * 0.5, runX[g], pour * (falls[g] > -1e2 ? 1 : 0))
      S[o + 1] = lerp(blend(flow.v, g) * 0.5, runZ[g], pour * (falls[g] > -1e2 ? 1 : 0))
      S[o + 2] = foam[g]
      S[o + 3] = under
    }
    standAgainstTheRail()
    updateField(lie)
    updateField(stir)
    updateField(motion)
  }

  return {
    meshes: [body, mesh], motion, update,
    lieAt(x, z, out) {
      const u = clamp((x - left) / fine, 0, wide - 1.001), v = clamp((z - near) / fine, 0, high - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * wide + i
      const mix = (get, p = get(o), q = get(o + 1), r = get(o + wide), s = get(o + wide + 1)) => (p * (1 - a) + q * a) * (1 - b) + (r * (1 - a) + s * a) * b, y = g => lie.values[g * 4]
      out.height = mix(y)
      out.alongX = ((y(o + 1) - y(o)) * (1 - b) + (y(o + wide + 1) - y(o + wide)) * b) / fine
      out.alongZ = ((y(o + wide) - y(o)) * (1 - a) + (y(o + wide + 1) - y(o + 1)) * a) / fine
      out.aboard = mix(g => within[g]) * (1 - smoothstep(mix(g => stir.values[g * 4 + 3]), 0.2, 0.5))
      return out
    },
  }
}
