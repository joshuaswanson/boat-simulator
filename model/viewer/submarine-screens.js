import * as THREE from 'three'
import { BRIDGE_PAGES, createScreens, pad, panel } from './bridge-screens.js'
import { KEEL, PERISCOPE } from './submarine-plan.js'

const { clamp, degToRad } = THREE.MathUtils
const CELLS = ['scope', 'pilot', 'helm', 'sonar', 'chart', 'ballast', 'fire', 'plant', 'depth', 'heading', 'speed', 'rudder', 'trim', 'clock', 'labels', 'paper']
const NIGHT = '#071016', PANE = '#0e1b24', EDGE = '#24404f', INK = '#e2edf2', SOFT = '#7f9cab', GREEN = '#58d893', AMBER = '#f3b44a', RED = '#f0604c', TEAL = '#45cfd0'
const keel = ship => ship.deep - KEEL - ship.heave.value
const mastsUp = ship => Math.abs(ship.deep - PERISCOPE) < 2.5
const angle = (value, up, down) => `${Math.abs(value).toFixed(1)}° ${Math.abs(value) < 0.05 ? '' : value > 0 ? up : down}`

function head(p, title, now) {
  p.box(0, 0, p.wide, p.high, NIGHT)
  p.box(0, 0, p.wide, 48, PANE)
  p.write(title, 20, 25, 25, INK, 'left', 600)
  p.write(now.clock, p.wide - 20, 25, 23, SOFT, 'right')
}

function row(p, x, y, w, name, value, colour = INK) {
  p.box(x, y, w, 54, PANE, EDGE)
  p.write(name, x + 16, y + 28, 21, SOFT)
  p.write(value, x + w - 16, y + 28, 27, colour, 'right', 600)
}

function tape(p, x, y, high, value, step, scale, ordered) {
  const { g } = p
  p.box(x, y, 150, high, PANE, EDGE)
  g.save()
  g.beginPath()
  g.rect(x, y, 150, high)
  g.clip()
  const middle = y + high / 2, first = Math.floor((value - high / 2 / scale) / step) * step
  for (let v = first; v < value + high / 2 / scale + step; v += step) {
    const at = middle + (v - value) * scale
    if (v < 0) continue
    p.line(x + 112, at, x + 150, at, SOFT, 3)
    p.write(String(v), x + 98, at, 25, INK, 'right')
    for (let k = 1; k < 5; k++) p.line(x + 134, at + k * step / 5 * scale, x + 150, at + k * step / 5 * scale, SOFT, 1.5)
  }
  const at = clamp(middle + (ordered - value) * scale, y + 8, y + high - 8)
  g.fillStyle = AMBER
  g.beginPath()
  g.moveTo(x + 150, at)
  g.lineTo(x + 124, at - 13)
  g.lineTo(x + 124, at + 13)
  g.fill()
  g.restore()
  p.box(x - 6, middle - 27, 116, 54, '#02080c', TEAL)
  p.write(value.toFixed(value < 100 ? 1 : 0), x + 98, middle + 1, 33, INK, 'right', 600)
}

