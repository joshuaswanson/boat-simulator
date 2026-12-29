import * as THREE from 'three'
import { BRIDGE_PAGES, createScreens, pad, panel, radarPage } from './bridge-screens.js'
import { WHEELHOUSE_PAGES } from './wheelhouse-screens.js'
import { weather } from './sea.js'

const { clamp, degToRad } = THREE.MathUtils
const CELLS = ['radar', 'chart', 'conning', 'engine', 'rudder', 'heading', 'speed', 'paper']
const NIGHT = '#0b1118', PANE = '#141d27', EDGE = '#2b3a49', INK = '#e8eef3', SOFT = '#8297a8', GREEN = '#5fd08a', AMBER = '#f0b648', RED = '#ee6352', TEAL = '#4fd1c5'

function enginePage(p, now) {
  const work = clamp(0.10 + (Math.abs(now.ship.speed) / 11.2) ** 2.6 * 0.8 + 0.012 * weather.force, 0, 1), revs = 26 + 78 * work ** 0.4, stir = k => Math.sin(now.t * 0.31 + k * 2.1) * 0.6 + Math.sin(now.t * 0.11 + k * 4.7) * 0.4
  p.box(0, 0, p.wide, p.high, NIGHT)
  p.write('Main engine', 24, 30, 24, INK, 'left', 600)
  p.write(now.clock, p.wide - 24, 30, 24, SOFT, 'right')
  p.line(0, 58, p.wide, 58, EDGE, 2)
  p.ring(236, 250, 158, EDGE, 22, 0.75 * Math.PI, 2.25 * Math.PI)
  p.ring(236, 250, 158, revs > 96 ? AMBER : TEAL, 22, 0.75 * Math.PI, (0.75 + 1.5 * revs / 120) * Math.PI)
  p.write(revs.toFixed(0), 236, 244, 92, INK, 'center', 600)
  p.write('rpm', 236, 312, 28, SOFT, 'center')
  ;[['Load', `${Math.round(work * 100)} %`], ['Fuel', `${(work * 5.9 + 0.4).toFixed(1)} t/h`], ['Lube oil', `${(4.2 + 0.1 * stir(1)).toFixed(1)} bar`], ['Jacket water', `${(82 + 2 * stir(2)).toFixed(0)} °C`]].forEach(([name, value], k) => {
    p.box(24, 442 + k * 60, 424, 52, PANE, EDGE)
    p.write(name, 42, 469 + k * 60, 21, SOFT)
    p.write(value, 430, 469 + k * 60, 25, INK, 'right', 600)
  })
  p.write('Exhaust', 484, 92, 21, SOFT)
  for (let k = 0; k < 8; k++) {
    const heat = 250 + 150 * work + 7 * stir(k + 3), high = heat / 520 * 470, x = 484 + k * 65
    p.box(x, 122, 50, 480, PANE, EDGE)
    p.box(x + 4, 598 - high, 42, high, heat > 385 ? AMBER : GREEN)
    p.write(heat.toFixed(0), x + 25, 626, 20, INK, 'center', 600)
    p.write(String(k + 1), x + 25, 658, 20, SOFT, 'center')
  }
}

function dialPage(draw) {
  return (p, now) => {
    const { g } = p
    p.box(0, 0, 512, 512, '#0a0c0e')
    g.save()
    g.translate(256, 256)
    draw(g, now)
    g.restore()
  }
}

function graduated(g, count, whole, from, sweep, names, colour = () => '#e9e6da') {
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let k = 0; k <= count; k++) {
    const a = from + sweep * k / count, long = k % whole ? 16 : 32
    g.save()
    g.rotate(a)
    g.fillStyle = colour(k / count)
    g.fillRect(k % whole ? -1.5 : -3, -232, k % whole ? 3 : 6, long)
    g.restore()
  }
  names.forEach((name, k) => {
    const a = from + sweep * k / (names.length - 1)
    g.font = '600 40px "Helvetica Neue", Arial, sans-serif'
    g.fillStyle = '#e9e6da'
    g.fillText(name, 168 * Math.sin(a), -168 * Math.cos(a))
  })
}

function needle(g, a) {
  g.save()
  g.rotate(a)
  g.fillStyle = '#ff6a3c'
  g.beginPath()
  g.moveTo(-9, 46)
  g.lineTo(9, 46)
  g.lineTo(3, -204)
  g.lineTo(-3, -204)
  g.fill()
  g.restore()
  g.fillStyle = '#23272b'
  g.beginPath()
  g.arc(0, 0, 24, 0, 7)
  g.fill()
}

function unit(g, text) {
  g.font = '500 28px "Helvetica Neue", Arial, sans-serif'
  g.fillStyle = '#9aa4aa'
  g.textAlign = 'center'
  g.fillText(text, 0, 84)
}

const rudderDial = dialPage((g, now) => {
  graduated(g, 28, 4, -2.1, 4.2, ['35', '25', '15', '5', '5', '15', '25', '35'], at => at < 0.499 ? RED : at > 0.501 ? GREEN : INK)
  unit(g, 'Rudder')
  needle(g, clamp(-now.rudder / 57.3, -1, 1) * 1.8)
})

