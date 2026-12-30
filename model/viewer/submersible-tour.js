const TIGHTEST = 8, SPACING = 1, LOOKS_AHEAD = 13, ARC = 15, STRIDE = 1, CHOICES = 17, KEEPS_CLEAR = 3.1, WARY = 2.2, REPLANS_EVERY = 0.25, LINGERS_WITHIN = [11, 24], EASED = 6, LOST = 14, BACKS_WITHIN = 8
const wrap = (v, n) => ((v % n) + n) % n, turned = a => Math.atan2(Math.sin(a), Math.cos(a))

/** the way round the sea floor, in metres from the middle of each sight and turned with it, joined by idle bends across the open ground */
const STOPS = [
  { sight: 0, by: [[-10, -1], [-5, 9], [6, 9.5]] }, { open: [74, 49] },
  { sight: 1, by: [[-8, -9], [3, -11], [10, -3]] }, { open: [141, 74] }, { open: [159, 92] },
  { sight: 4, by: [[19, -11], [21, 0], [14, 9], [3, 9.5], [-9, 9]] }, { open: [118, 121] }, { open: [95, 106] },
  { sight: 3, by: [[-2, 8]] }, { open: [59, 101] }, { open: [42, 113] },
  { sight: 2, by: [[-10, -6], [-10, 5], [-4, 11]] }, { open: [58, 162] }, { open: [41, 192] },
]

function spline(points, closing) {
  const n = points.length, at = i => { const k = Math.floor(i / n), [x, z] = points[wrap(i, n)]; return [x + k * closing[0], z + k * closing[1]] }, way = []
  for (let i = 0; i < n; i++) {
    const p = [at(i - 1), at(i), at(i + 1), at(i + 2)], t = [0]
    for (let k = 1; k < 4; k++) t.push(t[k - 1] + Math.sqrt(Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])))
    const steps = Math.ceil(Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]) / SPACING)
    for (let s = 0; s < steps; s++) {
      const u = t[1] + (t[2] - t[1]) * s / steps, mix = (a, b, from, to) => a.map((v, k) => (v * (to - u) + b[k] * (u - from)) / (to - from))
      const a = mix(p[0], p[1], t[0], t[1]), b = mix(p[1], p[2], t[1], t[2]), c = mix(p[2], p[3], t[2], t[3])
      way.push(mix(mix(a, b, t[0], t[2]), mix(b, c, t[1], t[3]), t[1], t[2]))
    }
  }
  return eased(eased(way, closing), closing)
}

function eased(way, closing) {
  const n = way.length, span = 2 * EASED + 1
  return way.map((_, i) => {
    const sum = [0, 0]
    for (let k = i - EASED; k <= i + EASED; k++) for (const axis of [0, 1]) sum[axis] += way[wrap(k, n)][axis] + Math.floor(k / n) * closing[axis]
    return sum.map(v => v / span)
  })
}

