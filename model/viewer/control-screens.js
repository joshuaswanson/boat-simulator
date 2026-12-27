import * as THREE from 'three'
import { pad, radarPage } from './bridge-screens.js'
import { DRAUGHT, LEGS } from './platform.js'
import { WIND, weather } from './sea.js'

const { clamp, degToRad, euclideanModulo, radToDeg } = THREE.MathUtils
const SHEET = '#d6d7cf', FIELD = '#eceee8', LINE = '#8d948f', INK = '#1d2426', SOFT = '#59635f', BLUE = '#1c55a0', GREEN = '#1f8a4c', AMBER = '#d08a10', RED = '#c22d20', WATER = '#5f9dc4', TITLE = '#24476f'
const KNOTS = 1.944, WAKE = 90
const THRUSTERS = [[0.86, -1], [0.86, 1], [0.30, -1], [0.30, 1], [-0.30, -1], [-0.30, 1], [-0.86, -1], [-0.86, 1]]
const wander = (t, k) => Math.sin(t * 0.21 + k * 2.3) * 0.6 + Math.sin(t * 0.083 + k * 5.1) * 0.4

const underHand = ship => Math.abs(ship.push) > 0.08 || Math.abs(ship.speed) > 0.5

function windOnDeck(ship) {
  const c = Math.cos(ship.heading), s = Math.sin(ship.heading)
  return { ahead: (WIND.x * c - WIND.y * s) * weather.wind, abeam: (WIND.x * s + WIND.y * c) * weather.wind }
}

function thrust(t, ship) {
  const { ahead, abeam } = windOnDeck(ship), holding = 0.0009 * weather.wind, surge = ship.push * 0.8 - ahead * holding, across = -abeam * holding * (underHand(ship) ? 0.3 : 1)
  return THRUSTERS.map(([x, z], k) => {
    const along = surge + 0.55 * ship.rudder * z, side = across - 0.55 * ship.rudder * x * 0.7
    return { x, z, azimuth: Math.atan2(side, along) + 0.12 * wander(t, k), load: clamp(Math.hypot(along, side) * (1 + 0.12 * wander(t * 3, k + 9)) + 0.04 + 0.012 * weather.force, 0, 1) }
  })
}

function frame(p, name, now) {
  p.box(0, 0, p.wide, p.high, SHEET)
  p.box(0, 0, p.wide, 40, TITLE)
  p.write(name, 16, 21, 22, '#f2f5f7', 'left', 700)
  p.write(now.clock, p.wide - 16, 21, 22, '#f2f5f7', 'right')
}

function rows(p, x, y, w, list, step = 44) {
  list.forEach(([name, value, colour = INK], k) => {
    p.box(x, y + k * step, w, step - 5, FIELD, LINE)
    p.write(name, x + 10, y + k * step + step / 2 - 2, 17, SOFT)
    p.write(value, x + w - 10, y + k * step + step / 2 - 2, 23, colour, 'right', 600)
  })
}

function arrow(p, x, y, angle, long, colour, width = 5) {
  const { g } = p, tipX = x + long * Math.cos(angle), tipY = y + long * Math.sin(angle), head = Math.min(width * 3, long * 0.6)
  p.line(x, y, tipX - head * 0.7 * Math.cos(angle), tipY - head * 0.7 * Math.sin(angle), colour, width)
  g.fillStyle = colour
  g.beginPath()
  g.moveTo(tipX, tipY)
  for (const side of [-1, 1]) g.lineTo(tipX - head * Math.cos(angle) + side * head * 0.5 * Math.sin(angle), tipY - head * Math.sin(angle) - side * head * 0.5 * Math.cos(angle))
  g.fill()
}

function planOfRig(p, scale) {
  const { g } = p, box = (x, z, w, h, fill) => { g.fillStyle = fill; g.fillRect(x * scale, z * scale, w * scale, h * scale); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(x * scale, z * scale, w * scale, h * scale) }
  for (const side of [-1, 1]) box(-52, side * 29 - 7.5, 104, 15, '#b9c4c6')
  box(-44, -37, 88, 74, 'rgba(226,229,222,0.86)')
  box(25, -25, 17, 50, '#c5ccc8')
  box(-8, -7, 14, 14, '#e2b64a')
  for (const { x, z, radius } of LEGS) p.ring(x * scale, z * scale, radius * scale, LINE, 1.5)
  g.beginPath()
  g.arc(53 * scale, -16 * scale, 11 * scale, 0, 7)
  g.fillStyle = '#7fae90'
  g.fill()
  g.stroke()
}

