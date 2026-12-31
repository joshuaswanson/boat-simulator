import * as THREE from 'three'
import { paint, skullAndSabres } from './galleon-colours.js'
import { MASTS, breadth, deckAt } from './galleon-plan.js'
import { skin, worn } from './galleon-skin.js'
import { KNOCKED_ROUND, layOver, segmentAt, segmentOf } from './galleon-spars.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const AHEAD = { course: 1.0, topsail: 1.1, topgallant: 1.3, mizzenTopsail: 0.95, crossjack: 0.8 }, UP = new THREE.Vector3(0, 1, 0), SEGMENTS = 14
const SQUARES = [
  { mast: 'fore', kind: 'course', y: 12.4, half: 7.7, foot: 7.6, clew: 7.0, belly: 1.7, roach: 0.8, swing: 0.95 }, { mast: 'fore', kind: 'topsail', y: 20.9, half: 5.6, foot: 12.9, clew: 6.9, belly: 1.8, roach: 1.9, swing: 1 }, { mast: 'fore', kind: 'topgallant', y: 27.0, half: 3.9, foot: 21.4, clew: 5.2, belly: 1.1, roach: 0.7, swing: 1.05 },
  { mast: 'main', kind: 'course', y: 13.3, half: 8.6, foot: 7.7, clew: 7.8, belly: 1.8, roach: 1.0, swing: 0.95 }, { mast: 'main', kind: 'topsail', y: 22.8, half: 6.3, foot: 13.8, clew: 7.7, belly: 2.0, roach: 2.1, swing: 1, emblem: true }, { mast: 'main', kind: 'topgallant', y: 29.6, half: 4.3, foot: 23.4, clew: 5.9, belly: 1.2, roach: 0.8, swing: 1.05 },
  { mast: 'mizzen', kind: 'mizzenTopsail', y: 19.8, half: 4.3, foot: 14.7, clew: 5.2, belly: 1.2, roach: 1.5, swing: 1 },
]
const BARE = [{ mast: 'mizzen', kind: 'crossjack', y: 13.2, half: 5.4, swing: 1 }]
const JIBS = [
  { kind: 'staysail', tack: [21.6, 9.75, 0], head: [12.3, 20.8, 0], clew: [14.7, 9.5, 0], belly: 0.9, sheet: [9.6, 6.2, 3.9] }, { kind: 'jib', tack: [25.0, 10.9, 0], head: [13.9, 25.4, 0], clew: [17.3, 10.9, 0], belly: 1.1, sheet: [11.3, 6.3, 3.6] },
]
const GAFF = { throat: [-0.35, 12.55], peak: [-6.7, 17.3], tack: [-0.35, 10.1], end: [-7.9, 12.7], clew: [-7.45, 12.55] }
const TRAILS = 5, BOWSPRIT = new THREE.Vector3(-12.4, -4.85, 0).normalize()
const SPARS = SQUARES.length + BARE.length + 2
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

const CLOTH = /* glsl */`
  attribute vec3 aHeadA, aHeadB, aFootA, aFootB, aPress;
  attribute vec4 aState;
  varying vec2 vCloth;
  varying vec4 vState;
  varying float vWide;
  uniform float uTime;
  vec3 spread_(vec2 at) {
    float u = at.x, v = at.y, across = 2.0 * u - 1.0, loose = aState.y, seed = aState.z, wide = distance(mix(aHeadA, aFootA, v), mix(aHeadB, aFootB, v)), share = clamp(wide / max(distance(aFootA, aFootB), 0.1), 0.0, 1.0);
    vec3 p = mix(mix(aHeadA, aHeadB, u), mix(aFootA, aFootB, u), v), side = normalize(aPress + 1e-5);
    float held = 1.0 - pow(abs(across), 2.4), full = sin(min(v * 2.25, 2.25)) * held * share + 0.10 * sin(3.1416 * v);
    p += aPress * full * (1.0 - 0.72 * loose);
    p.y += aState.w * (1.0 - across * across) * v * v;
    float breeze = uTime * (2.2 + 5.0 * loose) + seed * 7.0, slack = loose * (0.25 + 0.75 * v) * (0.35 + 0.65 * held);
    p += side * (0.5 * slack * (0.92 + 0.62 * sin(breeze - v * 5.0 + across * 1.3) + 0.30 * sin(breeze * 1.7 - v * 9.0 - across * 3.0)) + held * v * 0.045 * sin(breeze * 1.3 + u * 7.0 - v * 6.0));
    return p;
  }`
