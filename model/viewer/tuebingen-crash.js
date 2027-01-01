import * as THREE from 'three'
import { createHullDamage } from './hull-damage.js'
import { blowOf, builtOf, dismast } from './impact.js'
import { level } from './level.js'

const { clamp } = THREE.MathUtils, { cbrt, log10, max, min, sqrt } = Math
/** kilojoules that loosen stone, and kilojoules that break out a cubic metre of it */
const CHIPS = 24, HOLDS = 1400

/** What happens when a boat runs into the banks, a pier, the underside of a bridge or somebody's punt. */
export function createCrashes({ sound, ruins, punts }) {
  const damage = createHullDamage(), { wounds, leaks, worsen, mended } = damage
  const heard = (energy, severity, large) => {
    sound.crack(clamp(0.10 + 0.17 * log10(1 + energy), 0.08, 1))
    if (severity > 0.12 && large) sound.groan(clamp(0.25 + 0.4 * severity, 0, 0.9))
  }
  const broken = (blow, y, masonry) => {
    if (masonry < CHIPS) return
    const volume = min(masonry / HOLDS, 6)
    ruins.burst({ x: blow.x, y, z: blow.z, nx: blow.nx, nz: blow.nz, r: max(cbrt(0.5 * volume), 0.2) }, { ...blow, volume }, false)
  }
  return {
    wounds, leaks, worsen, mended,
    struck(blow) {
      const { name, vessel, hit, arm, shape, hull, faces, against } = blow, met = blowOf(name, hit, arm, shape.length), { punt, bridge, stone } = against, large = shape.length > 9
      if (punt) {
        const kept = punts.shove(punt, hit, builtOf(name).tonnes), severity = 0.25 * met.severity * (1 - kept)
        damage.wound(blow, severity, max(0.45 * hull.top, 0.15))
        heard(met.whole * (1 - kept), 0, false)
        return { kept, deep: 40, brief: 0.25 }
      }
      if (bridge) {
        const { rig } = builtOf(name), high = level.value + shape.high, { x } = blow.met
        broken(blow, min(high, bridge.deck(0.5) - 0.5), met.masonry)
        heard(met.whole, met.severity, true)
        if (rig && met.whole > 0.25 * rig && dismast(vessel, x, 0.5 * shape.length)) {
          const reach = 0.16 * shape.length
          shape.skyline = shape.skyline.map(place => Math.abs(place.x - x) < reach ? { ...place, high: min(place.high, 1) } : place)
          return { kept: sqrt(max(1 - rig / met.whole, 0.2)), deep: 0.5 * shape.length }
        }
        if (!rig) damage.wound(blow, 0.6 * met.severity, 0.8 * shape.high)
        return null
      }
      damage.wound(blow, met.severity, max((0.35 + 0.35 * faces) * hull.top, 0.12))
      damage.leak(met.severity, blow)
      if (stone) broken(blow, level.value + 0.4 * hull.top, met.masonry)
      heard(met.whole, met.severity, large)
      return null
    },
  }
}
