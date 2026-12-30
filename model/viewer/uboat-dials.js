import * as THREE from 'three'
import { at, blank, boss, hand, needle, swing, tick } from './yellowsub-dials.js'
import { DEEPEST } from './uboat-plan.js'

const { clamp, radToDeg } = THREE.MathUtils, CELL = 512, TAU = 2 * Math.PI, FACE = 0.94 * CELL / 2, INK = '#1c1a17', RED = '#a8200f', KNOTS = 1.944, FULLEST = 200
const ORDERS = ['Halt', 'Kleine', 'Halbe', 'Große', 'AK'], NAMES = ['depth', 'shallow', 'heading', 'telegraph', 'speed', 'rudder', 'clock', 'trim']

function write(g, text, turn, r, size, colour = INK) {
  g.fillStyle = colour
  g.font = `600 ${size}px "Bahnschrift", "DIN Alternate", "DIN Condensed", "Arial Narrow", sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, Math.sin(turn) * r, -Math.cos(turn) * r)
}

function scale(g, name, top, major, minor, { size = 46, red, from = 0, label = String } = {}) {
  blank(g)
  if (red) {
    g.strokeStyle = RED
    g.lineWidth = 13
    g.beginPath()
    g.arc(0, 0, FACE * 0.90, swing(red / top) - Math.PI / 2, swing(1) - Math.PI / 2)
    g.stroke()
  }
  for (let v = 0; v <= top + 1e-6; v += minor) {
    const main = Math.abs(v / major - Math.round(v / major)) < 1e-6
    tick(g, swing(v / top), main ? 36 : 19, main ? 7 : 3.5)
  }
  for (let v = 0; v <= top + 1e-6; v += major) write(g, label(from + v), swing(v / top), FACE * 0.66, size)
  write(g, name, Math.PI, FACE * 0.62, 30)
}

const FACES = {
  depth: g => scale(g, 'Tiefe  m', FULLEST, 20, 4, { size: 42, red: 150 }),
  shallow: g => scale(g, 'm', 25, 5, 1),
  heading(g) {
    blank(g)
    for (let k = 0; k < 72; k++) tick(g, k * TAU / 72, k % 2 ? 16 : 30, k % 2 ? 3.5 : 6)
    for (let k = 0; k < 12; k++) at(g, k * TAU / 12, () => write(g, k % 3 ? String(k * 30) : 'NOSW'[k / 3], 0, FACE * 0.68, k % 3 ? 36 : 58, k ? INK : RED))
  },
  telegraph(g) {
    blank(g)
    const wedge = (a, b, colour, text, size = 32) => {
      g.fillStyle = colour
      g.strokeStyle = INK
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(0, 0)
      g.arc(0, 0, FACE * 0.94, a - Math.PI / 2, b - Math.PI / 2)
      g.closePath()
      g.fill()
      g.stroke()
      at(g, (a + b) / 2, () => write(g, text, 0, FACE * 0.74, size, colour === '#1f1e1c' ? '#ece6d2' : INK))
    }
    ORDERS.forEach((order, k) => wedge((k - 0.5) * 0.62, (k + 0.5) * 0.62, k ? k % 2 ? '#e9e3cf' : '#d8d1b8' : '#1f1e1c', order))
    wedge(-0.31 - 0.75, -0.31, '#b9493a', 'Zurück')
    write(g, 'Voraus', 2.0, FACE * 0.34, 26)
  },
  speed: g => scale(g, 'Fahrt  kn', 20, 4, 1),
  rudder(g) {
    blank(g)
    for (let v = -40; v <= 40; v += 5) tick(g, v / 40 * 2.1, v % 10 ? 20 : 36, v % 10 ? 4 : 7, v < 0 ? RED : v > 0 ? '#1d5a34' : INK)
    for (let v = -40; v <= 40; v += 20) write(g, String(Math.abs(v)), v / 40 * 2.1, FACE * 0.66, 46)
    write(g, 'Ruder', Math.PI, FACE * 0.60, 34)
  },
  clock(g) {
    blank(g)
    for (let k = 0; k < 60; k++) tick(g, k * TAU / 60, k % 5 ? 14 : 30, k % 5 ? 3 : 8)
    for (let k = 1; k <= 12; k++) write(g, String(k), k * TAU / 12, FACE * 0.70, 46)
  },
  trim(g) {
    blank(g)
    for (let v = -30; v <= 30; v += 5) tick(g, v / 30 * 1.7, v % 10 ? 18 : 34, v % 10 ? 4 : 7)
    for (let v = -30; v <= 30; v += 10) write(g, String(Math.abs(v)), v / 30 * 1.7, FACE * 0.68, 42)
    write(g, 'Lastigkeit', Math.PI, FACE * 0.55, 30)
  },
}

const page = (wide, high) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: high })
  return { canvas, g: canvas.getContext('2d') }
}
const printed = canvas => Object.assign(new THREE.CanvasTexture(canvas), { flipY: false, anisotropy: 8, colorSpace: THREE.SRGBColorSpace })

export function createDials() {
  const faces = Object.fromEntries(NAMES.map(name => {
    const { canvas, g } = page(CELL, CELL)
    g.translate(CELL / 2, CELL / 2)
    FACES[name](g)
    return [name, canvas]
  })), all = page(4 * CELL, 2 * CELL), card = page(CELL, CELL), map = printed(all.canvas), compass = printed(card.canvas)
  let drawn = -1
  const point = turn => g => {
    needle(g, turn, 0.80, 17, INK)
    boss(g)
  }
  function lay(name, draw) {
    const k = NAMES.indexOf(name), { g } = all
    g.save()
    g.translate((k % 4 + 0.5) * CELL, (Math.floor(k / 4) + 0.5) * CELL)
    g.beginPath()
    g.rect(-CELL / 2, -CELL / 2, CELL, CELL)
    g.clip()
    g.save()
    if (name === 'heading') g.rotate(draw - Math.PI / 2)
    g.drawImage(faces[name], -CELL / 2, -CELL / 2)
    g.restore()
    if (name === 'heading') tick(g, 0, 54, 10, RED)
    else draw(g)
    g.restore()
  }
  return {
    map, compass,
    draw(t, ship, below) {
      if (Math.abs(t - drawn) < 0.05) return
      drawn = t
      const { g } = card
      g.save()
      g.translate(CELL / 2, CELL / 2)
      g.rotate(ship.heading - Math.PI / 2)
      g.drawImage(faces.heading, -CELL / 2, -CELL / 2)
      g.restore()
      compass.needsUpdate = true
      if (!below) return
      const now = new Date(), minutes = now.getMinutes() + now.getSeconds() / 60, push = clamp(ship.push, -1, 1)
      lay('depth', g => {
        if (ship.order > 0) needle(g, swing(Math.min(ship.order, DEEPEST) / FULLEST), 0.88, 9, RED)
        point(swing(ship.deep / FULLEST))(g)
      })
      lay('shallow', point(swing(ship.deep / 25)))
      lay('heading', ship.heading)
      lay('telegraph', point(push < -0.05 ? -0.685 : 0.62 * Math.round(4 * push)))
      lay('speed', point(swing(Math.abs(ship.speed) * KNOTS / 20)))
      lay('rudder', point(-clamp(ship.rudder, -1, 1) * 35 / 40 * 2.1))
      lay('trim', point(clamp(radToDeg(-ship.pitch.value), -32, 32) / 30 * 1.7))
      lay('clock', g => {
        hand(g, (now.getHours() % 12 + minutes / 60) * TAU / 12, 0.50)
        hand(g, minutes * TAU / 60, 0.78)
        boss(g)
      })
      map.needsUpdate = true
    },
  }
}

export function drawChart() {
  const { canvas, g } = page(1024, 688), squares = 'AL AM AN BD BE BF'.split(' ')
  g.fillStyle = '#d9d0b4'
  g.fillRect(0, 0, 1024, 688)
  g.lineJoin = 'round'
  const shore = [[1024, 40], [930, 70], [900, 130], [945, 170], [880, 230], [905, 300], [850, 330], [870, 390], [930, 420], [915, 500], [960, 560], [940, 640], [1024, 688]]
  for (const [grow, colour] of [[64, '#c6d2c4'], [30, '#b2c5bd'], [0, '#c2a877']]) {
    g.beginPath()
    shore.forEach(([x, y]) => g.lineTo(x - (x < 1024 ? grow : 0), y))
    g.closePath()
    g.fillStyle = g.strokeStyle = colour
    g.lineWidth = grow
    g.fill()
    if (grow) g.stroke()
  }
  g.strokeStyle = '#4c4636'
  g.lineWidth = 2.5
  g.beginPath()
  shore.forEach(([x, y]) => g.lineTo(x, y))
  g.stroke()
  for (let k = 0; k <= 36; k++) {
    g.lineWidth = k % 12 ? k % 4 ? 0.5 : 1.2 : 3
    g.strokeStyle = k % 12 ? 'rgba(60, 55, 40, 0.55)' : '#7d2a1c'
    g.beginPath()
    g.moveTo(k * 28.4, 0)
    g.lineTo(k * 28.4, 688)
    if (k * 28.7 < 688) {
      g.moveTo(0, k * 28.7)
      g.lineTo(1024, k * 28.7)
    }
    g.stroke()
  }
  g.font = '700 74px "DIN Alternate", "Arial Narrow", sans-serif'
  g.fillStyle = 'rgba(125, 42, 28, 0.55)'
  squares.forEach((name, k) => g.fillText(name, 120 + 341 * (k % 3), 200 + 344 * Math.floor(k / 3)))
  g.strokeStyle = '#2b2b30'
  g.lineWidth = 2.2
  g.beginPath()
  for (const [x, y] of [[868, 372], [760, 402], [640, 330], [520, 352], [410, 268], [300, 292]]) g.lineTo(x, y)
  g.stroke()
  for (const [x, y] of [[760, 402], [640, 330], [520, 352], [410, 268], [300, 292]]) {
    g.beginPath()
    g.arc(x, y, 6, 0, TAU)
    g.stroke()
  }
  return printed(canvas)
}
