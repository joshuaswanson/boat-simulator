import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { KIND } from './tuebingen-facade.js'
import { level } from './level.js'
import { UNREFLECTED } from './ripples.js'
import { awayFrom, fromLand, heightAt } from './tuebingen-land.js'

const PROVISIONS = /^loose2[789]/, WOODS = { iron: null, caulk: null, paint: null, plate: null, pole: [0.30, 0.22, 0.12], slat: [0.22, 0.13, 0.07], deck: [0.20, 0.11, 0.055] }, BOARD = [0.135, 0.068, 0.034]
/** about where each punt lies, and which way her bank is */
const MOORED = [[1040, 1], [1051, 1], [1066, 1], [1079, 1], [1152, 1], [1166, 1], [1181, 1], [1202, 1], [1215, 1], [1228, 1], [1120, -1], [1142, -1], [1166, -1], [1330, 1], [1344, 1], [1362, 1]]
export const HALF = 4.3, BEAM = 0.72
const OFF_THE_BANK = 1.25, YIELDS = 0.55, TIED = 0.5, STOWED = new THREE.Vector3(0.1, 0.40, 0.31), NOWHERE = new THREE.Vector3()

/** the trade's own punts, tied up along the banks: each gives way to a shove and swings back on her chain */
export function berths() {
  const way = new THREE.Vector2()
  return MOORED.flatMap(([x, side], k) => {
    let z = side > 0 ? 330 : 520
    while (z > 300 && z < 560 && fromLand(x, z) < OFF_THE_BANK) z += 0.25 * side
    if (Math.abs(fromLand(x, z) - OFF_THE_BANK) > 0.5) return []
    awayFrom(fromLand, x, z, way)
    return [{ x, z, heading: Math.atan2(way.x, way.y) + (k % 3 ? 0 : Math.PI) + 0.05 * Math.sin(9 * k), outX: way.x, outZ: way.y, off: 0, going: 0, heel: 0, rolling: 0, phase: 2.4 * k, gone: false }]
  })
}

const STEPS = 40, UNDER_THE_GUNWALE = 0.02, PLANKS = 0.045
/** a lid nobody sees, lying in the punt at the height of the river, which keeps the river out of her */
function lidFor(position, painted) {
  const wide = new Float32Array(STEPS + 1), long = HALF + 0.9
  for (let k = 0; k < painted; k++) {
    const y = position[3 * k + 1]
    if (y < -0.25 || y > 0.2) continue
    const at = Math.round((position[3 * k] + long) / (2 * long) * STEPS)
    if (at >= 0 && at <= STEPS) wide[at] = Math.max(wide[at], Math.abs(position[3 * k + 2]))
  }
  const known = [...wide.keys()].filter(k => wide[k] > 0), at = [], index = []
  for (let k = known[0]; k <= known[known.length - 1]; k++) {
    const before = known.findLast(n => n <= k), after = known.find(n => n >= k), half = Math.max(THREE.MathUtils.lerp(wide[before], wide[after], (k - before) / (after - before || 1)) - PLANKS, 0), x = k / STEPS * 2 * long - long, first = at.length / 3
    at.push(x, UNDER_THE_GUNWALE, -half, x, UNDER_THE_GUNWALE, half)
    if (first) index.push(first - 2, first - 1, first, first, first - 1, first + 1)
  }
  return new THREE.BufferGeometry().setIndex(index).setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
}

