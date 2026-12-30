import * as THREE from 'three'
import { breaker } from './breaker.js'
import { origin } from './sea.js'

const { clamp, lerp } = THREE.MathUtils
const SIZE = 1024, WIDE = SIZE / 2, ROW = SIZE / 4, REDRAWN = 0.1, TAU = 2 * Math.PI, KNOTS = 1.944, RANGE = 400, TURNS_IN = 2.4, DEPTH = 86, SHOWN = 110
const INK = '#dfeceb', DIM = '#6d8a90', LINE = '#1d3b44', AMBER = '#f0b23a', GREEN = '#55d66a', RED = '#f0503c', CYAN = '#4fd0dc', BACK = '#040c10'
const STRENGTHS = ['#0a2f7a', '#1b6fd0', '#2fc6c0', '#7fe04a', '#f4e23a', '#f58a1f', '#d8281c', '#7d1410']

export function createScreens() {
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), pen = canvas.getContext('2d'), map = Object.assign(new THREE.CanvasTexture(canvas), { flipY: false, anisotropy: 8, colorSpace: THREE.SRGBColorSpace, channel: 0 })
  const sheet = () => { const made = Object.assign(document.createElement('canvas'), { width: WIDE, height: WIDE }); return [made, made.getContext('2d')] }
  const [echoes, scope] = sheet(), [trace, stylus] = sheet(), track = [], shoals = []
  let since = 1, sweep = 0, logged = 0, travelled = 0, bed = DEPTH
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
  const bedAt = along => DEPTH + 7 * Math.sin(along * 0.0061) + 3 * Math.sin(along * 0.023 + 1) + 0.8 * Math.sin(along * 0.11)

  function paint(ship, by) {
    const middle = WIDE / 2, reach = middle - 26, from = sweep, c = Math.cos(ship.heading), s = Math.sin(ship.heading)
    sweep = (sweep + by * TAU / TURNS_IN) % TAU
    scope.globalCompositeOperation = 'destination-out'
    scope.fillStyle = `rgba(0,0,0,${1 - Math.exp(-by * 0.8)})`
    scope.fillRect(0, 0, WIDE, WIDE)
    scope.globalCompositeOperation = 'source-over'
    const dot = (bearing, far, size, colour) => {
      scope.fillStyle = colour
      scope.beginPath()
      scope.arc(middle + far * reach * Math.sin(bearing), middle - far * reach * Math.cos(bearing), size, 0, TAU)
      scope.fill()
    }
    for (let i = 0; i < 30 * by / REDRAWN; i++) dot(from + by * TAU / TURNS_IN * Math.random(), 0.04 + 0.30 * Math.random() ** 1.7, 1 + 2 * Math.random(), `rgba(240,190,60,${0.25 + 0.5 * Math.random()})`)
    if (breaker.height < 0.8) return
    for (let k = -10; k <= 10; k++) {
      const x = breaker.x - breaker.dz * k * 1.6, z = breaker.z + breaker.dx * k * 1.6, bearing = (Math.atan2(x * s + z * c, x * c - z * s) + TAU) % TAU, far = Math.hypot(x, z) / RANGE
      if (far < 1 && (bearing - from + TAU) % TAU < by * TAU / TURNS_IN) dot(bearing, far, 5, 'rgba(255,120,50,0.9)')
    }
  }

  /** draws one more ping down the right edge: surface clutter, shoals and single fish, and the hard bottom with its tail */
  function ping(ship) {
    const wide = 2, x = WIDE - wide, y = deep => WIDE * (deep + ship.group.position.y) / SHOWN
    travelled += 1.2 + Math.abs(ship.speed) * 0.5
    bed = bedAt(travelled)
    stylus.drawImage(trace, -wide, 0)
    stylus.fillStyle = '#030a24'
    stylus.fillRect(x, 0, wide, WIDE)
    const mark = (top, long, strength) => { stylus.fillStyle = STRENGTHS[Math.round(clamp(strength, 0, 1) * (STRENGTHS.length - 1))]; stylus.fillRect(x, y(top), wide, Math.max(WIDE * long / SHOWN, 1.5)) }
    for (let k = 0; k < 7; k++) mark(1.2 * k * Math.random(), 1 + Math.random(), 0.8 - 0.1 * k)
    for (let k = 0; k < 5; k++) mark(lerp(8, bed, Math.random()), 0.5, 0.12)
    if (shoals.length < 5 && Math.random() < 0.03) shoals.push({ from: travelled, long: 40 + 190 * Math.random() ** 2, deep: bed - 4 - 34 * Math.random() ** 1.6, tall: 3 + 9 * Math.random() })
    for (let i = shoals.length - 1; i >= 0; i--) {
      const { from, long, deep, tall } = shoals[i], t = (travelled - from) / long
      if (t > 1) { shoals.splice(i, 1); continue }
      const arch = Math.sqrt(Math.max(1 - (2 * t - 1) ** 2, 0)), thick = tall * arch * (0.6 + 0.4 * Math.sin(travelled * 0.045 + i)), top = deep + 0.25 * tall * (1 - arch)
      for (let k = 0; k < 6; k++) mark(top + thick * k / 6, thick / 6 + 0.2, (0.35 + 0.6 * arch) * (1 - 0.10 * k) * (0.75 + 0.4 * Math.random()))
    }
    for (const [below, strength] of [[0, 1], [1.4, 0.86], [3, 0.72], [5, 0.58], [8, 0.4], [12, 0.25], [17, 0.12]]) mark(bed + below, 5.5, strength + 0.10 * (Math.random() - 0.5))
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
    sounder() {
      pen.drawImage(trace, 0, 0)
      write(`${bed.toFixed(1)} m`, 16, 70, 60)
      for (const deep of [25, 50, 75, 100]) write(String(deep), WIDE - 8, WIDE * deep / SHOWN + 8, 24, INK, 'right')
    },
    chart(ship) {
      pen.fillStyle = '#0b2a38'
      pen.fillRect(0, 0, WIDE, ROW)
      const across = ((-origin.x * 0.5) % 64 + 64) % 64, down = ((-origin.y * 0.5) % 64 + 64) % 64
      for (let x = across; x < WIDE; x += 64) stroke('#174456', 2, () => { pen.moveTo(x, 0); pen.lineTo(x, ROW) })
      for (let y = down; y < ROW; y += 64) stroke('#174456', 2, () => { pen.moveTo(0, y); pen.lineTo(WIDE, y) })
      stroke(AMBER, 3, () => { for (const { x, z } of track) pen.lineTo(WIDE / 2 + (x - origin.x) * 0.5, ROW / 2 + (z - origin.y) * 0.5); pen.lineTo(WIDE / 2, ROW / 2) })
      pen.translate(WIDE / 2, ROW / 2)
      pen.rotate(-ship.heading)
      pen.fillStyle = INK
      pen.beginPath()
      pen.moveTo(18, 0)
      pen.lineTo(-11, 10)
      pen.lineTo(-11, -10)
      pen.fill()
    },
    winch(ship) {
      const strain = Math.hypot(ship.across.speed, ship.along.speed)
      for (const [name, x, tonnes] of [['Port', 18, 0.42], ['Cod end', 180, 3.1 + 1.6 * strain], ['Starboard', 350, 0.44]]) {
        write(name, x, 38, 24, DIM)
        write(`${tonnes.toFixed(1)} t`, x, 92, 44)
        pen.fillStyle = LINE
        pen.fillRect(x, 116, 130, 100)
        pen.fillStyle = tonnes > 5 ? AMBER : GREEN
        pen.fillRect(x, 216 - 100 * Math.min(tonnes / 7, 1), 130, 100 * Math.min(tonnes / 7, 1))
      }
    },
    engine(ship) {
      const rpm = 1500 * ship.revs
      write('Main engine', 18, 34, 24, DIM)
      write(String(Math.round(rpm / 10) * 10), 250, 116, 88, rpm > 1650 ? AMBER : INK, 'right')
      write('rpm', 262, 116, 26, DIM)
      pen.fillStyle = LINE
      pen.fillRect(18, 138, WIDE - 36, 18)
      pen.fillStyle = rpm > 1650 ? AMBER : GREEN
      pen.fillRect(18, 138, (WIDE - 36) * Math.min(rpm / 1900, 1), 18)
      const bilge = ship.hold > 25
      for (const [name, text, x, colour] of [['Oil', `${(3.1 + 1.4 * ship.revs).toFixed(1)} bar`, 18], ['Water', `${Math.round(72 + 9 * ship.revs)} °C`, 190], ['Bilge', bilge ? 'High' : 'Dry', 370, bilge ? RED : INK]]) {
        write(name, x, 192, 22, DIM)
        write(text, x, 230, 32, colour)
      }
    },
    pilot(ship) {
      write('Heading', 18, 34, 24, DIM)
      write(`${padded(degreesOf(ship))}°`, 18, 128, 92)
      write('Rudder', 300, 34, 24, DIM)
      stroke(LINE, 10, () => { pen.moveTo(290, 100); pen.lineTo(490, 100) })
      stroke(AMBER, 10, () => { pen.moveTo(390, 100); pen.lineTo(390 - 95 * ship.rudder, 100) })
      write('Speed', 18, 176, 24, DIM)
      write(`${Math.max(ship.speed * KNOTS, 0).toFixed(1)} kn`, 18, 234, 52, CYAN)
      write('Heel', 300, 176, 24, DIM)
      write(`${Math.round(Math.abs(ship.roll.value) * 57.3)}°`, 300, 234, 52, Math.abs(ship.roll.value) > 0.6 ? RED : INK)
    },
  }
  const PLACES = { radar: [0, 0, 2], sounder: [1, 0, 2], chart: [0, 2, 1], winch: [1, 2, 1], engine: [0, 3, 1], pilot: [1, 3, 1] }

  function update(dt, ship) {
    logged += dt
    since += dt
    if (logged > 0.4) {
      logged = 0
      track.push({ x: origin.x, z: origin.y })
      if (track.length > 600) track.shift()
    }
    if (since < REDRAWN) return
    paint(ship, Math.min(since, 0.5))
    ping(ship)
    since = 0
    pen.fillStyle = BACK
    pen.fillRect(0, 0, SIZE, SIZE)
    for (const [name, [column, row, high]] of Object.entries(PLACES)) {
      pen.save()
      pen.translate(column * WIDE, row * ROW)
      pen.beginPath()
      pen.rect(0, 0, WIDE, high * ROW)
      pen.clip()
      PAGES[name](ship)
      pen.restore()
    }
    map.needsUpdate = true
  }

  return {
    map, update,
    clear(ship) {
      track.length = 0
      for (let i = 0; i < WIDE / 2; i++) ping(ship)
    },
  }
}