const wake = []
function positionPage(p, now) {
  const { g } = p, { ship, t } = now, x = 330, y = 372, r = 296, byHand = ship.byHand, rough = 0.03 * weather.force ** 1.6
  frame(p, 'DP 1   POSITION PLOT', now)
  g.save()
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.fillStyle = '#f5f6f1'
  g.fill()
  g.clip()
  for (const [k, colour] of [[0.25, LINE], [0.5, AMBER], [0.75, RED], [1, LINE]]) p.ring(x, y, r * k, colour, k === 1 ? 3 : 1.6)
  p.line(x - r, y, x + r, y, '#b9beb8', 1.4)
  p.line(x, y - r, x, y + r, '#b9beb8', 1.4)
  const north = degToRad(-now.heading), off = { x: rough * wander(t, 1) * 15 + radToDeg(ship.roll.value) * 7, y: rough * wander(t, 4) * 15 + radToDeg(ship.pitch.value) * 7 - ship.push * 26 }
  wake.push([off.x, off.y])
  if (wake.length > WAKE) wake.shift()
  g.strokeStyle = BLUE
  g.lineWidth = 2
  g.beginPath()
  for (const [u, v] of wake) g.lineTo(x + u, y + v)
  g.stroke()
  g.translate(x + off.x, y + off.y)
  g.rotate(-Math.PI / 2)
  planOfRig(p, 1.75)
  g.restore()
  p.line(x - 16, y, x + 16, y, RED, 3)
  p.line(x, y - 16, x, y + 16, RED, 3)
  for (let k = 0; k < 36; k++) {
    const a = degToRad(k * 10) + north - Math.PI / 2, long = k % 3 ? 9 : 18
    p.line(x + (r + 2) * Math.cos(a), y + (r + 2) * Math.sin(a), x + (r - long) * Math.cos(a), y + (r - long) * Math.sin(a), INK, k % 3 ? 1.5 : 3)
    if (k % 9 === 0) p.write('NESW'[k / 9], x + (r - 36) * Math.cos(a), y + (r - 36) * Math.sin(a), 26, INK, 'center', 700)
  }
  const { ahead, abeam } = windOnDeck(ship), blow = Math.atan2(-ahead, abeam)
  arrow(p, x - r * 0.97 * Math.cos(blow), y - r * 0.97 * Math.sin(blow), blow, 34 + 2 * weather.wind, BLUE, 7)
  p.box(16, 52, 176, 50, byHand ? AMBER : GREEN)
  p.write(byHand ? 'JOYSTICK' : underHand(ship) ? 'AUTO TRACK' : 'AUTO POS', 104, 78, 25, '#ffffff', 'center', 700)
  rows(p, 668, 54, 340, [
    ['HEADING', `${pad(now.heading.toFixed(1), 5)}°`, BLUE], ['TURN', `${now.turning.toFixed(1)}°/min`], ['SPEED', `${(Math.abs(ship.speed) * KNOTS).toFixed(2)} kt`], ['OFFSET', `${(Math.hypot(off.x, off.y) * 0.09).toFixed(1)} m`, Math.hypot(off.x, off.y) > 74 ? AMBER : GREEN],
    ['WIND', `${now.wind} kt`, BLUE], ['WATCH CIRCLE', '40 m'], ['REFERENCES', 'GNSS 1  2  HPR'],
  ])
  p.box(668, 372, 340, 312, FIELD, LINE)
  p.write('FORCE DEMAND', 684, 396, 18, SOFT, 'left', 700)
  const loads = thrust(t, ship), total = loads.reduce((sum, one) => sum + one.load, 0) / 8
  ;[['SURGE', Math.abs(ship.push) * 0.7 + 0.004 * Math.abs(ahead)], ['SWAY', 0.012 * Math.abs(abeam)], ['YAW', Math.abs(ship.rudder)], ['TOTAL', total]].forEach(([name, share], k) => {
    const at = 422 + k * 64, part = clamp(share, 0.02, 1)
    p.write(name, 684, at + 18, 18, INK, 'left', 600)
    p.box(764, at, 228, 36, '#cfd3cc', LINE)
    p.box(766, at + 2, 224 * part, 32, part > 0.8 ? RED : part > 0.6 ? AMBER : GREEN)
    p.write(`${Math.round(part * 100)} %`, 982, at + 19, 19, INK, 'right', 700)
  })
}