function pilotPage(p, now) {
  const { ship } = now, { g } = p, x = 430, y = 300, r = 205
  head(p, 'Depth and planes', now)
  tape(p, 26, 78, 600, keel(ship), 10, 9, ship.order > 0 ? ship.order - KEEL : -KEEL)
  g.save()
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.clip()
  g.translate(x, y)
  g.rotate(ship.roll.value)
  g.translate(0, now.pitch * 9)
  g.fillStyle = '#1d5a76'
  g.fillRect(-400, -700, 800, 700)
  g.fillStyle = '#0b2530'
  g.fillRect(-400, 0, 800, 700)
  p.line(-400, 0, 400, 0, INK, 3)
  for (let k = -30; k <= 30; k += 5) {
    if (!k) continue
    const half = k % 10 ? 32 : 66
    p.line(-half, -k * 9, half, -k * 9, INK, 2)
    if (k % 10 === 0) for (const s of [-1, 1]) p.write(String(Math.abs(k)), s * 92, -k * 9, 21, INK, 'center')
  }
  g.restore()
  p.ring(x, y, r, EDGE, 6)
  p.line(x - 120, y, x - 44, y, AMBER, 6)
  p.line(x + 44, y, x + 120, y, AMBER, 6)
  p.ring(x, y, 7, AMBER, 5)
  const planes = (at, name, value) => {
    p.write(name, at, 548, 20, SOFT, 'center')
    p.box(at - 95, 570, 190, 16, PANE, EDGE)
    p.line(at, 566, at, 590, SOFT, 2)
    p.box(at + clamp(value / 25, -1, 1) * 88 - 6, 564, 12, 28, TEAL)
    p.write(angle(value, 'rise', 'dive'), at, 624, 27, INK, 'center', 600)
  }
  planes(320, 'Bow planes', ship.bowPlanes * 57.3)
  planes(545, 'Stern planes', -ship.sternPlanes * 57.3)
  row(p, 690, 78, 308, 'Keel depth', `${keel(ship).toFixed(1)} m`)
  row(p, 690, 142, 308, 'Ordered', ship.order > 0 ? `${(ship.order - KEEL).toFixed(0)} m` : 'Surface', AMBER)
  row(p, 690, 206, 308, 'Rate', `${Math.abs(ship.sinking * 60).toFixed(0)} m/min`)
  row(p, 690, 270, 308, 'Angle', angle(now.pitch, 'up', 'down'))
  row(p, 690, 334, 308, 'Heel', angle(now.roll, 'stbd', 'port'))
  row(p, 690, 398, 308, 'Speed', `${now.knots.toFixed(1)} kn`)
  row(p, 690, 462, 308, 'Main ballast', `${Math.round(ship.ballast * 100)} %`, ship.venting + ship.blowing > 0.1 ? AMBER : INK)
  p.box(690, 548, 308, 116, PANE, EDGE)
  const state = ship.blowing > 0.1 ? ['Blowing', RED] : ship.venting > 0.1 ? ['Venting', AMBER] : ship.deep < 0.5 ? ['Surfaced', GREEN] : Math.abs(ship.order - ship.deep) < 1 ? ['On depth', GREEN] : [ship.sinking > 0 ? 'Diving' : 'Rising', AMBER]
  p.write(state[0], 844, 607, 46, state[1], 'center', 600)
}

function helmPage(p, now) {
  const { ship } = now, x = 300, y = 340, r = 232, { g } = p
  head(p, 'Course and rudder', now)
  p.ring(x, y, r, EDGE, 3)
  for (let k = 0; k < 72; k++) {
    const a = degToRad(k * 5 - now.heading) - Math.PI / 2, long = k % 6 ? k % 2 ? 0.95 : 0.92 : 0.87
    p.line(x + r * Math.cos(a), y + r * Math.sin(a), x + r * long * Math.cos(a), y + r * long * Math.sin(a), k % 6 ? SOFT : INK, k % 6 ? 1.5 : 3)
    if (k % 6) continue
    p.write(k % 18 ? pad(k * 5, 3) : 'NESW'[k / 18], x + r * 0.76 * Math.cos(a), y + r * 0.76 * Math.sin(a), k % 18 ? 22 : 34, k ? INK : AMBER, 'center', 600)
  }
  g.fillStyle = AMBER
  g.beginPath()
  g.moveTo(x, y - r + 4)
  g.lineTo(x - 13, y - r - 20)
  g.lineTo(x + 13, y - r - 20)
  g.fill()
  p.write(pad(Math.round(now.heading) % 360, 3), x, y - 4, 84, INK, 'center', 600)
  p.write('Heading', x, y + 54, 22, SOFT, 'center')
  row(p, 596, 78, 402, 'Speed', `${now.knots.toFixed(1)} kn`)
  row(p, 596, 142, 402, 'Shaft', `${now.rpm} rpm`)
  row(p, 596, 206, 402, 'Turn', `${now.turning.toFixed(0)}°/min`)
  row(p, 596, 270, 402, 'Rudder', angle(-now.rudder, 'right', 'left'))
  p.box(596, 372, 402, 60, PANE, EDGE)
  for (let k = -3; k <= 3; k++) {
    p.line(797 + k * 60, 372, 797 + k * 60, k % 3 ? 390 : 398, SOFT, 2)
    p.write(String(Math.abs(k * 10)), 797 + k * 60, 416, 19, SOFT, 'center')
  }
  p.box(797 - clamp(now.rudder, -33, 33) * 6 - 6, 366, 12, 34, TEAL)
  const orders = ['Back', 'Stop', 'One third', 'Two thirds', 'Standard', 'Full'], at = ship.push < -0.05 ? 0 : Math.min(Math.round(ship.push * 4) + 1, 5)
  orders.forEach((name, k) => {
    p.box(596 + (k % 3) * 136, 478 + Math.floor(k / 3) * 92, 130, 82, k === at ? '#175b5f' : PANE, k === at ? TEAL : EDGE)
    p.write(name, 661 + (k % 3) * 136, 520 + Math.floor(k / 3) * 92, 21, k === at ? INK : SOFT, 'center', 600)
  })
}

