import * as THREE from 'three'
import { blowFrom, createClods, energyOf, firstWithin, heard, tonnesOf } from './round-shot.js'
import { HOUSE, TILE, TRUNK, groundAt, level, nearest, trunksNear } from './swamp-land.js'

const { hypot, max, min } = Math, TALL = 17, SPENDS = 0.5, GLANCES_BELOW = 0.14, NEAR_THE_HOUSE = 9, UP = new THREE.Vector3(0, 1, 0)

/** What shot does in the swamp: it splinters trunks and snaps the thinner ones, goes through the boards of the house and throws up mud. */
export function createGunnery({ scene, spray, drift, water, felling, house, sound }) {
  const mud = createClods({ scene, spray, drift, water, restsAt: (x, z) => { const high = groundAt(x, z); return high > level.value ? high : null }, tile: TILE, zero: () => level.value, hue: [0.045, 0.034, 0.022], dust: [[0.09, 0.07, 0.05], [0.20, 0.16, 0.11]] })
  const aim = new THREE.Vector3(), soil = new THREE.Vector3(), from_ = new THREE.Vector3()

  function trunkAlong(from, to) {
    const dx = to.x - from.x, dz = to.z - from.z, long = dx * dx + dz * dz
    let best = null
    trunksNear((from.x + to.x) / 2, (from.z + to.z) / 2, 2.5 + Math.sqrt(long), tree => {
      const tx = nearest(tree.x - from.x), tz = nearest(tree.z - from.z), t = min(max((tx * dx + tz * dz) / long, 0), 1), y = from.y + (to.y - from.y) * t
      if (y > tree.y + TALL * tree.size || hypot(t * dx - tx, t * dz - tz) > TRUNK[tree.kind] * tree.size + 0.1) return
      if (!best || t < best.t) best = { t, tree, at: new THREE.Vector3(from.x + tx, y, from.z + tz) }
    })
    return best
  }
  function intoTrunk({ tree, at }, speed, here, big) {
    const blow = blowFrom(speed, at, { x: -aim.x, z: -aim.z }, here, 13)
    felling.chips(blow, at.y, 34)
    felling.struck(tree, blow, { whole: SPENDS * energyOf(speed, big), tonnes: 40 * tonnesOf(big), high: at.y })
    heard(sound, at, here, 0.6)
    return { at: at.addScaledVector(aim, TRUNK[tree.kind] * tree.size), kept: 0.7 }
  }
  function intoHouse(from, far, speed, here) {
    if (hypot(nearest(from.x - HOUSE.x), nearest(from.z - HOUSE.z)) > NEAR_THE_HOUSE) return null
    const through = house.shotThrough(from_.set(from.x - here.x, from.y - level.value, from.z - here.y), aim, far, 0.5)
    if (!through) return null
    const at = new THREE.Vector3(through.x + here.x, through.y + level.value, through.z + here.y)
    felling.chips(blowFrom(speed, at, { x: -aim.x, z: -aim.z }, here, 9), at.y, 30)
    heard(sound, at, here, 0.5)
    return { at, kept: 0.8 }
  }

  return {
    meets(from, to, speed, { here, big }) {
      const far = from.distanceTo(to)
      if (far < 1e-4) return null
      aim.subVectors(to, from).divideScalar(far)
      const trunk = trunkAlong(from, to)
      if (trunk) return intoTrunk(trunk, speed, here, big)
      const boards = intoHouse(from, far, speed, here)
      if (boards) return boards
      if (firstWithin(from, to, (x, y, z) => { const high = groundAt(x, z); return high > level.value && y < high }, soil) === null) return null
      const glances = -aim.y < GLANCES_BELOW && !big
      mud.throwUp(soil, aim.clone().multiplyScalar(0.45).addScaledVector(UP, 0.8), { many: big ? 80 : 32, pace: big ? 18 : 10, wide: big ? 1.6 : 0.35, thick: 0.3 })
      heard(sound, soil, here, 0.14)
      return { at: soil.clone(), kept: glances ? 0.4 : 0, glances: glances ? UP : undefined }
    },
    update: mud.update,
  }
}
