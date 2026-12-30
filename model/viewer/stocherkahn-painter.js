import * as THREE from 'three'
import { createTube } from './rope-tube.js'
import { WIND, seenHeight, waterFlow, weather } from './sea.js'
import { breadth, sheerAt } from './stocherkahn-plan.js'

const { clamp } = THREE.MathUtils
const LINK = 0.026, THICK = 0.0065, STEP = 1 / 120, PASSES = 12, G = 9.81
const STEM = 4.95, BLOCK = { from: 4.895, to: 4.968, above: 0.016 }, FOREDECK = 4.05, STEPS_DOWN = 3.5, RING = new THREE.Vector3(4.986, sheerAt(STEM) - 0.138, 0)
const GRIPS = 0.8, FELT_WITHIN = 0.03, HARDEST = 30, DRAG = 0.086, SHELTERED = 0.03, STIFF_OVER = 4, SETTLES = 90, MOST_BELOW = 0.09, SIDE = 0.03, RUBBING = 0.026, SKIN = 0.034, TAIL = 0.34

const LEAD = [[4.983, -0.07, 0.010], [4.977, 0.008, 0.018], [4.960, 0.0225, 0.022], [4.915, 0.0225, 0.030], [4.892, 0.0180, 0.034], [4.878, -0.010, 0.036], [4.84, -0.0135, 0.040], [4.76, -0.0135, 0.050], [4.62, -0.0135, 0.085]]

/** the free end left over from the knot */
const knotted = () => Array.from({ length: Math.round(TAIL / LINK) + 1 }, (_, i) => new THREE.Vector3(RING.x + 0.012 * Math.min(i / 3, 1), RING.y - i * LINK, RING.z - 0.012 * Math.min(i / 2, 1)))

function laidOut() {
  const path = [RING, ...LEAD.map(([x, y, z]) => new THREE.Vector3(x, sheerAt(Math.min(x, STEM)) + y, z))]
  for (let i = 0; i <= 260; i++) {
    const a = 2 * Math.PI * 6.2 * i / 260, r = 0.150 - 0.0155 * a / (2 * Math.PI) + 0.006 * Math.sin(2.3 * a), x = 4.37 + 1.08 * r * Math.cos(a)
    path.push(new THREE.Vector3(x, sheerAt(x) - 0.020 + THICK, 0.02 + r * Math.sin(a)))
  }
  const line = new THREE.CatmullRomCurve3(path, false, 'centripetal')
  line.arcLengthDivisions = 1200
  return line.getSpacedPoints(Math.round(line.getLength() / LINK))
}

const keelAt = x => -0.10 + 0.40 * Math.max((x - 2) / 2.95, 0) ** 2.1

/** what a rope lands on at a spot inside the boat */
function footing(x, inboard) {
  if (x > BLOCK.from) return sheerAt(Math.min(x, STEM)) + BLOCK.above
  if (inboard < SIDE) return sheerAt(x)
  if (x > FOREDECK) return sheerAt(x) - 0.020
  return x > STEPS_DOWN ? 0.17 + 0.163 * (x - STEPS_DOWN) : Math.max(0.08 + 0.15 * (x - STEPS_DOWN), 0)
}

/** the bow line: knotted to the ring on the stem, the rest of it only lying coiled on the foredeck */
export function createPainter(model, drift, material) {
  const led = laidOut(), overTheStem = led.findIndex(p => p.x < BLOCK.from + 0.012), lines = [createLine(led, overTheStem, model, drift, material), createLine(knotted(), 1, model, drift, material)]
  return {
    lines,
    reset() { for (const line of lines) line.reset() },
    update(dt) { for (const line of lines) line.update(dt) },
  }
}

