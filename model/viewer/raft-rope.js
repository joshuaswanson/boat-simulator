import * as THREE from 'three'
import { seenHeight, waterFlow } from './sea.js'

const { clamp } = THREE.MathUtils
const SMOOTH = 3, SIDES = 7
const STEP = 1 / 120, G = 9.81, PASSES = 14
const DECK = { x: 2.0, z: 1.46, below: 0.16 }
const LOSES_ITS_CURL = 5, OUT_OF_SIGHT = 160

export function createRope(root, ship, material, { floor, lit, points: POINTS, link: LINK, thick: THICK, anchor }) {
  const at = Array.from({ length: POINTS }, () => new THREE.Vector3()), was = at.map(() => new THREE.Vector3()), going = at.map(() => new THREE.Vector3())
  const rings = (POINTS - 1) * SMOOTH + 1, count = rings * (SIDES + 1)
  const position = new Float32Array(3 * count), normal = new Float32Array(3 * count), rest = new Float32Array(3 * count), uv = new Float32Array(2 * count), light = new Float32Array(2 * count), corners = []
  for (let i = 0, o = 0; i < rings; i++) for (let k = 0; k <= SIDES; k++, o++) {
    const a = 2 * Math.PI * k / SIDES, along = i * LINK / SMOOTH
    rest.set([along, 0.6 + THICK * Math.cos(a), THICK * Math.sin(a)], 3 * o)
    uv.set([k / SIDES, along], 2 * o)
    light.set(lit, 2 * o)
    if (i < rings - 1 && k < SIDES) corners.push(o, o + 1, o + SIDES + 1, o + 1, o + SIDES + 2, o + SIDES + 1)
  }
  const geometry = new THREE.BufferGeometry()
  for (const [name, array, size] of [['position', position, 3], ['normal', normal, 3], ['rest', rest, 3], ['uv', uv, 2], ['uv1', light, 2]]) geometry.setAttribute(name, new THREE.BufferAttribute(array, size))
  geometry.setIndex(corners)
  const mesh = new THREE.Mesh(geometry, material)
  Object.assign(mesh, { visible: false, castShadow: true, receiveShadow: true, frustumCulled: false })
  root.add(mesh)

  function link(a, b, wanted, give, onlyApart = false) {
    APART.subVectors(b, a)
    const long = APART.length()
    if (long < 1e-6 || onlyApart && long > wanted) return
    APART.multiplyScalar(give * (long - wanted) / long / 2)
    a.add(APART)
    b.sub(APART)
  }

  function onDeck(p, before, dt) {
    LOCAL.copy(p).sub(ship.group.position).applyQuaternion(BACK)
    const under = floor + THICK - LOCAL.y
    if (under <= 0 || under > DECK.below || Math.abs(LOCAL.x) > DECK.x || Math.abs(LOCAL.z) > DECK.z) return
    p.addScaledVector(DECKUP, under)
    ARM.copy(p).setY(p.y - ship.y)
    CARRIED.crossVectors(ship.spin, ARM).setY(0).multiplyScalar(dt)
    p.x += (before.x + CARRIED.x - p.x) * 0.10
    p.z += (before.z + CARRIED.z - p.z) * 0.10
  }

  const TIED = new THREE.Vector3()
  function advance(dt) {
    waterFlow(0, 0, FLOW)
    at.forEach((p, i) => {
      const v = going[i], under = seenHeight(p.x, p.z) - p.y
      was[i].copy(p)
      v.y -= G * dt
      if (under > -THICK) {
        const held = 1 - Math.exp(-5 * dt)
        v.x += (FLOW.x - v.x) * held
        v.z += (FLOW.z - v.z) * held
        v.y += G * 1.25 * clamp(under / 0.03 + 0.5, 0, 1) * dt + (FLOW.y - v.y) * (1 - Math.exp(-9 * dt))
      }
      p.x += (v.x - ship.motion.x) * dt
      p.y += v.y * dt
      p.z += (v.z - ship.motion.z) * dt
    })
    for (let pass = 0; pass < PASSES; pass++) {
      if (anchor) at[0].copy(TIED)
      for (let i = 0; i < POINTS - 1; i++) link(at[i], at[i + 1], LINK, 1)
      for (let i = 0; i < POINTS - LOSES_ITS_CURL; i++) link(at[i], at[i + LOSES_ITS_CURL], LINK * LOSES_ITS_CURL * 0.78, 0.012, true)
      if (pass % 5 === 3) at.forEach((p, i) => onDeck(p, was[i], dt))
    }
    if (anchor) at[0].copy(TIED)
    at.forEach((p, i) => going[i].subVectors(p, was[i]).divideScalar(dt).add(FRAME.set(ship.motion.x, 0, ship.motion.z)).clampLength(0, 14))
  }

  function draw() {
    SIDE.set(0, 1, 0)
    for (let i = 0, o = 0; i < rings; i++) {
      const k = Math.min(Math.floor(i / SMOOTH), POINTS - 2), t = i / SMOOTH - k
      const a = at[Math.max(k - 1, 0)], b = at[k], c = at[k + 1], d = at[Math.min(k + 2, POINTS - 1)]
      for (const axis of ['x', 'y', 'z']) {
        const slack = 2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis], bend = 3 * (b[axis] - c[axis]) + d[axis] - a[axis], lead = c[axis] - a[axis]
        SPOT[axis] = b[axis] + 0.5 * t * (lead + t * (slack + t * bend))
        WAY[axis] = 0.5 * (lead + t * (2 * slack + 3 * t * bend))
      }
      WAY.normalize()
      SIDE.addScaledVector(WAY, -SIDE.dot(WAY))
      if (SIDE.lengthSq() < 1e-4) SIDE.set(WAY.y, WAY.z, WAY.x).addScaledVector(WAY, -(WAY.y * WAY.x + WAY.z * WAY.y + WAY.x * WAY.z))
      SIDE.normalize()
      OVER.crossVectors(WAY, SIDE)
      for (let j = 0; j <= SIDES; j++, o++) {
        const turn = 2 * Math.PI * j / SIDES
        ROUND.copy(SIDE).multiplyScalar(Math.cos(turn)).addScaledVector(OVER, Math.sin(turn)).toArray(normal, 3 * o)
        ROUND.multiplyScalar(THICK).add(SPOT).toArray(position, 3 * o)
      }
    }
    geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true
  }

  return {
    mesh,
    loosen({ group, was: carried, going: sliding }) {
      let turn = 0
      at.forEach((p, i) => {
        const inner = Math.floor(i / 9) % 2, r = 0.172 - 0.030 * inner - 0.006 * ((i * 7) % 5) / 5
        turn += LINK / r
        group.localToWorld(p.set(r * Math.cos(turn), -0.045 + 0.105 * i / POINTS, r * Math.sin(turn)))
        going[i].copy(sliding).applyQuaternion(ship.turn).add(carried)
      })
      mesh.visible = true
      draw()
    },
    slacken(upper, lower) {
      at.forEach((p, i) => {
        ship.group.localToWorld(p.lerpVectors(upper, lower, i / (POINTS - 1)))
        going[i].copy(ship.motion)
      })
      mesh.visible = true
    },
    stow() { mesh.visible = false },
    update(dt) {
      if (!mesh.visible) return
      BACK.copy(ship.turn).invert()
      DECKUP.set(0, 1, 0).applyQuaternion(ship.turn)
      if (anchor) anchor(TIED)
      const n = clamp(Math.ceil(dt / STEP), 1, 6)
      for (let i = 0; i < n; i++) advance(dt / n)
      draw()
      if (Math.hypot(at[0].x, at[0].z) > OUT_OF_SIGHT) mesh.visible = false
    },
  }
}
const APART = new THREE.Vector3(), LOCAL = new THREE.Vector3(), ARM = new THREE.Vector3(), CARRIED = new THREE.Vector3(), DECKUP = new THREE.Vector3(), FLOW = new THREE.Vector3(), FRAME = new THREE.Vector3()
const SPOT = new THREE.Vector3(), WAY = new THREE.Vector3(), SIDE = new THREE.Vector3(), OVER = new THREE.Vector3(), ROUND = new THREE.Vector3(), BACK = new THREE.Quaternion()
