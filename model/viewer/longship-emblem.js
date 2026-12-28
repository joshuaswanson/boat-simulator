import * as THREE from 'three'

const SIZE = 1024, INK = '#120d0b', CREAM = '#e3d3ad', GOLD = '#c98a1e', BLOOD = '#8f1410'
const TAU = Math.PI * 2

function ring(g, r, width, colour) {
  g.lineWidth = width
  g.strokeStyle = colour
  g.beginPath()
  g.arc(0, 0, r, 0, TAU)
  g.stroke()
}

function braid(g, radius, swing, twists, width) {
  const steps = 1440, strand = (way, from, to, colour, wide) => {
    g.beginPath()
    for (let i = from; i <= to; i++) {
      const a = i / steps * TAU, r = radius + way * swing * Math.sin(a * twists)
      g.lineTo(r * Math.cos(a), r * Math.sin(a))
    }
    Object.assign(g, { lineWidth: wide, strokeStyle: colour, lineCap: 'butt' })
    g.stroke()
  }
  const both = way => (from, to) => { strand(way, from, to, INK, width * 1.9); strand(way, from - 2, to + 2, GOLD, width) }
  both(1)(0, steps)
  both(-1)(0, steps)
  const lap = steps / twists / 2
  for (let k = 0; k < twists * 2; k += 2) both(1)(Math.round(k * lap - lap * 0.34), Math.round(k * lap + lap * 0.34))
}

function mirrored(g, draw) {
  for (const s of [1, -1]) {
    g.save()
    g.scale(s, 1)
    draw(g)
    g.restore()
  }
}

function axe(g) {
  g.save()
  g.translate(0, 70)
  g.rotate(0.98)
  g.lineJoin = 'round'
  Object.assign(g, { strokeStyle: INK, lineWidth: 14, fillStyle: GOLD })
  g.beginPath()
  g.roundRect(-12, -338, 24, 610, 10)
  g.stroke()
  g.fill()
  g.fillStyle = CREAM
  g.beginPath()
  g.moveTo(15, -312)
  g.lineTo(52, -308)
  g.quadraticCurveTo(84, -326, 104, -352)
  g.quadraticCurveTo(156, -262, 118, -158)
  g.quadraticCurveTo(92, -216, 50, -240)
  g.lineTo(15, -244)
  g.closePath()
  g.stroke()
  g.fill()
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(100, -330)
  g.quadraticCurveTo(134, -258, 112, -184)
  g.stroke()
  g.restore()
}

const HORN = Array.from({ length: 40 }, (_, i) => {
  const t = i / 39, u = 1 - t, at = (a, b, c, d) => a * u ** 3 + 3 * b * u * u * t + 3 * c * u * t * t + d * t ** 3, go = (a, b, c, d) => 3 * ((b - a) * u * u + 2 * (c - b) * u * t + (d - c) * t * t)
  const x = at(92, 210, 262, 158), y = at(-104, -84, -226, -346), dx = go(92, 210, 262, 158), dy = go(-104, -84, -226, -346), long = Math.hypot(dx, dy), half = 40 * (1 - t) ** 0.75
  return { x, y, nx: -dy / long * half, ny: dx / long * half }
})

function horn(g) {
  g.fillStyle = CREAM
  g.beginPath()
  for (const { x, y, nx, ny } of HORN) g.lineTo(x + nx, y + ny)
  for (const { x, y, nx, ny } of HORN.toReversed()) g.lineTo(x - nx, y - ny)
  g.closePath()
  g.stroke()
  g.fill()
  g.lineWidth = 6
  for (const i of [6, 10, 14, 18, 22]) {
    const { x, y, nx, ny } = HORN[i]
    g.beginPath()
    g.moveTo(x + nx, y + ny)
    g.lineTo(x - nx, y - ny)
    g.stroke()
  }
  g.lineWidth = 14
}

function helm(g) {
  g.lineJoin = 'round'
  Object.assign(g, { strokeStyle: INK, lineWidth: 14 })
  mirrored(g, horn)
  g.fillStyle = GOLD
  g.beginPath()
  g.moveTo(-134, -18)
  g.bezierCurveTo(-138, -150, -76, -214, 0, -230)
  g.bezierCurveTo(76, -214, 138, -150, 134, -18)
  g.closePath()
  g.stroke()
  g.fill()
  g.fillStyle = CREAM
  g.beginPath()
  g.roundRect(-17, -226, 34, 210, 8)
  g.stroke()
  g.fill()
  g.fillStyle = BLOOD
  g.beginPath()
  g.moveTo(-122, -8)
  g.quadraticCurveTo(-118, 150, 0, 236)
  g.quadraticCurveTo(118, 150, 122, -8)
  g.closePath()
  g.stroke()
  g.fill()
  g.lineWidth = 7
  for (const x of [-72, -36, 0, 36, 72]) {
    g.beginPath()
    g.moveTo(x, 92)
    g.quadraticCurveTo(x * 0.9, 150, x * 0.35, 212 - Math.abs(x) * 0.5)
    g.stroke()
  }
  g.lineWidth = 14
  g.fillStyle = CREAM
  g.beginPath()
  g.moveTo(-146, -34)
  g.lineTo(146, -34)
  g.lineTo(140, 24)
  g.quadraticCurveTo(82, 74, 30, 34)
  g.lineTo(20, 104)
  g.lineTo(0, 118)
  g.lineTo(-20, 104)
  g.lineTo(-30, 34)
  g.quadraticCurveTo(-82, 74, -140, 24)
  g.closePath()
  g.stroke()
  g.fill()
  g.fillStyle = INK
  mirrored(g, () => {
    g.beginPath()
    g.ellipse(76, 16, 34, 19, -0.12, 0, TAU)
    g.fill()
  })
  for (const x of [-112, -56, 0, 56, 112]) {
    g.beginPath()
    g.arc(x, -18, 7, 0, TAU)
    g.fill()
  }
}

export function sailEmblem() {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')
  canvas.width = canvas.height = SIZE
  g.translate(SIZE / 2, SIZE / 2)
  g.fillStyle = INK
  g.beginPath()
  g.arc(0, 0, 500, 0, TAU)
  g.fill()
  ring(g, 484, 9, GOLD)
  braid(g, 432, 27, 14, 13)
  ring(g, 380, 9, GOLD)
  mirrored(g, axe)
  g.translate(0, 62)
  helm(g)
  const map = new THREE.CanvasTexture(canvas)
  return Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 })
}