/** steers a slow boat round everything there is to see, always under way and never turning tighter than she would glide */
export function createTour(sights, solids, across) {
  const nearest = v => wrap(v + across / 2, across) - across / 2
  const points = STOPS.flatMap(({ sight, by, open }) => open ? [open] : by.map(([u, v]) => {
    const { x, z, turn = 0 } = sights[sight], c = Math.cos(turn), s = Math.sin(turn)
    return [x + u * c + v * s, z + v * c - u * s]
  }))
  const way = spline(points, [0, across]), n = way.length
  let along = -1, sense = 1, bend = 0, wanted = 0, since = Infinity, allowed = LOST, blocked = false

  const inOneBend = (x, z, heading) => [-1, 1].every(side => Math.hypot(x - side * TIGHTEST * Math.sin(heading), z - side * TIGHTEST * Math.cos(heading)) > 1.05 * TIGHTEST)

  const offsetTo = (i, x, z) => {
    const [a, b] = way[wrap(i, n)]
    return [nearest(a - x), nearest(b - z)]
  }

  function join(x, z, heading) {
    let least = Infinity
    way.forEach(([a, b], i) => {
      const [c, d] = way[(i + 3) % n], away = Math.hypot(nearest(a - x), nearest(b - z)), going = Math.atan2(-nearest(d - b), nearest(c - a))
      const seen = Math.atan2(-nearest(b - z), nearest(a - x))
      for (const way_ of [1, -1]) {
        const cost = away + 9 * Math.abs(turned(going + (way_ < 0 ? Math.PI : 0) - heading)) + 5 * Math.min(away / 6, 1) * Math.abs(turned(seen - heading)) + (inOneBend(...offsetTo(i + way_ * LOOKS_AHEAD, x, z), heading) ? 0 : 2 * Math.PI * TIGHTEST)
        if (cost < least) [least, along, sense, allowed] = [cost, i, way_, away + LOST]
      }
    })
  }

  const clearOf = (x, z) => solids.reduce((least, { x: a, z: b, r }) => Math.min(least, Math.hypot(nearest(a - x), nearest(b - z)) - r), Infinity)

  function follow(x, z) {
    let least = Infinity, next = along
    for (let k = -2; k <= 16; k++) {
      const i = wrap(along + k * sense, n), away = Math.hypot(nearest(way[i][0] - x), nearest(way[i][1] - z))
      if (away < least) [least, next] = [away, i]
    }
    along = next
    return least
  }

  /** the nearest stretch of the way she can reach in one bend, rather than one she would only circle round */
  function aimFor(x, z, heading) {
    let aim
    for (let ahead = LOOKS_AHEAD; ahead < 60; ahead += 3) {
      aim = offsetTo(along + sense * ahead, x, z)
      if (inOneBend(...aim, heading)) return aim
    }
    return aim
  }

  function plan(x, z, heading) {
    if (follow(x, z) > allowed) join(x, z, heading)
    const [ax, az] = aimFor(x, z, heading)
    let least = Infinity, tightest = 0
    for (let k = 0; k < CHOICES; k++) {
      const tried = (2 * k / (CHOICES - 1) - 1) / TIGHTEST
      let px = 0, pz = 0, h = heading, danger = 0, short = Infinity, curve = bend, pinch = Infinity
      for (let s = STRIDE; s <= ARC; s += STRIDE) {
        curve += (tried - curve) * 0.35
        h += curve * STRIDE
        px += Math.cos(h) * STRIDE
        pz -= Math.sin(h) * STRIDE
        const room = clearOf(x + px, z + pz) - KEEPS_CLEAR
        if (s <= BACKS_WITHIN) pinch = Math.min(pinch, room)
        if (room < WARY) danger += (WARY - room) ** 2 * (room < 0 ? 12 : 1) * (1.4 - s / ARC)
        short = Math.min(short, Math.hypot(ax - px, az - pz) + 0.1 * s)
      }
      const facing = Math.abs(turned(Math.atan2(-(az - pz), ax - px) - h)) * Math.min(Math.hypot(ax - px, az - pz) / 6, 1)
      const cost = short + 1.2 * facing + danger + 18 * Math.abs(tried - wanted) + 25 * Math.abs(tried)
      if (cost < least) [least, wanted, tightest] = [cost, tried, pinch]
    }
    blocked = tightest < (blocked ? 0 : -1)
  }

  return {
    way, clearOf,
    leave() { along = -1; bend = wanted = 0; since = Infinity; blocked = false },
    /** how sharply to bend, in radians a metre travelled */
    steer(dt, x, z, heading) {
      if (along < 0) join(x, z, heading)
      since += dt
      if (since > REPLANS_EVERY) {
        since = 0
        plan(x, z, heading)
      }
      bend += (wanted - bend) * (1 - Math.exp(-0.45 * dt))
      return bend
    },
    get blocked() { return blocked },
    /** 1 beside something worth looking at, 0 out on the open floor */
    interest(x, z) {
      const away = sights.reduce((least, sight) => Math.min(least, Math.hypot(nearest(sight.x - x), nearest(sight.z - z))), Infinity), t = Math.min(Math.max((LINGERS_WITHIN[1] - away) / (LINGERS_WITHIN[1] - LINGERS_WITHIN[0]), 0), 1)
      return t * t * (3 - 2 * t)
    },
  }
}