export async function createPunts(land, material) {
  const { scene } = await new GLTFLoader().setPath('stocherkahn/').setMeshoptDecoder(MeshoptDecoder).loadAsync('stocherkahn.glb'), position = [], normal = [], uv = [], paint = [], index = [], p = new THREE.Vector3(), turn = new THREE.Matrix3()
  const box = new THREE.Box3(), hull = new THREE.Box3(), poles = new THREE.Box3(), isPole = part => part.material.name.startsWith('pole')
  scene.updateMatrixWorld(true)
  scene.traverse(part => { if (part.isMesh) (isPole(part) ? poles : hull).union(box.setFromObject(part)) })
  const middle = (hull.min.x + hull.max.x) / 2, moves = poles.getCenter(new THREE.Vector3()).negate().add(new THREE.Vector3(middle, 0, 0)).add(STOWED)
  scene.traverse(part => {
    if (!part.isMesh) return
    const look = part.material.name.replace(/^loose\d+/, ''), colour = look in WOODS ? WOODS[look] : BOARD, { position: at, normal: out, uv: on } = part.geometry.attributes, first = position.length / 3
    if (!colour || PROVISIONS.test(part.material.name)) return
    turn.getNormalMatrix(part.matrixWorld)
    for (let k = 0; k < at.count; k++) {
      position.push(...p.fromBufferAttribute(at, k).applyMatrix4(part.matrixWorld).add(isPole(part) ? moves : NOWHERE))
      normal.push(...p.fromBufferAttribute(out, k).applyMatrix3(turn).normalize())
      uv.push(on ? on.getX(k) : 0, on ? on.getY(k) : 0)
      paint.push(...colour)
    }
    for (let k = 0; k < part.geometry.index.count; k++) index.push(first + part.geometry.index.getX(k))
  })
  const many = position.length / 3, hullOnly = position.slice(), geometry = new THREE.BufferGeometry().setIndex(index), punts = berths()
  for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['paint', paint, 3], ['face', Array.from({ length: many }, () => [0, 0, 0.37, KIND.JOINERY]).flat(), 4], ['ground', new Array(many).fill(0), 1]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size))
  geometry.translate(-middle, 0, 0)
  for (let k = 0; k < hullOnly.length; k += 3) hullOnly[k] -= middle
  const mesh = Object.assign(new THREE.InstancedMesh(geometry, material, punts.length), { castShadow: true, receiveShadow: true, frustumCulled: false }), lies = new THREE.Object3D()
  const lid = Object.assign(new THREE.InstancedMesh(lidFor(hullOnly, many), new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), punts.length), { instanceMatrix: mesh.instanceMatrix, frustumCulled: false, renderOrder: 1 })
  lid.layers.set(UNREFLECTED)
  land.add(mesh, lid)
  let t = 0
  return {
    punts,
    /** what is left of them where something heavy has come down */
    crush(pressedAt) { for (const punt of punts) { const left = pressedAt(punt.x, punt.z); if (left && left < 1.2) punt.gone = true } },
    near(here, reach, feel) { for (const punt of punts) if (!punt.gone && !(punt.fills > 0.5) && Math.hypot(punt.x - here.x, punt.z - here.y) < reach + HALF) feel(punt) },
    shove(punt, hit, tonnes) {
      const share = Math.min(hit * tonnes / (tonnes + 0.6), 5)
      punt.going -= YIELDS * share
      punt.rolling += 0.35 * share
      return Math.max(1 - 0.6 / (tonnes + 0.6), 0.1)
    },
    /** lets the water in, until it lies on the bed */
    hole(punt) { punt.fills = 1e-3; punt.rolling += Math.random() < 0.5 ? 1 : -1 },
    update(dt) {
      t += dt
      punts.forEach((punt, k) => {
        punt.going = (punt.going - TIED * punt.off * dt) * Math.exp(-0.9 * dt)
        punt.off = Math.max(Math.min(punt.off + punt.going * dt, 1.2), -OFF_THE_BANK + BEAM + 0.1)
        punt.rolling = (punt.rolling - 9 * punt.heel * dt) * Math.exp(-0.8 * dt)
        punt.heel = THREE.MathUtils.clamp(punt.heel + punt.rolling * dt, -0.35, 0.35)
        if (punt.fills) punt.fills = Math.min(punt.fills + dt * (0.03 + 0.16 * punt.fills), 1)
        const sinks = THREE.MathUtils.smoothstep(punt.fills ?? 0, 0, 1), down = sinks * Math.max(level.value - heightAt(punt.x + punt.off * punt.outX, punt.z + punt.off * punt.outZ) - 0.1, 0.5)
        const { x, z, outX, outZ, phase, off, heading } = punt
        lies.scale.setScalar(punt.gone ? 0 : 1)
        lies.position.set(x + off * outX, level.value - down + 0.012 * (1 - sinks) * Math.sin(1.1 * t + phase), z + off * outZ)
        lies.rotation.set(punt.heel + 0.3 * sinks * Math.sin(5 * phase) + 0.012 * Math.sin(1.3 * t + 2 * phase), heading + 0.012 * Math.sin(0.4 * t + phase), 0.004 * Math.sin(0.9 * t + phase), 'YXZ')
        lies.updateMatrix()
        mesh.setMatrixAt(k, lies.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}
