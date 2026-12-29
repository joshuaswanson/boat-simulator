import * as THREE from 'three'
import { DASH } from './jetski-plan.js'

const WIDE = 512, HIGH = 258, REDRAWN = 0.09, KNOTS = 1.9438, REDLINE = 8000, SWEEP = { x: 256, y: 176, r: 142, from: 1.06 * Math.PI, to: 1.94 * Math.PI }
const INK = '#eef4ee', DIM = '#5d6a62', LIME = '#b9ee2f', RED = '#ff4b32'

export function createDash() {
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH }), pen = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas)
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 })
  const face = new THREE.Mesh(new THREE.PlaneGeometry(DASH.wide - 0.010, DASH.high - 0.006), new THREE.MeshBasicMaterial({ map, toneMapped: false })), right = new THREE.Vector3(0, 0, 1)
  face.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, DASH.facing.clone().cross(right), DASH.facing))
  face.position.copy(DASH.at).addScaledVector(DASH.facing, 0.0006)
  let since = 1, fuel = 0.82

  const write = (text, x, y, size, colour, align = 'center', weight = 700) => {
    Object.assign(pen, { font: `${weight} ${size}px "Helvetica Neue", Arial, sans-serif`, fillStyle: colour, textAlign: align, textBaseline: 'alphabetic' })
    pen.fillText(text, x, y)
  }
  const arc = (from, to, colour, wide) => {
    const { x, y, r } = SWEEP
    pen.beginPath()
    pen.arc(x, y, r, from, to)
    Object.assign(pen, { strokeStyle: colour, lineWidth: wide })
    pen.stroke()
  }
  function draw(ship) {
    pen.fillStyle = '#05080a'
    pen.fillRect(0, 0, WIDE, HIGH)
    const { from, to } = SWEEP, share = THREE.MathUtils.clamp(ship.revs / 1.12, 0, 1), at = from + (to - from) * share, red = from + (to - from) * 0.9
    arc(from, to, '#1c2622', 20)
    arc(red, to, '#4a1a14', 20)
    arc(from, Math.min(at, red), LIME, 20)
    if (at > red) arc(red, at, RED, 20)
    write(String(Math.round(Math.abs(ship.speed) * KNOTS)), 256, 178, 108, INK)
    write('kn', 256, 212, 26, DIM, 'center', 500)
    write(String(Math.round(ship.revs * REDLINE / 1.12 / 50) * 50), 256, 244, 26, share > 0.9 ? RED : INK)
    const degrees = (450 - THREE.MathUtils.radToDeg(ship.heading)) % 360
    write(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8], 58, 60, 44, INK)
    write(`${String(Math.round(degrees) % 360).padStart(3, '0')}°`, 58, 92, 24, DIM, 'center', 500)
    write(ship.running ? 'SPORT' : 'STOP', 454, 56, 26, ship.running ? LIME : RED)
    for (let i = 0; i < 8; i++) {
      pen.fillStyle = i / 8 < fuel ? INK : '#1c2622'
      pen.fillRect(440, 228 - i * 17, 28, 12)
    }
    map.needsUpdate = true
  }
  return {
    face,
    update(dt, ship, lit) {
      face.material.color.setScalar(lit)
      since += dt
      if (since < REDRAWN) return
      since = 0
      draw(ship)
    },
  }
}
