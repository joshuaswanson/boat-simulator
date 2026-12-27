import { Fleet } from './airwing.js'
import { DECK, HANGAR, edge } from './flattop-plan.js'
import { MODEXES } from './flattop-signs.js'
import { Steel, at } from './steel.js'

const INBOARD = Math.PI / 2, OUT = 8.6
const starboard = (x, turn = INBOARD) => ({ x, z: edge(x, 1) - OUT, turn })
const LAUNCHING = { x: 53, z: -4.15, turn: 0.025 }
const HORNETS = [
  ...[138, 126.5, 115, 103.5, 92].map(x => starboard(x, 1.08)), ...[57, 46.5, 36, 1.4, -9, -19.4, -29.8, -88].map(x => starboard(x)),
  ...[-94, -106, -118].map(x => ({ x, z: OUT - 41, turn: -INBOARD })), { x: 19, z: 7, turn: INBOARD, y: HANGAR }, { x: -26, z: 7, turn: INBOARD, y: HANGAR }, { x: -107, z: 5, turn: INBOARD, y: HANGAR },
]
const COVERED = new Set([7, 13, 14, 16])
const HAWKEYES = [{ x: -8, z: 8.6 }, { x: -52, z: 12.8 }, { x: -80, z: 14.4, turn: 0.04 }]
const SEAHAWKS = [{ x: -128, z: 23, turn: -0.2 }, { x: 74, z: 20, turn: 1.9 }]
const TRACTORS = [{ x: 71, z: 11.4 }, { x: 24, z: 20 }, { x: 20.4, z: 24, turn: 0.12 }, { x: -36.6, z: 14.5, turn: Math.PI }, { x: -70.6, z: 15.6 }, { x: -97.4, z: 21, turn: -0.3 }, { x: -88, z: -30 }, { x: 16, z: 9, turn: 0.2 }]
const CRANE = { x: -61, z: 21.4 }
const CARTS = [{ x: -43.6, z: 20.6 }, { x: -39.6, z: 22.8 }, { x: -39.6, z: 25 }, { x: -39.6, z: 27.2 }, { x: 70, z: 5.6 }]
const BULK = {
  hornet: [[-8, 6, 2.1, 2.2, 1.4], [-3.5, 1, 2.6, 8.8, 0.5]], 'hornet-spread': [[-8, 6, 2.1, 2.2, 1.4], [-3.5, 1, 2.6, 8.8, 0.5]],
  hawkeye: [[-7, 8, 2.6, 2.2, 2], [-2, 4, 3.2, 8, 1]], seahawk: [[-3, 4.2, 1.7, 2.2, 1.8]], crane: [[-3.9, 4, 1.2, 2.6, 0.9], [-3.8, -0.6, 2.1, 2.8, 1.2]],
}

export function parkAirWing(models, signs, glazing, gun) {
  const fleet = new Fleet(models, glazing, signs), massed = new Steel(5)
  const park = (name, { x, z, y = DECK, turn = 0 }, modex) => {
    fleet.park(name, { x, y, z, turn }, modex)
    const c = Math.cos(turn), s = Math.sin(turn)
    for (const [a, b, high, wide, tall] of BULK[name] ?? []) massed.beam(at(x + a * c, y + high, z - a * s), at(x + b * c, y + high, z - b * s), wide, tall, 0, { capped: true })
  }
  park('hornet-spread', LAUNCHING, MODEXES[0])
  HORNETS.forEach((spot, n) => {
    park('hornet', spot, MODEXES[(n + 1) % MODEXES.length])
    if (COVERED.has(n)) park('covers', spot)
  })
  HAWKEYES.forEach((spot, n) => park('hawkeye', spot, 600 + n))
  SEAHAWKS.forEach((spot, n) => park('seahawk', spot, 610 + n))
  TRACTORS.forEach((spot, n) => park('tractor', spot, 20 + n))
  park('crane', CRANE)
  CARTS.forEach(spot => park('cart', spot))
  park('phalanx', gun)
  return { fleet, massed }
}
