import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CABINS, LIDO, POOLS, SUN, TUBS } from './cruise-plan.js'
import { worn } from './cruise-skin.js'
import { WIND, weather } from './sea.js'

const { clamp, smoothstep } = THREE.MathUtils
const GRAVITY = 9.81, STEP = 1 / 60, SET_UP_AGAIN = 5, RESTLESS = 6
const CANVAS = new THREE.Color(0x2f6188), RESIN = new THREE.Color(0xc9cbcb)

const RAIL = 18.32, WELL = { from: -12, to: 57, half: 12.6 }, SCREEN = -13.4, GARDEN = 59.6, HOUSE_AFT = -62.3, AFTER_RAIL = -117.6, POOL_FULL = LIDO - 0.28, ROOF = SUN + 3.4
const PILLARS = [
  ...TUBS.map(({ x, z }) => [x, z, 2.36, 0.68]), [55, 0, 2.75, 1.12], [1, 0, 2.75, 1.12], [-93.5, 0, 0.8, 18],
  ...[52.5, 33, 24, 5.5].flatMap(x => [[x, 7.4, 0.6, 3.4], [x, -7.4, 0.6, 3.4]]),
  ...Array.from({ length: 10 }, (_, k) => k * 7.4 - 11).filter(x => x < 58).flatMap(x => [[x, 13.1, 0.18, 3.2], [x, -13.1, 0.18, 3.2]]),
]

const box = (colour, [x, y, z], [w, h, d], turn = 0) => {
  const shape = new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, z), shades = new Float32Array(shape.attributes.position.count * 3)
  for (let i = 0; i < shades.length; i += 3) colour.toArray(shades, i)
  return shape.setAttribute('color', new THREE.BufferAttribute(shades, 3))
}

function lounger() {
  const parts = [], rise = 0.62, slats = (from, count, y, x0, turn) => {
    for (let k = 0; k < count; k++) parts.push(box(CANVAS, [x0 + Math.cos(turn) * (from + 0.128 * k), y + Math.sin(turn) * (from + 0.128 * k), 0], [0.108, 0.026, 0.56], turn))
  }
  slats(0.06, 10, 0.345, -0.96, 0)
  slats(0.09, 5, 0.345, 0.30, rise)
  for (const z of [-0.305, 0.305]) {
    parts.push(box(RESIN, [-0.33, 0.325, z], [1.30, 0.052, 0.04]), box(RESIN, [0.30 + 0.36 * Math.cos(rise), 0.325 + 0.36 * Math.sin(rise), z], [0.76, 0.05, 0.04], rise))
    parts.push(box(RESIN, [-0.80, 0.155, z], [0.05, 0.31, 0.04], 0.10), box(RESIN, [0.26, 0.155, z], [0.05, 0.31, 0.04], -0.10), box(RESIN, [0.62, 0.42, z * 0.9], [0.035, 0.34, 0.03], -0.55))
  }
  for (const x of [-0.95, -0.80, 0.26]) parts.push(box(RESIN, [x, x < -0.9 ? 0.325 : 0.12, 0], [0.04, 0.04, 0.60]))
  return mergeGeometries(parts).translate(0, -0.33, 0)
}

function armchair() {
  const parts = [box(CANVAS, [0, 0.40, 0], [0.50, 0.035, 0.50], 0.05), box(CANVAS, [-0.27, 0.70, 0], [0.032, 0.56, 0.50], 0.16)]
  for (const z of [-0.275, 0.275]) parts.push(box(RESIN, [0.23, 0.31, z], [0.034, 0.62, 0.034]), box(RESIN, [-0.26, 0.48, z], [0.034, 0.98, 0.034], 0.12), box(RESIN, [0.0, 0.62, z], [0.52, 0.03, 0.05]), box(RESIN, [0, 0.375, z], [0.48, 0.034, 0.03]))
  parts.push(box(RESIN, [0.23, 0.375, 0], [0.034, 0.034, 0.52]), box(RESIN, [-0.315, 0.965, 0], [0.034, 0.034, 0.56]))
  return mergeGeometries(parts)
}

function smallTable() {
  const parts = [box(RESIN, [0, 0.46, 0], [0.44, 0.03, 0.44])]
  for (const x of [-0.17, 0.17]) for (const z of [-0.17, 0.17]) parts.push(box(RESIN, [x, 0.225, z], [0.028, 0.45, 0.028]))
  return mergeGeometries(parts)
}