const MOVED = 'float set_ = aState.x; vec2 at_ = vec2(uv.x, 1.0 - uv.y); vec3 here_ = spread_(at_);'

const CANVAS = /* glsl */`
  float chance(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float drift_(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), f.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), f.x), f.y); }
  float ply_(float at, float half_) { float soft = fwidth(at) + 1e-4, d = abs(fract(at + 0.5) - 0.5); return (1.0 - smoothstep(half_ - soft, half_ + soft, d)) * clamp(2.0 * half_ / soft, 0.0, 1.0); }
  float tatter_(vec2 at, float seed) {
    float foot = 0.004 + 0.030 * pow(drift_(vec2(at.x * 17.0 + seed * 31.0, seed)), 3.0) + 0.012 * drift_(vec2(at.x * 90.0, seed)), side = 0.002 + 0.016 * pow(drift_(vec2(at.y * 15.0 + seed * 17.0, seed + 4.0)), 3.0);
    float torn = min(1.0 - at.y - foot, min(at.x, 1.0 - at.x) - side);
    for (int i = 0; i < 3; i++) {
      vec2 hole = vec2(0.14 + 0.72 * chance(vec2(seed, float(i))), 0.30 + 0.60 * chance(vec2(seed + 3.0, float(i)))), d = (at - hole) * vec2(1.0, 0.8);
      torn = min(torn, length(d) * (0.8 + 0.5 * drift_(d * 60.0 + seed)) - 0.012 * chance(vec2(seed + 9.0, float(i))));
    }
    return torn;
  }`

