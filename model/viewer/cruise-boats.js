import * as THREE from 'three'
import { skin, worn } from './cruise-skin.js'

const STATIONS = Array.from({ length: 7 }, (_, k) => 23 * k - 80.5), SCENERY = ['mock', 'mockdeck', 'lamp'], SLIGHT = ['rope', 'bronze', 'steel', 'rail', 'wire', 'yellow', 'nameStar', 'namePort'], NEAR = 330

/** hangs the seven enclosed boats along each side, the port side's being the mirror of the starboard's */
export function hangBoats(pattern, light) {
  const group = new THREE.Group(), fine = [], lights = { ...worn, uDay: { value: light[0] }, uLamps: { value: light[1] } }, skins = {}, place = new THREE.Matrix4(), berths = [1, -1].map(side => {
    const berth = new THREE.Group()
    berth.scale.z = side
    group.add(berth)
    return berth
  })
  pattern.updateMatrixWorld(true)
  pattern.traverse(part => {
    const name = part.isMesh && part.material.name
    if (!name || SCENERY.includes(name)) return
    const material = skins[name] ??= skin(name, { lights })
    berths.forEach((berth, k) => {
      if (name === (k ? 'nameStar' : 'namePort')) return
      const boats = new THREE.InstancedMesh(part.geometry, material, STATIONS.length)
      STATIONS.forEach((x, i) => boats.setMatrixAt(i, place.makeTranslation(x, 0, 0).multiply(part.matrixWorld)))
      Object.assign(boats, { castShadow: true, receiveShadow: true, frustumCulled: false })
      if (SLIGHT.includes(name)) fine.push(boats)
      berth.add(boats)
    })
  })
  const seen = distance => { for (const boats of fine) boats.visible = distance < NEAR }
  return { group, seen }
}
