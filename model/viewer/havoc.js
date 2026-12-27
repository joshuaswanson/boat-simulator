import * as THREE from 'three'
import { breaker } from './breaker.js'
import { waterHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const G = 9.81, ORIFICE = 0.6, MIDSHIPS = 6, FLOATS_AT = 0.09
const PUMPED = 0.0016
const PERMEABILITY = 0.88
const DOOMED = 0.9
const SECONDS_TO_TEAR = 7, SECONDS_TO_FRAY = 150
const SECONDS_TO_CUT_AWAY = [70, 110]
const HEAVY_BLOW = 2.6
const SINKING_PACE = 1.7

const between = (low, high) => low + (high - low) * Math.random()
const WINDOWS = [[7.14, 1.16, 1.1], [5.75, 1.13, 1.22], [4.75, 1.11, 1.26], [8.34, 1.18, 0.93]].flatMap(([x, y, z]) => [-1, 1].map(side => ({ x, y, z: z * side, whole: 0.034 })))
const HATCHES = { companionway: { x: 4.11, y: 1.0, z: 0, whole: 0.2 }, forward: { x: 9.7, y: 1.5, z: 0, whole: 0.11 } }

function hydrostatics({ length, bottom, top, columns, rows, sheer, half }) {
  const dx = length / (columns - 1), dy = (top - bottom) / (rows - 1), below = [0]
  for (let j = 0; j < rows; j++) {
    let area = 0
    for (let i = 0; i < columns; i++) if (bottom + j * dy <= sheer[i]) area += 2 * half[j * columns + i] * dx
    below.push(below[j] + area * dy)
  }
  const volumeAt = y => {
    const j = clamp((y - bottom) / dy, 0, rows - 0.001), i = Math.floor(j)
    return lerp(below[i], below[i + 1], j - i)
  }
  const levelFor = volume => {
    let low = bottom, high = top
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2
      if (volumeAt(middle) < volume) low = middle
      else high = middle
    }
    return low
  }
  const displaced = volumeAt(FLOATS_AT)
  return { displaced, reserve: below[rows] * DOOMED - displaced, levelFor }
}

export class Havoc {
  constructor(ship, hull) {
    this.ship = ship
    this.hull = hydrostatics(hull)
    this.mend()
  }

  mend() {
    const opening = place => ({ ...place, area: 0, strength: between(0.9, 2.4) })
    this.sails = { jib: { torn: 0, worn: 0, strength: between(0.6, 1.5) }, mizzen: { torn: 0, worn: 0, strength: between(0.9, 2) } }
    this.masts = { main: { strength: between(0.55, 1.3), broken: false, cutAway: false, hanging: 0 }, mizzen: { strength: between(1.2, 2.5), broken: false, cutAway: false, hanging: 0 } }
    this.companionway = opening(HATCHES.companionway)
    this.forward = opening(HATCHES.forward)
    this.windows = WINDOWS.map(opening)
    this.gash = { x: 6.5, y: 0.15, z: 1.5, area: 0 }
    this.vents = { x: 7.8, y: 1.75, z: 0, area: 0.0035 }
    this.openings = [this.companionway, this.forward, ...this.windows, this.gash, this.vents]
    this.water = this.inflow = 0
    this.peak = 0
    this.wasInverted = false
    this.low = 0
    this.events = []
    Object.assign(this.ship, { laden: 0, settled: 0, trim: 0, bare: 0, loll: 0, sinking: 0, deep: 0, falling: 0, rags: 0 })
  }

  get torn() { return Math.max(this.sails.jib.torn, this.sails.mizzen.torn) }

  tearSails(dt) {
    const { ship, sails, masts } = this, pull = smoothstep(weather.force, 10.5, 12) * (0.35 + ship.blast + 0.6 * ship.flog)
    for (const [name, sail] of Object.entries(sails)) {
      sail.worn += pull * dt / 70
      if (sail.worn < sail.strength && !(name === 'jib' ? masts.main : masts.mizzen).broken) continue
      if (!sail.torn) this.events.push({ kind: 'sail', name })
      sail.torn = sail.torn < 0.7 ? sail.torn + dt * 0.7 / SECONDS_TO_TEAR : Math.min(sail.torn + dt * weather.gale * 0.15 / SECONDS_TO_FRAY, 1)
    }
  }

  snap(name) {
    const mast = this.masts[name]
    if (mast.broken) return
    mast.broken = true
    mast.keptFor = between(...SECONDS_TO_CUT_AWAY)
    this.events.push({ kind: 'mast', name })
    if (name === 'main') this.masts.mizzen.strength -= 0.3
  }

  stave(opening, share) {
    if (!opening.area) this.events.push({ kind: 'hatch', opening })
    opening.area = Math.min(Math.max(opening.area, opening.whole * share), opening.whole)
  }

