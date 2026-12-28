import * as THREE from 'three'

const SIDE = 1024, INK = '#17130f', RED = '#8e1c14', PAPER = '#efe8d6', FACE = 'Georgia, "Times New Roman", serif'
const ORDERS = [['FULL', 0], ['HALF', 0], ['SLOW', 0], ['DEAD', 'SLOW'], ['STAND', 'BY']]
const DOCKING = [['LET GO', 'ANCHOR'], ['SLACK', 'AWAY'], ['HOLD', 'ON'], ['MAKE', 'FAST'], ['ALL', 'CLEAR']]

function sector(g, from, to, near, far, lines, fill, ink) {
  g.beginPath()
  g.arc(0, 0, far, from, to)
  g.arc(0, 0, near, to, from, true)
  g.closePath()
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  g.strokeStyle = INK
  g.lineWidth = 5
  g.stroke()
  const middle = (from + to) / 2, words = lines.filter(Boolean), upsideDown = Math.sin(middle) > 0
  g.fillStyle = ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  words.forEach((word, k) => {
    g.save()
    g.rotate(middle + Math.PI / 2)
    g.translate(0, -(far - (words.length === 1 ? 0.46 : 0.30 + 0.40 * k) * (far - near)))
    if (upsideDown) g.rotate(Math.PI)
    const room = (to - from) * (near + 0.5 * (far - near)) * 0.86
    let size = 46
    do g.font = `700 ${size -= 2}px ${FACE}`; while (g.measureText(word).width > room && size > 18)
    g.fillText(word, 0, 0)
    g.restore()
  })
}

function plate(g) {
  const paper = g.createRadialGradient(0, 0, 60, 0, 0, 490)
  paper.addColorStop(0, '#f6f0e0')
  paper.addColorStop(1, PAPER)
  g.fillStyle = paper
  g.fillRect(-512, -512, SIDE, SIDE)
}

function telegraph(g, orders, title, foot) {
  plate(g)
  const half = Math.PI * 0.86, step = half / orders.length
  orders.forEach((order, k) => {
    const at = -Math.PI / 2 + Math.PI * 0.07 + step * k, back = -Math.PI / 2 - Math.PI * 0.07 - step * (k + 1)
    sector(g, at, at + step, 235, 462, order, null, INK)
    sector(g, back, back + step, 235, 462, order, '#e2cdb8', RED)
  })
  sector(g, -Math.PI / 2 - Math.PI * 0.07, -Math.PI / 2 + Math.PI * 0.07, 235, 462, ['STOP'], INK, PAPER)
  sector(g, Math.PI / 2 - Math.PI * 0.07, Math.PI / 2 + Math.PI * 0.07, 235, 462, [foot], null, INK)
  g.fillStyle = INK
  g.font = `700 40px ${FACE}`
  g.fillText(title[1], 128, -20)
  g.fillStyle = RED
  g.fillText(title[0], -128, -20)
  g.fillStyle = INK
  g.font = `400 25px ${FACE}`
  g.fillText('LIVERPOOL', 0, 150)
}

function helmIndicator(g) {
  plate(g)
  g.fillStyle = INK
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let degrees = -40; degrees <= 40; degrees += 2) {
    const a = -Math.PI / 2 + degrees * 0.036, long = degrees % 10 ? 28 : 62
    g.save()
    g.rotate(a + Math.PI / 2)
    g.fillStyle = degrees < 0 ? RED : degrees ? '#14532d' : INK
    g.fillRect(degrees % 10 ? -3 : -6, -455, degrees % 10 ? 6 : 12, long)
    g.font = `700 76px ${FACE}`
    if (degrees % 10 === 0) g.fillText(Math.abs(degrees), 0, -340)
    g.restore()
  }
  g.fillStyle = INK
  g.font = `700 64px ${FACE}`
  g.fillText('HELM', 0, 190)
}

function compassCard(g) {
  plate(g)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let k = 0; k < 360; k += 2) {
    g.save()
    g.rotate(k * Math.PI / 180)
    g.fillStyle = INK
    g.fillRect(-1.5, -470, 3, k % 10 ? 18 : 34)
    g.restore()
  }
  const names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
  names.forEach((name, k) => {
    g.save()
    g.rotate(k * Math.PI / 8)
    g.fillStyle = INK
    g.font = `700 ${k % 4 ? k % 2 ? 34 : 54 : 84}px ${FACE}`
    g.fillText(name, 0, -385)
    const long = k % 4 ? k % 2 ? 210 : 260 : 325, wide = k % 2 ? 18 : 40
    for (const side of [-1, 1]) {
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(side * wide, -wide * 1.8)
      g.lineTo(0, -long)
      g.closePath()
      g.fillStyle = side < 0 ? INK : '#c9bfa8'
      g.fill()
    }
    g.restore()
  })
}

export function printDials() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 2 * SIDE, height: 2 * SIDE }), g = canvas.getContext('2d')
  const faces = [g => telegraph(g, ORDERS, ['ASTERN', 'AHEAD'], 'FINISHED'), g => telegraph(g, DOCKING, ['AFT', 'FORE'], 'CLEAR'), helmIndicator, compassCard]
  faces.forEach((draw, k) => {
    g.save()
    g.beginPath()
    g.rect(k % 2 * SIDE, (k >> 1) * SIDE, SIDE, SIDE)
    g.clip()
    g.translate((k % 2 + 0.5) * SIDE, ((k >> 1) + 0.5) * SIDE)
    draw(g)
    g.restore()
  })
  return Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 })
}
