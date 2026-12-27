import * as THREE from 'three'
import { BRIDGE_PAGES, pad, radarPage, rose } from './bridge-screens.js'
import { WIND, weather } from './sea.js'

const { clamp, degToRad, radToDeg } = THREE.MathUtils
const NIGHT = '#0b1118', PANE = '#141d27', EDGE = '#2b3a49', INK = '#e8eef3', SOFT = '#8297a8', TEAL = '#4fd1c5', GREEN = '#5fd08a', AMBER = '#f0b648', RED = '#ee6352'
const wander = (t, k) => Math.sin(t * 0.21 + k * 2.3) * 0.6 + Math.sin(t * 0.083 + k * 5.1) * 0.4

function frame(p, name, now) {
  p.box(0, 0, p.wide, p.high, NIGHT)
  p.write(name, 24, 30, 24, INK, 'left', 600)
  p.write(now.clock, p.wide - 24, 30, 24, SOFT, 'right')
  p.line(0, 58, p.wide, 58, EDGE, 2)
}

function figure(p, x, y, w, h, name, value, unit, colour = INK) {
  p.box(x, y, w, h, PANE, EDGE)
  p.write(name, x + 16, y + 24, 18, SOFT)
  p.write(value, x + 16, y + h * 0.62, h * 0.42, colour, 'left', 600)
  p.write(unit, x + w - 16, y + h * 0.66, 20, SOFT, 'right')
}

const load = now => clamp(0.12 + (Math.abs(now.ship.speed) / 8.2) ** 2.4 * 0.8 + 0.02 * weather.force, 0, 1)
const revs = (now, k) => Math.round(620 + 1180 * load(now) + 5 * wander(now.t * 3, k))

function gauge(p, x, y, r, share, value, unit, colour) {
  p.ring(x, y, r, EDGE, r * 0.13, 0.75 * Math.PI, 2.25 * Math.PI)
  p.ring(x, y, r, colour, r * 0.13, 0.75 * Math.PI, (0.75 + 1.5 * clamp(share, 0.01, 1)) * Math.PI)
  for (let k = 0; k <= 10; k++) {
    const a = (0.75 + 0.15 * k) * Math.PI
    p.line(x + r * 0.86 * Math.cos(a), y + r * 0.86 * Math.sin(a), x + r * 0.76 * Math.cos(a), y + r * 0.76 * Math.sin(a), SOFT, 2)
  }
  p.write(value, x, y - r * 0.02, r * 0.44, INK, 'center', 600)
  p.write(unit, x, y + r * 0.34, r * 0.17, SOFT, 'center')
}

function enginesPage(p, now) {
  const work = load(now)
  frame(p, 'Engines', now)
  for (const k of [0, 1]) {
    const x = 262 + k * 500
    gauge(p, x, 232, 144, revs(now, k) / 2100, String(revs(now, k)), 'rpm', work > 0.9 ? AMBER : TEAL)
    p.write(k ? 'Starboard' : 'Port', x, 366, 22, INK, 'center', 600)
    const rows = [['Load', `${Math.round(work * 100)} %`], ['Coolant', `${(79 + 7 * work + wander(now.t, k)).toFixed(0)} °C`], ['Oil', `${(4.1 + 1.6 * work).toFixed(1)} bar`], ['Exhaust', `${Math.round(240 + 230 * work + 4 * wander(now.t, k + 5))} °C`], ['Fuel', `${Math.round(24 + 330 * work)} L/h`]]
    rows.forEach(([name, value], n) => {
      p.box(x - 220, 396 + n * 57, 440, 50, PANE, EDGE)
      p.write(name, x - 202, 422 + n * 57, 21, SOFT)
      p.write(value, x + 202, 422 + n * 57, 25, INK, 'right', 600)
    })
  }
}

