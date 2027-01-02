import * as THREE from 'three'
import { sail } from './inland.js'
import { river } from './sea.js'
import { TILE, bankAt, bedAt, centre, currentAt, datum, groundAt, level, nearest, rocks, surfaceAt } from './canyon-land.js'
import { createCanyon, sight, SUNWARD } from './canyon.js'
import { daylight, settling } from './weather.js'
import { createCrashes } from './canyon-crash.js'
import { createGunnery } from './canyon-shot.js'
import { createRoar } from './canyon-sounds.js'
import { createHullSpray, createSplashes, createSurges, tumultAt } from './canyon-spray.js'

const { clamp, lerp } = THREE.MathUtils
const FIRM = {}, place = new THREE.Vector2(), dust = new THREE.Vector3(), flung = new THREE.Vector3()

const TRACKS = 49, APART = 0.5, KEEPS_OFF = 2.6
/** the line a river guide would take: down the fast tongues, clear of the rocks and of slack water, without darting from side to side */
function readRiver() {
  const aside = k => (k - (TRACKS - 1) / 2) * APART, flow = new THREE.Vector2()
  const toll = Array.from({ length: TILE }, (_, x) => Array.from({ length: TRACKS }, (_, k) => {
    const z = centre(x) + aside(k), deep = -bankAt(x, z)
    currentAt(x, z, flow)
    let near = 0
    for (const rock of rocks) {
      const dx = nearest(rock.x - x), dz = rock.z - z
      if (Math.abs(dx) < 7 && Math.abs(dz) < 7 && bedAt(rock.x, rock.z) - surfaceAt(rock.x, rock.z) > -0.45) near += Math.max(1 - (Math.hypot(dx, dz) - rock.girth) / KEEPS_OFF, 0) ** 2
    }
    return 7 * Math.min(near, 2) + 5 * Math.max(0.9 - deep, 0) + 1.3 * Math.max(3.2 - flow.x, 0)
  }))
  let owed = new Float64Array(TRACKS)
  const came = []
  for (let n = 0; n < 2 * TILE; n++) {
    const next = new Float64Array(TRACKS), from = new Uint8Array(TRACKS)
    for (let k = 0; k < TRACKS; k++) {
      next[k] = Infinity
      for (let q = Math.max(k - 2, 0); q <= Math.min(k + 2, TRACKS - 1); q++) {
        const spent = owed[q] + 3.2 * (k - q) ** 2
        if (spent < next[k]) [next[k], from[k]] = [spent, q]
      }
      next[k] += toll[n % TILE][k]
    }
    owed = next
    came.push(from)
  }
  const line = []
  for (let n = 2 * TILE - 1, k = owed.indexOf(Math.min(...owed)); n >= TILE / 2; n--) {
    if (n < 1.5 * TILE) line[n % TILE] = aside(k)
    k = came[n][k]
  }
  return line.map((_, x) => {
    let sum = 0, total = 0
    for (let d = -5; d <= 5; d++) { const w = 6 - Math.abs(d); sum += w * line[(x + d + TILE) % TILE]; total += w }
    return [x, centre(x) + sum / total]
  })
}
const lines = new Map()
function lineNow() {
  const stage = Math.round(4 * level.value)
  if (!lines.has(stage)) lines.set(stage, readRiver())
  return lines.get(stage)
}
river.at = (x, z) => surfaceAt(place.x + x, place.y + z) - datum(place.x)

const SIDES = [[-0.45, 1], [-0.25, 1], [0, 1], [0.25, 1], [0.42, 0.8], [0.5, 0]].flatMap(([along, out]) => out ? [[along, out], [along, -out]] : [[along, 0]]), WALL = 0.4
function obstruct({ here, heading, reach, shape, low, strike }) {
  place.copy(here)
  const c = Math.cos(heading), s = Math.sin(heading)
  for (const [along, out] of SIDES) {
    const x = along * shape.length, z = out * shape.hullWide, dx = x * c + z * s, dz = z * c - x * s
    if (bankAt(here.x + dx, here.y + dz) > WALL) strike(dx, dz, 0.15, low, null, FIRM)
  }
  for (const rock of rocks) {
    const dx = nearest(rock.x - here.x), dz = rock.z - here.y
    if (Math.hypot(dx, dz) > reach + rock.girth) continue
    const stands = bedAt(here.x + dx, rock.z) - surfaceAt(here.x + dx, rock.z)
    if (stands > -0.1) strike(dx, dz, rock.girth * 1.6 * Math.cbrt(Math.min((stands + 0.1) / rock.high, 1)), low, null, FIRM)
  }
}

