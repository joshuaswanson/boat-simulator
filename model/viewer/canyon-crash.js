import * as THREE from 'three'
import { createHullDamage } from './hull-damage.js'
import { blowOf } from './impact.js'

const { clamp } = THREE.MathUtils

/** What happens when a boat is thrown against the rock, which takes nothing of the blow itself. */
export function createCrashes(sound) {
  const damage = createHullDamage(), { wounds, leaks, worsen, mended } = damage
  return {
    wounds, leaks, worsen, mended,
    struck(blow) {
      const { name, hit, arm, shape, hull, faces } = blow, { whole, severity } = blowOf(name, hit, arm, shape.length)
      damage.wound(blow, severity, Math.max((0.35 + 0.35 * faces) * hull.top, 0.12))
      damage.leak(severity, blow)
      sound.crack(clamp(0.10 + 0.17 * Math.log10(1 + whole), 0.08, 1))
      if (severity > 0.12 && shape.length > 9) sound.groan(clamp(0.25 + 0.4 * severity, 0, 0.9))
      return null
    },
  }
}