const speedDial = dialPage((g, now) => {
  graduated(g, 25, 5, -2.2, 4.4, ['0', '5', '10', '15', '20', '25'])
  unit(g, 'Knots')
  needle(g, -2.2 + 4.4 * clamp(now.knots / 25, 0, 1))
})

const headingDial = dialPage((g, now) => {
  g.save()
  g.rotate(-degToRad(now.heading))
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let k = 0; k < 72; k++) {
    g.save()
    g.rotate(k * Math.PI / 36)
    g.fillStyle = '#e9e6da'
    g.fillRect(-1.5, -232, 3, k % 2 ? 14 : 26)
    if (k % 6 === 0) {
      g.font = `600 ${k % 18 ? 32 : 44}px "Helvetica Neue", Arial, sans-serif`
      g.fillStyle = k ? '#e9e6da' : '#ff6a3c'
      g.fillText(k % 18 ? String(k / 2) : 'NESW'[k / 18], 0, -180)
    }
    g.restore()
  }
  g.restore()
  g.fillStyle = '#ff6a3c'
  g.beginPath()
  g.moveTo(-10, -246)
  g.lineTo(10, -246)
  g.lineTo(0, -214)
  g.fill()
  g.font = '600 74px "Helvetica Neue", Arial, sans-serif'
  g.fillStyle = '#ffb08e'
  g.textAlign = 'center'
  g.fillText(pad(Math.round(now.heading) % 360, 3), 0, -66)
})

function paperChart() {
  const p = panel(1024, 700), { g } = p, land = (x, y) => Math.sin(x * 0.0052 + 0.6) * 0.5 + Math.sin(y * 0.0071 - x * 0.0026) * 0.44 + Math.sin(x * 0.019 + y * 0.015) * 0.13 + Math.sin(x * 0.043 - y * 0.033) * 0.05 - (y - 250) * 0.001
  for (let y = 0; y < p.high; y += 3) for (let x = 0; x < p.wide; x += 3) {
    const v = land(x, y)
    g.fillStyle = v > 0.86 ? '#e5d3a0' : v > 0.80 ? '#a9bf9a' : v > 0.58 ? '#bcd7e3' : v > 0.34 ? '#dbe8ec' : '#f3f1ea'
    g.fillRect(x, y, 3, 3)
  }
  for (let k = 0; k < 330; k++) {
    const x = 20 + (k * 97.3) % (p.wide - 40), y = 20 + (k * 61.7) % (p.high - 40), v = land(x, y)
    if (v < 0.76) p.write(String(Math.round(180 - 200 * Math.max(v, -0.2))), x, y, 11, '#5b6d78', 'center')
  }
  for (let k = 1; k < 7; k++) {
    p.line(p.wide * k / 7, 0, p.wide * k / 7, p.high, 'rgba(70,80,90,0.35)', 1)
    p.line(0, p.high * k / 7, p.wide, p.high * k / 7, 'rgba(70,80,90,0.35)', 1)
  }
  p.ring(780, 200, 92, '#a0527c', 1.5)
  p.ring(780, 200, 72, '#a0527c', 1.5)
  for (let k = 0; k < 36; k++) {
    const a = k * Math.PI / 18
    p.line(780 + 92 * Math.cos(a), 200 + 92 * Math.sin(a), 780 + (k % 9 ? 84 : 66) * Math.cos(a), 200 + (k % 9 ? 84 : 66) * Math.sin(a), '#a0527c', 1.5)
  }
  const route = [[60, 640], [330, 500], [560, 420], [960, 390]]
  route.slice(1).forEach(([x, y], k) => p.line(...route[k], x, y, '#4a4a4a', 2))
  for (const [x, y] of route) p.ring(x, y, 7, '#4a4a4a', 2)
  return p.map
}

const PAGES = {
  radar: [radarPage, 1024, 700, 0.2], chart: BRIDGE_PAGES.screenChart, conning: WHEELHOUSE_PAGES.screenConning, engine: [enginePage, 1024, 700, 0.5],
  rudder: [rudderDial, 512, 512, 0.15], heading: [headingDial, 512, 512, 0.15], speed: [speedDial, 512, 512, 0.5],
}

export function mountScreens(facing, skinFor) {
  const { maps, draw } = createScreens(PAGES), { index, attributes } = facing.geometry, { uv } = attributes, shares = CELLS.map(() => [])
  maps.paper = paperChart()
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map(k => index.getX(i + k)), u = corners.reduce((sum, k) => sum + uv.getX(k), 0) / 3, v = corners.reduce((sum, k) => sum + uv.getY(k), 0) / 3
    shares[Math.floor(u * 4) + 4 * Math.floor(v * 2)].push(...corners)
  }
  const parts = shares.map((corners, k) => {
    const shape = new THREE.BufferGeometry(), map = maps[CELLS[k]]
    Object.assign(shape.attributes, attributes)
    shape.setIndex(corners)
    map.flipY = false
    map.repeat.set(4, 2)
    map.offset.set(-(k % 4), -Math.floor(k / 4))
    const part = new THREE.Mesh(shape, skinFor(CELLS[k] === 'paper' ? 'paper' : 'facing', map))
    part.matrixAutoUpdate = false
    part.matrix.copy(facing.matrixWorld)
    Object.assign(part, { frustumCulled: false, receiveShadow: true })
    return part
  })
  return { parts, draw }
}
