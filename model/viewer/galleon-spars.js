import * as THREE from 'three'
import { MASTS, breadth, deckAt } from './galleon-plan.js'
import { seenHeight } from './sea.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const G = 9.81, STEP = 1 / 90, PASSES = 5, FASTEST = 24, RAIL = 1.12, TWIST = Math.PI / 2, COCKED = 0.87, YARD_AHEAD = 1.1, LOST_FROM_SIGHT = 230, NOWHERE = -600
/** how far a course yard is thrown round by a topmast landing on it */
export const KNOCKED_ROUND = 0.38
const YARD = 0.2, ROPE = 0.06, BULWARK = 0.35, KEEL = 5
const BUOYANT = 1.9, AWASH = 0.5, WATER_DRAG = 1.9, AIR_DRAG = 0.22, SLIDES = 2.6, KICKS_OFF_IN = 1.1, TOP_RADIUS = 1.25, SPARE = 0.24, STRAYS = 0.09, RESTS_ABOVE = 0.55

/** where each mast gives way: just above the doubling for a topmast, clear of the deck for a lower mast */
export const BREAKS = { fore: { low: 8.9, top: 16.0 }, main: { low: 6.9, top: 17.2 }, mizzen: { low: 12.9, top: 16.4 } }
const NAMES = Object.keys(BREAKS), HULL = 0
const TOPMAST_AHEAD = { fore: 0.51, main: 0.51, mizzen: 0.39 }, YARDS = { fore: [[12.4, 7.7], [20.9, 5.6], [27.0, 3.9]], main: [[13.3, 8.6], [22.8, 6.3], [29.6, 4.3]], mizzen: [[13.2, 5.4], [19.8, 4.3]] }

/** the length of mast that carries a place in the rig: 0 for the hull, 1 to 3 for lower masts, 4 to 6 for topmasts */
export const segmentOf = (mast, y) => y > BREAKS[mast].top ? NAMES.indexOf(mast) + 4 : y > BREAKS[mast].low ? NAMES.indexOf(mast) + 1 : HULL
export function segmentAt(x, y, z) {
  const mast = NAMES.find(name => Math.abs(x - MASTS[name].x - 0.2) < 1.7)
  return mast && Math.abs(z) < 1.6 ? segmentOf(mast, y) : HULL
}

const BUTT = v3(), TIP = v3(), HERE = v3(), FOOT = v3(), THERE = v3(), ALONG = v3(), SPEED = v3(), PUSH = v3(), UP = v3(0, 1, 0), TURN = new THREE.Quaternion(), ROLLED = new THREE.Quaternion(), SHIFT = new THREE.Matrix4()

/** moves a point on a rope out of the timbers: up onto the deck, or out past whichever side of the bulwark is nearer */
export function layOver(p) {
  const deck = deckAt(p.x), rail = deck + RAIL, wide = breadth(p.x, p.y)
  if (wide <= 0 || p.y > rail + ROPE || p.y < -5) return p
  const out = Math.abs(p.z), side = Math.sign(p.z) || 1, aside = wide + ROPE - out
  if (aside <= 0) return p
  if (p.y > deck + ROPE) {
    const inside = wide - BULWARK - out
    if (inside > 0) return p
    const above = rail + ROPE - p.y
    if (above < Math.min(aside, -inside)) p.y += above
    else p.z = side * (aside < -inside ? wide + ROPE : wide - BULWARK)
  } else if (aside < deck + ROPE - p.y) p.z = side * (wide + ROPE)
  else {
    p.y = deck + ROPE
    p.z = side * Math.min(out, wide - BULWARK)
  }
  return p
}

/** the shove that brings a ball at `p` out of the hull by the shortest way: aside, over the rail or, for wreckage adrift on one `side`, beneath the keel */
export function clearOfHull(p, radius, out, side = 0) {
  const rail = deckAt(p.x) + RAIL + radius, wide = breadth(p.x, p.y)
  out.set(0, 0, 0)
  if (wide <= 0 || p.y >= rail || p.y < -5) return out
  const aside = wide + radius - Math.abs(p.z), above = rail - p.y
  if (aside <= 0) return out
  if (side) {
    const across = wide + radius - side * p.z, below = p.y + KEEL + radius
    return below < Math.min(across, above) ? out.setY(-below) : across < above ? out.setZ(side * across) : out.setY(above)
  }
  return aside < above ? out.setZ(aside * (Math.sign(p.z) || 1)) : out.setY(above)
}