function dressSail(material, emblem, light) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn, { uEmblem: { value: emblem }, uSunward: { value: light.clone().normalize() } })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${CLOTH}`)
      .replace('#include <beginnormal_vertex>', `${MOVED}\nvec2 near_ = vec2(uv.x, max(at_.y, 0.03)); vec3 from_ = spread_(near_), objectNormal = normalize(cross(spread_(near_ + vec2(0.0, 0.02)) - from_, spread_(near_ + vec2(0.02, 0.0)) - from_));\nvWide = mix(distance(aHeadA, aHeadB), distance(aFootA, aFootB), at_.y); vState = aState; vCloth = vec2(uv.x, 1.0 - set_ + set_ * at_.y);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = here_;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uWet;\nuniform vec3 uSunward;\nuniform sampler2D uEmblem;\nvarying vec2 vCloth;\nvarying vec4 vState;\nvarying float vWide;\n${CANVAS}`)
      .replace('#include <map_fragment>', /* glsl */`
        float seed = floor(vState.z * 13.0), panels = max(floor(vWide / 0.62 + 0.5), 1.0), across_ = vCloth.x * 22.0, own = chance(vec2(floor(across_), seed));
        if (tatter_(vCloth, seed) < 0.0) discard;
        float joined_ = max(ply_(across_, 0.035), smoothstep(0.013, 0.010, min(vCloth.x, 1.0 - vCloth.x))), band_ = 0.0, points_ = 0.0;
        for (int i = 0; i < 2; i++) {
          float d = vCloth.y - (0.13 + 0.14 * float(i));
          band_ = max(band_, smoothstep(0.013, 0.011, abs(d)));
          points_ = max(points_, smoothstep(0.045, 0.030, abs(fract(across_ + 0.5) - 0.5)) * step(-0.006, d) * step(d, 0.055));
        }
        if (vState.w < 0.3) { band_ = 0.0; points_ = 0.0; }
        float stains = drift_(vCloth * vec2(3.0, 2.0) + seed) * 0.5 + drift_(vCloth * vec2(9.0, 4.0) + seed * 3.0) * 0.3 + drift_(vCloth * vec2(40.0, 9.0)) * 0.2, weave = drift_(vCloth * vec2(900.0, 900.0)) * (1.0 - smoothstep(0.3, 1.2, length(fwidth(vCloth * 900.0))));
        diffuseColor.rgb = mix(vec3(0.30, 0.240, 0.165), vec3(0.56, 0.475, 0.345), 0.40 * own + 0.60 * stains) * (0.93 + 0.14 * weave);
        diffuseColor.rgb *= 1.0 - 0.34 * smoothstep(0.52, 0.78, drift_(vCloth * vec2(5.0, 1.6) + seed * 7.0));
        vec2 patch_ = vCloth * vec2(3.0, 2.4) + seed * 1.7, cell_ = floor(patch_), from_ = fract(patch_) - 0.35 - 0.3 * vec2(chance(cell_ + 3.0), chance(cell_ + 6.0));
        float lean_ = 0.5 * (chance(cell_ + 4.0) - 0.5);
        vec2 in_ = abs(mat2(cos(lean_), sin(lean_), -sin(lean_), cos(lean_)) * from_) / (0.07 + 0.13 * vec2(chance(cell_ + 1.0), chance(cell_ + 2.0)));
        float edge_ = max(in_.x, in_.y) + 0.06 * drift_(vCloth * 60.0), mended = step(0.70, chance(cell_ + seed)) * (1.0 - smoothstep(0.97, 1.0, edge_)), stitched = mended * smoothstep(0.88, 0.93, edge_);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.60, 0.52, 0.43), vec3(1.14, 1.09, 1.0), chance(cell_ + 8.0)), 0.75 * mended) * (1.0 - 0.28 * stitched);
        if (seed == ${(SQUARES.findIndex(s => s.emblem)).toFixed(1)}) {
          vec4 painted = texture2D(uEmblem, (vCloth - vec2(0.5, 0.52)) * vec2(1.72, 1.12) * vec2(1.0, -1.0) + 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.024, 0.020, 0.018), painted.a * 0.90 * smoothstep(0.16, 0.36, drift_(vCloth * vec2(70.0, 60.0)) * 0.6 + drift_(vCloth * 14.0) * 0.4 + 0.1));
        }
        diffuseColor.rgb *= 1.0 - 0.13 * max(joined_, band_);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.17, 0.10), 0.55 * points_);
        diffuseColor.rgb *= 1.0 - 0.42 * uWet;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.94, 0.64, uWet);')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        vec2 fold_ = vec2(drift_(vCloth * vec2(11.0, 6.0) + seed + 0.05) - drift_(vCloth * vec2(11.0, 6.0) + seed - 0.05), drift_(vCloth * vec2(11.0, 6.0) + seed + vec2(0.0, 0.1)) - drift_(vCloth * vec2(11.0, 6.0) + seed));
        normal = normalize(normal + mat3(viewMatrix) * vec3(fold_.x, fold_.y, fold_.x) * 0.55);`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        {
          vec3 sun_ = normalize((viewMatrix * vec4(uSunward, 0.0)).xyz);
          float behind = max(dot(-normal, sun_), 0.0), thick = 1.0 - 0.55 * max(max(joined_, band_), mended);
          #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += diffuseColor.rgb * diffuseColor.rgb * directionalLights[0].color * behind * thick * 0.42;
          #endif
          reflectedLight.indirectDiffuse *= 1.0 + 0.2 * thick;
        }`)
  }
  material.customProgramCacheKey = () => 'galleon sail'
  return material
}

