import * as THREE from 'three'
import { bedAt, centre, currentAt, datum, surfaceAt } from './canyon-land.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, flow = new THREE.Vector2(), at = new THREE.Vector3(), goes = new THREE.Vector3()
/** how violently the water is thrown about at a place, from 0 in a pool to 1 in a hole */
export function tumultAt(x, z) {
  currentAt(x, z, flow)
  const fast = flow.length(), deep = Math.max(surfaceAt(x, z) - bedAt(x, z), 0.1), e = 0.6, rises = fast < 0.3 ? 0 : (surfaceAt(x + e * flow.x / fast, z + e * flow.y / fast) - surfaceAt(x - e * flow.x / fast, z - e * flow.y / fast)) / (2 * e)
  return Math.min(smoothstep(fast / Math.sqrt(9.81 * deep), 0.6, 1.5) * smoothstep(fast, 1.5, 4) + 2.5 * Math.max(rises, 0) * smoothstep(fast, 0.8, 2.5), 1)
}

const TRIES = 2600, REACH = 42
/** the water throws itself up where it breaks */
export function createSplashes({ spray, drift }) {
  let owed = 0
  return {
    update(dt, here) {
      for (owed = Math.min(owed + TRIES * dt, 120); owed > 1; owed--) {
        const x = here.x + REACH * (2 * Math.random() - 1), z = centre(x) + 30 * (Math.random() - 0.5), wild = tumultAt(x, z)
        if (wild < 0.3 || Math.random() > wild * wild) continue
        const up = (0.5 + 2.6 * Math.random() ** 2) * wild, k = Math.random()
        at.set(x - here.x, surfaceAt(x, z) - datum(here.x) + 0.05, z - here.y)
        goes.set(0.75 * flow.x + 0.8 * (Math.random() - 0.5) - drift.x, up, 0.75 * flow.y + 0.8 * (Math.random() - 0.5) - drift.y)
        spray.emit(at, goes, 0.5, k < 0.80 ? 'drop' : k < 0.93 ? 'sheet' : 'mist', k < 0.80 ? 0.35 + 0.5 * Math.random() : 0.35 + 0.4 * Math.random())
      }
    },
  }
}

const ALONG_HER = 14, toScene = new THREE.Matrix4(), surface = (x, z, here) => surfaceAt(here.x + x, here.y + z) - datum(here.x)
/** where her planking meets the water hard, by driving into it or by dropping on it, it is thrown out and up */
export function createHullSpray({ spray, drift }) {
  let hull = null, apart = 0, places = []
  const last = { x: NaN, z: NaN }, side = new THREE.Vector3(), came = new THREE.Vector3()
  const halfAt = (share, high) => { const { half, columns, rows } = hull; return half[clamp(Math.round(high * (rows - 1)), 0, rows - 1) * columns + Math.round(share * (columns - 1))] }
  return {
    fit(shaped, shape) {
      hull = shaped
      apart = shape.apart
      places = Array.from({ length: 2 * ALONG_HER }, (_, k) => ({ share: (k >> 1) / (ALONG_HER - 1), to: k % 2 ? 1 : -1, was: null, owed: 0 }))
      last.x = NaN
    },
    update(dt, here, toBoat) {
      if (!hull || dt <= 0) return
      const leapt = !(Math.hypot(here.x - last.x, here.y - last.z) < 3), goesX = (here.x - last.x) / dt, goesZ = (here.y - last.z) / dt
      Object.assign(last, { x: here.x, z: here.y })
      toScene.copy(toBoat).invert()
      for (const place of places) {
        const { share, to } = place, along = share * hull.length
        let high = 0.5, x = 0, y = 0, z = 0
        for (let k = 0; k < 3; k++) {
          at.set(along, hull.bottom + high * (hull.top - hull.bottom), to * (apart + halfAt(share, high))).applyMatrix4(toScene)
          ;({ x, y, z } = at)
          high = clamp(high + (surface(x, z, here) - y) / (hull.top - hull.bottom), 0, 1)
        }
        const top = surface(x, z, here), meets = high > 0.02 && Math.abs(y - top) < 0.25, was = place.was
        place.was = { x, y: y - high * (hull.top - hull.bottom), z, top }
        if (leapt || !was || !meets) { place.owed = 0; continue }
        side.set(share > 0.9 ? 0.45 : share < 0.05 ? -0.6 : 0.25 * (share > 0.6), 0, to).transformDirection(toScene)
        currentAt(here.x + x, here.y + z, flow)
        const sweptX = goesX + (x - was.x) / dt - flow.x, sweptZ = goesZ + (z - was.z) / dt - flow.y, drives = Math.max(sweptX * side.x + sweptZ * side.z, 0), drops = clamp((top - place.was.y - (was.top - was.y)) / dt, 0, 4)
        const hard = Math.max(drives - 1.2, 0) * 0.62 + Math.max(drops - 1.0, 0) * 1.1, carried = 0.55
        place.owed = Math.min(place.owed + dt * 300 * Math.min(hard, 3.2) ** 1.35 * hull.length / (6 + hull.length * 0.4), 40)
        for (; place.owed > 1; place.owed--) {
          const k = Math.random(), strong = Math.min(hard, 3) * (0.35 + 0.9 * Math.random() ** 1.6), fan = (Math.random() - 0.5) * 1.6
          at.set(x + side.x * 0.16 - side.z * fan * 0.3, top + 0.04, z + side.z * 0.16 + side.x * fan * 0.3)
          came.set(lerp(flow.x, goesX, carried) - drift.x + side.x * (0.9 + 1.05 * strong) - side.z * fan * 0.5, 0.6 + 1.05 * strong, lerp(flow.y, goesZ, carried) - drift.y + side.z * (0.9 + 1.05 * strong) + side.x * fan * 0.5)
          spray.emit(at, came, 0.45, k < 0.62 ? 'drop' : k < 0.84 ? 'sheet' : 'spatter', k < 0.62 ? 0.5 + 0.7 * Math.random() : 0.7 + 0.5 * Math.min(hard, 2) * Math.random())
        }
      }
    },
  }
}