/** the shove from the nearest point of one spar to the nearest point of another, and how far apart they are */
function apart(a, b, c, d, out) {
  const along = P1.subVectors(b, a), other = P2.subVectors(d, c), gap = P3.subVectors(a, c), aa = along.dot(along), bb = other.dot(other), f = other.dot(gap), g = along.dot(gap), ab = along.dot(other), flat = aa * bb - ab * ab
  let s = flat > 1e-6 ? clamp((ab * f - g * bb) / flat, 0, 1) : 0.5, t = (ab * s + f) / bb
  if (t < 0 || t > 1) {
    t = clamp(t, 0, 1)
    s = clamp((ab * t - g) / aa, 0, 1)
  }
  return out.copy(gap).addScaledVector(along, s).addScaledVector(other, -t).length()
}
const P1 = v3(), P2 = v3(), P3 = v3()

class Length {
  constructor(name, part) {
    const x = MASTS[name].x + (part === 'top' ? TOPMAST_AHEAD[name] : 0), y = BREAKS[name][part]
    Object.assign(this, { name, part, at: v3(x, y, 0), whole: MASTS[name].truck - y, matrix: new THREE.Matrix4(), ends: [0, 1].map(() => ({ at: v3(), was: v3() })), segment: NAMES.indexOf(name) + (part === 'top' ? 4 : 1) })
    const head = MASTS[name].top - y, poles = part === 'top' ? [[0, 0, this.whole]] : [[0, 0, head + 1.7], [TOPMAST_AHEAD[name], head, this.whole]]
    this.feelers = [...Array.from({ length: Math.ceil(this.whole / 0.9) }, (_, k) => 0.9 * (k + 0.5)).flatMap(high => poles.filter(([, from, to]) => high >= from && high <= to).map(([ahead]) => [ahead, high, 0, 0.3]))]
    this.feelers.push([poles.at(-1)[0], this.whole + 0.1, 0, 0.2])
    for (const [high, half] of YARDS[name]) if (high > y) for (let share = -1; share < 1.01; share += 0.1) this.feelers.push([YARD_AHEAD + MASTS[name].x - x, high - y, share * half, 0.22])
    if (part === 'low') for (const high of [-0.1, 0.8]) for (let k = 0; k < 12; k++) this.feelers.push([1.22 * Math.cos(k * Math.PI / 6), MASTS[name].top + high - y, 1.22 * Math.sin(k * Math.PI / 6), 0.1])
    this.spars = [...poles.map(([ahead, from, to]) => [[ahead, from, 0], [ahead, to, 0], 0.26]), ...YARDS[name].filter(([high]) => high > y).map(([high, half]) => [[1.1, high - y, -half], [1.1, high - y, half], YARD])]
    const platform = head + 0.3
    if (part === 'low') for (const rim of [-1, 1]) this.spars.push([[-0.7, platform, rim], [0.7, platform, rim], 0.4], [[rim, platform, -0.7], [rim, platform, 0.7], 0.4])
    this.bones = this.spars.map(([, , radius]) => ({ a: v3(), b: v3(), radius }))
    this.raise()
  }

  /** where this length's spars lie, as straight lines in the ship */
  lie(brace) {
    const { cock, at, matrix, long, fallen } = this, swing = fallen ? 0 : this.knocked ? KNOCKED_ROUND * this.knocked : -brace, c = Math.cos(swing), s = Math.sin(swing)
    this.bones.forEach((bone, i) => {
      const [from, to] = this.spars[i], yard = bone.radius === YARD ? 1 : 0
      bone.off = from[1] > long
      for (const [end, [ahead, along, across]] of [[bone.a, from], [bone.b, to]]) {
        const wide = across * (yard ? Math.cos(cock) : 1), high = at.y + Math.min(along, long) + yard * across * Math.sin(cock)
        if (yard) end.set(MASTS[this.name].x + c * YARD_AHEAD + s * wide, high, c * wide - s * YARD_AHEAD)
        else end.set(at.x + ahead, high, wide)
        end.applyMatrix4(matrix)
      }
    })
    return this.bones
  }