function conningPage(p, now) {
  const { g } = p, { ship } = now, c = Math.cos(ship.heading), s = Math.sin(ship.heading)
  frame(p, 'Conning', now)
  rose(p, 512, 280, 172, now.heading, now.heading)
  const ahead = (WIND.x * c - WIND.y * s) * weather.wind - ship.speed, abeam = (WIND.x * s + WIND.y * c) * weather.wind, a = Math.atan2(-ahead, abeam) + Math.PI
  g.fillStyle = TEAL
  g.beginPath()
  for (const [r, t] of [[176, 0], [206, 0.09], [206, -0.09]]) g.lineTo(512 + r * Math.cos(a + t), 280 + r * Math.sin(a + t))
  g.fill()
  figure(p, 24, 82, 256, 118, 'Speed', now.knots.toFixed(1), 'kn')
  figure(p, 24, 212, 256, 118, 'Turn', Math.abs(now.turning).toFixed(0), `°/min ${now.turning > 0.5 ? 'S' : now.turning < -0.5 ? 'P' : ''}`)
  figure(p, 24, 342, 256, 118, 'Depth', '86', 'm')
  figure(p, 744, 82, 256, 118, 'Wind', String(Math.round(Math.hypot(ahead, abeam) * 1.944)), 'kn')
  figure(p, 744, 212, 256, 118, 'Roll', Math.abs(now.roll).toFixed(1), '°', Math.abs(now.roll) > 12 ? RED : Math.abs(now.roll) > 6 ? AMBER : INK)
  figure(p, 744, 342, 256, 118, 'Pitch', now.pitch.toFixed(1), '°')
  p.box(24, 486, 976, 190, PANE, EDGE)
  p.write('Rudder', 48, 520, 20, SOFT)
  p.line(140, 566, 884, 566, EDGE, 14)
  for (let k = -3; k <= 3; k++) {
    p.line(512 + k * 120, 546, 512 + k * 120, 586, SOFT, 2)
    p.write(String(Math.abs(k * 10)), 512 + k * 120, 604, 18, SOFT, 'center')
  }
  const at = 512 - now.rudder * 0.6 * 12
  p.box(Math.min(512, at), 559, Math.abs(at - 512), 14, at > 512 ? GREEN : RED)
  p.box(at - 5, 542, 10, 48, INK)
  p.write(ship.byHand ? 'Hand steering' : 'Autopilot', 512, 648, 24, ship.byHand ? AMBER : GREEN, 'center', 600)
}

function systemsPage(p, now) {
  const { g } = p, { ship } = now, fins = clamp(-ship.roll.speed * 2.4, -1, 1)
  frame(p, 'Vessel', now)
  g.save()
  g.translate(56, 236)
  g.beginPath()
  g.moveTo(0, 40)
  for (const [x, y] of [[60, 0], [250, 0], [250, -46], [330, -46], [330, -92], [430, -92], [430, -132], [600, -132], [640, -92], [690, -46], [700, -16], [900, -24], [820, 60], [20, 60], [0, 56]]) g.lineTo(x, y)
  g.closePath()
  g.fillStyle = '#1d2935'
  g.fill()
  g.strokeStyle = INK
  g.lineWidth = 3
  g.stroke()
  for (const [x, y, w] of [[70, 24, 160], [260, -28, 420], [340, -74, 320], [440, -116, 170]]) p.box(x, y, w, 16, weather.fair > 0.5 ? '#304354' : AMBER)
  g.restore()
  const tanks = [['Fuel', 0.74, AMBER], ['Water', 0.88, '#5aa9e6'], ['Grey', 0.22, SOFT], ['Pool', 0.97, TEAL]]
  tanks.forEach(([name, full, colour], k) => {
    const x = 40 + k * 118
    p.box(x, 344, 96, 250, PANE, EDGE)
    p.box(x + 5, 589 - 240 * full, 86, 240 * full, colour)
    p.write(`${Math.round(full * 100)} %`, x + 48, 370, 22, INK, 'center', 600)
    p.write(name, x + 48, 622, 21, SOFT, 'center')
  })
  p.box(540, 344, 444, 158, PANE, EDGE)
  p.write('Stabilisers', 562, 372, 20, SOFT)
  for (const side of [-1, 1]) {
    const x = 762 + side * 112, a = side * fins * 0.45
    p.line(x - 70 * Math.cos(a), 436 - 70 * Math.sin(a), x + 70 * Math.cos(a), 436 + 70 * Math.sin(a), GREEN, 13)
    p.ring(x, 436, 9, INK, 4)
  }
  ;[['Generators', '2 of 3'], ['Watertight doors', 'Shut'], ['Side hatches', 'Shut']].forEach(([name, value], k) => {
    p.box(540, 516 + k * 54, 444, 47, PANE, EDGE)
    p.write(name, 562, 540 + k * 54, 21, SOFT)
    p.write(value, 964, 540 + k * 54, 23, GREEN, 'right', 600)
  })
}

function readoutPage(p, now) {
  p.box(0, 0, p.wide, p.high, '#05080b')
  p.write(`${pad(now.heading.toFixed(0), 3)}°`, 24, 80, 96, TEAL, 'left', 600)
  p.write(now.knots.toFixed(1), 436, 80, 96, INK, 'right', 600)
  p.write('kn', 450, 98, 34, SOFT)
}

export const WHEELHOUSE_PAGES = {
  screenConning: [conningPage, 1024, 700, 0.2], screenEngines: [enginesPage, 1024, 700, 0.4], screenRadar: [radarPage, 1024, 700, 0.2], screenChart: BRIDGE_PAGES.screenChart,
  screenSystems: [systemsPage, 1024, 700, 0.3], readout: [readoutPage, 520, 156, 0.5],
}
