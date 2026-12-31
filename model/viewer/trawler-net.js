import * as THREE from 'three'
import { BAG } from './trawler-plan.js'
import { Tubes } from './tubes.js'

const COIL_FOOT = -0.632, LOOSE_ENDS = -0.745, LIT_AT = -0.95, INTO_THE_COIL = { y: -0.56, r: 0.066 }, STEPS = 9
const { PI, cos, sin } = Math, { lerp } = THREE.MathUtils
const lump = (a, t) => 1 + 0.05 * sin(3 * a + 5 * t) + 0.03 * sin(5 * a - 9 * t)
const SORTS = {
  bagrope: { thick: 0.013, sides: 7, lifted: 0.030, from: 0.085, turns: 0, angles: Array.from({ length: 6 }, (_, k) => 2 * PI * k / 6 + 0.3) },
  bagnet: { thick: 0.0065, sides: 5, lifted: 0.018, from: 0.095, turns: 2.6, angles: Array.from({ length: 60 }, (_, k) => ({ a: 2 * PI * k / 30, way: k < 30 ? 1 : -1 })) },
}
const at = new THREE.Vector3()

function cutLooseEnds({ geometry, matrixWorld }) {
  const { position } = geometry.attributes, { array } = geometry.index, kept = [], high = i => at.fromBufferAttribute(position, i).applyMatrix4(matrixWorld).y - BAG.y
  for (let i = 0; i < array.length; i += 3) {
    const middle = (high(array[i]) + high(array[i + 1]) + high(array[i + 2])) / 3
    if (middle > COIL_FOOT || middle < LOOSE_ENDS) kept.push(array[i], array[i + 1], array[i + 2])
  }
  geometry.setIndex(kept)
}

function daylightNear({ geometry: { attributes: { position, uv1 } }, matrixWorld }) {
  let best = 0, least = Infinity
  for (let i = 0; i < position.count; i++) {
    const off = Math.abs(at.fromBufferAttribute(position, i).applyMatrix4(matrixWorld).y - BAG.y - LIT_AT)
    if (off < least) [least, best] = [off, i]
  }
  return [uv1.getX(best), uv1.getY(best)]
}

/** the ropes and the twine about the full net, gathered at its neck and carried up into the coil it hangs by */
export function gatherNeck(part) {
  const { thick, sides, lifted, from, turns, angles } = SORTS[part.material.name], tubes = new Tubes(angles.map(() => STEPS), part.material, 0, sides), light = daylightNear(part)
  if (!turns) cutLooseEnds(part)
  angles.forEach((angle, n) => {
    const { a: start, way } = turns ? angle : { a: angle, way: 0 }, a = start + way * turns * from, foot = 0.09 * lump(a, from) + lifted, low = -0.55 - 2.70 * from
    tubes.lay(n, (s, p) => {
      const up = s * s * (3 - 2 * s), r = lerp(foot, INTO_THE_COIL.r, up), turned = a - way * 0.35 * s
      p.set(BAG.x + r * cos(turned), BAG.y + lerp(low, INTO_THE_COIL.y, s), BAG.z - r * sin(turned))
    }, () => thick)
  })
  const { geometry, mesh } = tubes
  geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(Array.from({ length: geometry.attributes.position.count }, () => light).flat(), 2))
  return mesh
}
export const gathers = name => name in SORTS