const TRACKS = [[0.18, 0.9, 0.013, 0.4], [0.34, 0.55, -0.02, 1.9], [0.61, 1, 0.008, 3.1], [0.77, 0.42, 0.03, 4.4], [0.88, 0.6, -0.011, 5.2]]
let fallen = null
function sonarPage(p, now) {
  const { g } = p, left = 26, wide = 740, top = 104, high = 560
  if (!fallen) {
    fallen = Object.assign(document.createElement('canvas'), { width: wide, height: high })
    const f = fallen.getContext('2d')
    for (let y = 0; y < high; y += 2) sweep(f, now.t - y * 0.2, y, now)
  }
  const f = fallen.getContext('2d')
  f.drawImage(fallen, 0, 0, wide, high - 2, 0, 2, wide, high - 2)
  sweep(f, now.t, 0, now)
  head(p, 'Broadband sonar', now)
  g.drawImage(fallen, left, top)
  p.box(left, top, wide, high, 'rgba(0,0,0,0)', EDGE)
  for (let k = 0; k <= 6; k++) p.write(k < 6 ? pad(k * 60, 3) : '360', left + 18 + (wide - 36) * k / 6, 78, 20, SOFT, 'center')
  TRACKS.forEach((_, k) => {
    const at = bearing(k, now.t)
    row(p, 792, 104 + k * 64, 206, `S${21 + k * 3}`, pad(Math.round(at * 360) % 360, 3), k === 2 ? AMBER : GREEN)
    p.write(`S${21 + k * 3}`, left + at * wide, top + 14, 17, INK, 'center', 600)
  })
  p.box(792, 440, 206, 224, PANE, EDGE)
  g.strokeStyle = GREEN
  g.lineWidth = 2
  g.beginPath()
  for (let k = 0; k < 96; k++) g.lineTo(798 + k * 2, 640 - 60 * Math.exp(-k / 26) - (k % 19 === 7 ? 74 : 0) - (k === 41 ? 110 : 0) - 14 * Math.abs(Math.sin(k * 12.9 + now.t)))
  g.stroke()
}

const bearing = (k, t) => { const [at, , drift, phase] = TRACKS[k]; return (((at + 0.05 * Math.sin(t * drift + phase)) % 1) + 1) % 1 }
function sweep(f, t, y, { ship }) {
  f.fillStyle = '#04150e'
  f.fillRect(0, y, 740, 2)
  const noise = 0.16 + 0.10 * clamp(ship.speed / 12, 0, 1) + 0.12 * (1 - ship.under)
  for (let x = 0; x < 740; x += 2) {
    let v = noise * Math.random()
    v += 0.30 * Math.exp(-(((x / 740 - 0.985) / 0.02) ** 2)) + 0.30 * Math.exp(-(((x / 740 - 0.015) / 0.02) ** 2))
    TRACKS.forEach(([, loud], k) => { v += loud * (0.5 + 0.5 * Math.random()) * Math.exp(-(((x / 740 - bearing(k, t)) / 0.0045) ** 2)) })
    if (v > 0.07) {
      f.fillStyle = `rgba(${Math.round(90 + 130 * v)},255,${Math.round(150 + 60 * v)},${clamp(v, 0, 1)})`
      f.fillRect(x, y, 2, 2)
    }
  }
}

