import * as THREE from 'three'
import { FloodingCabin, createFloodedView } from './cabin-flood.js'

const { clamp } = THREE.MathUtils
const LEAKS = 0.012, CHURN = 1, FULL = 0.9, AIRTIGHT = 0.85, WALL = 0.05, HEIGHTS = [0.12, 0.45, 0.9]

function seamsOf({ min, max }, area) {
  const between = (axis, share) => min[axis] + (max[axis] - min[axis]) * share, spots = HEIGHTS.flatMap(up => [
    ...[0.15, 0.5, 0.85].flatMap(along => [[between('x', along), between('y', up), max.z - WALL, [0, 0.1, -1]], [between('x', along), between('y', up), min.z + WALL, [0, 0.1, 1]]]),
    ...[0.25, 0.75].map(across => [max.x - WALL, between('y', up), between('z', across), [-1, 0.2, 0]]),
  ])
  return spots.map(([x, y, z, inward]) => ({ at: [x, y, z], area: area / spots.length, inward }))
}

/** a wheelhouse that keeps the sea beyond its windows as the ship goes down, and fills through its seams */
export function createDrowningCabin(renderer, { ship, root, model, washed, box }) {
  const size = box.getSize(new THREE.Vector3()), volume = size.x * size.y * size.z, reach = size.multiplyScalar(0.5), aside = new THREE.Matrix4().makeTranslation(box.getCenter(new THREE.Vector3()).negate())
  const cabin = new FloodingCabin({ low: box.min.toArray(), high: box.max.toArray(), seams: seamsOf(box, volume * LEAKS), room: volume * AIRTIGHT }), view = createFloodedView(renderer, cabin, CHURN), motion = new THREE.Vector3()
  const sinking = () => ship.deep > 0
  washed.uPanes = { get value() { return view.panes } }
  root.add(view.group)
  return {
    glaze: view.glaze,
    get covered() { return ship.aboard && sinking() ? view.covered : -1 },
    within: water => ({ ...water, planeAt: (...at) => water.planeAt(...at), depthOver: (eye, afloat) => ship.aboard && sinking() ? clamp(cabin.over(eye), -1, 9) : water.depthOver(eye, afloat) }),
    get closedOver() { return !ship.aboard || cabin.fill > FULL },
    empty() { cabin.empty() },
    update(dt) {
      if (!sinking()) return
      model.updateWorldMatrix(true, false)
      cabin.update(dt, model, motion.set(0, ship.heave.speed, 0), 1)
    },
    look(t, camera) {
      const inside = ship.aboard && sinking()
      if (inside) view.look(t, camera, model)
      else {
        view.leave()
        view.uSea.value.set(0, 0, 0, -1)
      }
      washed.uToCabin.value.copy(model.matrixWorld).invert().premultiply(aside)
      washed.uCabin.value.set(reach.x, reach.y, reach.z, !inside || !view.wetted ? 0 : view.covered < 0 ? 2 : 1)
    },
  }
}
