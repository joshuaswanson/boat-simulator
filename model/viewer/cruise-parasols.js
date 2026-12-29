import * as THREE from 'three'
import { LIDO, SUN } from './cruise-plan.js'
import { WIND, weather } from './sea.js'

const SIDES = 8, REACH = 1.45, TOP = 2.62, RIM = 2.12, WEAKEST = 7.2, STRONGEST = 9.8, SET_UP_AGAIN = 5
const COLOURS = [0x1ea9b4, 0xeeeeea, 0xdd5a45].map(c => new THREE.Color(c))

function canopy() {
  const spots = [], rim = k => [REACH * Math.cos(k * 2 * Math.PI / SIDES), RIM - TOP, REACH * Math.sin(k * 2 * Math.PI / SIDES)], hem = k => { const [x, y, z] = rim(k); return [x * 1.01, y - 0.14, z * 1.01] }
  for (let k = 0; k < SIDES; k++) spots.push(0, 0, 0, ...rim(k + 1), ...rim(k), ...rim(k), ...rim(k + 1), ...hem(k), ...hem(k), ...rim(k + 1), ...hem(k + 1))
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
  shape.computeVertexNormals()
  return shape
}

/** the canopies on the sun decks, which the wind rips off their poles one by one and carries overboard */
export function createParasols(ship) {
  const stands = [-1, 1].flatMap(side => [
    ...Array.from({ length: 11 }, (_, k) => ({ x: -3.42 + 5.75 * k, y: SUN, z: 14.6 * side, colour: COLOURS[k % 3] })),
    ...Array.from({ length: 4 }, (_, k) => ({ x: -81.4 + 5.75 * k, y: LIDO, z: 13.9 * side, colour: COLOURS[2] })),
  ])
  const mesh = new THREE.InstancedMesh(canopy(), new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }), stands.length)
  const tops = stands.map(({ x, y, z }, k) => ({ home: new THREE.Vector3(x, y + TOP, z), at: new THREE.Vector3(x, y + TOP, z), speed: new THREE.Vector3(), turn: new THREE.Euler(), holds: WEAKEST + (STRONGEST - WEAKEST) * ((k * 0.618) % 1), spin: 1.5 + 3 * ((k * 0.381) % 1), state: 'up' }))
  const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), whole = new THREE.Vector3(1, 1, 1), none = new THREE.Vector3(1e-4, 1e-4, 1e-4), wind = new THREE.Vector3()
  stands.forEach(({ colour }, k) => mesh.setColorAt(k, colour))
  Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false })

  function fly(top, t, dt) {
    const { at, speed, turn, spin } = top
    speed.x += (wind.x - speed.x) * 0.9 * dt
    speed.z += (wind.z - speed.z) * 0.9 * dt
    speed.y += (-2.4 + 3.6 * Math.sin(t * spin * 0.8 + spin * 9) - 0.7 * speed.y) * dt
    at.addScaledVector(speed, dt)
    turn.x += spin * 1.1 * dt
    turn.z += spin * 1.7 * dt
    const aboard = Math.abs(at.z) < 18 && at.x > -120 && at.x < 60
    if (aboard && at.y < LIDO + 1.2) {
      at.y = LIDO + 1.2
      speed.y = 2 + Math.abs(speed.y) * 0.5
    }
    if (at.y < -1 || at.length() > 500) top.state = 'gone'
  }

  function advance(t, dt) {
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), blow = 0.6 * weather.wind, gusty = weather.force + 0.5 * ship.gust
    wind.set((WIND.x * c - WIND.y * s) * blow - ship.speed, 0, (WIND.x * s + WIND.y * c) * blow)
    tops.forEach((top, k) => {
      if (top.state === 'up' && gusty > top.holds) {
        top.state = 'loose'
        top.speed.set(0.3 * wind.x, 4.5, 0.3 * wind.z)
      }
      if (top.state === 'loose') fly(top, t, dt)
      if (top.state === 'gone' && weather.force < SET_UP_AGAIN) reset(top)
      const flutter = top.state === 'up' ? 0.012 * weather.force * Math.sin(t * (5 + top.spin) + k) : 0
      if (top.state === 'up') top.turn.set(flutter, 0, 0.6 * flutter)
      mesh.setMatrixAt(k, matrix.compose(top.at, quaternion.setFromEuler(top.turn), top.state === 'gone' ? none : whole))
    })
    mesh.instanceMatrix.needsUpdate = true
  }

  function reset(top) {
    top.state = 'up'
    top.at.copy(top.home)
    top.turn.set(0, 0, 0)
  }

  return { mesh, advance, renew: () => tops.forEach(reset) }
}
