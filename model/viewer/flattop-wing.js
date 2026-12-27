import * as THREE from 'three'
import { hawkeye, markHawkeye, markHornet, seahawk, superHornet } from './aircraft.js'
import { DECK, HANGAR, edge } from './flattop-plan.js'
import { MODEXES } from './flattop-signs.js'
import { Steel, at } from './steel.js'

const INBOARD = Math.PI / 2, OUT = 8.6
const starboard = (x, turn = INBOARD) => ({ x, z: edge(x, 1) - OUT, turn })
const LAUNCHING = { x: 53, z: -4.15, turn: 0.025, spread: true }
const HORNETS = [
  LAUNCHING, ...[138, 126.5, 115, 103.5, 92].map(x => starboard(x, 1.08)), ...[57, 46.5, 36, 1.4, -9, -19.4, -29.8, -88].map(x => starboard(x)),
  ...[-94, -106, -118].map(x => ({ x, z: OUT - 41, turn: -INBOARD })), { x: 19, z: 7, turn: INBOARD, y: HANGAR }, { x: -26, z: 7, turn: INBOARD, y: HANGAR }, { x: -107, z: 5, turn: INBOARD, y: HANGAR },
]
const HAWKEYES = [{ x: -8, z: 8.6, turn: 0 }, { x: -52, z: 12.8, turn: 0 }, { x: -80, z: 14.4, turn: 0.04 }]
const SEAHAWKS = [{ x: -128, z: 23, turn: -0.2 }, { x: 74, z: 20, turn: 1.9 }]

const shared = original => {
  const own = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(original.attributes)) own.setAttribute(name, attribute)
  own.setIndex(original.index)
  own.userData.bulk = original.userData.bulk
  own.boundingSphere = original.boundingSphere
  return own
}

export function parkAirWing(mesh, signs, glazing) {
  const parked = [], massed = new Steel(5)
  const park = ({ body: geometry, clear }, spots, mark, bulk) => {
    geometry.computeBoundingSphere()
    spots.forEach((spot, n) => {
      const { x, z, turn, y = DECK } = spot, craft = mesh(shared(geometry)), up = at(0, 1, 0), foot = at(x, y, z)
      craft.position.copy(foot)
      craft.rotation.y = turn
      craft.frustumCulled = true
      parked.push(craft)
      if (clear) craft.add(Object.assign(new THREE.Mesh(clear, glazing), { renderOrder: -1 }))
      mark?.((id, p, along, rise, tall) => signs.put(id, p.applyAxisAngle(up, turn).add(foot), along.applyAxisAngle(up, turn), rise.applyAxisAngle(up, turn), tall), n)
      const c = Math.cos(turn), s = Math.sin(turn)
      for (const [a, b, high, wide, tall] of bulk) massed.beam(at(x + a * c, y + high, z - a * s), at(x + b * c, y + high, z - b * s), wide, tall, 0, { capped: true })
    })
  }
  const folded = HORNETS.filter(h => !h.spread), number = n => MODEXES[n % MODEXES.length], bulk = [[-8, 6, 2.1, 2.2, 1.4], [-3.5, 1, 2.6, 8.8, 0.5]]
  park(superHornet(), folded, (put, n) => markHornet(signs, put, { modex: number(n + 1) }), bulk)
  park(superHornet({ folded: false }), [LAUNCHING], put => markHornet(signs, put, { modex: number(0), folded: false }), bulk)
  park(hawkeye(), HAWKEYES, (put, n) => markHawkeye(signs, put, 600 + n), [[-7, 8, 2.6, 2.2, 2], [-2, 4, 3.2, 8, 1]])
  park(seahawk(), SEAHAWKS, null, [[-3, 4.4, 1.7, 2.2, 1.8]])
  return { parked, massed }
}
