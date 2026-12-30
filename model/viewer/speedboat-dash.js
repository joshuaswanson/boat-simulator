import * as THREE from 'three'
import { DIALS, FACING, GAUGES, SCREEN } from './speedboat-plan.js'
import { origin } from './sea.js'

const { clamp, damp, radToDeg } = THREE.MathUtils
const CELL = 256, REDRAWN = 0.05, KNOTS = 1.9438, SWEEP = 2.25, INK = '#f2f0e8', FAINT = '#9b988f', RED = '#e2341f', FACE = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", sans-serif'
const WIDE = 512, HIGH = 335, METRE = 0.62, REMEMBERED = 160
const RPM = { idle: 700, most: 5200 }
const GAUGE = [
  { word: 'RPM × 1000', marks: ['0', '1', '2', '3', '4', '5', '6'], ticks: 30, whole: 5, red: 0.87 }, { word: 'KNOTS', marks: ['0', '10', '20', '30', '40', '50', '60'], ticks: 30, whole: 5 },
  { word: 'TEMP', marks: ['C', '', 'H'], ticks: 8, whole: 4, red: 0.85 }, { word: 'FUEL', marks: ['E', '½', 'F'], ticks: 8, whole: 4 }, { word: 'OIL', marks: ['0', '80'], ticks: 4, whole: 2 }, { word: 'VOLTS', marks: ['8', '16'], ticks: 4, whole: 2 },
]

const sheet = (wide, high) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: high }), pen = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas)
  return { canvas, pen, map: Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }) }
}

function print(pen, { word, marks, ticks, whole, red }) {
  const small = ticks < 10
  for (let k = 0; k <= ticks; k++) {
    pen.save()
    pen.rotate(-SWEEP + 2 * SWEEP * k / ticks)
    pen.fillStyle = red && k / ticks >= red ? RED : INK
    const long = k % whole === 0, wide = small ? 7 : long ? 5 : 2.5
    pen.fillRect(-wide / 2, -118, wide, long ? 22 : 12)
    pen.restore()
  }
  Object.assign(pen, { textAlign: 'center', textBaseline: 'middle', fillStyle: INK, font: `600 ${small ? 42 : 30}px ${FACE}` })
  marks.forEach((mark, k) => {
    const a = -SWEEP + 2 * SWEEP * k / (marks.length - 1)
    pen.fillText(mark, 78 * Math.sin(a), -78 * Math.cos(a))
  })
  Object.assign(pen, { fillStyle: FAINT, font: `600 ${small ? 34 : 17}px ${FACE}` })
  pen.fillText(word, 0, small ? 88 : 58)
}

function needle(pen, share) {
  pen.save()
  pen.rotate(-SWEEP + 2 * SWEEP * clamp(share, -0.02, 1.02))
  pen.fillStyle = RED
  pen.beginPath()
  pen.moveTo(-5, 22)
  pen.lineTo(-1.6, -104)
  pen.lineTo(1.6, -104)
  pen.lineTo(5, 22)
  pen.fill()
  pen.restore()
  pen.fillStyle = '#1b1b1c'
  pen.beginPath()
  pen.arc(0, 0, 15, 0, 2 * Math.PI)
  pen.fill()
}

const onEach = (pen, draw) => GAUGE.forEach((gauge, k) => {
  pen.save()
  pen.translate(CELL * (k % 3 + 0.5), CELL * (Math.floor(k / 3) + 0.5))
  draw(gauge, k)
  pen.restore()
})