function outdoors(shade) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 })
  material.customProgramCacheKey = () => `cruise furniture ${shade}`
  material.onBeforeCompile = shader => {
    shader.uniforms.uLit = worn.uLit
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float lamplight;\nvarying float vLamplight;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamplight = lamplight;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLit;\nvarying float vLamplight;')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= ${shade.toFixed(2)};\nreflectedLight.indirectSpecular *= ${shade.toFixed(2)};\nreflectedLight.indirectDiffuse += vec3(1.0, 0.76, 0.48) * vLamplight * uLit * diffuseColor.rgb;`)
  }
  return material
}

function many(shape, material, lamplight) {
  shape.setAttribute('lamplight', new THREE.InstancedBufferAttribute(Float32Array.from(lamplight), 1))
  return Object.assign(new THREE.InstancedMesh(shape, material, lamplight.length), { castShadow: true, receiveShadow: true, frustumCulled: false })
}

const spread = (from, to, step) => Array.from({ length: Math.ceil((to - from) / step - 1e-6) }, (_, k) => from + step * k)
const BEDS = [-1, 1].flatMap(side => [
  ...spread(3, 57, 1.05).filter(x => Math.abs(x - 29) > 4.2).map(x => ({ x, y: LIDO, z: 9.2 * side, faces: side })),
  ...spread(-6, 54, 1.15).map(x => ({ x, y: SUN, z: 15.9 * side, faces: -side })),
  ...spread(-105.5, -98, 1.1).map(x => ({ x, y: LIDO, z: 11 * side, faces: side })),
  ...spread(-86, -64, 1.15).map(x => ({ x, y: LIDO, z: 15.4 * side, faces: -side })),
])

