import { MAST } from './longship-plan.js'
import { WIND, weather } from './sea.js'

export const COLUMNS = 25, ROWS = 17, WIDE = 11.4, FOOT_WIDE = 12.0, DROP = 8.1
const G = 9.81, STEP = 1 / 120, MOST_STEPS = 5, ROUNDS = 7, FOOT_CLEAR = 3.05, OFF_MAST = 0.27, PUSH = 0.72, HEFT = 1.0, HARDEST = 190, STOWED_AT = 3.35
const BRACED_IN = 1.0, ALONGSHIPS = 1.42, FAIRLEAD = { fore: [9.2, 1.95], aft: [-7.2, 1.55] }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

export class Cloth {
  constructor() {
    const n = COLUMNS * ROWS
    this.p = new Float64Array(n * 3)
    this.was = new Float64Array(n * 3)
    this.force = new Float64Array(n * 3)
    this.brace = 0
    this.owed = 0
    this.time = 0
    this.yard = { x: 0, y: 0, z: 0, ax: 0, az: 1 }
    this.links = []
    const at = (c, r) => r * COLUMNS + c
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLUMNS; c++) {
      if (c + 1 < COLUMNS) this.links.push([at(c, r), at(c + 1, r), 0, 1, r / (ROWS - 1)])
      if (r + 1 < ROWS) this.links.push([at(c, r), at(c, r + 1), 1, c === 0 || c === COLUMNS - 1 ? 1 : 0.95, 0])
      if (c + 1 < COLUMNS && r + 1 < ROWS) this.links.push([at(c, r), at(c + 1, r + 1), 2, 0.16, r / (ROWS - 1)], [at(c + 1, r), at(c, r + 1), 2, 0.16, r / (ROWS - 1)])
      if (c + 2 < COLUMNS) this.links.push([at(c, r), at(c + 2, r), 3, 0.05, r / (ROWS - 1)])
      if (r + 2 < ROWS) this.links.push([at(c, r), at(c, r + 2), 4, 0.05, 0])
    }
    this.fresh = true
  }

  swing(ship, wx, wz, dt) {
    const set = ease(ship.canvas, 0.02, 0.30), trimmed = clamp(Math.atan2(wz, wx) / 2, -BRACED_IN, BRACED_IN), sharp = Math.abs(Math.atan2(wz, wx)) > 2.6 ? Math.sign(ship.side || 1) * BRACED_IN : trimmed
    const wanted = lerp(-ALONGSHIPS, -sharp, set)
    this.brace = this.fresh ? wanted : this.brace + clamp(wanted - this.brace, -0.30 * dt, 0.30 * dt)
    this.set = set
    this.fraction = Math.max(ship.canvas, 0.05)
    const b = this.brace, nx = Math.cos(b), nz = -Math.sin(b)
    Object.assign(this.yard, { x: MAST.x - 0.05 + nx * OFF_MAST, y: lerp(STOWED_AT, FOOT_CLEAR + DROP * this.fraction, set), z: nz * OFF_MAST, ax: Math.sin(b), az: Math.cos(b), nx, nz })
  }

  hang() {
    const { p, was, yard } = this
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLUMNS; c++) {
      const i = (r * COLUMNS + c) * 3, along = (c / (COLUMNS - 1) - 0.5) * lerp(WIDE, FOOT_WIDE, r / (ROWS - 1)), down = r / (ROWS - 1), belly = 1.3 * this.fraction * Math.sin(Math.PI * down) * Math.cos(Math.PI * (c / (COLUMNS - 1) - 0.5))
      p[i] = yard.x + yard.ax * along + yard.nx * belly
      p[i + 1] = yard.y - 0.09 - DROP * this.fraction * down
      p[i + 2] = yard.z + yard.az * along + yard.nz * belly
    }
    was.set(p)
  }

  lead(ship) {
    const { yard } = this, starboardForward = yard.ax > 0, slack = lerp(4.5, 0, ease(ship.power, 0, 0.75)) + 0.9 * ease(Math.abs(this.brace), 0.6, 0)
    return [0, COLUMNS - 1].map(c => {
      const z = c ? 1 : -1, forward = c ? starboardForward : !starboardForward, square = 1 - ease(Math.abs(yard.ax), 0.1, 0.5)
      const along = z * FOOT_WIDE / 2, x = yard.x + yard.ax * along, side = yard.z + yard.az * along
      const [fx, fy] = FAIRLEAD.fore, [ax, ay] = FAIRLEAD.aft, fore = [fx, fy, z * 1.05], aft = [ax, ay, z * 1.60]
      const spot = [clamp(x, -8, 9), FOOT_CLEAR - 0.15, clamp(side, -3.6, 3.6)]
      return { i: (ROWS - 1) * COLUMNS + c, forward, fore, aft, spot, reach: slack + 0.35 + 0.9 * square }
    })
  }

  press(ship, up, wind) {
    const { p, was, force } = this, wet = 1 + 0.35 * this.soaked
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLUMNS; c++) {
      const i = (r * COLUMNS + c) * 3, l = c ? i - 3 : i, q = c < COLUMNS - 1 ? i + 3 : i, u = r ? i - COLUMNS * 3 : i, d = r < ROWS - 1 ? i + COLUMNS * 3 : i
      const ax = p[q] - p[l], ay = p[q + 1] - p[l + 1], az = p[q + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2]
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
      const long = Math.hypot(nx, ny, nz) || 1
      nx /= long; ny /= long; nz /= long
      const eddy = Math.sin(6.1 * this.time - 0.9 * p[i] - 0.7 * p[i + 2] + 0.55 * p[i + 1]) + 0.6 * Math.sin(10.7 * this.time - 1.9 * p[i + 2] - 1.4 * p[i] + 2), aloft = 0.86 + 0.02 * p[i + 1], unsteady = 0.05 + 0.20 * ship.flog
      const wx = wind[0] * aloft + wind[2] * unsteady * eddy, wy = wind[1], wz = wind[2] * aloft - wind[0] * unsteady * eddy
      const vx = wx - (p[i] - was[i]) / STEP, vy = wy - (p[i + 1] - was[i + 1]) / STEP, vz = wz - (p[i + 2] - was[i + 2]) / STEP
      const through = vx * nx + vy * ny + vz * nz, hard = clamp(PUSH * through * Math.abs(through) / (HEFT * wet), -HARDEST, HARDEST)
      force[i] = nx * hard + 0.10 * vx - G * up.x
      force[i + 1] = ny * hard + 0.10 * vy - G * up.y
      force[i + 2] = nz * hard + 0.10 * vz - G * up.z
    }
  }

  hold(corners) {
    const { p, yard } = this
    for (let c = 0; c < COLUMNS; c++) {
      const along = (c / (COLUMNS - 1) - 0.5) * WIDE, i = c * 3
      p[i] = yard.x + yard.ax * along + yard.nx * 0.02
      p[i + 1] = yard.y - 0.10
      p[i + 2] = yard.z + yard.az * along + yard.nz * 0.02
    }
    for (const { i, spot, reach } of corners) {
      const dx = p[i * 3] - spot[0], dy = p[i * 3 + 1] - spot[1], dz = p[i * 3 + 2] - spot[2], far = Math.hypot(dx, dy, dz)
      if (far <= reach) continue
      const back = 1 - reach / far
      p[i * 3] -= dx * back
      p[i * 3 + 1] -= dy * back
      p[i * 3 + 2] -= dz * back
    }
  }

  pull() {
    const { p } = this, dx0 = WIDE / (COLUMNS - 1), wider = FOOT_WIDE / WIDE - 1, dy0 = DROP * this.fraction / (ROWS - 1)
    for (const [a, b, kind, stiff, down] of this.links) {
      const i = a * 3, j = b * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], long = Math.sqrt(x * x + y * y + z * z) || 1e-6, wide = dx0 * (1 + wider * down)
      const rest = kind === 0 ? wide * 1.035 : kind === 1 ? dy0 * 1.02 : kind === 2 ? Math.hypot(wide, dy0) * 1.03 : kind === 3 ? wide * 2 : dy0 * 2
      const off = long - rest
      if (off < 0 && kind < 3) continue
      const push = off / long * stiff * 0.5, headA = a < COLUMNS, headB = b < COLUMNS, sa = headA ? 0 : headB ? 2 * push : push, sb = headB ? 0 : headA ? 2 * push : push
      p[i] += x * sa; p[i + 1] += y * sa; p[i + 2] += z * sa
      p[j] -= x * sb; p[j + 1] -= y * sb; p[j + 2] -= z * sb
    }
  }

  clearMast() {
    const { p, yard } = this
    for (let i = COLUMNS * 3; i < p.length; i += 3) {
      const x = p[i] - MAST.x, z = p[i + 2], along = x * yard.ax + z * yard.az, off = x * yard.nx + z * yard.nz
      if (Math.abs(along) < 0.45 && off < 0.17) {
        const push = (0.17 - off) * (1 - Math.abs(along) / 0.6)
        p[i] += yard.nx * push
        p[i + 2] += yard.nz * push
      }
    }
  }

  update(dt, ship, up, wet) {
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), wx = WIND.x * weather.wind - ship.velocity.x, wz = WIND.y * weather.wind - ship.velocity.y, gust = 1 + 0.16 * ship.gust
    const wind = [(wx * c - wz * s) * gust, -ship.heave.speed, (wx * s + wz * c) * gust]
    this.soaked = wet
    this.swing(ship, wind[0], wind[2], dt)
    if (this.fresh) this.hang()
    const corners = this.corners = this.lead(ship)
    this.owed = Math.min(this.owed + dt, STEP * MOST_STEPS)
    if (this.fresh) this.owed = 0
    this.fresh = false
    const { p, was, force } = this
    for (; this.owed >= STEP; this.owed -= STEP) {
      this.time += STEP
      this.press(ship, up, wind)
      for (let i = 0; i < p.length; i++) {
        const v = clamp((p[i] - was[i]) * 0.994, -0.16, 0.16)
        was[i] = p[i]
        p[i] += v + force[i] * STEP * STEP
      }
      for (let k = 0; k < ROUNDS; k++) {
        this.pull()
        this.hold(corners)
      }
      this.clearMast()
    }
  }
}