  batter(weight, side) {
    for (const [name, mast] of Object.entries(this.masts)) if ((mast.strength -= weight * between(0.7, 1.3)) < 0) this.snap(name)
    for (const hatch of [this.companionway, this.forward]) if ((hatch.strength -= weight * between(0.5, 1.2)) < 0) this.stave(hatch, hatch.area / hatch.whole + between(0.3, 0.6))
    for (const window of this.windows) if (Math.sign(window.z) === side && (window.strength -= weight * between(0, 1)) < 0) this.stave(window, 1)
  }

  takeBlows() {
    const { ship } = this
    if (ship.inverted > 1.3 && !this.wasInverted) {
      this.wasInverted = true
      this.batter(0.75 + 0.05 * breaker.full, Math.sign(ship.rolling))
    }
    if (!ship.inverted) this.wasInverted = false
    this.peak = Math.max(this.peak, ship.struck)
    if (ship.struck > 0.2 || !this.peak) return
    if (this.peak > HEAVY_BLOW && weather.force > 10.5) this.batter(0.3 * ((this.peak - HEAVY_BLOW) / 3) ** 1.2 * smoothstep(weather.force, 10.5, 11.5), -Math.sign(ship.broadside))
    this.peak = 0
  }

  knock(force, side) {
    this.events.push({ kind: 'knock', force })
    if (Math.random() > 0.18 * force) return
    this.gash.z = 1.5 * side
    this.gash.area = Math.min(this.gash.area + between(0.001, 0.004), 0.03)
  }

  trailWreckage(dt) {
    for (const [name, mast] of Object.entries(this.masts)) {
      if (!mast.broken || mast.cutAway) continue
      mast.hanging += dt
      if (mast.hanging < mast.keptFor) continue
      mast.cutAway = true
      this.events.push({ kind: 'cut', name })
    }
  }

  flood(dt) {
    const { ship, hull, water } = this, { matrix } = ship.group, up = matrix.elements[5]
    const within = hull.levelFor(water / PERMEABILITY), choked = up < 0 ? 0.35 : 1
    let inflow = 0, forward = 0
    for (const o of this.openings) {
      if (!o.area) continue
      AT.set(o.x - MIDSHIPS, o.y, o.z).applyMatrix4(matrix)
      const outside = waterHeight(AT.x, AT.z, 4) - AT.y, held = up > 0.3 ? Math.max(within - o.y, 0) * up : 0, head = outside - held
      if (head <= 0) continue
      const entering = ORIFICE * o.area * Math.sqrt(2 * G * Math.min(head, 3)) * choked
      inflow += entering
      forward += entering * (o.x - MIDSHIPS)
    }
    const { displaced, reserve } = hull
    this.inflow = inflow
    this.water = clamp(water + (inflow - (ship.sinking ? 0 : PUMPED)) * dt, 0, reserve * 1.2)
    this.low += forward * dt
    ship.laden = clamp(this.water / reserve, 0, 1)
    ship.settled = hull.levelFor(displaced + this.water) - FLOATS_AT
    this.end ??= 0
    if (!ship.sinking) this.end = damp(this.end, this.low > 0 ? 1 : -1, 0.3, dt)
    ship.loll = damp(ship.loll, Math.sign(ship.roll.value) * 0.22 * ship.laden * (1 - ship.sinking), 0.7, dt)
  }

  founder(dt) {
    const { ship } = this
    if (ship.laden >= 1 && Math.cos(ship.roll.value) > 0) ship.sinking = Math.min(ship.sinking + dt / 14, 1)
    else if (ship.laden >= 1 && this.stuck > 25) ship.sinking = Math.min(ship.sinking + dt / 14, 1)
    this.stuck = ship.laden >= 1 ? (this.stuck ?? 0) + dt : 0
    if (ship.sinking) {
      ship.falling = Math.min(ship.falling + 0.22 * ship.sinking * dt, SINKING_PACE)
      ship.deep += ship.falling * dt
    }
    ship.trim = -this.end * (0.17 * ship.laden ** 1.6 + 0.75 * smoothstep(ship.sinking, 0, 1))
  }

  update(dt) {
    const { ship, masts, sails } = this
    if (!ship.sinking) {
      this.tearSails(dt)
      this.takeBlows()
    }
    this.trailWreckage(dt)
    this.flood(dt)
    this.founder(dt)
    ship.bare = damp(ship.bare, 0.65 * masts.main.broken + 0.35 * masts.mizzen.broken, 1.5, dt)
    ship.rags = Math.max(masts.main.broken ? 0 : sails.jib.torn, masts.mizzen.broken ? 0 : sails.mizzen.torn)
  }
}

const AT = new THREE.Vector3()