function sailShadow() {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = worn.uTime
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${CLOTH}`).replace('#include <begin_vertex>', `${MOVED}\nvec3 transformed = here_;`)
  }
  return material
}

function instanced(base, count, fields) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = base.index
  for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, base.attributes[name])
  const at = {}
  for (const [name, size] of Object.entries(fields)) geometry.setAttribute(name, at[name] = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage))
  geometry.instanceCount = count
  return { geometry, at }
}

const STRUNG = /* glsl */`
  attribute vec4 aFrom, aTo;
  attribute vec2 aLump;
  vec3 along_(float t) { vec3 p = mix(aFrom.xyz, aTo.xyz, t); p.y -= 4.0 * aTo.w * t * (1.0 - t); return p; }`
const STRUNG_NORMAL = /* glsl */`
  float t_ = position.y + 0.5;
  vec3 run_ = normalize(along_(min(t_ + 0.02, 1.0)) - along_(max(t_ - 0.02, 0.0))), one_ = normalize(cross(run_, abs(run_.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), two_ = cross(run_, one_);
  vec3 objectNormal = normalize(one_ * position.x + two_ * position.z);`
const STRUNG_POINT = /* glsl */`
  float lash_ = abs(fract(t_ * aLump.x) - 0.5) * 2.0, girth_ = aFrom.w * mix(1.0, (0.60 + 0.42 * sin(1.5708 * min(lash_ * 1.5 + 0.05, 1.0))) * (0.35 + 0.65 * smoothstep(0.0, 0.06, min(t_, 1.0 - t_))) + 0.07 * sin(t_ * 37.0 + atan(position.x, position.z) * 3.0) + 0.05 * sin(t_ * 90.0 - atan(position.x, position.z) * 5.0), aLump.y);
  vec3 transformed = along_(t_);
  girth_ = max(girth_, step(1e-4, aFrom.w) * 0.0005 * -(modelViewMatrix * vec4(transformed, 1.0)).z / projectionMatrix[1][1] / length(modelMatrix[0].xyz));
  transformed += objectNormal * girth_;`

function createStrings(count, material, sides, segments = SEGMENTS) {
  const { geometry, at } = instanced(new THREE.CylinderGeometry(1, 1, 1, sides, segments, true), count, { aFrom: 4, aTo: 4, aLump: 2 }), mesh = new THREE.Mesh(geometry, material)
  material.customProgramCacheKey = () => `galleon strung ${material.name}`
  const before = material.onBeforeCompile
  material.onBeforeCompile = shader => {
    before?.(shader)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${STRUNG}`).replace('#include <beginnormal_vertex>', STRUNG_NORMAL).replace('#include <begin_vertex>', STRUNG_POINT)
  }
  Object.assign(mesh, { frustumCulled: false, receiveShadow: true })
  mesh.userData.slight = true
  let n = 0
  return {
    mesh,
    begin() { n = 0 },
    lay(from, to, radius, sag = 0, lumps = 0) {
      at.aFrom.setXYZW(n, from.x, from.y, from.z, radius)
      at.aTo.setXYZW(n, to.x, to.y, to.z, sag)
      at.aLump.setXY(n++, lumps || 1, lumps ? 1 : 0)
    },
    done() {
      geometry.instanceCount = n
      for (const name in at) at[name].needsUpdate = true
    },
  }
}