/** a rope with its first few points held fast, worked out in the boat's own frame */
function createLine(rest, fast, model, drift, material) {
  const at = rest.map(p => p.clone()), was = at.map(p => p.clone()), sunk = new Float32Array(at.length), resting = new Uint8Array(at.length), n = at.length
  const { mesh, draw } = createTube(at, material, { link: LINK, thick: THICK, lit: [0, 0], smooth: 2, sides: 8, lay: () => [0, 0, 0] })
  const bow = new THREE.Vector3(), bowWas = new THREE.Vector3(), going = new THREE.Vector3(), goingWas = new THREE.Vector3(), felt = new THREE.Vector3(), back = new THREE.Quaternion(), up = new THREE.Vector3(), pull = new THREE.Vector3(), air = new THREE.Vector3(), flow = new THREE.Vector3(), apart = new THREE.Vector3(), spot = new THREE.Vector3()
  let clock = 0, known = 0
  model.add(mesh)

  function link(a, b, wanted, give, onlyApart) {
    apart.subVectors(b, a)
    const long = apart.length()
    if (long < 1e-6 || onlyApart && long > wanted) return
    apart.multiplyScalar(give * (long - wanted) / long / 2)
    a.add(apart)
    b.sub(apart)
  }

  function grip(p, before, pressed) {
    const dx = p.x - before.x, dz = p.z - before.z, slid = Math.hypot(dx, dz), held = slid < 1e-7 ? 1 : Math.min(GRIPS * pressed / slid, 1)
    p.x -= dx * held
    p.z -= dz * held
  }

  function land(i) {
    const p = at[i], x = Math.min(p.x, STEM)
    if (p.x > BLOCK.to + THICK) return
    const wide = breadth(x, p.y), outward = wide + RUBBING + THICK - Math.abs(p.z), floor = footing(p.x, wide - Math.abs(p.z)) + THICK, under = floor - p.y, ahead = BLOCK.to + THICK - p.x
    if (under <= 0 || outward <= 0 || p.y < keelAt(x)) return
    if (under > MOST_BELOW && ahead < SKIN) p.x += ahead
    else if (under > MOST_BELOW && outward < 2 * SKIN) p.z += Math.sign(p.z || 1) * outward
    else {
      p.y = floor
      resting[i] = 1
      grip(p, was[i], under)
    }
  }

  function keepApart() {
    const least = 2 * THICK
    for (let i = 0; i < n; i++) for (let j = i + 4; j < n; j++) {
      const a = at[i], b = at[j], dx = b.x - a.x
      if (dx > least || dx < -least) { j += Math.max(Math.floor((Math.abs(dx) - least) / LINK) - 1, 0); continue }
      const dy = b.y - a.y, dz = b.z - a.z, d = dx * dx + dy * dy + dz * dz
      if (d < least * least) link(a, b, least, 0.6, true)
    }
  }

  function hold() { for (let i = 0; i < fast; i++) at[i].copy(rest[i]) }

  function advance(dt) {
    for (let i = fast; i < n; i++) {
      const p = at[i], before = was[i], vx = (p.x - before.x) / dt, vy = (p.y - before.y) / dt, vz = (p.z - before.z) / dt
      let ax = pull.x, ay = pull.y, az = pull.z
      const rx = air.x - vx, ry = air.y - vy, rz = air.z - vz, wind = Math.min(DRAG * (resting[i] ? SHELTERED : 1 + 0.5 * Math.sin(clock * 11 + i * 0.35)) * Math.hypot(rx, ry, rz), 6)
      ax += wind * rx; ay += wind * ry; az += wind * rz
      if (sunk[i] > -THICK) {
        const lift = 1.15 * G * clamp(sunk[i] / 0.03 + 0.5, 0, 1), held = (1 - Math.exp(-6 * dt)) / dt
        ax += up.x * lift + (flow.x - vx) * held; ay += up.y * lift + (flow.y - vy) * held; az += up.z * lift + (flow.z - vz) * held
      }
      before.copy(p)
      const speed = Math.hypot(vx, vy, vz), calm = Math.min(1, 12 / Math.max(speed, 1e-6))
      p.x += (vx * calm + ax * dt) * dt
      p.y += (vy * calm + ay * dt) * dt
      p.z += (vz * calm + az * dt) * dt
    }
    resting.fill(0)
    for (let pass = 0; pass < PASSES; pass++) {
      hold()
      for (let i = 0; i < n - 1; i++) link(at[i], at[i + 1], LINK, 1, false)
      for (let i = 0; i < n - STIFF_OVER; i++) link(at[i], at[i + STIFF_OVER], LINK * STIFF_OVER * 0.80, 0.03, true)
      if (pass === PASSES >> 1) keepApart()
      if (pass % 3 === 2) for (let i = fast; i < n; i++) land(i)
    }
    hold()
  }

  function feel(dt) {
    model.getWorldQuaternion(back).invert()
    model.localToWorld(bow.set(4.6, 0.7, 0))
    if (known && dt > 0) {
      going.subVectors(bow, bowWas).divideScalar(dt)
      going.x += drift.x
      going.z += drift.y
      apart.subVectors(going, goingWas).divideScalar(dt).clampLength(0, HARDEST)
      if (known > 1) felt.lerp(apart, 1 - Math.exp(-dt / FELT_WITHIN))
      goingWas.copy(going)
    }
    bowWas.copy(bow)
    known = Math.min(known + 1, 2)
    up.set(0, 1, 0).applyQuaternion(back)
    pull.set(-felt.x, -G - felt.y, -felt.z).applyQuaternion(back)
    air.set(WIND.x * weather.wind, 0, WIND.y * weather.wind).sub(going).applyQuaternion(back)
    waterFlow(0, 0, flow)
    flow.sub(going).applyQuaternion(back)
    for (let i = 0; i < n; i++) {
      model.localToWorld(spot.copy(at[i]))
      sunk[i] = spot.y > 6 ? -1 : seenHeight(spot.x, spot.z) - spot.y
    }
  }

  function reset() {
    rest.forEach((p, i) => { was[i].copy(at[i].copy(p)) })
    known = 0
    felt.set(0, 0, 0)
    going.set(0, 0, 0)
    goingWas.set(0, 0, 0)
    pull.set(0, -G, 0)
    air.set(0, 0, 0)
    sunk.fill(-1)
    for (let i = 0; i < SETTLES; i++) advance(STEP)
    draw()
  }

  reset()
  return {
    at, reset,
    update(dt) {
      if (dt <= 0) return
      clock += dt
      feel(dt)
      const steps = clamp(Math.ceil(dt / STEP), 1, 4)
      for (let i = 0; i < steps; i++) advance(Math.min(dt / steps, STEP * 1.5))
      draw()
    },
  }
}