function thrustersPage(p, now) {
  const { g } = p, loads = thrust(now.t, now.ship), x = 512, y = 372
  frame(p, 'THRUSTERS', now)
  g.save()
  g.translate(x, y)
  g.rotate(-Math.PI / 2)
  planOfRig(p, 3.5)
  g.restore()
  loads.forEach(({ x: fore, z: side, azimuth, load }, k) => {
    const cx = x + side * 312, cy = y - fore * 262, colour = load > 0.85 ? RED : load > 0.65 ? AMBER : GREEN, a = azimuth - Math.PI / 2
    g.fillStyle = FIELD
    g.beginPath()
    g.arc(cx, cy, 60, 0, 7)
    g.fill()
    p.ring(cx, cy, 60, LINE, 3)
    p.ring(cx, cy, 53, colour, 9, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * load)
    arrow(p, cx - 34 * Math.cos(a), cy - 34 * Math.sin(a), a, 74, INK, 7)
    const out = cx + side * 74, align = side > 0 ? 'left' : 'right'
    p.write(`T${k + 1}`, out, cy - 26, 26, INK, align, 700)
    p.write(`${Math.round(load * 100)} %`, out, cy + 2, 24, colour, align, 700)
    p.write(`${pad(Math.round(euclideanModulo(radToDeg(azimuth), 360)), 3)}°`, out, cy + 30, 20, SOFT, align)
  })
}

const traces = { heave: [], pitch: [], roll: [] }
function motionPage(p, now) {
  const { g } = p, { ship } = now
  frame(p, 'MOTION', now)
  const live = { heave: [ship.heave.value, 6, 'm', BLUE], pitch: [radToDeg(ship.pitch.value), 6, '°', GREEN], roll: [radToDeg(ship.roll.value), 6, '°', RED] }
  Object.entries(live).forEach(([name, [value, most, unit, colour]], k) => {
    const top = 54 + k * 214, trace = traces[name]
    trace.push(value)
    if (trace.length > 200) trace.shift()
    p.box(16, top, 760, 202, '#f5f6f1', LINE)
    for (let v = -most; v <= most; v += 2) {
      p.line(16, top + 101 - v / most * 88, 776, top + 101 - v / most * 88, v ? '#d3d7d0' : LINE, v ? 1 : 2)
      p.write(v, 48, top + 101 - v / most * 88, 14, SOFT, 'right')
    }
    g.strokeStyle = colour
    g.lineWidth = 3
    g.beginPath()
    trace.forEach((v, i) => g.lineTo(776 - (trace.length - 1 - i) * 3.6, top + 101 - clamp(v / most, -1.1, 1.1) * 88))
    g.stroke()
    p.box(788, top, 220, 202, FIELD, LINE)
    p.write(name.toUpperCase(), 804, top + 28, 20, SOFT, 'left', 700)
    p.write(`${Math.abs(value).toFixed(1)}${unit === '°' ? unit : ` ${unit}`}`, 992, top + 88, 50, colour, 'right', 600)
    p.write(`MAX ${Math.max(...trace.map(Math.abs)).toFixed(1)}`, 992, top + 152, 22, INK, 'right')
  })
}

function powerPage(p, now) {
  const loads = thrust(now.t, now.ship), total = loads.reduce((sum, { load }) => sum + load, 0) / 8, running = Math.min(8, 3 + Math.ceil(total * 6)), each = clamp((0.16 + total * 0.9) * 8 / running, 0, 1)
  frame(p, 'POWER', now)
  for (let bus = 0; bus < 4; bus++) {
    const x = 34 + bus * 246
    p.box(x, 330, 218, 14, GREEN)
    p.write(`11 kV  BUS ${bus + 1}`, x + 109, 312, 17, SOFT, 'center', 700)
    if (bus) p.line(x - 28, 337, x, 337, GREEN, 5)
    for (let n = 0; n < 2; n++) {
      const cx = x + 55 + n * 108, engine = bus + n * 4, on = engine < running, share = on ? clamp(each + 0.03 * wander(now.t * 2, engine), 0, 1) : 0, colour = on ? GREEN : LINE
      p.line(cx, 236, cx, 330, colour, 5)
      p.box(cx - 9, 264, 18, 18, on ? GREEN : FIELD, INK)
      p.ring(cx, 190, 44, colour, 6)
      p.write(`G${engine + 1}`, cx, 178, 26, INK, 'center', 700)
      p.write(on ? `${(share * 7.4).toFixed(1)}` : 'STBY', cx, 206, 19, on ? INK : AMBER, 'center', 600)
      p.box(cx - 40, 66, 80, 60, FIELD, LINE)
      p.box(cx - 36, 122 - 52 * share, 72, 52 * share, share > 0.85 ? RED : share > 0.7 ? AMBER : GREEN)
      const { load } = loads[engine]
      p.line(cx, 344, cx, 430, GREEN, 5)
      p.box(cx - 9, 376, 18, 18, GREEN, INK)
      p.box(cx - 42, 430, 84, 76, FIELD, LINE)
      p.write(`T${engine + 1}`, cx, 452, 22, INK, 'center', 700)
      p.write(`${(load * 3.8).toFixed(1)}`, cx, 484, 20, BLUE, 'center', 600)
    }
  }
  const made = running * each * 7.4
  rows(p, 34, 536, 304, [['ON LINE', `${running} of 8`, GREEN], ['GENERATED', `${made.toFixed(1)} MW`], ['SPARE', `${Math.max(running * 7.4 - made, 0).toFixed(1)} MW`, BLUE]], 48)
  rows(p, 360, 536, 304, [['FREQUENCY', `${(60 + 0.06 * wander(now.t, 2)).toFixed(2)} Hz`], ['VOLTS', '11.0 kV'], ['BLACKOUT GUARD', 'ARMED', GREEN]], 48)
  rows(p, 686, 536, 304, [['DRILLING', '4.2 MW'], ['HOTEL', '1.6 MW'], ['BUS TIES', 'CLOSED', GREEN]], 48)
}

