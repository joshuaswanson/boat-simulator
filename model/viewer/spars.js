import * as THREE from 'three'
import { waterHeight } from './sea.js'

const { clamp, damp } = THREE.MathUtils
const MIDSHIPS = 6, LINES = 48
const SNAPS = [
  { name: 'main', at: new THREE.Vector3(7.62, 8.05, 0), length: 8.85, rail: { y: 1.05, z: 1.86 } },
  { name: 'mizzen', at: new THREE.Vector3(1.41, 5.95, 0), length: 4.25, rail: { y: 1.1, z: 1.35 } },
]
export const MIZZEN_BREAK = SNAPS[1].at.y
const STAY = { foot: new THREE.Vector3(12.4, 1.75, 0), top: new THREE.Vector3(7.6, 16.66, 0) }
const SINKS = 3.2, STEEP_DRAG = 2.6

export const spars = {
  uSpar: { value: SNAPS.map(() => new THREE.Matrix4()) },
  uSag: { value: Array.from({ length: LINES }, () => new THREE.Vector3()) },
  uFoot: { value: Array.from({ length: LINES }, () => new THREE.Vector3()) },
  uTop: { value: Array.from({ length: LINES }, () => new THREE.Vector3()) },
  uFootLed: { value: Array.from({ length: LINES }, () => new THREE.Vector3()) },
  uTopLed: { value: Array.from({ length: LINES }, () => new THREE.Vector3()) },
  uCut: { value: [0, 0] },
  uSnapped: { value: 0 },
  uTorn: { value: new THREE.Vector2() },
  uStove: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) },
}
const lines = [null]
function rigLine(a, b, foot, top) {
  const line = lines.push({ a, b, foot, top, length: foot.distanceTo(top) }) - 1
  if (line >= LINES) throw new Error('more rigging lines than the shader holds')
  for (const [name, end] of [['uFoot', foot], ['uTop', top], ['uFootLed', foot], ['uTopLed', top]]) spars[name].value[line].copy(end)
  return line
}
const FORESTAY = rigLine(0, 1, STAY.foot, STAY.top)

export const unrig = () => { lines.length = FORESTAY + 1 }

export const TETHER_DECLARE = /* glsl */`
  attribute vec4 tether;
  uniform mat4 uSpar[2];
  uniform vec3 uSag[${LINES}], uFoot[${LINES}], uTop[${LINES}], uFootLed[${LINES}], uTopLed[${LINES}];
  uniform float uCut[2];
  uniform sampler2D uDeck;
  uniform vec4 uDeckGrid;
  vec3 ledBy(float end, vec4 p) { return end < 0.5 ? p.xyz : (uSpar[int(end) - 1] * p).xyz; }
  vec3 turnedBy(float end, vec3 n) { return end < 0.5 ? n : mat3(uSpar[int(end) - 1]) * n; }
  vec3 tethered(vec3 p) {
    if (tether.x + tether.y < 0.5) return p;
    if (tether.w < 0.5) return ledBy(tether.x, vec4(p, 1.0));
    int line = int(tether.w);
    float w = tether.z;
    vec3 aside = p - mix(uFoot[line], uTop[line], w), q = mix(uFootLed[line], uTopLed[line], w) + mix(turnedBy(tether.x, aside), turnedBy(tether.y, aside), w);
    q = mix(q, ledBy(tether.y, vec4(p, 1.0)), uCut[int(tether.y) - 1]);
    vec3 hung = q + uSag[line] * 4.0 * w * (1.0 - w);
    vec2 at = (hung.xz - uDeckGrid.xy) * uDeckGrid.zw;
    if (abs(hung.z) < 1.72 && at.x > 0.02 && at.x < 0.98 && hung.y < q.y) hung.y = max(hung.y, min(q.y, texture2D(uDeck, at).r + 0.03));
    return hung;
  }
  vec3 tetheredNormal(vec3 n) { return mix(turnedBy(tether.x, n), turnedBy(tether.y, n), tether.z); }`

const mastNear = x => x > 4.4 ? 1 : 2
const beyond = (spar, y) => spar && y > SNAPS[spar - 1].at.y

function pieces(position, index) {
  const parent = new Int32Array(position.count), seen = new Map(), key = i => `${Math.round(position.getX(i) * 2e3)},${Math.round(position.getY(i) * 2e3)},${Math.round(position.getZ(i) * 2e3)}`
  const root = i => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  for (let i = 0; i < position.count; i++) {
    const k = key(i)
    parent[i] = seen.get(k) ?? i
    if (parent[i] === i) seen.set(k, i)
  }
  for (let t = 0; t < index.count; t += 3) {
    const a = root(index.getX(t))
    parent[root(index.getX(t + 1))] = a
    parent[root(index.getX(t + 2))] = root(a)
  }
  const found = new Map(), point = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    const r = root(i)
    let piece = found.get(r)
    if (!piece) found.set(r, piece = { vertices: [], low: null, high: null })
    point.fromBufferAttribute(position, i)
    piece.vertices.push(i)
    if (!piece.low || point.y < piece.low.y) piece.low = point.clone()
    if (!piece.high || point.y > piece.high.y) piece.high = point.clone()
  }
  return found.values()
}

