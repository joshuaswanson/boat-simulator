import * as THREE from 'three'

const { damp } = THREE.MathUtils
const CLEAR = 0.22, AHEAD = [0, 0.7], SWINGS_IN = 7, SWINGS_OUT = 1.1, STEPS = 8
const at = new THREE.Vector3()

/** How far an oar has to be swung aft along the hull to clear what stands beside her, from 0 to 1. `along(share, point)` gives, in the boat, places on the oar when it is swung that far; there are `places` of them. */
export function swungIn(was, dt, ship, boat, places, along) {
  if (!ship.room) return 0
  const { x: vx, y: vz } = ship.velocity
  const clears = share => {
    for (let k = 0; k < places; k++) {
      boat.localToWorld(along(share, k, at))
      for (const soon of AHEAD) if (ship.room(at.x + vx * soon, at.z + vz * soon) < CLEAR) return false
    }
    return true
  }
  let step = 0
  while (step < STEPS && !clears(step / STEPS)) step++
  const wanted = step / STEPS
  return damp(was, wanted, wanted > was ? SWINGS_IN : SWINGS_OUT, dt)
}
