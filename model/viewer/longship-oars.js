import * as THREE from 'three'
import { breadth } from './longship-plan.js'
import { OARPORTS } from './longship/gear.js'
import { swungIn } from './oar-room.js'
import { seenHeight } from './sea.js'

const { damp, lerp, smoothstep, smootherstep } = THREE.MathUtils
const INBOARD = 1.15, OUTBOARD = 4.15, WETTED = 3.75, SIDES = 12
const DRIVE = 0.40, FORWARD = 0.50, BACK = -0.52, DEEP = 0.18, SKIMS = 0.10, LIFTS = 0.24, TRAILED_AT = 0.62, FEATHERED = 1.25

const STATIONS = [
  [-1.15, 0.004, 0.004], [-1.14, 0.021, 0.021], [-0.92, 0.021, 0.021], [-0.88, 0.036, 0.036], [0, 0.036, 0.036], [1.6, 0.031, 0.031], [2.75, 0.026, 0.026], [3.05, 0.030, 0.022],
  [3.25, 0.060, 0.017], [3.50, 0.080, 0.014], [3.95, 0.088, 0.010], [4.10, 0.080, 0.008], [4.15, 0.050, 0.005], [4.152, 0.002, 0.002],
]

function oarShape() {
  const position = [], normal = [], uv = [], index = []
  STATIONS.forEach(([x, tall, thick], i) => {
    for (let k = 0; k <= SIDES; k++) {
      const a = 2 * Math.PI * k / SIDES, c = Math.cos(a), s = Math.sin(a), long = Math.hypot(c / tall, s / thick)
      position.push(x, c * tall, s * thick)
      normal.push(0, c / tall / long, s / thick / long)
      uv.push(x / 32 + 0.5, a * 0.03 / 32 + 0.5)
      const at = i * (SIDES + 1) + k
      if (i < STATIONS.length - 1 && k < SIDES) index.push(at, at + 1, at + SIDES + 1, at + 1, at + SIDES + 2, at + SIDES + 1)
    }
  })
  const made = new THREE.BufferGeometry().setIndex(index)
  for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) made.setAttribute(name, new THREE.Float32BufferAttribute(values, size))
  return made
}

const swing = phase => phase < DRIVE ? lerp(FORWARD, BACK, 0.5 - 0.5 * Math.cos(Math.PI * phase / DRIVE)) : lerp(BACK, FORWARD, 0.5 - 0.5 * Math.cos(Math.PI * (phase - DRIVE) / (1 - DRIVE)))
const driven = phase => phase < DRIVE ? phase / DRIVE : 0
const recovered = phase => phase < DRIVE ? 0 : (phase - DRIVE) / (1 - DRIVE)
const immersed = phase => smootherstep(Math.sin(Math.PI * driven(phase)), 0, 0.85)
const height = phase => lerp(SKIMS + LIFTS * Math.sin(Math.PI * recovered(phase)) ** 2, -DEEP, immersed(phase))
const feathered = phase => smootherstep(recovered(phase), 0, 0.4) * (1 - smootherstep(recovered(phase), 0.55, 0.98))

export function createOars(skins, splash) {
  const mesh = new THREE.InstancedMesh(oarShape(), skins('oar', { aloft: true }), OARPORTS.length), place = new THREE.Matrix4(), out = new THREE.Vector3(), flat = new THREE.Vector3(), over = new THREE.Vector3(), blade = new THREE.Vector3(), up = new THREE.Vector3()
  Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false })
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const oars = OARPORTS.map(([x, y, z, side]) => {
    const widens = Math.atan2(breadth(x - 3.4, y) - breadth(x, y), 3.4)
    return { x, y, z, side, trailed: -Math.PI / 2 + 0.20 + Math.max(widens, -0.1), along: -Math.PI / 2 + 0.03 + Math.max(widens, -0.1), late: 0.022 * (Math.random() - 0.5), reach: 0.94 + 0.1 * Math.random(), dip: Math.asin((y - TRAILED_AT) / WETTED), was: 0 }
  })

  const sides = [...new Set(oars.map(({ side }) => side))].map(side => ({ side, oars: oars.filter(oar => oar.side === side), aft: 0 }))

  return {
    mesh,
    update(dt, ship) {
      const { matrixWorld } = mesh.parent, rowing = smoothstep(ship.rowing, 0.05, 0.9)
      up.setFromMatrixColumn(matrixWorld, 1)
      for (const bank of sides) bank.aft = swungIn(bank.aft, dt, ship, mesh.parent, 3 * bank.oars.length, (share, k, point) => {
        const { x, y, z, side, trailed, along } = bank.oars[Math.floor(k / 3)], angle = lerp(lerp(trailed, 0, rowing), along, share), far = OUTBOARD * (0.5 + 0.25 * (k % 3))
        return point.set(x + far * Math.sin(angle), y, z + side * far * Math.cos(angle))
      })
      oars.forEach((oar, i) => {
        const { aft } = sides.find(({ side }) => side === oar.side), plying = rowing * (1 - smoothstep(aft, 0.02, 0.3)), phase = (ship.stroke + oar.late + 1) % 1, angle = lerp(lerp(oar.trailed, swing(phase) * oar.reach, plying), oar.along, smoothstep(aft, 0, 1)), under = immersed(phase)
        const aim = dip => out.set(Math.sin(angle) * Math.cos(dip), -Math.sin(dip), oar.side * Math.cos(angle) * Math.cos(dip))
        aim(oar.dip)
        blade.set(oar.x, oar.y, oar.z).addScaledVector(out, WETTED)
        const level = blade.y
        blade.applyMatrix4(matrixWorld)
        const sea = level - (blade.y - seenHeight(blade.x, blade.z)) / Math.max(up.y, 0.5), wanted = lerp(TRAILED_AT, sea + height(phase), plying)
        oar.dip = damp(oar.dip, Math.asin(THREE.MathUtils.clamp((oar.y - wanted) / WETTED, -0.24, 0.52)), 14, dt)
        aim(oar.dip)
        flat.set(-out.z, 0, out.x).normalize().multiplyScalar(oar.side)
        over.crossVectors(flat, out)
        const feather = plying * feathered(phase) * FEATHERED, c = Math.cos(feather), s = Math.sin(feather)
        place.set(out.x, over.x * c + flat.x * s, flat.x * c - over.x * s, oar.x, out.y, over.y * c + flat.y * s, flat.y * c - over.y * s, oar.y, out.z, over.z * c + flat.z * s, flat.z * c - over.z * s, oar.z, 0, 0, 0, 1)
        mesh.setMatrixAt(i, place)
        if (plying > 0.5 && (under > 0.5) !== (oar.was > 0.5)) splash(blade, under > 0.5)
        oar.was = under
      })
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}