let crashes = null
sail({
  name: 'canyon', beneath: { takes: [0.33, 0.20, 0.27], body: [0.095, 0.140, 0.075] }, exposure: 0.95, sunward: SUNWARD, deepest: 3.5, swift: true, smooth: true, roams: true,
  stages: [[-0.75, 'Calm'], [-0.25, 'Gentle'], [0.25, 'Lively'], [0.75, 'Wild'], [Infinity, 'Insane']],
  land: { tile: TILE, bankAt, drawnBankAt: (x, z) => groundAt(x, z) - datum(place.x) },
  lanesFor: lineNow, begins: () => ({ x: 20, y: centre(20) }),
  prepare(renderer) { renderer.shadowMap.type = THREE.PCFSoftShadowMap },
  clearAt: () => true,
  flowAt: currentAt, zero: datum, obstruct,
  clearView: (camera, here) => ({
    before() {},
    after(dt, target, { length }) {
      const { x, y, z } = camera.position, base = datum(here.x)
      const hides = { x: false, y: false }, away = camera.position.distanceTo(target), { uOpened, uNearer, uPast } = sight
      for (let k = 0; k <= 14; k++) {
        const u = k / 15, east = here.x + lerp(x, target.x, u), south = here.y + lerp(z, target.z, u)
        if (groundAt(east, south) - base > lerp(y, target.y, u) - (k ? 0.3 : 0.4)) hides[south > centre(east) ? 'y' : 'x'] = true
      }
      uNearer.value = away - 0.5 * length - 1.5
      uPast.value = away + 0.5 * length + 4
      for (const side of ['x', 'y']) uOpened.value[side] = clamp(uOpened.value[side] + (hides[side] ? 1 : -1) * dt / 0.35, 0, 1)
    },
  }),
  misfits: () => ({
    solid: groundAt, surface: surfaceAt, flow: currentAt, zero: datum,
    struck({ points, at, turn }, hit, { spray, drift, here }) {
      for (const p of points) {
        dust.copy(p).applyQuaternion(turn).add(at)
        if (groundAt(dust.x, dust.z) < dust.y - 0.3) continue
        dust.set(dust.x - here.x, dust.y - datum(here.x), dust.z - here.y)
        for (let k = 0; k < 2; k++) spray.emit(dust, flung.set(2 * hit * (Math.random() - 0.5) - drift.x, hit * Math.random(), 2 * hit * (Math.random() - 0.5) - drift.y), 1.4, 'drop', 0.6)
      }
    },
  }),
  struck: blow => crashes?.struck(blow),
  worsen: (dt, name, vessel) => crashes?.worsen(dt, name, vessel),
  mended: shape => crashes?.mended(shape),
  async build({ renderer, scene, sound, spray, drift }) {
    const canyon = createCanyon({ renderer, scene, place }), roar = createRoar(sound), splashes = createSplashes({ spray, drift }), surges = createSurges({ spray, drift }), thrown = createHullSpray({ spray, drift }), { fit, update } = canyon
    crashes = createCrashes(sound)
    daylight.uDaylight.value = 1.75
    settling.uSettling.value = 0
    return Object.assign(canyon, {
      crashes, splashes, gunnery: createGunnery({ scene, spray, drift, walls: canyon.walls, sound }),
      fit(hull, shape) { fit(hull, shape); thrown.fit(hull, shape) },
      update(dt, here, ahead, boat, toBoat) { update(dt, here, ahead, boat, toBoat); thrown.update(dt, here, toBoat) },
      listen(dt, hush, here) {
        splashes.update(dt, here)
        surges.update(dt, here)
        let about = 0
        for (let k = -6; k <= 6; k++) { const x = here.x + 9 * k; about += tumultAt(x, centre(x)) / (13 * (1 + 0.25 * Math.abs(k))) }
        roar(dt, hush, { near: clamp(tumultAt(here.x, here.y), 0, 1), about })
      },
    })
  },
})
