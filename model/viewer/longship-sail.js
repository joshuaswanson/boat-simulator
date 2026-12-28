import * as THREE from 'three'
import { COLUMNS, Cloth, DROP, FOOT_WIDE, ROWS, WIDE } from './longship-cloth.js'
import { sailEmblem } from './longship-emblem.js'
import { MAST } from './longship-plan.js'
import { worn } from './longship-skin.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const FINER = 2, ACROSS = (COLUMNS - 1) * FINER + 1, DOWN = (ROWS - 1) * FINER + 1
const SIDES = 7, ALONG = 14, PANELS = 18, STRIPES = 9, EMBLEM = { across: 0.5, down: 0.375, radius: 2.65 }

const blend = Array.from({ length: FINER }, (_, k) => { const t = k / FINER; return [-0.5 * t ** 3 + t * t - 0.5 * t, 1.5 * t ** 3 - 2.5 * t * t + 1, -1.5 * t ** 3 + 2 * t * t + 0.5 * t, 0.5 * t ** 3 - 0.5 * t * t] })

function smoothSheet(from, to, between) {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < ACROSS; c++) {
    const at = Math.min(Math.floor(c / FINER), COLUMNS - 2), w = c === ACROSS - 1 ? null : blend[c - at * FINER]
    for (let k = 0; k < 3; k++) {
      const get = i => from[(r * COLUMNS + clamp(i, 0, COLUMNS - 1)) * 3 + k]
      between[(r * ACROSS + c) * 3 + k] = w ? w[0] * get(at - 1) + w[1] * get(at) + w[2] * get(at + 1) + w[3] * get(at + 2) : get(COLUMNS - 1)
    }
  }
  for (let r = 0; r < DOWN; r++) {
    const at = Math.min(Math.floor(r / FINER), ROWS - 2), w = r === DOWN - 1 ? null : blend[r - at * FINER], row = i => clamp(i, 0, ROWS - 1) * ACROSS
    for (let c = 0; c < ACROSS; c++) for (let k = 0; k < 3; k++) {
      const get = i => between[(row(i) + c) * 3 + k]
      to[(r * ACROSS + c) * 3 + k] = w ? w[0] * get(at - 1) + w[1] * get(at) + w[2] * get(at + 1) + w[3] * get(at + 2) : get(ROWS - 1)
    }
  }
}