function discs() {
  const position = [], uv = [], index = [], around = 40
  DIALS.forEach(({ x, y, r }, k) => {
    const base = position.length / 3, u = (k % 3 + 0.5) / 3, v = 1 - (Math.floor(k / 3) + 0.5) / 2
    position.push(x, y, 0)
    uv.push(u, v)
    for (let i = 0; i < around; i++) {
      const a = 2 * Math.PI * i / around
      position.push(x + r * Math.cos(a), y + r * Math.sin(a), 0)
      uv.push(u + Math.cos(a) / 6, v + Math.sin(a) / 4)
      index.push(base, base + 1 + i, base + 1 + (i + 1) % around)
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

export function createDash() {
  const printed = sheet(3 * CELL, 2 * CELL), dials = sheet(3 * CELL, 2 * CELL), screen = sheet(WIDE, HIGH), face = new THREE.Group(), track = [], reads = GAUGE.map(() => 0)
  const upright = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), FACING.clone().cross(new THREE.Vector3(0, 0, 1)), FACING))
  const gauges = new THREE.Mesh(discs(), new THREE.MeshStandardMaterial({ map: dials.map, emissiveMap: dials.map, emissive: 0xffe2b8, emissiveIntensity: 0, roughness: 0.18 })), plotter = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.wide, SCREEN.high), new THREE.MeshBasicMaterial({ map: screen.map, toneMapped: false }))
  for (const [mesh, at, proud] of [[gauges, GAUGES, 0.0056], [plotter, SCREEN.at, 0.0010]]) {
    mesh.quaternion.copy(upright)
    mesh.position.copy(at).addScaledVector(FACING, proud)
    face.add(mesh)
  }
  printed.pen.fillStyle = '#101112'
  printed.pen.fillRect(0, 0, 3 * CELL, 2 * CELL)
  onEach(printed.pen, gauge => print(printed.pen, gauge))
  let since = 1, warmth = 0.2

  function chart(ship) {
    const { pen, map } = screen, x = origin.x, z = origin.y, knots = Math.max(ship.speed * KNOTS, 0), degrees = (450 - radToDeg(ship.heading)) % 360
    const last = track[0]
    if (!last || Math.hypot(x - last.x, z - last.z) > 6) track.unshift({ x, z })
    if (track.length > REMEMBERED) track.length = REMEMBERED
    pen.fillStyle = '#0d2e46'
    pen.fillRect(0, 0, WIDE, HIGH)
    const mid = { x: 330, y: 205 }
    pen.save()
    pen.beginPath()
    pen.rect(150, 0, WIDE - 150, HIGH)
    pen.clip()
    Object.assign(pen, { strokeStyle: '#1d4a68', lineWidth: 1.5 })
    const apart = 100 * METRE
    pen.beginPath()
    for (let gx = -((x * METRE) % apart) - 4 * apart; gx < 4 * apart; gx += apart) { pen.moveTo(mid.x + gx, 0); pen.lineTo(mid.x + gx, HIGH) }
    for (let gz = -((z * METRE) % apart) - 4 * apart; gz < 4 * apart; gz += apart) { pen.moveTo(150, mid.y + gz); pen.lineTo(WIDE, mid.y + gz) }
    pen.stroke()
    Object.assign(pen, { strokeStyle: '#ffb43c', lineWidth: 3.5, lineJoin: 'round' })
    pen.beginPath()
    pen.moveTo(mid.x, mid.y)
    for (const spot of track) pen.lineTo(mid.x + (spot.x - x) * METRE, mid.y + (spot.z - z) * METRE)
    pen.stroke()
    pen.translate(mid.x, mid.y)
    pen.rotate(Math.PI / 2 - ship.heading)
    pen.fillStyle = INK
    pen.beginPath()
    pen.moveTo(0, -17)
    pen.lineTo(9, 12)
    pen.lineTo(0, 7)
    pen.lineTo(-9, 12)
    pen.fill()
    pen.restore()
    pen.fillStyle = '#07151f'
    pen.fillRect(0, 0, 150, HIGH)
    const say = (text, y, size, colour) => {
      Object.assign(pen, { font: `600 ${size}px ${FACE}`, fillStyle: colour, textAlign: 'center', textBaseline: 'alphabetic' })
      pen.fillText(text, 75, y)
    }
    say(knots.toFixed(knots < 9.95 ? 1 : 0), 92, 78, INK)
    say('kn', 122, 26, FAINT)
    say(`${String(Math.round(degrees) % 360).padStart(3, '0')}°`, 208, 56, INK)
    say(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8], 240, 30, '#ffb43c')
    map.needsUpdate = true
  }

  return {
    face,
    forget() { track.length = 0 },
    update(dt, ship, light, lit) {
      const alive = ship.running ? 1 : 0, revs = clamp(ship.revs, 0, 1.12), wanted = [alive * (RPM.idle + (RPM.most - RPM.idle) * revs) / 6000, Math.max(ship.speed * KNOTS, 0) / 60, warmth, 0.78, alive * (0.45 + 0.3 * revs), alive ? 0.72 : 0.48]
      warmth = damp(warmth, ship.running ? 0.5 : 0.35, 0.03, dt)
      wanted.forEach((value, k) => { reads[k] = damp(reads[k], value, 9, dt) })
      plotter.material.color.setScalar(alive * light)
      gauges.material.emissiveIntensity = 0.35 * lit
      since += dt
      if (since < REDRAWN) return
      since = 0
      dials.pen.drawImage(printed.canvas, 0, 0)
      onEach(dials.pen, (_, k) => needle(dials.pen, reads[k]))
      dials.map.needsUpdate = true
      chart(ship)
    },
  }
}
