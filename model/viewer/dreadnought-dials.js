import * as THREE from 'three'

const SIDE = 512, SCALE = SIDE / 1024, BLACK = '#0c0d0c', CREAM = '#e9dfc2', RED = '#e0341c', DIM = '#8f8a76', FACE = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", sans-serif'

function blank(g) {
  const shade = g.createRadialGradient(0, 0, 60, 0, 0, 490)
  shade.addColorStop(0, '#191a18')
  shade.addColorStop(1, BLACK)
  g.fillStyle = shade
  g.fillRect(-512, -512, 1024, 1024)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
}

function ticks(g, count, from, sweep, colour) {
  for (let k = 0; k <= count; k++) {
    const whole = k % 5 === 0
    g.save()
    g.rotate(from + sweep * k / count)
    g.fillStyle = colour?.(k / count) ?? CREAM
    g.fillRect(whole ? -8 : -4, -455, whole ? 16 : 8, whole ? 82 : 46)
    g.restore()
  }
}

function needle(g, at) {
  g.save()
  g.rotate(at)
  g.fillStyle = RED
  g.beginPath()
  g.moveTo(-20, 90)
  g.lineTo(20, 90)
  g.lineTo(6, -390)
  g.lineTo(-6, -390)
  g.fill()
  g.fillStyle = '#2b2b28'
  g.beginPath()
  g.arc(0, 0, 62, 0, 7)
  g.fill()
  g.restore()
}

function round(g, words, size, radius, from, sweep) {
  words.forEach((word, k) => {
    const a = from + sweep * k / (words.length - 1)
    g.font = `700 ${size}px ${FACE}`
    g.fillStyle = CREAM
    g.fillText(word, radius * Math.sin(a), -radius * Math.cos(a))
  })
}

function pressure(g) {
  blank(g)
  g.strokeStyle = RED
  g.lineWidth = 34
  g.beginPath()
  g.arc(0, 0, 436, -Math.PI / 2 + 1.25, -Math.PI / 2 + 2.36)
  g.stroke()
  ticks(g, 40, -2.36, 4.72)
  round(g, ['0', '5', '10', '15', '20'], 104, 300, -2.36, 4.72)
  g.fillStyle = DIM
  g.font = `600 56px ${FACE}`
  g.fillText('BOILER', 0, 190)
  needle(g, 0.62)
}

function range(g) {
  blank(g)
  ticks(g, 60, 0, 2 * Math.PI)
  for (let k = 0; k < 12; k++) {
    g.font = `700 88px ${FACE}`
    g.fillStyle = CREAM
    g.fillText(k * 2, 315 * Math.sin(k * Math.PI / 6), -315 * Math.cos(k * Math.PI / 6))
  }
  g.fillStyle = DIM
  g.font = `600 56px ${FACE}`
  g.fillText('RANGE', 0, 150)
  needle(g, 2.2)
}

function rudder(g) {
  blank(g)
  ticks(g, 30, -1.8, 3.6, u => u < 0.5 ? RED : u > 0.5 ? '#58a05c' : CREAM)
  round(g, ['30', '20', '10', '0', '10', '20', '30'], 92, 300, -1.8, 3.6)
  g.fillStyle = DIM
  g.font = `600 60px ${FACE}`
  g.fillText('RUDDER', 0, 210)
  needle(g, 0)
}

function compass(g) {
  blank(g)
  for (let k = 0; k < 72; k++) {
    g.save()
    g.rotate(k * Math.PI / 36)
    g.fillStyle = CREAM
    g.fillRect(-4, -470, 8, k % 2 ? 24 : 48)
    g.restore()
  }
  ;['N', '45', 'E', '135', 'S', '225', 'W', '315'].forEach((name, k) => {
    g.save()
    g.rotate(k * Math.PI / 4)
    g.fillStyle = k ? CREAM : RED
    g.font = `700 ${k % 2 ? 78 : 150}px ${FACE}`
    g.fillText(name, 0, -330)
    g.restore()
  })
  for (const side of [-1, 1]) {
    g.beginPath()
    g.moveTo(0, -230)
    g.lineTo(62 * side, 0)
    g.lineTo(0, 230)
    g.fillStyle = side < 0 ? RED : '#8c1c0e'
    g.fill()
  }
}

export function printGauges() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 2 * SIDE, height: 2 * SIDE }), g = canvas.getContext('2d')
  ;[pressure, range, rudder, compass].forEach((draw, k) => {
    const x = k % 2 * SIDE, y = (k >> 1) * SIDE
    g.save()
    g.beginPath()
    g.rect(x, y, SIDE, SIDE)
    g.clip()
    g.translate(x + SIDE / 2, y + SIDE / 2)
    g.scale(SCALE, SCALE)
    draw(g)
    g.restore()
  })
  return Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 })
}