function sawThrough(geometry) {
  const names = Object.keys(geometry.attributes), source = names.map(name => geometry.attributes[name]), index = geometry.index
  const out = names.map(() => []), sides = [], faces = []
  const breakOf = (x, y, z) => {
    const spar = mastNear(x), { at } = SNAPS[spar - 1], angle = Math.atan2(z, x - at.x)
    return { spar, over: y - at.y - 0.10 * Math.sin(angle * 2 + 1) - 0.07 * Math.sin(angle * 5) - 0.05 * Math.sin(angle * 11 + 2) }
  }
  const read = i => {
    const values = source.map(a => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k))), [x, y, z] = values[names.indexOf('position')]
    return { values, ...breakOf(x, y, z) }
  }
  const put = (vertex, above) => {
    vertex.values.forEach((v, k) => out[k].push(...v))
    sides.push(above ? vertex.spar : 0)
    return sides.length - 1
  }
  const between = (p, q) => {
    const f = p.over / (p.over - q.over)
    return { spar: p.spar, over: 0, values: p.values.map((v, k) => v.map((c, i) => c + (q.values[k][i] - c) * f)) }
  }
  for (let t = 0; t < index.count; t += 3) {
    const corners = [0, 1, 2].map(k => read(index.getX(t + k)))
    for (const above of [true, false]) {
      const kept = []
      corners.forEach((p, k) => {
        const q = corners[(k + 1) % 3], inside = p.over > 0 === above
        if (inside) kept.push(p)
        if (inside !== (q.over > 0 === above)) kept.push(between(p, q))
      })
      if (kept.length < 3) continue
      const at = kept.map(p => put(p, above))
      for (let k = 2; k < at.length; k++) faces.push(at[0], at[k - 1], at[k])
    }
  }
  const sawn = new THREE.BufferGeometry()
  names.forEach((name, k) => sawn.setAttribute(name, new THREE.Float32BufferAttribute(out[k], source[k].itemSize)))
  sawn.setIndex(faces)
  sawn.setAttribute('tether', new THREE.Float32BufferAttribute(sides.flatMap(s => [s, s, 0, 0]), 4))
  return sawn
}

export const RIGGED = /^(Rig|Furled genoa|Sails|Main dutchman|Main set rope)/

export function tetherRig(mesh, name) {
  if (/^Rig (spar cream|aluminium)/.test(name)) {
    mesh.geometry = sawThrough(mesh.geometry)
    mesh.material.side = THREE.DoubleSide
    return
  }
  const { position } = mesh.geometry.attributes, tether = new Float32Array(position.count * 4), sail = /^(Sails|Furled)/.test(name), rope = /rope|wire/.test(name)
  const hold = (i, a, b, w, line = 0) => tether.set([a, b, w, line], i * 4)
  for (const { vertices, low, high } of pieces(position, mesh.geometry.index)) {
    const x = (low.x + high.x) / 2, head = mastNear(high.x), foot = mastNear(low.x)
    if (rope && beyond(head, high.y) && high.y - low.y > 1.5) {
      const from = beyond(foot, low.y) && low.x < 4.4 ? foot : 0, line = rigLine(from, head, low, high)
      const along = high.clone().sub(low), long = along.lengthSq(), at = new THREE.Vector3()
      for (const i of vertices) hold(i, from, head, clamp(at.fromBufferAttribute(position, i).sub(low).dot(along) / long, 0, 1), line)
    } else if (sail && x > 7.7 && high.y > 1.9) for (const i of vertices) hold(i, 0, 1, clamp((position.getY(i) - STAY.foot.y) / (STAY.top.y - STAY.foot.y), 0, 1), FORESTAY)
    else if (sail || low.y > SNAPS[head - 1].at.y - 0.05) for (const i of vertices) if (beyond(head, position.getY(i))) hold(i, head, head, 0)
  }
  mesh.geometry.setAttribute('tether', new THREE.BufferAttribute(tether, 4))
}

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(), POINT = new THREE.Vector3(), OTHER = new THREE.Vector3(), ALONG = new THREE.Vector3(), TURN = new THREE.Quaternion(), BACK = new THREE.Matrix4(), SHIFT = new THREE.Matrix4()

class FallingSpar {
  constructor(snap, matrix) { Object.assign(this, snap, { matrix, ends: [0, 1].map(() => ({ at: new THREE.Vector3(), was: new THREE.Vector3(), before: new THREE.Vector3() })) }) }

  start(boat, side) {
    this.side = side
    this.fallen = true
    this.gone = 0
    this.ends.forEach((end, i) => {
      boat.localToWorld(end.at.set(this.at.x - MIDSHIPS, this.at.y + i * this.length, 0))
      end.was.copy(end.at)
    })
  }

  raise() {
    this.fallen = false
    this.matrix.identity()
  }