function ballastPage(p, now) {
  const { ship } = now
  frame(p, 'BALLAST', now)
  for (const side of [0, 1]) {
    const y = side ? 390 : 92
    p.write(side ? 'STARBOARD PONTOON' : 'PORT PONTOON', 24, y - 20, 18, SOFT, 'left', 700)
    for (let k = 0; k < 6; k++) {
      const x = 24 + k * 118, level = 0.42 + 0.4 * ((k * 0.618 + side * 0.31) % 1), slop = 5 * (ship.pitch.value * (k - 2.5) + ship.roll.value * (side ? 1 : -1))
      p.box(x, y, 110, 176, FIELD, INK)
      p.box(x + 3, y + 173 - 168 * level - slop * 20, 104, 168 * level + slop * 20, WATER)
      p.write(`${'PS'[side]}${k + 1}`, x + 55, y + 26, 22, INK, 'center', 700)
      p.write(`${Math.round(level * 1180)} t`, x + 55, y + 146, 21, INK, 'center', 600)
      p.box(x + 43, side ? y - 12 : y + 176, 24, 12, k % 5 ? GREEN : LINE)
    }
    p.line(24, side ? 372 : 284, 724, side ? 372 : 284, GREEN, 7)
  }
  const corner = (fore, side) => (DRAUGHT + ship.legs.filter(leg => Math.sign(leg.x0) === fore && Math.sign(leg.z0) === side).reduce((sum, leg) => sum + leg.level, 0) / 4 - ship.heave.value).toFixed(1)
  rows(p, 748, 56, 260, [['DRAUGHT PF', `${corner(1, -1)} m`], ['DRAUGHT SF', `${corner(1, 1)} m`], ['DRAUGHT PA', `${corner(-1, -1)} m`], ['DRAUGHT SA', `${corner(-1, 1)} m`], ['HEEL', `${radToDeg(ship.roll.value).toFixed(1)}°`, BLUE], ['TRIM', `${radToDeg(ship.pitch.value).toFixed(1)}°`, BLUE], ['PUMP 1', 'RUN', GREEN], ['PUMP 2', 'STANDBY', AMBER], ['SEA CHESTS', 'SHUT', GREEN], ['BILGE', 'DRY', GREEN], ['GM', '3.4 m']], 56)
  p.box(24, 594, 700, 90, FIELD, LINE)
  p.write('DISPLACEMENT', 42, 622, 17, SOFT)
  p.write('52 380 t', 42, 656, 30, INK, 'left', 600)
  p.write('AIR GAP', 392, 622, 17, SOFT)
  p.write(`${(13 + ship.heave.value - 0.45 * weather.force).toFixed(1)} m`, 392, 656, 30, BLUE, 'left', 600)
}

function readoutPage(p, now) {
  p.box(0, 0, p.wide, p.high, '#060807')
  p.write('888', 214, 82, 118, '#10211a', 'right', 700)
  p.write(String(now.wind), 214, 82, 118, '#57e39a', 'right', 700)
  p.write('KNOTS', 232, 48, 26, '#57e39a', 'left', 600)
  p.write('WIND', 232, 106, 26, '#57e39a', 'left', 600)
  p.write(`${pad(now.heading.toFixed(0), 3)}°`, 506, 82, 66, '#57e39a', 'right', 700)
}

export const CONTROL_ROOM_PAGES = {
  screenPosition: [positionPage, 1024, 700, 0.25], screenThrusters: [thrustersPage, 1024, 700, 0.3], screenMotion: [motionPage, 1024, 700, 0.2], screenPower: [powerPage, 1024, 700, 0.8],
  screenBallast: [ballastPage, 1024, 700, 0.6], screenRadar: [radarPage, 1024, 700, 0.25], readout: [readoutPage, 520, 156, 0.5],
}