/** the sunbeds: heavy enough to stay put in a gale, then shoved along the wet decks, tumbled into the pools and carried over the rails */
function createSunbeds(ship, wind) {
  const mesh = many(lounger(), outdoors(0.92), BEDS.map(() => 0.05)), HEART = 0.33, REACH = [0.95, 0.33, 0.33], ENDS = [-0.55, 0.45], ROUND = 0.36, CELL = 2
  const beds = BEDS.map((home, k) => ({ home, at: new THREE.Vector3(), speed: new THREE.Vector3(), turn: new THREE.Quaternion(), spin: new THREE.Vector3(), phase: k * 2.399, state: 'resting' }))
  const matrix = new THREE.Matrix4(), whole = new THREE.Vector3(1, 1, 1), none = new THREE.Vector3(1e-4, 1e-4, 1e-4), up = new THREE.Vector3(), along = new THREE.Vector3(), swing = new THREE.Quaternion(), aim = new THREE.Vector3(), ends = beds.map(() => [0, 0, 0, 0]), cells = new Map()
  let unsettled = true

  function groundUnder({ x, y, z }) {
    if (Math.abs(z) > RAIL + 0.3 || x < AFTER_RAIL) return { level: -1e3, rail: 0 }
    const overWell = x > WELL.from && x < WELL.to && Math.abs(z) < WELL.half
    if (x > HOUSE_AFT && !overWell && y > SUN - 0.4) return { level: SUN, rail: 1.7 }
    for (const pool of POOLS) if (Math.abs(x - pool.x) < pool.long / 2 && Math.abs(z - pool.z) < pool.wide / 2) return { level: POOL_FULL, afloat: true, rail: 0 }
    return { level: LIDO, rail: x > HOUSE_AFT ? 3.1 : x > -100 ? 2 : 1.3 }
  }

  function bounceOff(bed, nx, nz, deep, give = 0.3) {
    bed.at.x += nx * deep
    bed.at.z += nz * deep
    const closing = bed.speed.x * nx + bed.speed.z * nz
    if (closing >= 0) return
    bed.speed.x -= (1 + give) * closing * nx
    bed.speed.z -= (1 + give) * closing * nz
    bed.spin.y += 0.35 * closing * (Math.sin(bed.phase) > 0 ? 1 : -1)
  }

  function hemIn(bed, reachX, reachZ, { level, rail }) {
    const { at } = bed, low = at.y - level
    if (level > 0 && low < rail && Math.abs(at.z) > RAIL - reachZ) bounceOff(bed, 0, -Math.sign(at.z), Math.min(Math.abs(at.z) - RAIL + reachZ, 0.3))
    if (level === SUN && low < 1.15 && at.x > WELL.from - 0.6 && at.x < WELL.to + 0.6 && Math.abs(at.z) < WELL.half + reachZ) bounceOff(bed, 0, Math.sign(at.z), Math.min(WELL.half + reachZ - Math.abs(at.z), 0.3))
    if (at.y < ROOF + 3 && at.x > HOUSE_AFT) {
      if (at.x < SCREEN + reachX) bounceOff(bed, 1, 0, Math.min(SCREEN + reachX - at.x, 0.3))
      if (at.x > GARDEN - reachX) bounceOff(bed, -1, 0, Math.min(at.x - GARDEN + reachX, 0.3))
    } else if (at.y < ROOF + 0.6 && at.x < HOUSE_AFT && at.x > HOUSE_AFT - reachX) bounceOff(bed, -1, 0, Math.min(at.x - HOUSE_AFT + reachX, 0.3))
    if (level === LIDO && low < 1.3 && at.x < AFTER_RAIL + reachX) bounceOff(bed, 1, 0, Math.min(AFTER_RAIL + reachX - at.x, 0.3))
    if (level !== SUN) for (const [x, z, r, tall] of PILLARS) {
      const dx = at.x - x, dz = at.z - z, gap = Math.hypot(dx, dz), room = r + 0.45
      if (gap < room && at.y - LIDO < tall && gap > 1e-3) bounceOff(bed, dx / gap, dz / gap, Math.min(room - gap, 0.3))
    }
  }

  function carry(bed, t, dt, pullX, pullZ) {
    const { at, speed, spin, turn, phase } = bed, ground = groundUnder(at)
    up.set(0, 1, 0).applyQuaternion(turn)
    along.set(1, 0, 0).applyQuaternion(turn)
    const across = Math.sqrt(Math.max(1 - along.z ** 2, 0)), tall = REACH[0] * Math.abs(along.y) + REACH[1] * Math.abs(up.y) + REACH[2] * Math.sqrt(Math.max(1 - along.y ** 2 - up.y ** 2, 0))
    const reachX = REACH[0] * Math.abs(along.x) + 0.33 * across, reachZ = REACH[0] * Math.abs(along.z) + 0.33 * Math.abs(along.x), bottom = at.y - tall, grounded = bottom < ground.level + 0.02
    const lee = at.y > SUN + 2.4 ? 1 : at.y > SUN - 0.3 ? 0.86 : 0.60, gust = lee * (1 + 0.22 * Math.sin(t * 1.3 - at.x * 0.09 + at.z * 0.05) + 0.16 * Math.sin(t * 3.1 + phase))
    const blowX = wind.x * gust - speed.x, blowZ = wind.z * gust - speed.z, blow = Math.hypot(blowX, blowZ), drag = (ground.afloat && grounded ? 0.006 : 0.0125) * blow
    let pushX = drag * blowX + (grounded ? pullX : 0), pushZ = drag * blowZ + (grounded ? pullZ : 0)
    if (bed.state === 'resting') {
      if (Math.hypot(pushX, pushZ) < 0.40 * GRAVITY) return
      bed.state = 'loose'
    }
    const lift = 0.0105 * blow * blow * (0.75 + 0.45 * Math.sin(t * 2.3 + phase * 3))
    if (ground.afloat && grounded) {
      const deep = clamp(ground.level + 0.05 - bottom, 0, 0.5)
      speed.y += (GRAVITY * (deep / 0.16 - 1) - 3.5 * speed.y) * dt
      speed.x += (pushX - 1.4 * speed.x) * dt
      speed.z += (pushZ - 1.4 * speed.z) * dt
    } else if (grounded) {
      const grip = 0.33 * Math.max(GRAVITY - lift, 0) * dt, speedNow = Math.hypot(speed.x += pushX * dt, speed.z += pushZ * dt), kept = speedNow > grip ? 1 - grip / speedNow : 0
      speed.x *= kept
      speed.z *= kept
      at.y = ground.level + tall
      speed.y = Math.max(speed.y < -1.2 ? -0.28 * speed.y : 0, 0)
      if (lift > GRAVITY) {
        speed.y += (lift - GRAVITY) * dt + 0.5
        spin.x += (blowZ / blow) * (1.2 + Math.sin(phase * 5))
        spin.z -= (blowX / blow) * (1.2 + Math.sin(phase * 5))
      }
      spin.y += 0.10 * speedNow * Math.sin(phase * 7 + t) * dt * 6
      const settling = Math.exp(-(kept ? 2.2 : 9) * dt)
      spin.multiplyScalar(settling)
    } else {
      speed.x += pushX * dt
      speed.z += pushZ * dt
      speed.y += (0.55 * lift - GRAVITY) * dt - 0.12 * speed.y * dt
      spin.multiplyScalar(Math.exp(-0.25 * dt))
    }
    if (grounded) {
      const target = up.y >= -0.15 ? 1 : -1
      aim.set(up.z * target, 0, -up.x * target).multiplyScalar(-1)
      const off = aim.length()
      if (off > 1e-4) turn.premultiply(swing.setFromAxisAngle(aim.divideScalar(off), Math.min(Math.asin(Math.min(off, 1)), 5 * dt * (0.2 + off))))
    }
    const turning = spin.length()
    if (turning > 1e-4) turn.premultiply(swing.setFromAxisAngle(aim.copy(spin).divideScalar(turning), turning * dt)).normalize()
    at.addScaledVector(speed, dt)
    hemIn(bed, reachX, reachZ, ground)
    if (at.y < SUN - 0.3 && Math.abs(at.z) > WELL.half && at.x > SCREEN && at.y + tall > SUN - 0.3 && Math.abs(at.z) < RAIL) at.y = SUN - 0.3 - tall
    if (at.y < -2) bed.state = 'gone'
    else if (grounded && !ground.afloat && Math.hypot(speed.x, speed.z) < 0.02 && turning < 0.02 && Math.abs(up.y) > 0.999 && Math.hypot(pushX, pushZ) < 0.36 * GRAVITY) bed.state = 'resting'
  }

  function shove() {
    cells.clear()
    beds.forEach((bed, k) => {
      if (bed.state === 'gone') return
      along.set(1, 0, 0).applyQuaternion(bed.turn)
      const own = ends[k]
      ENDS.forEach((u, e) => { own[2 * e] = bed.at.x + along.x * u; own[2 * e + 1] = bed.at.z + along.z * u })
      const key = Math.floor(bed.at.x / CELL) * 64 + Math.floor(bed.at.z / CELL)
      if (cells.has(key)) cells.get(key).push(k)
      else cells.set(key, [k])
    })
    for (const [key, own] of cells) for (const step of [0, 1, 63, 64, 65]) {
      const other = step ? cells.get(key + step) : own
      if (!other) continue
      own.forEach((a, i) => { for (let j = step ? 0 : i + 1; j < other.length; j++) part(a, other[j]) })
    }
  }

  function part(a, b) {
    const one = beds[a], two = beds[b]
    if (one.state === 'resting' && two.state === 'resting' || Math.abs(one.at.y - two.at.y) > 0.6) return
    for (let i = 0; i < 4; i += 2) for (let j = 0; j < 4; j += 2) {
      const dx = ends[a][i] - ends[b][j], dz = ends[a][i + 1] - ends[b][j + 1], gap = Math.hypot(dx, dz)
      if (gap >= 2 * ROUND || gap < 1e-3) continue
      const nx = dx / gap, nz = dz / gap, deep = Math.min((2 * ROUND - gap) / 2, 0.08), closing = (one.speed.x - two.speed.x) * nx + (one.speed.z - two.speed.z) * nz
      one.at.x += nx * deep
      one.at.z += nz * deep
      two.at.x -= nx * deep
      two.at.z -= nz * deep
      if (closing > -0.05) continue
      one.state = two.state = 'loose'
      const push = -0.62 * closing
      one.speed.x += push * nx
      one.speed.z += push * nz
      two.speed.x -= push * nx
      two.speed.z -= push * nz
      one.spin.y += 0.5 * push * (i ? -1 : 1) * Math.sin(one.phase)
      two.spin.y += 0.5 * push * (j ? 1 : -1) * Math.sin(two.phase)
    }
  }

  function show() {
    beds.forEach(({ at, turn, state }, k) => mesh.setMatrixAt(k, matrix.compose(at, turn, state === 'gone' ? none : whole)))
    mesh.instanceMatrix.needsUpdate = true
  }

  function renew() {
    for (const bed of beds) {
      const { x, y, z, faces } = bed.home
      bed.at.set(x, y + HEART, z)
      bed.turn.setFromAxisAngle(aim.set(0, 1, 0), faces * Math.PI / 2)
      bed.speed.set(0, 0, 0)
      bed.spin.set(0, 0, 0)
      bed.state = 'resting'
    }
    unsettled = true
  }

  function advance(t, dt, pullX, pullZ) {
    if (weather.force > RESTLESS || beds.some(bed => bed.state === 'loose')) {
      for (const bed of beds) if (bed.state !== 'gone') carry(bed, t, dt, pullX, pullZ)
      shove()
      unsettled = true
    }
  }

  renew()
  return { mesh, beds, advance, renew, show: () => { if (unsettled) { show(); unsettled = false } } }
}