function laidLine() {
  const material = new THREE.MeshStandardMaterial({ name: 'line', color: 0x57432c, roughness: 0.95 })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vLaid;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvLaid = vec4((position.y + 0.5) * distance(aFrom.xyz, aTo.xyz) / aFrom.w, position.x, position.z, aFrom.w);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLaid;').replace('#include <color_fragment>', /* glsl */`
      float strand_ = fract(3.0 * (atan(vLaid.z, vLaid.y) / 6.2831853 - vLaid.x / 6.6)) * 2.0 - 1.0, near_ = 1.0 - smoothstep(0.25, 0.9, fwidth(vLaid.x));
      diffuseColor.rgb *= mix(0.8, 0.22 + 0.95 * smoothstep(0.05, 0.85, sqrt(max(1.0 - 0.96 * strand_ * strand_, 0.0))), near_);`)
  }
  return material
}

function rolledCanvas() {
  const material = new THREE.MeshStandardMaterial({ name: 'roll', color: 0x8c7a5a, roughness: 0.95 })
  material.onBeforeCompile = shader => {
    shader.uniforms.uWet = worn.uWet
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoll;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoll = vec3(uv.x, position.y + 0.5, aLump.x);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uWet;\nvarying vec3 vRoll;\n${CANVAS}`).replace('#include <color_fragment>', /* glsl */`
      float lash = abs(fract(vRoll.y * vRoll.z) - 0.5) * 2.0, folds = drift_(vec2(vRoll.x * 26.0 + 2.0 * drift_(vec2(vRoll.y * vRoll.z * 1.3, 4.0)), vRoll.y * vRoll.z * 1.1));
      diffuseColor.rgb *= (0.45 + 0.85 * folds) * (0.75 + 0.4 * drift_(vec2(vRoll.y * 30.0, vRoll.x * 5.0)));
      diffuseColor.rgb = mix(vec3(0.075, 0.050, 0.028), diffuseColor.rgb, smoothstep(0.05, 0.09, lash)) * (1.0 - 0.42 * uWet);`)
  }
  return material
}

function spars(count) {
  const profile = Array.from({ length: 25 }, (_, i) => { const t = 2 * i / 24 - 1; return new THREE.Vector2(i === 0 || i === 24 ? 0.0001 : 1 - 0.52 * Math.abs(t) ** 1.7, t) })
  const mesh = new THREE.InstancedMesh(new THREE.LatheGeometry(profile, 16), skin('mast', { aloft: true }), count)
  Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false })
  mesh.userData.slight = true
  return mesh
}