function ballastPage(p, now) {
  const { ship } = now, { g } = p, y = 300
  head(p, 'Trim and ballast', now)
  g.fillStyle = PANE
  g.strokeStyle = SOFT
  g.lineWidth = 3
  g.beginPath()
  g.moveTo(60, y)
  g.bezierCurveTo(70, y - 95, 190, y - 100, 260, y - 100)
  g.lineTo(700, y - 100)
  g.bezierCurveTo(830, y - 96, 930, y - 30, 980, y - 12)
  g.lineTo(980, y + 12)
  g.bezierCurveTo(930, y + 30, 830, y + 96, 700, y + 100)
  g.lineTo(260, y + 100)
  g.bezierCurveTo(190, y + 100, 70, y + 95, 60, y)
  g.fill()
  g.stroke()
  p.box(270, y - 172, 88, 74, PANE, SOFT)
  const tank = (x, w, high, share, name, colour = '#2787a8') => {
    p.box(x, y - high / 2, w, high, '#04090d', EDGE)
    p.box(x + 2, y + high / 2 - 2 - (high - 4) * share, w - 4, (high - 4) * share, colour)
    p.write(name, x + w / 2, y + high / 2 + 24, 18, SOFT, 'center')
  }
  tank(112, 66, 120, ship.ballast, 'MBT 1')
  tank(186, 60, 170, ship.ballast, 'MBT 2')
  tank(300, 90, 60, 0.46 + 0.05 * Math.sin(now.t * 0.03), 'Fwd trim', '#3aa68a')
  tank(470, 120, 60, 0.58 - 0.04 * Math.sin(now.t * 0.03), 'Aux', '#3aa68a')
  tank(640, 70, 60, 0.43, 'Aft trim', '#3aa68a')
  tank(728, 60, 150, ship.ballast, 'MBT 3')
  tank(796, 60, 116, ship.ballast, 'MBT 4')
  const names = ['Bridge hatch', 'Fwd hatch', 'Aft hatch', 'Snorkel', 'Vents', 'Blow valves', 'HP air', 'Hydraulics']
  const states = [ship.under > 0.02 || ship.order > 0 ? 'Shut' : 'Open', 'Shut', 'Shut', mastsUp(ship) ? 'Up' : 'Down', ship.venting > 0.1 ? 'Open' : 'Shut', ship.blowing > 0.1 ? 'Open' : 'Shut', '310 bar', '207 bar']
  names.forEach((name, k) => {
    const open = /Open|Up/.test(states[k])
    p.box(40 + (k % 4) * 238, 478 + Math.floor(k / 4) * 92, 230, 82, PANE, EDGE)
    p.write(name, 56 + (k % 4) * 238, 503 + Math.floor(k / 4) * 92, 19, SOFT)
    p.write(states[k], 56 + (k % 4) * 238, 536 + Math.floor(k / 4) * 92, 27, open ? AMBER : GREEN, 'left', 600)
  })
}

function firePage(p, now) {
  const { g } = p, x = 340, y = 368
  head(p, 'Contact plot', now)
  for (let k = 1; k < 5; k++) p.ring(x, y, k * 74, EDGE, 2)
  for (let k = 0; k < 12; k++) p.line(x, y, x + 296 * Math.cos(k * Math.PI / 6), y + 296 * Math.sin(k * Math.PI / 6), '#12252f', 1.5)
  TRACKS.forEach(([, loud], k) => {
    const a = bearing(k, now.t) * 2 * Math.PI - degToRad(now.heading) - Math.PI / 2, far = 296 * (1.02 - 0.62 * loud), cx = x + far * Math.cos(a), cy = y + far * Math.sin(a)
    p.line(x, y, x + 296 * Math.cos(a), y + 296 * Math.sin(a), '#1f4c49', 1.5)
    g.save()
    g.translate(cx, cy)
    p.box(-9, -9, 18, 18, NIGHT, k === 2 ? AMBER : GREEN)
    p.line(0, 0, 40 * Math.cos(k * 2.1), 40 * Math.sin(k * 2.1), k === 2 ? AMBER : GREEN, 2)
    p.write(`S${21 + k * 3}`, 16, -14, 18, INK)
    g.restore()
  })
  p.line(x, y + 16, x, y - 22, TEAL, 5)
  p.line(x - 12, y - 4, x + 12, y - 4, TEAL, 4)
  ;[['Contact', 'S27'], ['Bearing', `${pad(Math.round(bearing(2, now.t) * 360), 3)}°`], ['Range', '14 200 m'], ['Course', '212°'], ['Speed', '11 kn'], ['Class', 'Merchant'], ['Quality', '82 %']].forEach(([name, value], k) => row(p, 690, 78 + k * 64, 308, name, value, k ? INK : AMBER))
}