const PITCH = 2.9, STOREY = 2.85, FLOORS = 8, SHOULDER = 84, WALL = 16.65, EDGE = 18.42
const BALCONIES = Array.from({ length: FLOORS }, (_, k) => {
  const aft = -145.5 + 3.3 * k, count = Math.floor((SHOULDER - aft - 6) / PITCH), start = SHOULDER - count * PITCH
  return Array.from({ length: count }, (_, i) => [-1, 1].map(side => ({ x: start + PITCH * (i + 0.5), y: CABINS + STOREY * k, side, lamp: (i * 7 + k * 3) % 3 === 0, key: i * 31 + k * 17 + (side > 0 ? 7 : 0) })))
}).flat(2)
const scatter = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v) }
const PLACES = [[-0.80, 0.42, 0.34, 0], [0.74, 0.44, 0.34, 0], [0.02, 0.62, 0.25, 1]]

/** two chairs and a table on every balcony, which scrape about behind their glass once she rolls and the wind gets in */
function createBalconySets(ship, wind) {
  const lit = BALCONIES.map(({ lamp }) => lamp ? 0.55 : 0.10), chairs = many(armchair(), outdoors(0.55), lit.flatMap(v => [v, v])), tables = many(smallTable(), outdoors(0.55), lit)
  const pieces = BALCONIES.flatMap((balcony, n) => PLACES.map(([dx, out, r, table], k) => ({ balcony, table, r, slot: table ? n : 2 * n + k, home: [dx + 0.12 * (scatter(balcony.key + k * 5) - 0.5), out + 0.14 * (scatter(balcony.key * 3 + k) - 0.5), (scatter(balcony.key * 7 + k) - 0.5) * 0.7], u: 0, v: 0, du: 0, dv: 0, yaw: 0, over: 0 })))
  const matrix = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), face = new THREE.Euler(0, 0, 0, 'YXZ'), whole = new THREE.Vector3(1, 1, 1), DEPTH = EDGE - WALL, HALF = PITCH / 2 - 0.08
  let unsettled = true

  function slide(piece, t, dt, pullX, pullZ) {
    const { balcony: { side, x, key }, r } = piece, exposed = smoothstep(side * wind.z < 0 ? -side * wind.z / 20 : 0, 0.05, 0.9), gust = 1 + 0.5 * Math.sin(t * 1.7 + key) + 0.4 * Math.sin(t * 0.9 - x * 0.12)
    const pushU = pullX + 0.010 * wind.x * Math.abs(wind.x) * (0.10 + 0.20 * exposed) * gust, pushV = side * pullZ - 0.010 * wind.z * wind.z * 0.55 * exposed * gust, push = Math.hypot(pushU, pushV), moving = Math.hypot(piece.du, piece.dv)
    if (moving < 0.01 && push < 0.24 * GRAVITY) { piece.du = piece.dv = 0; return }
    piece.du += pushU * dt
    piece.dv += pushV * dt
    const speed = Math.hypot(piece.du, piece.dv), grip = 0.20 * GRAVITY * dt, kept = speed > grip ? 1 - grip / speed : 0
    piece.du *= kept
    piece.dv *= kept
    piece.u += piece.du * dt
    piece.v += piece.dv * dt
    piece.yaw += 0.6 * speed * Math.sin(key * 1.7 + t * 0.6) * dt
    if (Math.abs(piece.u) > HALF - r) { piece.u = Math.sign(piece.u) * (HALF - r); piece.du *= -0.3 }
    if (piece.v < r) { piece.v = r; piece.dv *= -0.3 }
    if (piece.v > DEPTH - r) { piece.v = DEPTH - r; piece.dv *= -0.3 }
  }

  function jostle(a, b) {
    const du = a.u - b.u, dv = a.v - b.v, gap = Math.hypot(du, dv) || 1e-3, deep = a.r + b.r - gap
    if (deep <= 0) return
    const nu = du / gap, nv = dv / gap, closing = (a.du - b.du) * nu + (a.dv - b.dv) * nv, push = closing < 0 ? -0.6 * closing : 0, half = Math.min(deep / 2, 0.03)
    a.u += nu * half; a.v += nv * half; b.u -= nu * half; b.v -= nv * half
    a.du += nu * push; a.dv += nv * push; b.du -= nu * push; b.dv -= nv * push
  }

  function advance(t, dt, pullX, pullZ) {
    if (weather.force < RESTLESS && !unsettled) return
    for (const piece of pieces) slide(piece, t, dt, pullX, pullZ)
    for (let n = 0; n < pieces.length; n += 3) {
      jostle(pieces[n], pieces[n + 2])
      jostle(pieces[n + 1], pieces[n + 2])
      jostle(pieces[n], pieces[n + 1])
    }
    unsettled = true
  }

  function show() {
    if (!unsettled) return
    for (const { balcony: { x, y, side }, u, v, yaw, table, slot } of pieces) {
      face.set(0, yaw - side * Math.PI / 2, 0)
      ;(table ? tables : chairs).setMatrixAt(slot, matrix.compose(at.set(x + u, y + 0.01, side * (WALL + v)), turn.setFromEuler(face), whole))
    }
    chairs.instanceMatrix.needsUpdate = tables.instanceMatrix.needsUpdate = true
    unsettled = false
  }

  function renew() {
    for (const piece of pieces) {
      const [u, v, yaw] = piece.home
      Object.assign(piece, { u, v, yaw, du: 0, dv: 0 })
    }
    unsettled = true
  }

  renew()
  return { chairs, tables, pieces, advance, renew, show }
}

