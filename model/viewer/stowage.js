import { PLAN } from './motoryacht/deck-plan.js'
import { within } from './motoryacht-decks.js'

const CELL = 0.1, MARGIN = 0.5, LIP = 0.16, BASIN = 1.02

const clamp = (v, low, high) => v < low ? low : v > high ? high : v

function distanceTo(path, x, z) {
  let nearest = Infinity
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [ax, az] = path[j], ex = path[i][0] - ax, ez = path[i][1] - az, long = ex * ex + ez * ez, t = long ? Math.min(Math.max(((x - ax) * ex + (z - az) * ez) / long, 0), 1) : 0
    nearest = Math.min(nearest, (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2)
  }
  return Math.sqrt(nearest) * (within(path, x, z) ? -1 : 1)
}

class Solid {
  constructor([low, high, path], pool) {
    const xs = path.map(p => p[0]), zs = path.map(p => p[1])
    Object.assign(this, { low, high, pool: Boolean(pool), x0: Math.min(...xs) - MARGIN, x1: Math.max(...xs) + MARGIN, z0: Math.min(...zs) - MARGIN, z1: Math.max(...zs) + MARGIN })
    this.columns = Math.ceil((this.x1 - this.x0) / CELL) + 2
    this.rows = Math.ceil((this.z1 - this.z0) / CELL) + 2
    this.far = Float32Array.from({ length: this.columns * this.rows }, (_, i) => distanceTo(path, this.x0 + (i % this.columns) * CELL, this.z0 + Math.floor(i / this.columns) * CELL))
  }

  outside(x, z) {
    if (x < this.x0 || x > this.x1 || z < this.z0 || z > this.z1) return 9
    const u = (x - this.x0) / CELL, v = (z - this.z0) / CELL, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * this.columns + i, f = this.far
    return (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + this.columns] * (1 - a) + f[o + this.columns + 1] * a) * b
  }
}

const circleOfPool = ([low, high]) => low === 7.65 && high === 8.285
const segmentsOf = ([low, line]) => {
  const mx = line.reduce((sum, p) => sum + p[0], 0) / line.length, mz = Math.abs(line[0][1] - line.at(-1)[1]) < 2 ? 0 : line.reduce((sum, p) => sum + p[1], 0) / line.length
  return line.slice(1).map(([bx, bz, bt], i) => {
    const [ax, az, at] = line[i], long = Math.hypot(bx - ax, bz - az) || 1e-6, tx = (bx - ax) / long, tz = (bz - az) / long
    const side = Math.sign(-tz * (mx - ax) + tx * (mz - az)) || 1
    return { low, ax, az, tx, tz, long, at, bt, nx: -tz * side, nz: tx * side }
  })
}

export class Stowage {
  constructor() {
    this.solids = PLAN.solids.map(solid => new Solid(solid, circleOfPool(solid)))
    this.rails = PLAN.fences.flatMap(segmentsOf)
  }

  floorUnder(x, y, z) {
    let floor = -Infinity
    for (const solid of this.solids) if (solid.high <= y + 0.25 && solid.high > floor && solid.outside(x, z) < 0) floor = solid.high
    return floor
  }

  blocked(x, y, z) {
    for (const solid of this.solids) if (y > solid.low && y < solid.high && solid.outside(x, z) < 0) return true
    return false
  }

  around(x, y, z, reach) {
    const solids = this.solids.filter(s => x > s.x0 - reach && x < s.x1 + reach && z > s.z0 - reach && z < s.z1 + reach && y > s.low - reach && y < s.high + reach && s.outside(clamp(x, s.x0, s.x1), clamp(z, s.z0, s.z1)) < reach)
    const rails = this.rails.filter(r => {
      const rx = x - r.ax, rz = z - r.az, along = rx * r.tx + rz * r.tz
      return y > r.low - 0.05 - reach && y < Math.max(r.at, r.bt) + reach && along > -reach && along < r.long + reach && Math.abs(rx * r.nx + rz * r.nz) < reach + 0.28
    })
    return { solids, rails }
  }

  touch({ solids, rails }, x, y, z, cx, cy, cz, tell) {
    for (const solid of solids) {
      if (y <= solid.low || y >= solid.high || x < solid.x0 || x > solid.x1 || z < solid.z0 || z > solid.z1) continue
      const out = solid.outside(x, z)
      if (out >= 0) continue
      const dx = (solid.outside(x + CELL, z) - solid.outside(x - CELL, z)), dz = (solid.outside(x, z + CELL) - solid.outside(x, z - CELL)), long = Math.hypot(dx, dz) || 1
      const above = solid.high - y, below = y - solid.low
      if (solid.pool && Math.hypot(cx - 2.4, cz) < BASIN && above > 0.02) {
        if (out > -1.4 + BASIN) tell(-dx / long, 0, -dz / long, out + 1.4 - BASIN)
        if (below < 0.18) tell(0, 1, 0, 0.18 - below)
        continue
      }
      if (above < LIP && cy > solid.high - LIP || above <= -out && above <= below) tell(0, 1, 0, above)
      else if (-out < below) tell(dx / long, 0, dz / long, -out)
      else tell(0, -1, 0, below)
    }
    for (const rail of rails) {
      if (y < rail.low - 0.05) continue
      const rx = x - rail.ax, rz = z - rail.az, along = rx * rail.tx + rz * rail.tz
      if (along < -0.02 || along > rail.long + 0.02) continue
      const top = rail.at + (rail.bt - rail.at) * along / rail.long, off = rx * rail.nx + rz * rail.nz
      if (y > top || off > 0.03 || off < -0.28) continue
      const inboard = (cx - rail.ax) * rail.nx + (cz - rail.az) * rail.nz > -0.04
      if (top - y < 0.09 && Math.abs(off) < 0.05 && cy > top) tell(0, 1, 0, top - y)
      else if (inboard) tell(rail.nx, 0, rail.nz, 0.03 - off)
      else if (off > -0.06) tell(-rail.nx, 0, -rail.nz, off + 0.06)
    }
  }
}