function plantPage(p, now) {
  const { ship } = now, work = clamp(0.14 + (Math.abs(ship.speed) / 12.4) ** 2.4 * 0.7, 0, 1), stir = k => Math.sin(now.t * 0.21 + k * 2.1) * 0.6 + Math.sin(now.t * 0.09 + k * 4.7) * 0.4
  head(p, 'Reactor plant', now)
  p.ring(236, 268, 158, EDGE, 24, 0.75 * Math.PI, 2.25 * Math.PI)
  p.ring(236, 268, 158, TEAL, 24, 0.75 * Math.PI, (0.75 + 1.5 * work) * Math.PI)
  p.write(`${Math.round(work * 100)}`, 236, 258, 96, INK, 'center', 600)
  p.write('% power', 236, 328, 26, SOFT, 'center')
  ;[['Loop temperature', `${(268 + 9 * work + 0.4 * stir(1)).toFixed(1)} °C`], ['Pressuriser', `${(152 + 0.3 * stir(2)).toFixed(1)} bar`], ['Steam', `${(48 - 8 * work + 0.2 * stir(3)).toFixed(1)} bar`]].forEach(([name, value], k) => row(p, 26, 484 + k * 62, 424, name, value))
  const bars = ['TG 1', 'TG 2', 'MT 1', 'MT 2', 'Cond', 'Feed']
  bars.forEach((name, k) => {
    const high = 440 * clamp((k < 2 ? 0.44 : k < 4 ? work : 0.62) + 0.012 * stir(k + 4), 0.02, 1), x = 492 + k * 86
    p.box(x, 96, 66, 460, PANE, EDGE)
    p.box(x + 4, 552 - high, 58, high, k < 4 ? GREEN : '#2787a8')
    p.write(name, x + 33, 584, 20, SOFT, 'center')
  })
  p.box(492, 614, 496, 54, '#10351f', GREEN)
  p.write('Battery floating, 262 V', 740, 642, 24, INK, 'center', 600)
}