  /** a hanging length swings from its butt, so only its far end gives way */
  swingBy(by) {
    this.ends[1].at.add(by)
    this.ends[1].was.addScaledVector(by, 0.8)
  }

  shift(by) {
    for (const end of this.ends) {
      end.at.add(by)
      end.was.addScaledVector(by, 0.8)
    }
  }

  raise() {
    Object.assign(this, { fallen: false, free: false, gone: false, side: 1, age: 0, lean: 0, cock: 0, twist: 0, wet: 0, long: this.whole })
    this.matrix.identity()
  }

  topple(boat, side, long = this.whole) {
    Object.assign(this, { fallen: true, side, long })
    this.ends.forEach((end, i) => {
      boat.localToWorld(end.at.set(this.at.x, this.at.y + i * this.long, 0))
      end.was.copy(end.at)
    })
    const [, tip] = this.ends
    boat.getWorldQuaternion(TURN)
    tip.was.addScaledVector(HERE.set(0, 0, side).applyQuaternion(TURN), -1.6 * STEP)
  }

  /** a topmast slips off its stump and hangs outside the platform below, while a lower mast stays hinged on its splinters */
  footing(out) {
    const slid = clamp(this.age / KICKS_OFF_IN, 0, 1), { top } = MASTS[this.name]
    if (this.part === 'low') return out.copy(this.at).add(FOOT.set(0, RESTS_ABOVE, 0.3 * this.side).multiplyScalar(slid))
    return out.set(this.at.x - 1.9 * smoothstep(slid, 0, 0.6), lerp(this.at.y + 0.3 * smoothstep(slid, 0, 0.3), top - 0.15, smoothstep(slid, 0.62, 1)), this.side * (TOP_RADIUS + 0.45) * smoothstep(slid, 0, 0.6))
  }

  drift(end, dt, ship) {
    const speed = SPEED.subVectors(end.at, end.was).divideScalar(dt), depth = seenHeight(end.at.x, end.at.z) - end.at.y
    speed.y -= G * dt
    if (depth > 0) {
      speed.y += G * BUOYANT * Math.min(depth / AWASH, 1) * dt
      const grip = 1 - Math.exp(-WATER_DRAG * dt)
      speed.x += (-ship.velocity.x - speed.x) * grip
      speed.y -= speed.y * grip
      speed.z += (-ship.velocity.y - speed.z) * grip
    } else speed.multiplyScalar(Math.exp(-AIR_DRAG * dt))
    end.was.copy(end.at)
    end.at.addScaledVector(speed.clampLength(0, FASTEST), dt)
    return depth > 0 ? 1 : 0
  }

  place(butt, tip) {
    ALONG.subVectors(tip, butt).normalize()
    this.lean = Math.acos(clamp(ALONG.y, -1, 1))
    const fallen = smoothstep(this.lean, 0.35, 1.35)
    this.twist = TWIST * this.side * fallen
    this.cock = COCKED * this.side * fallen
    TURN.setFromUnitVectors(UP, ALONG).multiply(ROLLED.setFromAxisAngle(UP, this.twist))
    this.matrix.makeRotationFromQuaternion(TURN).setPosition(butt).multiply(SHIFT.makeTranslation(-this.at.x, -this.at.y, -this.at.z))
  }

  /** where a feeler touches, allowing for the way the yards hang once the mast is down */
  feel([ahead, along, across, radius], out) {
    out.set(this.at.x + ahead, this.at.y + along + across * Math.sin(this.cock) * (radius === 0.22 ? 1 : 0), across * (radius === 0.22 ? Math.cos(this.cock) : 1)).applyMatrix4(this.matrix)
    return radius
  }

  /** the side of the ship on which this length floats, once it is adrift */
  adriftOn() { return this.free ? Math.sign(HERE.set(this.at.x, this.at.y + this.long / 2, 0).applyMatrix4(this.matrix).z) || 1 : 0 }

