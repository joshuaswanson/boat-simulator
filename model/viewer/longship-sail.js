import * as THREE from 'three'
import { COLUMNS, Cloth, DROP, FOOT_WIDE, ROWS, WIDE } from './longship-cloth.js'
import { sailEmblem } from './longship-emblem.js'
import { MAST } from './longship-plan.js'
import { worn } from './longship-skin.js'
import { Tubes } from './tubes.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, YARD_HALF = WIDE / 2 + 0.22
const yardRadius = z => lerp(0.098, 0.048, (Math.abs(z) / YARD_HALF) ** 1.7)
const circle = (x, y, r) => Array.from({ length: 24 }, (_, k) => [x + r * Math.cos(k * Math.PI / 12), y + r * Math.sin(k * Math.PI / 12)])

/** the shortest line round a set of points, from its lowest, walked by its length */
function tightRound(points) {
  points.sort((a, b) => a[1] - b[1] || a[0] - b[0])
  const half = list => list.reduce((kept, q) => {
    while (kept.length > 1 && (kept.at(-1)[0] - kept.at(-2)[0]) * (q[1] - kept.at(-2)[1]) <= (kept.at(-1)[1] - kept.at(-2)[1]) * (q[0] - kept.at(-2)[0])) kept.pop()
    kept.push(q)
    return kept
  }, [])
  const line = [...half(points), ...half(points.reverse()).slice(1)], runs = [0]
  for (let i = 1; i < line.length; i++) runs.push(runs[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  let i = 1
  return u => {
    const at = (u - Math.floor(u)) * runs.at(-1)
    if (at < runs[i - 1]) i = 1
    while (runs[i] < at) i++
    const t = (at - runs[i - 1]) / (runs[i] - runs[i - 1] || 1)
    return [lerp(line[i - 1][0], line[i][0], t), lerp(line[i - 1][1], line[i][1], t)]
  }
}
const FINER = 2, ACROSS = (COLUMNS - 1) * FINER + 1, DOWN = (ROWS - 1) * FINER + 1
const ALONG = 28, TIES = 15, TIE = 0.008, ROUND = 57, TAIL = 9, BUNDLE = 10 * (TIES - 1) + 1, ROBANDS = 26, ROBAND = 25, PANELS = 18, STRIPES = 9, EMBLEM = { across: 0.5, down: 0.375, radius: 2.65 }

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

const WOOL = /* glsl */`
  float chance(float n) { return fract(sin(n * 91.7) * 43758.5); }
  float seam_(float at, float half_) { float soft = fwidth(at), d = abs(fract(at + 0.5) - 0.5); return (1.0 - smoothstep(half_ - soft, half_ + soft, d)) * clamp(2.0 * half_ / max(soft, 1e-4), 0.0, 1.0); }
  vec3 woolAt(vec2 at) {
    float panel = floor(at.x * ${PANELS.toFixed(1)}), stripe = floor(at.x * ${STRIPES.toFixed(1)}), dye = chance(panel + floor(at.y * 2.3 + chance(panel + 5.0)) * 7.0);
    vec3 natural = mix(vec3(0.62, 0.54, 0.41), vec3(0.68, 0.60, 0.47), dye), madder = mix(vec3(0.33, 0.022, 0.016), vec3(0.39, 0.034, 0.022), dye);
    return mix(madder, natural, mod(stripe, 2.0));
  }`

const FOLDS = /* glsl */`
  float valley_(float s) { return pow(s * s + 0.03, 0.3); }
  float folds_(vec2 at) {
    float round_ = at.y * 6.2831853, along_ = at.x + 0.35 * sin(at.x * 2.3 + 2.0 * round_);
    float broad_ = valley_(sin(round_ * 2.5 + 0.9 * sin(along_ * 1.1) + along_ * 0.55)), fine_ = valley_(sin(round_ * 5.5 - 1.3 * sin(along_ * 1.7 + 1.0) - along_ * 0.8));
    return broad_ * (0.65 + 0.35 * fine_);
  }`
const CREASED = /* glsl */`#include <normal_fragment_maps>
  {
    vec3 across_ = dFdx(-vViewPosition), up_ = dFdy(-vViewPosition), right_ = cross(up_, normal), over_ = cross(normal, across_);
    float size_ = dot(across_, right_), high_ = 0.028 * folds_(vRoll);
    normal = normalize(abs(size_) * normal - sign(size_) * (dFdx(high_) * right_ + dFdy(high_) * over_));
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
  const sail = new THREE.Mesh(geometry, sailCloth(maps, wool)), yard = new THREE.Mesh(yardShape(), skins('spar', { aloft: true })), roll = new Tubes([BUNDLE], rolled(), 0, 18), rope = skins('rope', { aloft: true })
  const lines = new Tubes([...Array(9).fill(ALONG), DOWN, DOWN, ACROSS], rope, 0, 9), ties = new Tubes([...Array(TIES).fill(ROUND), ...Array(2 * TIES).fill(TAIL)], rope), robands = new Tubes(Array(ROBANDS).fill(ROBAND), rope)
  for (const mesh of [sail, yard]) Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false })
  for (let k = 0; k < ROBANDS; k++) {
    const z = lerp(-0.487, 0.487, k / (ROBANDS - 1)) * WIDE, round = tightRound([...circle(0, 0, yardRadius(z) + 0.005), ...circle(0.02, -0.092, 0.019)])
    robands.lay(k, (u, out) => { const [x, y] = round(2 * u); out.set(x, y, z + 0.014 * (u - 0.5)) }, () => 0.005)
  }
  robands.done()
  yard.add(robands.mesh)
  group.add(sail, yard, roll.mesh, lines.mesh, ties.mesh)
  const from = new THREE.Vector3(), to = new THREE.Vector3(), { position, normal } = geometry.attributes, spot = (r, c, out) => out.fromArray(position.array, (r * ACROSS + c) * 3)

  function rolled() {
    const made = new THREE.MeshStandardMaterial({ roughness: 0.95, map: maps['wool-colour'], normalMap: maps['wool-relief'] })
    made.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, worn)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoll;').replace('#include <uv_vertex>', 'vRoll = uv;\nvMapUv = vNormalMapUv = uv * vec2(9.0, 8.0);')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uWet;\nvarying vec2 vRoll;\n${WOOL}\n${FOLDS}`)
        .replace('#include <map_fragment>', `diffuseColor.rgb = woolAt(vec2(vRoll.x / ${FOOT_WIDE.toFixed(2)}, 0.95)) * texture2D(map, vMapUv).r / 0.80 * (0.42 + 0.62 * smoothstep(0.20, 0.62, folds_(vRoll))) * (1.0 - 0.45 * uWet);`)
        .replace('#include <normal_fragment_maps>', CREASED)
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
    lines.lay(11, (t, out, i) => { spot(0, i, out).y += 0.008 }, () => 0.014)
    lines.done()
  }

  /** the sail stowed in one long bundle under the yard, nipped in where it is lashed */
  function bundle() {
    const stowed = smoothstep(1 - cloth.set, 0.3, 0.95), rolledUp = Math.sqrt(1 - cloth.fraction), thick = lerp(0.032, 0.165, rolledUp)
    const radius = t => {
      const from = t * (TIES - 1), nip = Math.abs(from - Math.round(from)), full = 1 + 0.05 * Math.sin(t * 71) + 0.03 * Math.sin(t * 173 + 1)
      return thick * full * (1 - 0.24 * rolledUp * Math.exp(-((nip / 0.17) ** 2))) * (0.6 + 0.4 * smoothstep(Math.min(t, 1 - t), 0, 0.02))
    }
    return { stowed, radius, below: t => yardRadius((t - 0.5) * WIDE) + 0.84 * radius(t), out: t => Math.max(radius(t) - 0.09, 0.02) }
  }

  function stow({ stowed, below, out }) {
    if (!stowed) return
    const p = position.array, { yard: y } = cloth
    for (let c = 0; c < ACROSS; c++) {
      const t = c / (ACROSS - 1), along = (t - 0.5) * WIDE, off = out(t), x = y.x + y.ax * along + y.nx * off, z = y.z + y.az * along + y.nz * off, high = y.y - below(t)
      const headX = p[c * 3], headY = p[c * 3 + 1], headZ = p[c * 3 + 2]
      for (let r = 0; r < DOWN; r++) {
        const i = (r * ACROSS + c) * 3, down = r / (DOWN - 1)
        p[i] = lerp(p[i], lerp(headX, x, down), stowed)
        p[i + 1] = lerp(p[i + 1], lerp(headY, high, down), stowed)
        p[i + 2] = lerp(p[i + 2], lerp(headZ, z, down), stowed)
      }
    }
  }

  function gather({ stowed, radius }) {
    const { yard: y } = cloth
    const at = (t, out) => {
      const c = t * (ACROSS - 1), i = Math.min(Math.floor(c), ACROSS - 2), f = c - i, get = (k, axis) => position.array[((DOWN - 1) * ACROSS + clamp(k, 0, ACROSS - 1)) * 3 + axis]
      const smooth = axis => { const [a, b, d, e] = [-1, 0, 1, 2].map(k => get(i + k, axis)); return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))) }
      return out.set(smooth(0), smooth(1), smooth(2))
    }
    roll.lay(0, at, radius)
    roll.done()
    ties.mesh.visible = cloth.fraction < 0.98
    if (!ties.mesh.visible) return
    for (let k = 0; k < TIES; k++) {
      const t = clamp(k / (TIES - 1), 0.012, 0.988), r = radius(t), column = Math.round(t * (ACROSS - 1)), up = clamp(Math.round(2.4 * r / (DROP * cloth.fraction / (DOWN - 1))), 1, DOWN - 1)
      at(t, AT)
      const flat = v => [(v.x - AT.x) * y.nx + (v.z - AT.z) * y.nz, v.y - AT.y], eyelet = flat(spot(DOWN - 1 - up, column, LATER))
      const held = flat(LATER.set(y.x, y.y, y.z)), top = [lerp(eyelet[0], held[0], stowed), lerp(eyelet[1], held[1], stowed)]
      const round = tightRound([...circle(0, 0, r + TIE * 0.8), ...circle(...top, lerp(0.012, yardRadius((t - 0.5) * WIDE) + TIE * 0.8, stowed))])
      const place = (x, h, along, out) => out.set(AT.x + y.nx * x + y.ax * along, AT.y + h, AT.z + y.nz * x + y.az * along)
      ties.lay(k, (u, out) => { const [x, h] = round(2 * u); place(x, h, 2.6 * TIE * (u - 0.5), out) }, () => TIE)
      for (const side of [0, 1]) {
        const [x, h] = round(side ? 0.93 : 0.07), long = 0.20 + 0.07 * Math.sin(k * 2.4 + side * 1.9), swing = (side ? -1 : 1) * 0.035
        ties.lay(TIES + 2 * k + side, (u, out) => place(x * (1 + 0.2 * Math.sin(Math.PI * u)), h - TIE - long * u, swing * Math.sqrt(u) + 0.012 * Math.sin(5 * u + k), out), u => TIE * (u > 0.95 ? 0.6 : 0.85))
      }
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
      const bundled = bundle()
      stow(bundled)
      stitchNormals()
      position.needsUpdate = normal.needsUpdate = true
      const { yard: y } = cloth
      yard.position.set(y.x, y.y, y.z)
      yard.rotation.set(0, cloth.brace, 0)
      gather(bundled)
      reeve(ship)
    },
  }
}
const LATER = new THREE.Vector3(), AT = new THREE.Vector3(), OUT = new THREE.Vector3()

function yardShape() {
  const rings = 40, sides = 16, position = [], normal = [], uv = [], index = []
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= sides; k++) {
    const z = lerp(-YARD_HALF, YARD_HALF, i / rings), a = 2 * Math.PI * k / sides, r = yardRadius(z) * (i === 0 || i === rings ? 0.05 : 1)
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
