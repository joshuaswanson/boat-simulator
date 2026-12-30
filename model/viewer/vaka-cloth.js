import { weather } from './sea.js'

export const COLUMNS = 17, ROWS = 19, FOOT = 0.55, LUFF = 9.7, REACH = 6.5, CLIMB = 6.5
const STEP = 1 / 120, MOST_STEPS = 5, ROUNDS = 6, G = 9.81, PUSH = 0.60, HEFT = 1.25, HARDEST = 150, SCOOP = 0.44, SLACK = 1.045, SHUT = 0.035
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t

/** the two spars of an open crab claw in its own plane: `out` from the mast and `up` from the foot where they meet, s running from 0 there to 1 at the tips */
export const luffAt = s => [0.20 + 0.12 * s - 0.55 * Math.max(s - 0.86, 0) ** 1.5, LUFF * s]
const boomOpen = s => [0.20 + REACH * s ** 0.86, CLIMB * (0.16 * s + 0.84 * s ** 1.9)]
export function boomAt(s, open) {
  const [a, b] = boomOpen(s), lean = Math.atan2(a - 0.2, b + 1e-6), far = Math.hypot(a - 0.2, b), way = lerp(SHUT, lean, open)
  return [0.2 + 0.16 * (1 - open) * Math.min(s * 8, 1) + far * Math.sin(way), far * Math.cos(way)]
}
/** the leech between the tips is scooped, so the rows sag towards the foot in the middle of the sail */
export const spotAt = (r, c, open) => {
  const t = c / (COLUMNS - 1), s = lerp(0.045, 1, r / (ROWS - 1)) * (1 - SCOOP * (4 * t * (1 - t)) ** 0.8 * (r / (ROWS - 1)) ** 1.4), [a, b] = luffAt(s), [x, y] = boomAt(s, open)
  return [lerp(a, x, t), lerp(b, y, t)]
}

