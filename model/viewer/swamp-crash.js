import * as THREE from 'three'
import { createHullDamage } from './hull-damage.js'
import { blowOf, builtOf } from './impact.js'
import { level } from './swamp-land.js'

const { clamp } = THREE.MathUtils
/** wood gives a little where brick does not */
const GIVES = 0.75

/** What happens when a boat runs into something that stands in the swamp. */
export function createCrashes({ felling, sound }) {
  const damage = createHullDamage(), { wounds, leaks, worsen, mended } = damage
  felling.onFall(({ far, share, splash }) => {
    const near = 1 / (1 + far / 25)
    sound.crack(clamp(0.5 * share * near, 0.05, 0.8))
    if (splash) sound.splash(clamp(share * near, 0.1, 1))
  })
  return {
    wounds, leaks, worsen, mended,
    struck(blow) {
      const { name, hit, arm, shape, hull, faces, against: { tree } } = blow, met = blowOf(name, hit, arm, shape.length), rail = Math.max((0.45 + 0.40 * faces) * hull.top, 0.15)
      const broke = tree && felling.struck(tree, blow, { whole: met.whole, tonnes: builtOf(name).tonnes, high: level.value + clamp(0.8 * rail, 0.12, 0.9) })
      const severity = GIVES * met.severity * (broke ? Math.min(broke.took / met.whole, 1) : 1)
      damage.wound(blow, severity, rail)
      damage.leak(severity, blow)
      sound.crack(clamp(0.10 + 0.17 * Math.log10(1 + met.whole), 0.08, 1))
      if (broke) sound.crack(1)
      if (severity > 0.12 && shape.length > 9) sound.groan(clamp(0.25 + 0.4 * severity, 0, 0.9))
      return broke ? { kept: broke.kept, deep: 0.6 * shape.length, brief: 0.5 } : null
    },
  }
}
