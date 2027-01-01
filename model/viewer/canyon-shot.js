import * as THREE from 'three'
import { createClods, firstWithin, heard } from './round-shot.js'
import { FALLS, TILE, datum, groundAt, surfaceAt } from './canyon-land.js'
import { scars } from './canyon-stone.js'

const { random } = Math, LOOKS_AHEAD = 5, NEAR_ROCK = 7, FALLS_FROM = 4

/** What shot does to the canyon: it bursts on the rock, leaves a pale scar and brings down what was loose about it. */
export function createGunnery({ scene, spray, drift, walls, sound }) {
  const rubble = createClods({ scene, spray, drift, restsAt: (x, z) => { const high = groundAt(x, z); return high > surfaceAt(x, z) ? high : null }, surface: surfaceAt, tile: TILE, zero: datum, hue: [0.20, 0.12, 0.078], dust: [[0.12, 0.068, 0.042], [0.30, 0.18, 0.115]] })
  const ray = new THREE.Raycaster(), from_ = new THREE.Vector3(), aim = new THREE.Vector3(), ground = new THREE.Vector3(), sheets = walls.whole.map(({ geometry }) => geometry)
  let made = 0

  /** the drawn face of the rock along the way, whose blocks stand a little before or behind the land as it is reckoned */
  function faceAlong(from, far) {
    if (from.y > groundAt(from.x + NEAR_ROCK * aim.x, from.z + NEAR_ROCK * aim.z) + NEAR_ROCK) return null
    const lap = Math.floor(from.x / TILE)
    from_.set(from.x - lap * TILE, from.y + FALLS * lap, from.z)
    ray.set(from_, aim)
    ray.far = far
    let best = null
    for (const geometry of sheets) {
      const { min, max } = geometry.boundingBox ?? (geometry.computeBoundingBox(), geometry.boundingBox)
      if (from_.x < min.x - LOOKS_AHEAD || from_.x > max.x + LOOKS_AHEAD) continue
      probe.geometry = geometry
      const [met] = ray.intersectObject(probe, false)
      if (met && (!best || met.distance < best.distance)) best = met
    }
    return best && { at: new THREE.Vector3(best.point.x + lap * TILE, best.point.y - FALLS * lap, best.point.z), normal: best.face.normal.clone() }
  }
  const probe = new THREE.Mesh(walls.whole[0].geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))

  function scar({ x, y, z }, r) {
    const { value } = scars.uScars, lap = Math.floor(x / TILE), local = x - lap * TILE
    value[made++ % value.length].set(local, y + FALLS * lap + FALLS / TILE * local, z, r)
    scars.uScarred.value = Math.min(made, value.length)
  }

  return {
    meets(from, to, speed, { here, big }) {
      const far = from.distanceTo(to)
      if (far < 1e-4) return null
      aim.subVectors(to, from).divideScalar(far)
      const dry = (x, y, z) => { const high = groundAt(x, z); return y < high && high > surfaceAt(x, z) }
      let face = faceAlong(from, far)
      if (!face) {
        if (firstWithin(from, to, dry, ground) === null) return null
        face = { at: ground.clone(), normal: new THREE.Vector3(groundAt(ground.x - 0.5, ground.z) - groundAt(ground.x + 0.5, ground.z), 1, groundAt(ground.x, ground.z - 0.5) - groundAt(ground.x, ground.z + 0.5)).normalize() }
      }
      const { at, normal } = face
      if (normal.dot(aim) > 0) normal.negate()
      scar(at, big ? 3.2 : 0.5 + 0.2 * random())
      at.addScaledVector(normal, 0.15)
      rubble.throwUp(at, normal.clone().multiplyScalar(0.8), { many: big ? 120 : 46, pace: big ? 22 : 10, wide: big ? 2.4 : 0.5, lumps: 0.42, thick: big ? 0.7 : 0.5 })
      if (at.y > surfaceAt(at.x, at.z) + FALLS_FROM) rubble.throwUp({ x: at.x, y: at.y - 1, z: at.z }, normal.clone().multiplyScalar(0.5), { many: big ? 40 : 12, pace: 2.5, wide: big ? 4 : 1.4, lumps: 0.9, thick: 0.25 })
      heard(sound, at, here, big ? 1 : 0.6)
      return { at, kept: big ? 0 : 0.14, glances: normal }
    },
    update: rubble.update,
  }
}