class Tubes {
  constructor(counts, material) {
    const rings = counts.reduce((a, b) => a + b, 0), index = [], uv = []
    let base = 0
    this.starts = counts.map(count => {
      const first = base
      for (let i = 0; i < count; i++) for (let k = 0; k <= SIDES; k++) {
        uv.push(i, k / SIDES)
        const a = base + i * (SIDES + 1) + k
        if (i < count - 1 && k < SIDES) index.push(a, a + SIDES + 1, a + 1, a + 1, a + SIDES + 1, a + SIDES + 2)
      }
      base += count * (SIDES + 1)
      return first
    })
    this.counts = counts
    const geometry = this.geometry = new THREE.BufferGeometry()
    for (const name of ['position', 'normal']) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(rings * (SIDES + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setIndex(index)
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
  }

  lay(n, pointAt, radiusAt) {
    const { position, normal, uv } = this.geometry.attributes, count = this.counts[n], points = this.points ??= Array.from({ length: 256 }, () => new THREE.Vector3())
    for (let i = 0; i < count; i++) pointAt(i / (count - 1), points[i], i)
    SIDE.set(0, 1, 0)
    let run = 0
    for (let i = 0; i < count; i++) {
      TANGENT.subVectors(points[Math.min(i + 1, count - 1)], points[Math.max(i - 1, 0)]).normalize()
      SIDE.addScaledVector(TANGENT, -SIDE.dot(TANGENT))
      if (SIDE.lengthSq() < 0.05) SIDE.set(TANGENT.y, -TANGENT.x, 0.01)
      SIDE.normalize()
      OTHER.crossVectors(TANGENT, SIDE)
      if (i) run += points[i].distanceTo(points[i - 1])
      const r = radiusAt(i / (count - 1), i)
      for (let k = 0; k <= SIDES; k++) {
        const a = 2 * Math.PI * k / SIDES, c = Math.cos(a), s = Math.sin(a), at = this.starts[n] + i * (SIDES + 1) + k
        const x = SIDE.x * c + OTHER.x * s, y = SIDE.y * c + OTHER.y * s, z = SIDE.z * c + OTHER.z * s
        position.setXYZ(at, points[i].x + x * r, points[i].y + y * r, points[i].z + z * r)
        normal.setXYZ(at, x, y, z)
        uv.setX(at, run)
      }
    }
  }

  done() { for (const name of ['position', 'normal', 'uv']) this.geometry.attributes[name].needsUpdate = true }
}
const TANGENT = new THREE.Vector3(), SIDE = new THREE.Vector3(), OTHER = new THREE.Vector3()

const WOOL = /* glsl */`
  float chance(float n) { return fract(sin(n * 91.7) * 43758.5); }
  float seam_(float at, float half_) { float soft = fwidth(at), d = abs(fract(at + 0.5) - 0.5); return (1.0 - smoothstep(half_ - soft, half_ + soft, d)) * clamp(2.0 * half_ / max(soft, 1e-4), 0.0, 1.0); }
  vec3 woolAt(vec2 at) {
    float panel = floor(at.x * ${PANELS.toFixed(1)}), stripe = floor(at.x * ${STRIPES.toFixed(1)}), dye = chance(panel + floor(at.y * 2.3 + chance(panel + 5.0)) * 7.0);
    vec3 natural = mix(vec3(0.62, 0.54, 0.41), vec3(0.68, 0.60, 0.47), dye), madder = mix(vec3(0.33, 0.022, 0.016), vec3(0.39, 0.034, 0.022), dye);
    return mix(madder, natural, mod(stripe, 2.0));
  }`

function sailCloth(maps, wool) {
  const made = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, map: maps['wool-colour'], normalMap: maps['wool-relief'], normalScale: new THREE.Vector2(0.7, 0.7) })
  made.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn, wool)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFraction;\nvarying vec2 vCloth;').replace('#include <uv_vertex>', `vCloth = vec2(uv.x, uv.y * uFraction);\nvMapUv = vNormalMapUv = vCloth * vec2(${(WIDE / 0.11).toFixed(1)}, ${(DROP / 0.11).toFixed(1)});`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uWet, uFraction;\nuniform vec3 uSunward;\nuniform sampler2D uEmblem;\nvarying vec2 vCloth;\n${WOOL}`)
      .replace('#include <map_fragment>', /* glsl */`
        vec4 weave_ = texture2D(map, vMapUv);
        float close_ = 1.0 - smoothstep(0.3, 1.2, length(fwidth(vMapUv)) * 8.0), hem_ = smoothstep(0.012, 0.009, min(vCloth.x, 1.0 - vCloth.x)), stains_ = texture2D(map, vCloth * vec2(1.3, 0.9)).r * 0.5 + texture2D(map, vCloth.yx * vec2(3.1, 2.3)).g * 0.5;
        float across_ = vCloth.x * ${PANELS.toFixed(1)}, joined_ = max(seam_(across_, 0.018), 0.8 * hem_), sewn_ = max(seam_(across_ + 0.022, 0.0020), seam_(across_ - 0.022, 0.0020)) * step(0.4, fract(vCloth.y * 420.0));
        float band_ = 0.0, points_ = 0.0;
        for (int i = 0; i < 2; i++) {
          float d = (vCloth.y - (i == 0 ? 0.46 : 0.72)) * ${DROP.toFixed(2)};
          band_ = max(band_, smoothstep(0.075, 0.068, abs(d)));
          points_ = max(points_, smoothstep(0.010, 0.006, abs(fract(across_ * 1.5) - 0.5) * ${(WIDE / PANELS / 1.5).toFixed(3)}) * step(-0.30, -d) * step(-0.02, d + 0.02));
        }
        vec4 emblem_ = texture2D(uEmblem, (vCloth - vec2(${EMBLEM.across}, ${EMBLEM.down})) * vec2(${(WIDE / EMBLEM.radius / 2).toFixed(4)}, ${(DROP / EMBLEM.radius / 2).toFixed(4)}) + 0.5);
        float painted_ = emblem_.a;
        diffuseColor.rgb = mix(woolAt(vCloth), emblem_.rgb / max(emblem_.a, 0.01), painted_) * mix(1.0, weave_.r / 0.80, 0.4 + 0.6 * close_) * (0.72 + 0.36 * stains_);
        diffuseColor.rgb *= 1.0 - 0.18 * max(joined_, band_) - 0.25 * sewn_;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.22, 0.13), points_ * 0.85);
        diffuseColor.rgb *= 1.0 - 0.45 * uWet;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.92, 0.62, uWet);')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        {
          vec3 sun_ = normalize((viewMatrix * vec4(uSunward, 0.0)).xyz);
          float behind = max(dot(-normal, sun_), 0.0), thick = 1.0 - 0.55 * max(joined_, band_);
          #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += diffuseColor.rgb * diffuseColor.rgb * directionalLights[0].color * behind * thick * 0.34;
          #endif
          reflectedLight.indirectDiffuse *= 1.0 + 0.25 * thick;
        }`)
  }
  made.customProgramCacheKey = () => 'longship sail'
  return made
}