  /** the deepest any part of this length lies in the hull, as the shove that frees it */
  sunkIn(out) {
    const side = this.adriftOn()
    out.set(0, 0, 0)
    for (const feeler of this.feelers) {
      if (feeler[1] > this.long + 0.2) continue
      clearOfHull(HERE, this.feel(feeler, HERE) + SPARE, THERE, side)
      if (THERE.lengthSq() > out.lengthSq()) out.copy(THERE)
    }
    return out
  }

  step(dt, ship, tell) {
    const { ends: [butt, tip], side } = this, boat = ship.group
    this.age += dt
    this.wet = this.drift(tip, dt, ship)
    if (this.free) this.drift(butt, dt, ship)
    const a = (butt.now ??= v3()).copy(butt.at), b = tip.now ??= v3()
    boat.worldToLocal(a)
    boat.worldToLocal(b.copy(tip.at))
    if (this.free) {
      const inboard = Math.abs(a.z) < breadth(a.x, a.y) + 0.8 && a.y < deckAt(a.x) + 9
      if (inboard) {
        a.z += side * SLIDES * dt
        a.y = Math.max(a.y, deckAt(a.x) + RAIL + 0.4)
      }
    } else this.footing(a)
    const { long } = this
    let hardest = 0
    const astray = STRAYS * long
    for (let pass = 0; pass < PASSES; pass++) {
      if (!this.free) b.x = clamp(b.x, a.x - astray, a.x + (this.part === 'top' ? 0 : astray))
      ALONG.subVectors(b, a)
      const short = ALONG.length() - long
      ALONG.normalize()
      b.addScaledVector(ALONG, -short * (this.free ? 0.5 : 1))
      if (this.free) a.addScaledVector(ALONG, short * 0.5)
      this.place(a, b)
      const floats = this.adriftOn()
      let push = 0, share = 1
      PUSH.set(0, 0, 0)
      for (const feeler of this.feelers) {
        if (feeler[1] > this.long + 0.2) continue
        clearOfHull(HERE, this.feel(feeler, HERE) + SPARE, THERE, floats)
        const far = THERE.length() / Math.max(feeler[1] / this.long, 0.15)
        if (far > push) push = far, share = feeler[1] / this.long, PUSH.copy(THERE)
      }
      if (!push) continue
      if (this.free) {
        a.add(PUSH)
        b.add(PUSH)
      } else b.addScaledVector(PUSH, 1 / Math.max(share, 0.15))
      hardest = Math.max(hardest, push)
    }
    ALONG.subVectors(b, a).normalize()
    b.copy(a).addScaledVector(ALONG, long)
    this.place(a, b)
    if (hardest > 0.004) {
      const struck = hardest / dt
      tell(this, clamp(struck / 9, 0, 1), side)
    }
    for (const [end, now] of [[butt, a], [tip, b]]) {
      boat.localToWorld(now)
      if (hardest) {
        SPEED.subVectors(now, end.at)
        end.was.addScaledVector(SPEED, 0.85)
        end.was.lerp(now, 0.10)
      }
      if (!this.free && end === butt) end.was.copy(now)
      end.at.copy(now)
    }
    if (this.free && Math.hypot(butt.at.x, butt.at.z) > LOST_FROM_SIGHT) this.vanish()
  }

  sit(boat) { this.place(boat.worldToLocal(BUTT.copy(this.ends[0].at)), boat.worldToLocal(TIP.copy(this.ends[1].at))) }

  vanish() {
    this.gone = true
    this.matrix.makeTranslation(0, NOWHERE, 0)
  }
}