export class ClawCloth {
  constructor(size) {
    const n = COLUMNS * ROWS, at = (c, r) => r * COLUMNS + c
    Object.assign(this, { size, p: new Float64Array(n * 3), was: new Float64Array(n * 3), force: new Float64Array(n * 3), swing: 0.5, open: 1, owed: 0, time: 9 * size, fresh: true, links: [] })
    const flat = Array.from({ length: n }, (_, i) => spotAt(Math.floor(i / COLUMNS), i % COLUMNS, 1).map(v => v * size)), join = (a, b, kind, stiff) => this.links.push([a, b, kind, stiff, Math.hypot(flat[a][0] - flat[b][0], flat[a][1] - flat[b][1]) * SLACK])
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLUMNS; c++) {
      if (c + 1 < COLUMNS) join(at(c, r), at(c + 1, r), 0, 1)
      if (r + 1 < ROWS) join(at(c, r), at(c, r + 1), 1, 1)
      if (c + 1 < COLUMNS && r + 1 < ROWS) { join(at(c, r), at(c + 1, r + 1), 0, 0.2); join(at(c + 1, r), at(c, r + 1), 0, 0.2) }
      if (c + 2 < COLUMNS) join(at(c, r), at(c + 2, r), 2, 0.05)
      if (r + 2 < ROWS) join(at(c, r), at(c, r + 2), 3, 0.05)
    }
    this.pinned = Uint8Array.from({ length: n }, (_, i) => i < COLUMNS || i % COLUMNS === 0 || i % COLUMNS === COLUMNS - 1 ? 1 : 0)
  }

  /** boats' own axes from the sail's plane, which swings about the mast */
  place([out, up], to, i) {
    to[i] = -Math.cos(this.swing) * out
    to[i + 1] = up
    to[i + 2] = Math.sin(this.swing) * out
  }

  trim(wind, set, side, dt) {
    const from = Math.atan2(wind[2], -wind[0]), wanted = Math.sign(from || side) * clamp((Math.abs(from) - 0.60) * 0.62, 0.10, 1.40)
    this.swing = this.fresh ? wanted : this.swing + clamp(wanted - this.swing, -0.7 * dt, 0.7 * dt)
    this.open = this.fresh ? set : this.open + clamp(set - this.open, -0.25 * dt, 0.25 * dt)
  }

  pin() {
    const { p, pinned, size, open } = this, spot = this.spot ??= Float64Array.from({ length: COLUMNS * ROWS * 2 })
    if (this.laid !== open) {
      for (let i = 0; i < pinned.length; i++) if (pinned[i] || this.fresh) {
        const at = spotAt(Math.floor(i / COLUMNS), i % COLUMNS, open)
        spot[2 * i] = at[0] * size
        spot[2 * i + 1] = at[1] * size + FOOT
      }
      this.laid = open
    }
    for (let i = 0; i < pinned.length; i++) if (pinned[i] || this.fresh) this.place([spot[2 * i], spot[2 * i + 1]], p, 3 * i)
  }

  press(ship, up, wind) {
    const { p, was, force, pinned } = this, wet = 1 + 0.4 * this.soaked, loose = 0.05 + 0.24 * ship.flog
    for (let r = 1; r < ROWS; r++) for (let c = 1; c < COLUMNS - 1; c++) {
      const i = (r * COLUMNS + c) * 3
      if (pinned[i / 3]) continue
      const d = r < ROWS - 1 ? i + COLUMNS * 3 : i, u = i - COLUMNS * 3, ax = p[i + 3] - p[i - 3], ay = p[i + 4] - p[i - 2], az = p[i + 5] - p[i - 1], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2]
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
      const long = Math.hypot(nx, ny, nz) || 1
      nx /= long; ny /= long; nz /= long
      const eddy = Math.sin(6.3 * this.time - 1.1 * p[i] - 0.8 * p[i + 2] + 0.6 * p[i + 1]) + 0.6 * Math.sin(11.1 * this.time - 1.8 * p[i + 1] - 1.5 * p[i] + 2), edge = 1 + 1.6 * Math.max(r / (ROWS - 1) - 0.8, 0)
      const wx = wind[0] + wind[2] * loose * eddy * edge, wz = wind[2] - wind[0] * loose * eddy * edge, vx = wx - (p[i] - was[i]) / STEP, vy = wind[1] - (p[i + 1] - was[i + 1]) / STEP, vz = wz - (p[i + 2] - was[i + 2]) / STEP
      const through = vx * nx + vy * ny + vz * nz, hard = clamp(PUSH * through * Math.abs(through) / (HEFT * wet), -HARDEST, HARDEST)
      force[i] = nx * hard + 0.08 * vx - G * up.x
      force[i + 1] = ny * hard + 0.08 * vy - G * up.y
      force[i + 2] = nz * hard + 0.08 * vz - G * up.z
    }
  }

  pull() {
    const { p, pinned } = this, narrow = lerp(0.10, 1, this.open)
    for (const [a, b, kind, stiff, rest] of this.links) {
      if (pinned[a] && pinned[b]) continue
      const i = a * 3, j = b * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], long = Math.sqrt(x * x + y * y + z * z) || 1e-6, off = long - rest * (kind === 1 || kind === 3 ? 1 : narrow)
      if (off < 0 && kind < 2) continue
      const push = off / long * stiff * 0.5, sa = pinned[a] ? 0 : pinned[b] ? 2 * push : push, sb = pinned[b] ? 0 : pinned[a] ? 2 * push : push
      p[i] += x * sa; p[i + 1] += y * sa; p[i + 2] += z * sa
      p[j] -= x * sb; p[j + 1] -= y * sb; p[j + 2] -= z * sb
    }
  }

  update(dt, ship, up, wind, set, wet, still) {
    this.soaked = wet
    if (!still) this.trim(wind, set, ship.side, dt)
    this.pin()
    if (this.fresh) this.was.set(this.p)
    this.owed = this.fresh ? 0 : Math.min(this.owed + dt, STEP * MOST_STEPS)
    this.fresh = false
    const { p, was, force, pinned } = this, kept = 0.993 - 0.01 * (weather.force > 9)
    for (; this.owed >= STEP; this.owed -= STEP) {
      this.time += STEP
      this.press(ship, up, wind)
      for (let i = 0; i < p.length; i++) {
        if (pinned[Math.floor(i / 3)]) { was[i] = p[i]; continue }
        const v = clamp((p[i] - was[i]) * kept, -0.15, 0.15)
        was[i] = p[i]
        p[i] += v + force[i] * STEP * STEP
      }
      for (let k = 0; k < ROUNDS; k++) this.pull()
    }
  }
}