export function createSail(light, maps, skins) {
  const cloth = new Cloth(), wool = { uFraction: { value: 1 }, uSunward: { value: light.clone().normalize() }, uEmblem: { value: sailEmblem() } }, geometry = new THREE.BufferGeometry(), index = [], uv = [], group = new THREE.Group(), between = new Float32Array(ACROSS * ROWS * 3)
  for (const name of ['position', 'normal']) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(ACROSS * DOWN * 3), 3).setUsage(THREE.DynamicDrawUsage))
  for (let r = 0; r < DOWN; r++) for (let c = 0; c < ACROSS; c++) {
    uv.push(c / (ACROSS - 1), r / (DOWN - 1))
    const a = r * ACROSS + c
    if (r < DOWN - 1 && c < ACROSS - 1) index.push(a, a + ACROSS, a + 1, a + 1, a + ACROSS, a + ACROSS + 1)
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  const sail = new THREE.Mesh(geometry, sailCloth(maps, wool)), yard = new THREE.Mesh(yardShape(), skins('spar', { aloft: true })), roll = new Tubes([ACROSS], rolled()), rope = skins('rope', { aloft: true })
  const lines = new Tubes([...Array(9).fill(ALONG), DOWN, DOWN, ACROSS], rope), ties = new Tubes(Array(15).fill(12), rope)
  for (const mesh of [sail, yard]) Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false })
  group.add(sail, yard, roll.mesh, lines.mesh, ties.mesh)
  const from = new THREE.Vector3(), to = new THREE.Vector3(), { position, normal } = geometry.attributes, spot = (r, c, out) => out.fromArray(position.array, (r * ACROSS + c) * 3)

  function rolled() {
    const made = new THREE.MeshStandardMaterial({ roughness: 0.95, map: maps['wool-colour'], normalMap: maps['wool-relief'] })
    made.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, worn)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoll;').replace('#include <uv_vertex>', 'vRoll = uv;\nvMapUv = vNormalMapUv = uv * vec2(9.0, 8.0);')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uWet;\nvarying vec2 vRoll;\n${WOOL}`)
        .replace('#include <map_fragment>', `diffuseColor.rgb = woolAt(vec2(vRoll.x / ${FOOT_WIDE.toFixed(2)}, 0.95)) * texture2D(map, vMapUv).r / 0.80 * (0.62 + 0.38 * sin(vRoll.y * 37.7 + vRoll.x * 1.7) * sin(vRoll.y * 12.57 + vRoll.x * 0.9) ) * (1.0 - 0.45 * uWet);`)
    }
    return made
  }

  function stitchNormals() {
    const p = position.array, n = normal.array
    for (let r = 0; r < DOWN; r++) for (let c = 0; c < ACROSS; c++) {
      const i = (r * ACROSS + c) * 3, l = c ? i - 3 : i, q = c < ACROSS - 1 ? i + 3 : i, u = r ? i - ACROSS * 3 : i, d = r < DOWN - 1 ? i + ACROSS * 3 : i
      const ax = p[q] - p[l], ay = p[q + 1] - p[l + 1], az = p[q + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2]
      const x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax, long = Math.hypot(x, y, z) || 1
      n[i] = x / long; n[i + 1] = y / long; n[i + 2] = z / long
    }
  }

  function rope_(n, sag, radius) {
    lines.lay(n, (t, out) => { out.lerpVectors(from, to, t).y -= 4 * sag * t * (1 - t) }, () => radius)
  }

  function reeve(ship) {
    const { yard: y, corners } = cloth, taut = smoothstep(ship.power, 0.1, 0.7)
    corners.forEach(({ forward, fore, aft }, k) => {
      const c = k ? ACROSS - 1 : 0
      spot(DOWN - 1, c, from)
      lines.lay(k * 2, (t, out) => { out.lerpVectors(from, to.fromArray(fore), t).y -= 4 * (forward ? lerp(0.5, 0.05, taut) : 0.45) * t * (1 - t) }, () => 0.013)
      lines.lay(k * 2 + 1, (t, out) => { out.lerpVectors(from, to.fromArray(aft), t).y -= 4 * (forward ? 0.45 : lerp(0.5, 0.05, taut)) * t * (1 - t) }, () => 0.013)
      const end = (k ? 1 : -1) * WIDE * 0.485
      from.set(y.x + y.ax * end, y.y, y.z + y.az * end)
      to.set(-8.4, 1.62, (k ? 1 : -1) * 1.38)
      rope_(4 + k, 0.35, 0.011)
      from.set(y.x + y.ax * end * 0.97, y.y + 0.05, y.z + y.az * end * 0.97)
      to.set(MAST.x - 0.08, MAST.top - 0.05, 0)
      rope_(6 + k, 0.02 + 0.25 * (1 - cloth.set), 0.010)
    })
    from.set(MAST.x + 0.02, MAST.top - 0.02, 0)
    to.set(y.x, y.y + 0.06, y.z)
    rope_(8, 0, 0.017)
    for (const [n, c] of [[9, 0], [10, ACROSS - 1]]) lines.lay(n, (t, out, i) => spot(i, c, out), () => 0.016)
    lines.lay(11, (t, out, i) => { spot(0, i, out).y += 0.03 }, () => 0.014)
    lines.done()
  }

  function gather() {
    const furled = 1 - cloth.set, thick = lerp(0.032, 0.175, Math.sqrt(1 - cloth.fraction)) * (1 - 0.1 * furled)
    const radius = t => { const lashed = Math.abs((t * 14) % 1 - 0.5) * 2; return thick * (0.72 + 0.30 * Math.sin(Math.PI * Math.min(lashed + 0.12, 1) / 2 + 0.2) + 0.05 * Math.sin(t * 71)) * (0.55 + 0.45 * smoothstep(Math.min(t, 1 - t), 0, 0.05)) }
    const at = (t, out) => { const c = t * (ACROSS - 1), i = Math.min(Math.floor(c), ACROSS - 2); return spot(DOWN - 1, i, out).lerp(spot(DOWN - 1, i + 1, LATER), c - i) }
    roll.lay(0, (t, out) => at(t, out), radius)
    roll.done()
    ties.mesh.visible = cloth.fraction < 0.98
    if (!ties.mesh.visible) return
    for (let k = 0; k < 15; k++) {
      const t = clamp((k + 0.0) / 14, 0.012, 0.988), r = radius(t) + 0.012, { yard: y } = cloth
      at(t, AT)
      ties.lay(k, (u, out) => {
        const a = 2 * Math.PI * u
        out.copy(AT).add(OUT.set(y.nx * Math.cos(a) * r, Math.sin(a) * r + (Math.sin(a) > 0 ? Math.sin(a) * 0.16 * furled : 0), y.nz * Math.cos(a) * r))
      }, () => 0.007)
    }
    ties.done()
  }

  return {
    group, cloth,
    reset() { cloth.fresh = true },
    update(dt, ship, up) {
      cloth.update(dt, ship, up, worn.uWet.value)
      wool.uFraction.value = cloth.fraction
      smoothSheet(cloth.p, position.array, between)
      stitchNormals()
      position.needsUpdate = normal.needsUpdate = true
      const { yard: y } = cloth
      yard.position.set(y.x, y.y, y.z)
      yard.rotation.set(0, cloth.brace, 0)
      gather()
      reeve(ship)
    },
  }
}
const LATER = new THREE.Vector3(), AT = new THREE.Vector3(), OUT = new THREE.Vector3()

function yardShape() {
  const rings = 40, sides = 16, position = [], normal = [], uv = [], index = [], half = WIDE / 2 + 0.22
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= sides; k++) {
    const z = lerp(-half, half, i / rings), a = 2 * Math.PI * k / sides, r = lerp(0.098, 0.048, (Math.abs(z) / half) ** 1.7) * (i === 0 || i === rings ? 0.05 : 1)
    position.push(Math.cos(a) * r, Math.sin(a) * r, z)
    normal.push(Math.cos(a), Math.sin(a), 0)
    uv.push(z / 32 + 0.5, a * 0.07 / 32 + 0.5)
    const at = i * (sides + 1) + k
    if (i < rings && k < sides) index.push(at, at + 1, at + sides + 1, at + 1, at + sides + 2, at + sides + 1)
  }
  const made = new THREE.BufferGeometry().setIndex(index)
  for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) made.setAttribute(name, new THREE.Float32BufferAttribute(values, size))
  return made
}
