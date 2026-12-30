import * as THREE from 'three'
import { DEEPEST } from './yellowsub-plan.js'

const { clamp } = THREE.MathUtils, CELL = 512, TAU = 2 * Math.PI, INK = '#23160c', RED = '#b3200f', KNOTS = 1.944
const FACE = 0.94 * CELL / 2, SPAN = 0.75 * TAU, FROM = -0.375 * TAU
export const swing = share => FROM + SPAN * clamp(share, 0, 1.02)

export function blank(g) {
  const shade = g.createRadialGradient(0, 0, FACE * 0.2, 0, 0, FACE * 1.1)
  shade.addColorStop(0, '#f3f1e8')
  shade.addColorStop(0.8, '#ebe8dc')
  shade.addColorStop(1, '#b9b5a4')
  g.fillStyle = shade
  g.fillRect(-CELL / 2, -CELL / 2, CELL, CELL)
}

export function at(g, turn, draw) {
  g.save()
  g.rotate(turn)
  draw()
  g.restore()
}

export function tick(g, turn, long, wide, colour = INK) {
  at(g, turn, () => {
    g.fillStyle = colour
    g.fillRect(-wide / 2, -FACE * 0.93, wide, long)
  })
}

function write(g, text, turn, r, size, colour = INK) {
  g.fillStyle = colour
  g.font = `600 ${size}px Georgia, serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, Math.sin(turn) * r, -Math.cos(turn) * r)
}

function scale(g, name, top, major, minor, red) {
  blank(g)
  if (red) {
    g.strokeStyle = RED
    g.lineWidth = 15
    g.beginPath()
    g.arc(0, 0, FACE * 0.89, swing(red / top) - Math.PI / 2, swing(1) - Math.PI / 2)
    g.stroke()
  }
  for (let v = 0; v <= top + 1e-6; v += minor) tick(g, swing(v / top), Math.abs(v / major - Math.round(v / major)) < 1e-6 ? 38 : 20, Math.abs(v / major - Math.round(v / major)) < 1e-6 ? 8 : 4)
  for (let v = 0; v <= top; v += major) write(g, String(v), swing(v / top), FACE * 0.64, 50)
  write(g, name, Math.PI, FACE * 0.60, 34)
}

const FACES = {
  depth: g => scale(g, 'metres', DEEPEST, 10, 2, 50),
  speed: g => scale(g, 'knots', 14, 2, 0.5, 12),
  clock(g) {
    blank(g)
    for (let k = 0; k < 4; k++) at(g, k * TAU / 4, () => {
      g.fillStyle = RED
      g.fillRect(-11, -FACE * 0.86, 22, 36)
    })
  },
  heading(g) {
    blank(g)
    for (let k = 0; k < 72; k++) tick(g, k * TAU / 72, k % 6 ? k % 2 ? 14 : 22 : 36, k % 6 ? 4 : 8)
    g.fillStyle = '#d9a33a'
    for (let k = 0; k < 8; k++) at(g, k * TAU / 8, () => {
      const long = FACE * (k % 2 ? 0.34 : 0.50)
      for (const [side, colour] of [[-1, k === 0 ? RED : '#234a7a'], [1, k === 0 ? '#dd5a42' : '#7fa0bf']]) {
        g.fillStyle = colour
        g.beginPath()
        g.moveTo(0, 0)
        g.lineTo(side * long * 0.17, -long * 0.24)
        g.lineTo(0, -long)
        g.fill()
      }
    })
    ;['N', 'E', 'S', 'W'].forEach((letter, k) => at(g, k * TAU / 4, () => write(g, letter, 0, FACE * 0.64, 58, k ? INK : RED)))
  },
}
const PLACES = { depth: [0, 0], heading: [1, 0], speed: [0, 1], clock: [1, 1] }

export function needle(g, turn, long, wide, colour) {
  at(g, turn, () => {
    g.shadowColor = 'rgba(40, 20, 0, 0.45)'
    g.shadowBlur = 9
    g.shadowOffsetY = 5
    g.fillStyle = colour
    g.beginPath()
    g.moveTo(-wide / 2, FACE * 0.18)
    g.lineTo(-wide * 0.3, -long * FACE)
    g.lineTo(wide * 0.3, -long * FACE)
    g.lineTo(wide / 2, FACE * 0.18)
    g.fill()
  })
}

export function hand(g, turn, long) {
  at(g, turn, () => {
    g.shadowColor = 'rgba(40, 20, 0, 0.45)'
    g.shadowBlur = 9
    g.shadowOffsetY = 5
    g.fillStyle = '#d8b48c'
    g.strokeStyle = INK
    g.lineWidth = 3
    g.beginPath()
    for (const [x, y] of [[-19, 0], [-19, -long * FACE + 34], [0, -long * FACE], [19, -long * FACE + 34], [19, 0]]) g.lineTo(x, y)
    g.closePath()
    g.fill()
    g.shadowColor = 'transparent'
    g.stroke()
    g.fillStyle = '#4a6f9c'
    g.fillRect(-6, -long * FACE + 52, 12, long * FACE - 60)
  })
}

export function boss(g, colour = '#5a5a58') {
  g.fillStyle = colour
  g.beginPath()
  g.arc(0, 0, 21, 0, TAU)
  g.fill()
}

export function createDials() {
  const faces = {}, canvas = Object.assign(document.createElement('canvas'), { width: 2 * CELL, height: 2 * CELL }), page = canvas.getContext('2d')
  for (const [name, draw] of Object.entries(FACES)) {
    faces[name] = Object.assign(document.createElement('canvas'), { width: CELL, height: CELL })
    const g = faces[name].getContext('2d')
    g.translate(CELL / 2, CELL / 2)
    draw(g)
  }
  const map = Object.assign(new THREE.CanvasTexture(canvas), { flipY: false, anisotropy: 8, colorSpace: THREE.SRGBColorSpace })
  let drawn = -1
  function paint(name, draw) {
    const [i, j] = PLACES[name]
    page.save()
    page.translate((i + 0.5) * CELL, (j + 0.5) * CELL)
    draw(page, faces[name])
    page.restore()
  }
  const lay = (g, face) => g.drawImage(face, -CELL / 2, -CELL / 2)
  return {
    map,
    draw(t, ship) {
      if (Math.abs(t - drawn) < 0.05) return
      drawn = t
      const now = new Date(), minutes = now.getMinutes() + now.getSeconds() / 60
      paint('depth', (g, face) => {
        lay(g, face)
        if (ship.order > 0) needle(g, swing(ship.order / DEEPEST), 0.86, 9, '#c98a1c')
        needle(g, swing(ship.deep / DEEPEST), 0.76, 19, INK)
        boss(g)
      })
      paint('speed', (g, face) => {
        lay(g, face)
        needle(g, swing(Math.abs(ship.speed) * KNOTS / 14), 0.76, 19, INK)
        boss(g)
      })
      paint('clock', (g, face) => {
        lay(g, face)
        hand(g, (now.getHours() % 12 + minutes / 60) * TAU / 12, 0.52)
        hand(g, minutes * TAU / 60, 0.78)
        boss(g, RED)
      })
      paint('heading', (g, face) => {
        g.save()
        g.beginPath()
        g.rect(-CELL / 2, -CELL / 2, CELL, CELL)
        g.clip()
        g.rotate(ship.heading)
        lay(g, face)
        g.restore()
        tick(g, 0, 60, 12, RED)
        boss(g)
      })
      map.needsUpdate = true
    },
  }
}
