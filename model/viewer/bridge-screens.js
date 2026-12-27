import * as THREE from 'three'
import { weather } from './sea.js'

const FACE = '"Helvetica Neue", Arial, sans-serif', KNOTS = 1.944
const { degToRad, euclideanModulo } = THREE.MathUtils
export const pad = (v, n) => String(v).padStart(n, '0')

export function panel(wide, high) {
  const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: high }), g = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas)
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 })
  const write = (text, x, y, size, colour = '#d9d3da', align = 'left', weight = 500) => {
    g.font = `${weight} ${size}px ${FACE}`
    g.fillStyle = colour
    g.textAlign = align
    g.textBaseline = 'middle'
    g.fillText(text, x, y)
  }
  const box = (x, y, w, h, fill, edge) => {
    g.fillStyle = fill
    g.fillRect(x, y, w, h)
    if (!edge) return
    g.strokeStyle = edge
    g.lineWidth = 2
    g.strokeRect(x + 1, y + 1, w - 2, h - 2)
  }
  const line = (x0, y0, x1, y1, colour, width = 2) => {
    g.strokeStyle = colour
    g.lineWidth = width
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
  }
  const ring = (x, y, r, colour, width = 2, from = 0, to = 2 * Math.PI) => {
    g.strokeStyle = colour
    g.lineWidth = width
    g.beginPath()
    g.arc(x, y, r, from, to)
    g.stroke()
  }
  return { g, map, wide, high, write, box, line, ring }
}

export const PLUM = '#2a2129', CELL = '#3a2f38', EDGE = '#6e5d69', INK = '#e4dcdf', GREEN = '#58d078', AMBER = '#f0b648', RED = '#ee6352', BLUE = '#7fb7dc'

export function rose(p, x, y, r, heading, ordered) {
  const { g } = p
  g.fillStyle = '#e8e4da'
  g.beginPath()
  g.arc(x, y, r, 0, 2 * Math.PI)
  g.arc(x, y, r * 0.66, 0, 2 * Math.PI, true)
  g.fill()
  for (let k = 0; k < 72; k++) {
    const a = degToRad(k * 5 - heading) - Math.PI / 2, long = k % 2 ? 0.94 : 0.89
    p.line(x + r * Math.cos(a), y + r * Math.sin(a), x + r * long * Math.cos(a), y + r * long * Math.sin(a), '#241d22', k % 2 ? 1.5 : 3)
    if (k % 6) continue
    g.save()
    g.translate(x + r * 0.78 * Math.cos(a), y + r * 0.78 * Math.sin(a))
    g.rotate(a + Math.PI / 2)
    p.write(k % 18 ? String(k / 2) : 'NESW'[k / 18], 0, 0, r * 0.13, '#241d22', 'center', 700)
    g.restore()
  }
  const a = degToRad(ordered - heading) - Math.PI / 2
  p.line(x + r * 1.02 * Math.cos(a), y + r * 1.02 * Math.sin(a), x + r * 1.14 * Math.cos(a), y + r * 1.14 * Math.sin(a), AMBER, 9)
  p.line(x, y - r * 0.64, x, y - r * 1.1, RED, 4)
  p.write(pad(heading.toFixed(1), 5), x, y - r * 0.08, r * 0.34, INK, 'center', 600)
  p.write('HDG °T', x, y + r * 0.26, r * 0.13, BLUE, 'center')
}