export function createFurniture(ship) {
  const group = new THREE.Group(), wind = new THREE.Vector3(), sunbeds = createSunbeds(ship, wind), balconies = createBalconySets(ship, wind), before = { pitch: 0, roll: 0 }
  let owed = 0, wild = false
  group.add(sunbeds.mesh, balconies.chairs, balconies.tables)

  function renew() {
    sunbeds.renew()
    balconies.renew()
    wild = false
    Object.assign(before, { pitch: ship.pitch.speed, roll: ship.roll.speed })
  }

  function advance(t, dt) {
    if (dt <= 0) return
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), blow = weather.wind * (1 + 0.15 * ship.gust)
    wind.set((WIND.x * c - WIND.y * s) * blow - ship.speed, 0, (WIND.x * s + WIND.y * c) * blow)
    const pitching = clamp((ship.pitch.speed - before.pitch) / dt, -0.1, 0.1), rolling = clamp((ship.roll.speed - before.roll) / dt, -0.1, 0.1), high = LIDO * 0.8
    before.pitch = ship.pitch.speed
    before.roll = ship.roll.speed
    const pullX = -GRAVITY * Math.sin(ship.pitch.value) + high * pitching, pullZ = GRAVITY * Math.sin(ship.roll.value) - high * rolling
    if (weather.force > RESTLESS) wild = true
    else if (wild && weather.force < SET_UP_AGAIN) renew()
    for (owed = Math.min(owed + dt, 0.05); owed >= STEP; owed -= STEP) {
      sunbeds.advance(t, STEP, pullX, pullZ)
      if (weather.force > RESTLESS) balconies.advance(t, STEP, pullX, pullZ)
    }
    sunbeds.show()
    balconies.show()
  }

  return { group, sunbeds, balconies, advance, renew }
}