export function createSpars(ship) {
  const lengths = NAMES.flatMap(name => ['low', 'top'].map(part => new Length(name, part))), of = (name, part) => lengths.find(l => l.name === name && l.part === part)
  const whole = new THREE.Matrix4(), matrices = [whole, ...NAMES.map(name => of(name, 'low').matrix), ...NAMES.map(() => new THREE.Matrix4())]
  const carrier = segment => {
    if (!segment) return null
    const name = NAMES[(segment - 1) % 3], low = of(name, 'low'), top = of(name, 'top')
    return segment > 3 && top.fallen ? top : low.fallen ? low : null
  }
  /** the side a topmast has come down on while the yard below it still stands, or 0 */
  const knocks = name => of(name, 'top').fallen && !of(name, 'low').fallen && !of(name, 'top').gone ? of(name, 'top').side : 0
  let left = 0
  const stumps = NAMES.map(name => ({ a: v3(MASTS[name].x, deckAt(MASTS[name].x), 0), b: v3(), radius: 0.4 })), turn = new THREE.Quaternion(), shove = v3()

  /** keeps floating wreckage from passing through other wreckage and through whatever still stands */
  function jostle() {
    const down = lengths.filter(l => l.fallen && !l.gone && l.age > KICKS_OFF_IN)
    if (!down.length) return
    for (const name of NAMES) of(name, 'low').knocked = knocks(name)
    const solid = lengths.filter(l => !l.gone && (l.fallen || l.part === 'low'))
    ship.group.getWorldQuaternion(turn)
    NAMES.forEach((name, i) => stumps[i].b.set(MASTS[name].x, of(name, 'low').fallen ? BREAKS[name].low : of(name, 'top').fallen ? BREAKS[name].top : MASTS[name].truck, 0))
    for (let pass = 0; pass < 8; pass++) for (const one of down) {
      for (const other of [...solid, null]) {
        if (one === other || !one.free && (!other || other.free || other.name === one.name && other.fallen) || one.free && other?.free && lengths.indexOf(other) < lengths.indexOf(one)) continue
        const share = other?.free ? 0.5 : 1
        for (const bone of one.lie(ship.brace)) for (const against of other ? other.lie(ship.brace) : stumps) {
          if (bone.off || against.off || one.free && !other?.fallen && one.age < 3) continue
          if (!one.free && other.name === one.name && against.radius !== YARD) continue
          const near = apart(bone.a, bone.b, against.a, against.b, shove), deep = bone.radius + against.radius + 0.25 - near
          if (deep <= 0) continue
          shove.multiplyScalar(Math.min(deep, 0.4) / Math.max(near, 1e-3)).applyQuaternion(turn)
          if (one.free) one.shift(HERE.copy(shove).multiplyScalar(share))
          else one.swingBy(shove)
          if (other?.free) other.shift(HERE.copy(shove).multiplyScalar(-0.5))
          one.sit(ship.group)
          if (other?.free) other.sit(ship.group)
        }
      }
      if (one.sunkIn(shove).lengthSq() > 0) {
        shove.applyQuaternion(turn)
        if (one.free) one.shift(shove)
        else one.swingBy(shove)
        one.sit(ship.group)
      }
    }
  }
  return {
    matrices, lengths, carrier,
    knocks,
    get broken() { return lengths.some(l => l.fallen) },
    breakAt(name, part, out) { return ship.group.localToWorld(out.copy(of(name, part).at)) },
    topple(name, part) {
      const top = of(name, 'top')
      if (part === 'low' && top.fallen) top.free = true
      if (part === 'top') of(name, 'low').long = BREAKS[name].top - BREAKS[name].low
      of(name, part).topple(ship.group, Math.sign(ship.roll.value) || 1, part === 'low' && top.fallen ? BREAKS[name].top - BREAKS[name].low : undefined)
    },
    raise() { for (const l of [...lengths]) l.raise(); for (const m of matrices) m.identity() },
    update(dt, masts, tell) {
      if (!this.broken || !(dt > 0)) return
      left = Math.min(left + dt, 0.12)
      const steps = Math.floor(left / STEP)
      left -= steps * STEP
      ship.group.updateMatrixWorld()
      for (const l of lengths) {
        if (!l.fallen || l.gone) continue
        l.free ||= masts[l.name][l.part].free
        for (let i = 0; i < steps; i++) if (!l.gone) l.step(STEP, ship, tell)
        if (!l.gone) l.sit(ship.group)
      }
      jostle()
      NAMES.forEach((name, i) => matrices[4 + i].copy((of(name, 'top').fallen ? of(name, 'top') : of(name, 'low')).matrix))
    },
  }
}