function rudderScale(p, x, y, r, degrees) {
  const { g } = p, spot = v => Math.PI / 2 - degToRad(v * 1.6)
  p.ring(x, y, r, EDGE, 16, spot(35), spot(-35))
  for (let v = -35; v <= 35; v += 5) {
    const a = spot(v)
    p.line(x + r * 1.1 * Math.cos(a), y + r * 1.1 * Math.sin(a), x + r * 0.9 * Math.cos(a), y + r * 0.9 * Math.sin(a), INK, v % 10 ? 2 : 4)
    if (v % 10 === 0) p.write(Math.abs(v), x + r * 1.26 * Math.cos(a), y + r * 1.26 * Math.sin(a), r * 0.17, INK, 'center')
  }
  const a = spot(degrees)
  g.fillStyle = GREEN
  g.beginPath()
  g.moveTo(x + r * 1.02 * Math.cos(a), y + r * 1.02 * Math.sin(a))
  g.lineTo(x + r * 0.13 * Math.cos(a + 1.57), y + r * 0.13 * Math.sin(a + 1.57))
  g.lineTo(x - r * 0.2 * Math.cos(a), y - r * 0.2 * Math.sin(a))
  g.lineTo(x + r * 0.13 * Math.cos(a - 1.57), y + r * 0.13 * Math.sin(a - 1.57))
  g.fill()
}

export function cells(p, x, y, w, rows) {
  rows.forEach(([name, value, colour = GREEN], k) => {
    p.box(x, y + k * 46, w, 42, CELL, EDGE)
    p.write(name, x + 12, y + k * 46 + 22, 19, '#bfb0ba')
    p.write(value, x + w - 12, y + k * 46 + 22, 24, colour, 'right', 600)
  })
}

function helmPage(p, now) {
  p.box(0, 0, p.wide, p.high, PLUM)
  p.box(0, 0, p.wide, 44, '#4a3b46')
  p.write('SHIP CONTROL', 18, 23, 24, INK, 'left', 700)
  p.write(now.clock, p.wide - 18, 23, 24, INK, 'right')
  rose(p, 290, 268, 178, now.heading, now.heading)
  rudderScale(p, 290, 545, 108, now.rudder)
  p.write(`${Math.abs(now.rudder).toFixed(0)}° ${now.rudder > 0.5 ? 'RIGHT' : now.rudder < -0.5 ? 'LEFT' : 'MIDSHIPS'}`, 290, 510, 26, GREEN, 'center', 600)
  cells(p, 560, 62, 224, [['SPEED', `${now.knots.toFixed(1)} kt`], ['ORDERED', `${now.ordered} kt`, AMBER], ['TURN', `${now.turning.toFixed(0)}°/min`], ['PITCH', `${now.pitch.toFixed(1)}°`], ['ROLL', `${now.roll.toFixed(1)}°`], ['DEPTH', '1 840 m', BLUE]])
  cells(p, 796, 62, 212, [['SHAFT 1', now.rpm], ['SHAFT 2', now.rpm], ['SHAFT 3', now.rpm], ['SHAFT 4', now.rpm], ['PUMP P', 'RUN'], ['PUMP S', 'RUN']])
  p.box(560, 350, 448, 176, '#d8d0c3', EDGE)
  ;['HELM IN PILOTHOUSE', 'STEERING UNITS 1A 2B ON LINE', `WIND ${now.wind} kt REL ${pad(now.windFrom, 3)}°`, 'AFTER STEERING MANNED'].forEach((text, k) => p.write(text, 576, 376 + k * 40, 21, '#2c242a', 'left', 600))
  ;['HELM', 'SHAFTS', 'ALARMS', 'TREND', 'SETUP'].forEach((name, k) => {
    p.box(560 + k * 90, 544, 84, 50, k ? CELL : '#6d5866', EDGE)
    p.write(name, 602 + k * 90, 570, 16, INK, 'center', 600)
  })
  ;[['NORMAL', GREEN], ['REMOTE', GREEN], ['STANDBY', AMBER]].forEach(([name, colour], k) => {
    p.box(560 + k * 151, 612, 146, 62, CELL, EDGE)
    p.box(570 + k * 151, 630, 14, 26, colour)
    p.write(name, 596 + k * 151, 644, 20, INK)
  })
}