  step(dt, ship, free, tell) {
    const { ends: [butt, tip] } = this, boat = ship.group
    for (const end of this.ends) {
      const speed = POINT.copy(end.at).sub(end.was).divideScalar(dt), wet = waterHeight(end.at.x, end.at.z, 5) > end.at.y
      speed.y -= 9.81 * (wet ? 0.3 : 1) * dt
      if (wet) {
        const grip = 1 - Math.exp(-STEEP_DRAG * dt)
        speed.x += (-ship.velocity.x - speed.x) * grip
        speed.y += (Math.max(speed.y, -SINKS) - speed.y) * grip
        speed.z += (-ship.velocity.y - speed.z) * grip
      } else speed.multiplyScalar(Math.exp(-0.15 * dt))
      end.was.copy(end.at)
      end.at.addScaledVector(speed.clampLength(0, 22), dt)
    }
    for (let pass = 0; pass < 6; pass++) {
      if (!free) butt.at.copy(boat.localToWorld(OTHER.set(this.at.x - MIDSHIPS, this.at.y, 0)))
      ALONG.copy(tip.at).sub(butt.at)
      const short = ALONG.length() - this.length
      ALONG.normalize()
      tip.at.addScaledVector(ALONG, -short * (free ? 0.5 : 1))
      if (free) butt.at.addScaledVector(ALONG, short * 0.5)
      else this.restOnRail(boat, tip, dt, tell)
    }
  }

  restOnRail(boat, tip, dt, tell) {
    const { rail, side } = this, end = boat.worldToLocal(POINT.copy(tip.at)), drop = this.at.y - end.y
    if (drop <= 0) return
    const past = (this.at.y - rail.y) / drop, out = past < 1 ? end.z * side * past : end.z * side - (drop < 3 ? -9 : rail.z)
    if (past < 1 ? out >= rail.z : out >= 0) return
    const wanted = past < 1 ? rail.z / past : rail.z, push = wanted - end.z * side
    end.z = wanted * side
    boat.localToWorld(end)
    if (push > 0.02) tell(clamp(push / dt / 9, 0, 1), side)
    tip.was.add(end).sub(tip.at)
    tip.at.copy(end)
    tip.was.lerp(tip.at, 0.35)
  }

  settle(boat) {
    const [a, b] = this.ends.map((end, i) => boat.worldToLocal((i ? OTHER : POINT).copy(end.at)))
    a.x += MIDSHIPS
    b.x += MIDSHIPS
    TURN.setFromUnitVectors(UP, ALONG.copy(b).sub(a).normalize())
    this.matrix.makeRotationFromQuaternion(TURN).setPosition(a).multiply(SHIFT.makeTranslation(-this.at.x, -this.at.y, -this.at.z))
  }
}

export function createSpars(ship) {
  const falling = SNAPS.map((snap, i) => new FallingSpar(snap, spars.uSpar.value[i])), boat = ship.group
  const carried = (end, p, out) => out.copy(p).applyMatrix4(end ? spars.uSpar.value[end - 1] : BACK.identity())
  function hang() {
    DOWN.set(0, -1, 0).applyQuaternion(TURN.copy(boat.quaternion).invert())
    lines.forEach((line, i) => {
      if (!line) return
      const { a, b, foot, top, length } = line, led = [a, b].some(end => end && falling[end - 1].fallen), slack = led ? Math.max(length - carried(a, foot, spars.uFootLed.value[i]).distanceTo(carried(b, top, spars.uTopLed.value[i])), 0) : 0
      spars.uSag.value[i].copy(DOWN).multiplyScalar(Math.sqrt(0.375 * length * slack) * (1 - spars.uCut.value[b - 1]))
    })
  }
  return {
    breakAt(name, out) { return boat.localToWorld(out.copy(SNAPS.find(s => s.name === name).at).setX(SNAPS.find(s => s.name === name).at.x - MIDSHIPS)) },
    topple(name) {
      if (name === 'mizzen') spars.uSnapped.value = 1
      falling.find(s => s.name === name).start(boat, Math.sign(ship.roll.value) || 1)
    },
    raise() {
      for (const spar of falling) spar.raise()
      spars.uCut.value.fill(0)
      spars.uSnapped.value = 0
      lines.forEach((line, i) => {
        if (!line) return
        spars.uSag.value[i].set(0, 0, 0)
        spars.uFootLed.value[i].copy(line.foot)
        spars.uTopLed.value[i].copy(line.top)
      })
    },
    update(dt, masts, tell) {
      if (!falling.some(s => s.fallen)) return
      const steps = Math.max(1, Math.ceil(dt * 120))
      falling.forEach((spar, k) => {
        if (!spar.fallen) return
        const free = masts[spar.name].cutAway
        if (free) spar.gone += dt
        spars.uCut.value[k] = free ? damp(spars.uCut.value[k], 1, 3, dt) : 0
        for (let i = 0; i < steps; i++) spar.step(dt / steps, ship, free, tell)
        spar.settle(boat)
        if (spar.gone > 25) spar.matrix.makeScale(0, 0, 0).setPosition(spar.at.x, -60, 0)
      })
      hang()
    },
  }
}