export function createRig(light, broken) {
  const group = new THREE.Group(), emblem = paint(768, 768, g => { g.translate(384, 372); g.scale(0.98, 0.98); skullAndSabres(g, '#17120f') })
  const count = SQUARES.length + JIBS.length + 1, { geometry, at } = instanced(new THREE.PlaneGeometry(1, 1, 30, 26), count, { aHeadA: 3, aHeadB: 3, aFootA: 3, aFootB: 3, aPress: 3, aState: 4 })
  const sails = new THREE.Mesh(geometry, dressSail(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), emblem, light)), yards = spars(SPARS + SQUARES.length + BARE.length), lines = createStrings(140, laidLine(), 7), rolls = createStrings(12, rolledCanvas(), 18, 96)
  Object.assign(sails, { castShadow: true, receiveShadow: true, frustumCulled: false, customDepthMaterial: sailShadow() })
  sails.userData.slight = true
  rolls.mesh.castShadow = false
  group.add(sails, yards, lines.mesh, rolls.mesh)
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = v3(), middle = v3(), a = v3(), b = v3(), press = v3(), way = v3(), p = v3(), q = v3()
  const set = Array(count).fill(1), swung = { fore: 0, main: 0, mizzen: 0 }
  const from_ = v3(), to_ = v3(), down = v3(), back = new THREE.Quaternion(), turned = new THREE.Matrix3()
  let boomed = 0, fresh = true, dropped = 0, struck = 0

  const carry = (segment, p) => p.applyMatrix4(broken.matrices[segment]), standing = (mast, y) => !broken.carrier(segmentOf(mast, y))
  /** a rope between two places, which follows the lengths of mast that hold it and hangs from the fallen one once they part */
  function tie(from, to, radius, sag = 0, a = segmentAt(from.x, from.y, from.z), b = segmentAt(to.x, to.y, to.z)) {
    const one = broken.carrier(a), two = broken.carrier(b)
    if (!one && !two) return lines.lay(from, to, radius, sag)
    const long = from.distanceTo(to), first = carry(a, from_.copy(from)), last = carry(b, to_.copy(to))
    if (one === two) return lines.lay(first, last, radius, 0)
    const fallen = one ?? two, held = one ? first : last, far = first.distanceTo(last)
    if (fallen.lean < 0.4 && far < long * 1.08) return lines.lay(first, last, radius, Math.sqrt(0.375 * long * Math.max(long - far, 0)))
    const end = (one ? last : first).copy(held).addScaledVector(down, Math.min(long * 0.6, TRAILS))
    lines.lay(held, layOver(end), radius, 0)
  }

  const put = (name, i, { x, y, z }) => at[name].setXYZ(i, x, y, z)
  const on = (mast, wanted, ahead, y, across, out) => {
    const fallen = broken.carrier(segmentOf(mast, y)), cock = fallen?.cock ?? 0, angle = wanted * (1 - Math.min(Math.abs(cock) / 0.87, 1)), wide = across * Math.cos(cock)
    return out.set(MASTS[mast].x + Math.cos(angle) * ahead + Math.sin(angle) * wide, y + across * Math.sin(cock), Math.cos(angle) * wide - Math.sin(angle) * ahead)
  }
  function spar(i, start, stop, radius, segment = 0) {
    const from = carry(segment, from_.copy(start)), to = carry(segment, to_.copy(stop))
    way.subVectors(to, from)
    const long = way.length()
    matrix.compose(middle.addVectors(from, to).multiplyScalar(0.5), turn.setFromUnitVectors(UP, way.divideScalar(long)), size.set(radius, long / 2, radius))
    yards.setMatrixAt(i, matrix)
  }

  const mastAt = (mast, y) => MASTS[mast].x + (y > MASTS[mast].cap ? 0.75 : y > MASTS[mast].top ? 0.45 : 0.1)
  const truss = (i, mast, angle, ahead, y) => spar(SPARS + i, v3(mastAt(mast, y), y - 0.05, 0), on(mast, angle, ahead, y - 0.02, 0, q).clone(), 0.085, segmentOf(mast, y))

  function square(i, spec, angle, shown, ship, filled) {
    const { mast, y, half, foot, clew, belly, roach } = spec, ahead = AHEAD[spec.kind], drop = shown * (y - 0.12 - foot), wide = lerp(half * 0.95, clew, shown), own = segmentOf(mast, y)
    on(mast, angle, ahead, y, -half, a)
    on(mast, angle, ahead, y, half, b)
    spar(i, a, b, 0.105 + 0.013 * half, own)
    truss(i, mast, angle, ahead, y)
    tie(a, b, 0.014, 0.85, own, own)
    const { top, cap, truck } = MASTS[mast], peg = p.set(MASTS[mast].x + (y > cap ? 0.75 : y > top ? 0.52 : 0.1), y > cap ? Math.min(truck, y + 1.6) : y > top ? cap + 0.6 : top + 1.5, 0)
    for (const arm of [a, b]) tie(peg, arm, 0.013, 0.05 + 0.25 * (1 - shown), segmentOf(mast, peg.y), own)
    const back = mast === 'fore' ? y > 20 ? q.set(0.5, y - 2.4, 0) : q.set(0.2, 13.9, 0) : mast === 'main' ? y > 14 ? q.set(-12.6, clamp(y - 5, 14.8, 21), 0) : q.set(-9.4, 6.4, 0) : q.set(-0.2, 15.2, 0)
    for (const [arm, side] of [[a, -1], [b, 1]]) tie(arm, mast === 'main' && y < 14 ? way.set(-10.8, 6.5, side * 4.0) : way.copy(back).setZ(side * 0.35), 0.014, 0.5, own)
    const shut = clamp(1 - shown, 0, 1)
    if (shut > 0.02) {
      on(mast, angle, ahead + 0.10, y + 0.17, -half * 0.93, p)
      on(mast, angle, ahead + 0.10, y + 0.17, half * 0.93, q)
      rolls.lay(carry(own, p), carry(own, q), 0.10 + 0.17 * Math.sqrt(shut), 0, Math.round(half * 2.1))
    }
    put('aHeadA', i, carry(own, on(mast, angle, ahead, y - 0.10, -half * 0.95, p)))
    put('aHeadB', i, carry(own, on(mast, angle, ahead, y - 0.10, half * 0.95, q)))
    const left = on(mast, angle, ahead, y, -wide, p), right = on(mast, angle, ahead, y, wide, q)
    left.y -= 0.12 + drop
    right.y -= 0.12 + drop
    put('aFootA', i, carry(own, way.copy(left)))
    put('aFootB', i, carry(own, way.copy(right)))
    press.set(Math.cos(angle), 0, -Math.sin(angle)).multiplyScalar(belly * filled * Math.min(1, 0.3 + shown)).applyMatrix3(turned.setFromMatrix4(broken.matrices[own]))
    put('aPress', i, press)
    at.aState.setXYZW(i, Math.max(shown, 1e-3), ship.flog, (i + 0.5) / 13, (broken.carrier(own) ? 0 : roach) * shown + 0.001 + 0.3 * smoothstep(shown, 0, 0.3))
    if (shown < 0.05) return
    const above = SQUARES[i - 1]
    for (const [corner, side] of [[left, -1], [right, 1]]) {
      if (above?.mast === mast) on(mast, swung[mast] * above.swing, AHEAD[above.kind], above.y + 0.1, side * above.half * 0.96, way)
      else if (mast === 'mizzen') on(mast, angle, ahead.crossjack, 13.25, side * 5.2, way)
      else {
        const x = MASTS[mast].x - 3.4
        way.set(x, deckAt(x) + 1.0, side * (breadth(x, deckAt(x) + 1) - 0.1))
      }
      tie(corner, way, 0.018, 0.04 + 0.4 * ship.flog, own)
      if (above?.mast !== mast && mast !== 'mizzen') tie(corner, way.set(MASTS[mast].x + 5.2, deckAt(MASTS[mast].x + 5.2) + 1.0, side * Math.max(breadth(MASTS[mast].x + 5.2, 6.2) - 0.1, 0.6)), 0.018, 0.1 + 0.3 * ship.flog, own)
    }
  }

  function jib(i, { tack, head, clew, belly, sheet }, shown, ship, filled) {
    const lee = ship.side
    p.set(...tack)
    q.set(...head).sub(p).multiplyScalar(shown).add(p)
    put('aHeadA', i, q)
    put('aHeadB', i, q)
    put('aFootA', i, p)
    a.set(...clew).setZ(lee * 1.1).lerp(p, 1 - Math.sqrt(shown))
    put('aFootB', i, a)
    put('aPress', i, press.set(0.12, 0, lee).multiplyScalar(belly * filled * shown))
    at.aState.setXYZW(i, 1, ship.flog, (i + 0.5) / 13, 0.001)
    if (shown > 0.05) for (const side of [-1, 1]) lines.lay(a, way.set(sheet[0], sheet[1], side * sheet[2]), 0.016, side === Math.sign(lee) ? 0.03 : 0.5)
    if (shown < 0.98) rolls.lay(p, b.set(...head).sub(p).multiplyScalar(0.30).lerp(way.copy(BOWSPRIT).multiplyScalar(4), struck).add(p), 0.05 + 0.15 * (1 - shown), 0, 7)
  }

  function spanker(i, shown, ship, filled) {
    const { x } = MASTS.mizzen, swing = (angle, [out, y], to) => to.set(x + Math.cos(angle) * out, y, -Math.sin(angle) * out), upper = boomed * 0.85, peak = [lerp(GAFF.peak[0], -7.0, dropped), lerp(GAFF.peak[1], 13.35, dropped)]
    swing(upper, GAFF.throat, p)
    swing(upper, peak, q)
    spar(SQUARES.length + BARE.length, p, q, 0.13)
    tie(way.set(x + 0.3, 20.6, 0), q, 0.014, 0.05, segmentOf('mizzen', 20.6), 0)
    tie(way.set(x + 0.3, 19.6, 0), middle.lerpVectors(p, q, 0.5), 0.014, 0.05, segmentOf('mizzen', 19.6), 0)
    if (shown < 0.98) rolls.lay(a.copy(p).setY(p.y - 0.18), b.copy(q).setY(q.y - 0.18), 0.05 + 0.17 * Math.sqrt(1 - shown), 0, 9)
    p.y -= 0.12
    q.lerp(p, 0.04).y -= 0.12
    put('aHeadA', i, p)
    put('aHeadB', i, q)
    put('aFootA', i, swing(boomed, GAFF.tack, a).lerp(p, 1 - shown))
    put('aFootB', i, swing(boomed, GAFF.clew, b).lerp(q, 1 - shown))
    put('aPress', i, press.set(Math.sin(boomed) * ship.side, 0, Math.cos(boomed) * ship.side).multiplyScalar(0.8 * filled * shown))
    at.aState.setXYZW(i, Math.max(shown, 1e-3), ship.flog, (i + 0.5) / 13, 0.001)
    swing(boomed, [GAFF.tack[0], GAFF.tack[1] - 0.2], a)
    swing(boomed, [GAFF.end[0], GAFF.end[1] - 0.15], b)
    spar(SQUARES.length + BARE.length + 1, a, b, 0.13)
    tie(way.set(x + 0.2, 21.0, 0), b, 0.013, 0.1, segmentOf('mizzen', 21), 0)
    for (const side of [-1, 1]) lines.lay(middle.lerpVectors(a, b, 0.70), way.set(x - 4.6, deckAt(x - 4.6) + 1.0, side * 2.6), 0.018, side * boomed > 0 ? 0.25 : 0.04)
  }

  return {
    group,
    refresh() { fresh = true },
    update(dt, ship, breeze) {
      const wanted = ship.sails, filled = lerp(0.35, 1, breeze) * lerp(0.5, 1, ship.power), ease = rate => fresh ? 1 : 1 - Math.exp(-rate * dt)
      ;['fore', 'main', 'mizzen'].forEach((mast, i) => {
        const knocked = broken.knocks(mast)
        swung[mast] += ((knocked ? KNOCKED_ROUND * knocked : -ship.brace * (1 - 0.06 * i)) - swung[mast]) * ease(knocked ? 4 : 0.9 - 0.2 * i)
      })
      boomed += (ship.side * lerp(0.12, 0.42, ship.ease) - boomed) * ease(1.1)
      dropped += ((standing('mizzen', 20) ? 0 : 1) - dropped) * ease(2.2)
      struck += ((standing('fore', 20) ? 0 : 1) - struck) * ease(2.2)
      down.set(0, -1, 0).applyQuaternion(back.copy(ship.group.quaternion).invert())
      lines.begin()
      rolls.begin()
      const shown = (i, kind, held) => { set[i] += (held ? wanted[kind] * smoothstep(ship.power, 0, 0.35) - set[i] : -set[i]) * ease(held ? 0.6 : 1.5); return set[i] }
      SQUARES.forEach((spec, i) => square(i, spec, swung[spec.mast] * spec.swing, shown(i, spec.kind, standing(spec.mast, spec.y)), ship, filled))
      BARE.forEach(({ mast, kind, y, half }, i) => {
        on(mast, swung[mast], AHEAD[kind], y, -half, a)
        on(mast, swung[mast], AHEAD[kind], y, half, b)
        spar(SQUARES.length + i, a, b, 0.12, segmentOf(mast, y))
        truss(SQUARES.length + i, mast, swung[mast], AHEAD[kind], y)
        for (const arm of [a, b]) tie(p.set(MASTS[mast].x + 0.1, MASTS[mast].top + 1.4, 0), arm, 0.013, 0.05, segmentOf(mast, MASTS[mast].top + 1.4), segmentOf(mast, y))
      })
      JIBS.forEach((spec, k) => jib(SQUARES.length + k, spec, shown(SQUARES.length + k, spec.kind, standing('fore', spec.head[1])), ship, filled))
      spanker(count - 1, shown(count - 1, 'spanker', standing('mizzen', 20)), ship, filled)
      for (const name in at) at[name].needsUpdate = true
      yards.instanceMatrix.needsUpdate = true
      lines.done()
      rolls.done()
      fresh = false
    },
  }
}