function leePage(p, now) {
  p.box(0, 0, p.wide, p.high, PLUM)
  p.box(0, 0, p.wide, 44, '#4a3b46')
  p.write('PROPULSION ORDERS', 18, 23, 24, INK, 'left', 700)
  p.write(now.clock, p.wide - 18, 23, 24, INK, 'right')
  for (let k = 0; k < 4; k++) {
    const x = 150 + k * 240, share = now.turns / 160
    p.ring(x, 215, 92, EDGE, 14, 2.36, 7.07)
    p.ring(x, 215, 92, GREEN, 14, 2.36, 2.36 + 4.71 * Math.min(share, 1))
    p.write(now.rpm, x, 210, 46, INK, 'center', 600)
    p.write('rpm', x, 246, 19, '#bfb0ba', 'center')
    p.write(`SHAFT ${k + 1}`, x, 92, 21, BLUE, 'center', 600)
    p.box(x - 96, 330, 192, 40, CELL, EDGE)
    p.write(['AHEAD', 'STOP'][now.turns > 2 ? 0 : 1], x, 351, 22, now.turns > 2 ? GREEN : AMBER, 'center', 700)
  }
  const { g } = p
  p.box(54, 394, 610, 270, '#1b1519', EDGE)
  for (let k = 1; k < 6; k++) p.line(54, 394 + k * 45, 664, 394 + k * 45, '#41343d', 1)
  g.strokeStyle = GREEN
  g.lineWidth = 3
  g.beginPath()
  for (let k = 0; k <= 120; k++) g.lineTo(56 + k * 5.05, 640 - 215 * Math.min(now.turns / 160, 1) - 5 * Math.sin(k * 0.31) - 3 * Math.sin(k * 0.83))
  g.stroke()
  cells(p, 690, 394, 296, [['REACTOR A', 'ON LINE'], ['REACTOR B', 'ON LINE'], ['STEAM', '41.2 bar'], ['LUBE OIL', 'NORMAL'], ['BEARINGS', 'NORMAL'], ['VACUUM', '94 %']])
}

