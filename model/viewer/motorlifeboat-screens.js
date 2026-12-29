import * as THREE from 'three'
import { breaker } from './breaker.js'
import { origin } from './sea.js'

const SIZE = 1024, WIDE = SIZE / 2, HIGH = SIZE / 4, REDRAWN = 0.1, TAU = 2 * Math.PI, KNOTS = 1.944, RANGE = 160, TURNS_IN = 2.4
const INK = '#dfeceb', DIM = '#6d8a90', LINE = '#1d3b44', CYAN = '#4fd0dc', AMBER = '#f0b23a', GREEN = '#55d66a', RED = '#f0503c', BACK = '#040c10'
const DEPTH = 42

export function createScreens() {
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), pen = canvas.getContext('2d'), map = Object.assign(new THREE.CanvasTexture(canvas), { flipY: false, anisotropy: 8, colorSpace: THREE.SRGBColorSpace })
  const echoes = Object.assign(document.createElement('canvas'), { width: WIDE, height: WIDE }), scope = echoes.getContext('2d'), track = [], bed = []
  let since = 1, sweep = 0, logged = 0
  const write = (text, x, y, size, colour = INK, align = 'left') => {
    Object.assign(pen, { font: `600 ${size}px "Helvetica Neue", Arial, sans-serif`, fillStyle: colour, textAlign: align })
    pen.fillText(text, x, y)
  }
  const stroke = (colour, wide, draw) => {
    Object.assign(pen, { strokeStyle: colour, lineWidth: wide })
    pen.beginPath()
    draw()
    pen.stroke()
  }
  const degreesOf = ship => ((450 - THREE.MathUtils.radToDeg(ship.heading)) % 360 + 360) % 360, padded = degrees => String(Math.round(degrees) % 360).padStart(3, '0')

  function paint(ship, by) {
    const middle = WIDE / 2, reach = middle - 26, from = sweep, c = Math.cos(ship.heading), s = Math.sin(ship.heading)
    sweep = (sweep + by * TAU / TURNS_IN) % TAU
    scope.globalCompositeOperation = 'destination-out'
    scope.fillStyle = `rgba(0,0,0,${1 - Math.exp(-by * 0.9)})`
    scope.fillRect(0, 0, WIDE, WIDE)
    scope.globalCompositeOperation = 'source-over'
    const dot = (bearing, far, size, colour) => {
      scope.fillStyle = colour
      scope.beginPath()
      scope.arc(middle + far * reach * Math.sin(bearing), middle - far * reach * Math.cos(bearing), size, 0, TAU)
      scope.fill()
    }
    for (let i = 0; i < 26 * by / REDRAWN; i++) dot(from + (by * TAU / TURNS_IN) * Math.random(), 0.05 + 0.34 * Math.random() ** 1.6, 1 + 2 * Math.random(), `rgba(240,190,60,${0.25 + 0.5 * Math.random()})`)
    if (breaker.height < 0.8) return
    for (let k = -10; k <= 10; k++) {
      const x = breaker.x - breaker.dz * k * 1.6, z = breaker.z + breaker.dx * k * 1.6, bearing = (Math.atan2(x * s + z * c, x * c - z * s) + TAU) % TAU, far = Math.hypot(x, z) / RANGE
      if (far < 1 && (bearing - from + TAU) % TAU < by * TAU / TURNS_IN) dot(bearing, far, 5, 'rgba(255,120,50,0.9)')
    }
  }

  const PAGES = {
    radar(ship) {
      pen.drawImage(echoes, 0, 0)
      const m = WIDE / 2, r = m - 26
      for (const k of [1 / 3, 2 / 3, 1]) stroke(LINE, 2, () => pen.arc(m, m, r * k, 0, TAU))
      stroke(GREEN, 2, () => { pen.moveTo(m, m); pen.lineTo(m, m - r) })
      stroke(CYAN, 3, () => { pen.moveTo(m, m); pen.lineTo(m + r * Math.sin(sweep), m - r * Math.cos(sweep)) })
      write(`${RANGE} m`, 14, 34, 24, DIM)
      write(`${padded(degreesOf(ship))}°`, WIDE - 14, 34, 24, INK, 'right')
    },
    engine(ship, side) {
      const rpm = ship.rpm, hot = 81 + 6 * Math.abs(ship.revs)
      write(side, 18, 34, 24, DIM)
      write(String(Math.round(rpm / 10) * 10), 250, 116, 88, rpm > 2150 ? AMBER : INK, 'right')
      write('rpm', 262, 116, 26, DIM)
      pen.fillStyle = LINE
      pen.fillRect(18, 138, WIDE - 36, 18)
      pen.fillStyle = rpm > 2150 ? AMBER : GREEN
      pen.fillRect(18, 138, (WIDE - 36) * Math.min(rpm / 2400, 1), 18)
      for (const [name, text, x] of [['Oil', `${Math.round(38 + 22 * rpm / 2100)} psi`, 18], ['Water', `${Math.round(hot)} °C`, 190], ['Volts', '27.8', 370]]) {
        write(name, x, 192, 22, DIM)
        write(text, x, 230, 32)
      }
    },
    port: ship => PAGES.engine(ship, 'Port'),
    starboard: ship => PAGES.engine(ship, 'Starboard'),
    pilot(ship) {
      write('Heading', 18, 34, 24, DIM)
      write(`${padded(degreesOf(ship))}°`, 18, 128, 92)
      write('Rudder', 300, 34, 24, DIM)
      stroke(LINE, 10, () => { pen.moveTo(290, 100); pen.lineTo(490, 100) })
      stroke(AMBER, 10, () => { pen.moveTo(390, 100); pen.lineTo(390 - 95 * ship.rudder, 100) })
      write('Speed', 18, 176, 24, DIM)
      write(`${Math.max(ship.speed * KNOTS, 0).toFixed(1)} kn`, 18, 234, 52, CYAN)
      write('Heel', 300, 176, 24, DIM)
      write(`${Math.round(Math.abs(ship.roll.value) * 57.3)}°`, 300, 234, 52, Math.abs(ship.roll.value) > 0.9 ? RED : INK)
    },
    depth() {
      stroke(AMBER, 6, () => bed.forEach((deep, i) => pen.lineTo(WIDE - 6 * (bed.length - i), 70 + 150 * (deep - DEPTH + 8) / 16)))
      write(`${(bed.at(-1) ?? DEPTH).toFixed(1)} m`, 18, 58, 54)
    },
    radio() {
      write('16', 18, 128, 110, AMBER)
      write('156.800', 190, 88, 48)
      write('Distress', 190, 130, 28, DIM)
      write('25 W', 18, 220, 34, DIM)
      write('Scan', 190, 220, 34, DIM)
    },
    chart(ship) {
      pen.save()
      pen.beginPath()
      pen.rect(0, 0, WIDE, HIGH)
      pen.clip()
      pen.fillStyle = '#0b2a38'
      pen.fillRect(0, 0, WIDE, HIGH)
      const across = ((-origin.x * 0.5) % 64 + 64) % 64, down = ((-origin.y * 0.5) % 64 + 64) % 64
      for (let x = across; x < WIDE; x += 64) stroke('#174456', 2, () => { pen.moveTo(x, 0); pen.lineTo(x, HIGH) })
      for (let y = down; y < HIGH; y += 64) stroke('#174456', 2, () => { pen.moveTo(0, y); pen.lineTo(WIDE, y) })
      stroke(AMBER, 3, () => { for (const { x, z } of track) pen.lineTo(WIDE / 2 + (x - origin.x) * 0.5, HIGH / 2 + (z - origin.y) * 0.5); pen.lineTo(WIDE / 2, HIGH / 2) })
      pen.translate(WIDE / 2, HIGH / 2)
      pen.rotate(-ship.heading)
      pen.fillStyle = INK
      pen.beginPath()
      pen.moveTo(16, 0)
      pen.lineTo(-10, 9)
      pen.lineTo(-10, -9)
      pen.fill()
      pen.restore()
    },
  }
  const PLACES = { radar: [0, 0], port: [1, 0], starboard: [1, 1], pilot: [0, 2], depth: [1, 2], radio: [0, 3], chart: [1, 3] }

  return {
    map,
    clear() { track.length = bed.length = 0 },
    update(dt, ship) {
      logged += dt
      since += dt
      if (logged > 0.4) {
        logged = 0
        track.push({ x: origin.x, z: origin.y })
        bed.push(DEPTH + ship.group.position.y + 1.6 * Math.sin(origin.x * 0.011) + 1.1 * Math.sin(origin.y * 0.017 + 1))
        if (track.length > 600) track.shift()
        if (bed.length > 90) bed.shift()
      }
      if (since < REDRAWN) return
      paint(ship, Math.min(since, 0.5))
      since = 0
      pen.fillStyle = BACK
      pen.fillRect(0, 0, SIZE, SIZE)
      for (const [name, [column, row]] of Object.entries(PLACES)) {
        pen.save()
        pen.translate(column * WIDE, row * HIGH)
        PAGES[name](ship)
        pen.restore()
      }
      map.needsUpdate = true
    },
  }
}