const dial = draw => (p, now) => {
  const { g } = p
  g.fillStyle = '#0b0c0d'
  g.fillRect(0, 0, 512, 512)
  g.save()
  g.translate(256, 256)
  draw(g, now, p)
  g.restore()
}
function scale(g, count, whole, from, sweep, names) {
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let k = 0; k <= count; k++) {
    g.save()
    g.rotate(from + sweep * k / count)
    g.fillStyle = '#ece8da'
    g.fillRect(k % whole ? -1.5 : -3.5, -236, k % whole ? 3 : 7, k % whole ? 16 : 34)
    g.restore()
  }
  names.forEach((name, k) => {
    const a = from + sweep * k / Math.max(names.length - 1, 1)
    g.font = '600 42px "Helvetica Neue", Arial, sans-serif'
    g.fillStyle = '#ece8da'
    g.fillText(name, 166 * Math.sin(a), -166 * Math.cos(a))
  })
}
function hand(g, a, long = 214, wide = 8, colour = '#f4f1e6') {
  g.save()
  g.rotate(a)
  g.fillStyle = colour
  g.beginPath()
  g.moveTo(-wide, 40)
  g.lineTo(wide, 40)
  g.lineTo(2.5, -long)
  g.lineTo(-2.5, -long)
  g.fill()
  g.restore()
  g.fillStyle = '#2a2d30'
  g.beginPath()
  g.arc(0, 0, 22, 0, 7)
  g.fill()
}
const named = (g, text, y = 84) => {
  g.font = '500 30px "Helvetica Neue", Arial, sans-serif'
  g.fillStyle = '#a5acae'
  g.textAlign = 'center'
  g.fillText(text, 0, y)
}
const depthDial = dial((g, { ship }) => {
  scale(g, 50, 5, 0, 2 * Math.PI, [])
  for (let k = 0; k < 10; k++) {
    g.font = '600 42px "Helvetica Neue", Arial, sans-serif'
    g.fillStyle = '#ece8da'
    g.fillText(String(k * 10), 166 * Math.sin(k * Math.PI / 5), -166 * Math.cos(k * Math.PI / 5))
  }
  named(g, 'Depth, m')
  hand(g, keel(ship) / 100 * 2 * Math.PI)
})
const headingDial = dial((g, now) => {
  g.save()
  g.rotate(-degToRad(now.heading))
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let k = 0; k < 72; k++) {
    g.save()
    g.rotate(k * Math.PI / 36)
    g.fillStyle = '#ece8da'
    g.fillRect(-1.5, -236, 3, k % 2 ? 14 : 28)
    if (k % 6 === 0) {
      g.font = `600 ${k % 18 ? 34 : 46}px "Helvetica Neue", Arial, sans-serif`
      g.fillStyle = k ? '#ece8da' : '#ff7a45'
      g.fillText(k % 18 ? String(k / 2) : 'NESW'[k / 18], 0, -182)
    }
    g.restore()
  }
  g.restore()
  g.fillStyle = '#ff7a45'
  g.beginPath()
  g.moveTo(-12, -252)
  g.lineTo(12, -252)
  g.lineTo(0, -214)
  g.fill()
  g.font = '600 78px "Helvetica Neue", Arial, sans-serif'
  g.fillStyle = '#ece8da'
  g.textAlign = 'center'
  g.fillText(pad(Math.round(now.heading) % 360, 3), 0, 4)
})
const speedDial = dial((g, now) => {
  scale(g, 30, 5, -2.2, 4.4, ['0', '5', '10', '15', '20', '25', '30'])
  named(g, 'Knots')
  hand(g, -2.2 + 4.4 * clamp(now.knots / 30, 0, 1))
})
const rudderDial = dial((g, now) => {
  scale(g, 12, 2, -1.9, 3.8, ['30', '20', '10', '0', '10', '20', '30'])
  named(g, 'Rudder')
  hand(g, clamp(-now.rudder / 30, -1, 1) * 1.9)
})
const trimDial = dial((g, now) => {
  scale(g, 12, 2, -1.9, 3.8, ['30', '20', '10', '0', '10', '20', '30'])
  named(g, 'Angle')
  hand(g, clamp(now.pitch / 30, -1, 1) * 1.9)
})
const clockDial = dial((g, now) => {
  scale(g, 60, 5, 0, 2 * Math.PI, [])
  for (let k = 1; k <= 12; k++) {
    g.font = '600 46px "Helvetica Neue", Arial, sans-serif'
    g.fillStyle = '#ece8da'
    g.fillText(String(k), 170 * Math.sin(k * Math.PI / 6), -170 * Math.cos(k * Math.PI / 6))
  }
  const [hours, minutes, seconds] = now.clock.slice(0, 8).split(':').map(Number)
  hand(g, (hours + minutes / 60) * Math.PI / 6, 118, 11)
  hand(g, (minutes + seconds / 60) * Math.PI / 30, 186, 8)
  hand(g, seconds * Math.PI / 30, 206, 3, '#ff7a45')
})

function plates() {
  const p = panel(1024, 1024), names = ['Vent 1', 'Vent 2', 'Vent 3', 'Vent 4', 'Trim pump', 'Drain pump', 'Hull 1', 'Hull 2', 'Backup', 'Flood', 'HP air 1', 'HP air 2', 'LP blow', 'Hyd fwd', 'Hyd aft', 'Alarm', 'Mast 1', 'Mast 2', 'Snorkel', 'Radar', 'ESM', 'UHF', 'VLF', 'Gyro 1', 'Gyro 2', 'Log', 'Fathom', 'Bus A', 'Bus B', 'Batt', 'Shore', 'Fan 1', 'Fan 2', 'CO2', 'O2', 'Temp', 'Seal', 'Bilge', 'Aux 1', 'Aux 2', 'Tube 1', 'Tube 2', 'Tube 3', 'Tube 4', 'Sync', 'Test', 'Reset', 'Lamp', 'Sea 1', 'Sea 2', 'Cool', 'Chill', 'Fire', 'Smoke', 'Door', 'Hatch', 'Bow', 'Stern', 'Port', 'Stbd', 'Auto', 'Manual', 'Local', 'Remote']
  p.box(0, 0, 1024, 1024, '#1b1d1f')
  names.forEach((name, k) => {
    p.box((k % 4) * 256 + 1, Math.floor(k / 4) * 64 + 1, 254, 62, '#1b1d1f', '#0c0d0e')
    p.write(name, (k % 4) * 256 + 128, Math.floor(k / 4) * 64 + 34, 38, '#e9e6da', 'center', 600)
  })
  return p.map
}