const contacts = Array.from({ length: 15 }, (_, k) => ({ bearing: (k * 137.5) % 360, range: 0.24 + 0.7 * ((k * 0.618) % 1), course: (k * 71) % 360 }))
export function radarPage(p, now) {
  const { g } = p, x = 345, y = 350, r = 318
  p.box(0, 0, p.wide, p.high, '#0a0e14')
  g.save()
  g.beginPath()
  g.arc(x, y, r, 0, 2 * Math.PI)
  g.clip()
  p.box(x - r, y - r, 2 * r, 2 * r, '#050c12')
  const clutter = 0.10 + 0.05 * weather.force
  for (let k = 0; k < 2600; k++) {
    const a = k * 2.399963, d = r * clutter * Math.sqrt(k / 2600) * (0.6 + 0.8 * ((k * 0.7548) % 1))
    g.fillStyle = `rgba(214,176,40,${0.55 * (1 - d / (r * clutter * 1.4))})`
    g.fillRect(x + d * Math.cos(a), y + d * Math.sin(a), 2.4, 2.4)
  }
  const beam = now.t * 2.1
  const sweep = g.createConicGradient(beam - 0.9, x, y)
  sweep.addColorStop(0, 'rgba(60,150,120,0)')
  sweep.addColorStop(0.143, 'rgba(60,150,120,0.35)')
  sweep.addColorStop(0.1431, 'rgba(60,150,120,0)')
  g.fillStyle = sweep
  g.fillRect(x - r, y - r, 2 * r, 2 * r)
  for (const { bearing, range, course } of contacts) {
    const a = degToRad(bearing - now.heading) - Math.PI / 2, cx = x + r * range * Math.cos(a), cy = y + r * range * Math.sin(a), b = degToRad(course - now.heading) - Math.PI / 2
    g.fillStyle = '#e8c33c'
    g.beginPath()
    g.ellipse(cx, cy, 7, 3.4, a + Math.PI / 2, 0, 2 * Math.PI)
    g.fill()
    p.ring(cx, cy, 11, '#5fd08a', 1.6)
    p.line(cx, cy, cx + 34 * Math.cos(b), cy + 34 * Math.sin(b), '#5fd08a', 1.6)
  }
  for (let k = 1; k < 5; k++) p.ring(x, y, r * k / 4, 'rgba(110,170,160,0.45)', 1.4)
  g.restore()
  p.line(x, y, x, y - r, '#9fd4c4', 1.8)
  p.ring(x, y, r, '#7ea6a0', 3)
  for (let k = 0; k < 72; k++) {
    const a = degToRad(k * 5 - now.heading) - Math.PI / 2, out = k % 6 ? 8 : 16
    p.line(x + r * Math.cos(a), y + r * Math.sin(a), x + (r + out) * Math.cos(a), y + (r + out) * Math.sin(a), '#9fc4bd', 1.6)
  }
  p.write('24 NM', 14, 26, 26, '#cfe6df', 'left', 600)
  p.write('RINGS 6', 14, 54, 18, '#8fb0aa')
  p.write('HEAD UP', 14, 680, 18, '#8fb0aa')
  const rows = [['HDG', `${pad(now.heading.toFixed(1), 5)}°`], ['SOG', `${now.knots.toFixed(1)} kt`], ['GAIN', '62'], ['SEA', String(20 + Math.round(weather.force * 5))], ['RAIN', String(Math.round(weather.force * 4))]]
  rows.forEach(([name, value], k) => {
    p.box(704, 14 + k * 50, 306, 45, '#121b24', '#2f4552')
    p.write(name, 718, 38 + k * 50, 21, '#8fb0aa')
    p.write(value, 998, 38 + k * 50, 25, '#d8efe7', 'right', 600)
  })
  contacts.slice(0, 7).forEach(({ bearing, range, course }, k) => {
    p.box(704, 276 + k * 52, 306, 47, '#0f161d', '#263842')
    p.write(`T${pad(k + 11, 3)}`, 718, 300 + k * 52, 20, '#5fd08a', 'left', 600)
    p.write(`${pad(Math.round(bearing), 3)}°  ${(range * 24).toFixed(1)} NM  ${pad(course, 3)}°`, 998, 300 + k * 52, 20, '#cfe6df', 'right')
  })
  p.box(704, 646, 306, 40, '#1d3a33', '#3e6a5c')
  p.write('TRANSMIT', 857, 667, 21, '#d8efe7', 'center', 600)
}

function chartPage(p, now) {
  const { g } = p, land = (x, y) => Math.sin(x * 0.0061 + 1.4) * 0.5 + Math.sin(y * 0.0083 - x * 0.003) * 0.42 + Math.sin(x * 0.021 + y * 0.017) * 0.13 + Math.sin(x * 0.047 - y * 0.036) * 0.06 + (x - 420) * 0.0012
  for (let y = 0; y < p.high; y += 4) for (let x = 0; x < 730; x += 4) {
    const v = land(x, y)
    g.fillStyle = v > 0.92 ? '#c9b36a' : v > 0.84 ? '#8fae7c' : v > 0.6 ? '#7fb2cf' : v > 0.3 ? '#a9cbdc' : '#d3e2e8'
    g.fillRect(x, y, 4, 4)
  }
  for (let k = 0; k < 260; k++) {
    const x = 14 + (k * 97.3) % 706, y = 14 + (k * 61.7) % 676, v = land(x, y)
    if (v < 0.8) p.write(String(Math.round(260 - 230 * Math.max(v, 0))), x, y, 12, '#4d6475', 'center')
  }
  for (let k = 1; k < 5; k++) { p.line(146 * k, 0, 146 * k, p.high, 'rgba(60,80,100,0.35)', 1); p.line(0, 140 * k, 730, 140 * k, 'rgba(60,80,100,0.35)', 1) }
  const route = [[30, 660], [190, 505], [300, 350], [330, 170], [240, 30]]
  g.setLineDash([12, 7])
  route.slice(1).forEach(([x, y], k) => p.line(...route[k], x, y, '#c0392b', 3))
  g.setLineDash([])
  for (const [x, y] of route) p.ring(x, y, 9, '#c0392b', 3)
  const a = degToRad(now.heading) - Math.PI / 2
  p.ring(190, 505, 15, '#16202a', 3)
  p.ring(190, 505, 8, '#16202a', 3)
  p.line(190, 505, 190 + 70 * Math.cos(a), 505 + 70 * Math.sin(a), '#16202a', 3)
  p.box(730, 0, 294, p.high, '#1c242c')
  ;[['HDG', `${pad(now.heading.toFixed(1), 5)}°`], ['SOG', `${now.knots.toFixed(1)} kt`], ['COG', `${pad(now.heading.toFixed(0), 3)}°`], ['LAT', '41° 07.3\' N'], ['LON', '063° 52.1\' W'], ['DEPTH', '1 840 m'], ['NEXT WP', '14.2 NM']].forEach(([name, value], k) => {
    p.box(740, 12 + k * 62, 274, 56, '#27323c', '#40505e')
    p.write(name, 754, 41 + k * 62, 19, '#8fa6b6')
    p.write(value, 1002, 41 + k * 62, 25, '#e3edf3', 'right', 600)
  })
  p.box(740, 462, 274, 222, '#27323c', '#40505e')
  rose(p, 877, 573, 92, now.heading, now.heading)
}

function readoutPage(p, now) {
  p.box(0, 0, p.wide, p.high, '#0a0403')
  p.write('888.8', 344, 82, 118, '#24100a', 'right', 700)
  p.write(pad(now.heading.toFixed(1), 5), 344, 82, 118, '#ff5a2c', 'right', 700)
  p.write('GYRO', 372, 48, 27, '#ff5a2c', 'left', 600)
  p.write(now.clock.slice(0, 5), 372, 104, 44, '#ff5a2c', 'left', 700)
}

export const BRIDGE_PAGES = { screenHelm: [helmPage, 1024, 700, 0.25], screenLee: [leePage, 1024, 700, 1], screenRadar: [radarPage, 1024, 700, 0.2], screenChart: [chartPage, 1024, 700, 6], readout: [readoutPage, 520, 156, 0.5] }

export function createScreens(pages) {
  const panels = Object.entries(pages).map(([name, [draw, wide, high, every]], k) => ({ name, draw, every, due: 0.03 * k, ...panel(wide, high) }))
  let ago = 0, before = 0
  return {
    maps: Object.fromEntries(panels.map(({ name, map }) => [name, map])),
    draw(t, ship) {
      const due = panels.find(p => t >= p.due || t < p.due - 10)
      if (!due) return
      const heading = euclideanModulo(90 - THREE.MathUtils.radToDeg(ship.heading), 360), minutes = 14 * 3600 + 32 * 60 + t, knots = Math.max(ship.speed, 0) * KNOTS, turns = knots * 5.1
      const turning = t > ago ? THREE.MathUtils.clamp((euclideanModulo(heading - before + 180, 360) - 180) / (t - ago) * 60, -99, 99) : 0
      ago = t
      before = heading
      const now = {
        t, ship, heading, turning, knots, turns, rpm: String(Math.round(turns)), ordered: Math.round(knots / 5) * 5, rudder: THREE.MathUtils.radToDeg(ship.rudder), pitch: THREE.MathUtils.radToDeg(ship.pitch.value), roll: THREE.MathUtils.radToDeg(ship.roll?.value ?? 0),
        wind: Math.round(weather.wind * KNOTS), windFrom: Math.round(euclideanModulo(heading * 0.4 + 28, 360)), clock: `${pad(Math.floor(minutes / 3600) % 24, 2)}:${pad(Math.floor(minutes / 60) % 60, 2)}:${pad(Math.floor(minutes) % 60, 2)}Z`,
      }
      due.draw(due, now)
      due.map.needsUpdate = true
      due.due = t + due.every
    },
  }
}