function paperChart() {
  const p = panel(1024, 760), { g } = p, land = (x, y) => Math.sin(x * 0.0047 + 1.9) * 0.5 + Math.sin(y * 0.0081 - x * 0.0021) * 0.44 + Math.sin(x * 0.017 + y * 0.013) * 0.13 + Math.sin(x * 0.041 - y * 0.036) * 0.05
  for (let y = 0; y < p.high; y += 3) for (let x = 0; x < p.wide; x += 3) {
    const v = land(x, y)
    g.fillStyle = v > 0.92 ? '#e5d3a0' : v > 0.86 ? '#a9bf9a' : v > 0.62 ? '#bcd7e3' : v > 0.36 ? '#dbe8ec' : '#f3f1ea'
    g.fillRect(x, y, 3, 3)
  }
  for (let k = 0; k < 360; k++) {
    const x = 20 + (k * 97.3) % (p.wide - 40), y = 20 + (k * 61.7) % (p.high - 40), v = land(x, y)
    if (v < 0.82) p.write(String(Math.round(420 - 440 * Math.max(v, -0.2))), x, y, 11, '#5b6d78', 'center')
  }
  for (let k = 1; k < 7; k++) {
    p.line(p.wide * k / 7, 0, p.wide * k / 7, p.high, 'rgba(70,80,90,0.35)', 1)
    p.line(0, p.high * k / 7, p.wide, p.high * k / 7, 'rgba(70,80,90,0.35)', 1)
  }
  p.ring(800, 560, 96, '#a0527c', 1.5)
  for (let k = 0; k < 36; k++) p.line(800 + 96 * Math.cos(k * Math.PI / 18), 560 + 96 * Math.sin(k * Math.PI / 18), 800 + (k % 9 ? 86 : 66) * Math.cos(k * Math.PI / 18), 560 + (k % 9 ? 86 : 66) * Math.sin(k * Math.PI / 18), '#a0527c', 1.5)
  const route = [[70, 90], [290, 210], [520, 250], [700, 390], [970, 430]]
  route.slice(1).forEach(([x, y], k) => p.line(...route[k], x, y, '#33383d', 2.5))
  for (const [x, y] of route) p.ring(x, y, 8, '#33383d', 2.5)
  return p.map
}

const PAGES = {
  pilot: [pilotPage, 1024, 700, 0.07], helm: [helmPage, 1024, 700, 0.12], sonar: [sonarPage, 1024, 700, 0.2], chart: BRIDGE_PAGES.screenChart, ballast: [ballastPage, 1024, 700, 0.4], fire: [firePage, 1024, 700, 0.6], plant: [plantPage, 1024, 700, 0.7],
  depth: [depthDial, 512, 512, 0.08], heading: [headingDial, 512, 512, 0.12], speed: [speedDial, 512, 512, 0.25], rudder: [rudderDial, 512, 512, 0.12], trim: [trimDial, 512, 512, 0.12], clock: [clockDial, 512, 512, 1],
}

export function mountScreens(facing, skinFor, periscope) {
  const { maps, draw } = createScreens(PAGES), { index, attributes } = facing.geometry, { uv } = attributes, shares = CELLS.map(() => [])
  Object.assign(maps, { labels: plates(), paper: paperChart() })
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map(k => index.getX(i + k)), u = corners.reduce((sum, k) => sum + uv.getX(k), 0) / 3, v = corners.reduce((sum, k) => sum + uv.getY(k), 0) / 3
    shares[Math.floor(u * 4) + 4 * Math.floor(v * 4)].push(...corners)
  }
  const parts = shares.map((corners, k) => {
    const shape = new THREE.BufferGeometry(), map = maps[CELLS[k]], printed = { labels: 'plate', paper: 'paper' }[CELLS[k]]
    Object.assign(shape.attributes, attributes)
    shape.setIndex(corners)
    if (map) {
      map.repeat.set(4, 4)
      map.offset.set(-(k % 4), -Math.floor(k / 4))
    }
    const part = new THREE.Mesh(shape, map ? skinFor(printed ?? 'facing', map) : periscope)
    part.matrixAutoUpdate = false
    part.matrix.copy(facing.matrixWorld)
    part.frustumCulled = false
    return part
  })
  return { parts, compass: maps.heading, labels: maps.labels, draw }
}
