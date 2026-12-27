import * as THREE from 'three'
import { CATAPULTS, HALF, LIFTS, LIFT_DEEP, NUMBER, SHIELDS, STRIP, WIRES, WIRE_REACH, beside, edge, outlineOf } from './flattop-plan.js'

const LONG = 336, WIDE = 88
const WHITE = '#f00', YELLOW = '#0f0', RED = '#00f', IRON = '#f0f', BLACK = '#0ff'
const TURN = Math.atan(STRIP.slope)

function painter(g) {
  const line = (points, width, ink, dash = []) => {
    g.strokeStyle = ink
    g.lineWidth = width
    g.setLineDash(dash)
    g.beginPath()
    points.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z))
    g.stroke()
  }
  const plate = (x, z, long, wide, turn, ink) => {
    g.save()
    g.translate(x, z)
    g.rotate(turn)
    g.fillStyle = ink
    g.fillRect(-long / 2, -wide / 2, long, wide)
    g.restore()
  }
  const framed = (x, z, long, wide, turn, width, ink) => {
    g.save()
    g.translate(x, z)
    g.rotate(turn)
    g.strokeStyle = ink
    g.lineWidth = width
    g.setLineDash([])
    g.strokeRect(-long / 2, -wide / 2, long, wide)
    g.restore()
  }
  return { line, plate, framed }
}

const run = across => [beside(-HALF - 4, across), beside(90, across)]

function landingStrip({ line, plate }) {
  const { inner, outer } = STRIP
  for (const side of [-1, 1]) {
    line(run(side * inner), 0.92, WHITE)
    line(run(side * outer), 0.32, WHITE)
    for (let x = -156; x < 80; x += 23) plate(...beside(x, side * (inner + outer) / 2), 3, outer - inner, TURN, WHITE)
  }
  line(run(0), 0.92, WHITE)
  line(run(0), 0.92, YELLOW, [15, 15])
  plate(...beside(-163.6, 0), 4.4, 2 * inner, TURN, WHITE)
  line(run(outer + 3.2), 0.16, WHITE, [2, 2])
  line(run(outer + 3.55), 0.16, RED, [2, 2])
}

function wires({ line, plate }) {
  for (const x of WIRES) {
    line([beside(x, -WIRE_REACH), beside(x, WIRE_REACH)], 0.9, BLACK)
    line([beside(x, -WIRE_REACH), beside(x, WIRE_REACH)], 0.06, IRON)
    for (const side of [-1, 1]) {
      plate(...beside(x, side * WIRE_REACH), 1.7, 1.7, 0.5, WHITE)
      plate(...beside(x, side * WIRE_REACH), 1.1, 1.1, 0.5, IRON)
      plate(...beside(x + 5.2, side * (WIRE_REACH - 3.4)), 1.5, 7.5, TURN - side * 0.62, IRON)
    }
  }
}

function catapults({ line, plate, framed }) {
  CATAPULTS.forEach(([from, to], n) => {
    const turn = Math.atan2(to[1] - from[1], to[0] - from[0]), long = Math.hypot(to[0] - from[0], to[1] - from[1]), mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
    plate(...mid, long, 2.3, turn, BLACK)
    plate(...mid, long, 1.5, turn, IRON)
    for (let s = -long / 2 + 3; s < long / 2; s += 3.8) plate(mid[0] + s * Math.cos(turn), mid[1] + s * Math.sin(turn), 0.05, 1.5, turn, BLACK)
    plate(...mid, long, 0.09, turn, BLACK)
    const { x, z } = SHIELDS[n]
    plate(x, z, SHIELDS[n].long, SHIELDS[n].wide, turn, IRON)
    for (let k = -2; k <= 2; k++) plate(x, z + k * 1.83, SHIELDS[n].long, 0.08, turn, BLACK)
    framed(x, z, SHIELDS[n].long + 0.35, SHIELDS[n].wide + 0.35, turn, 0.28, YELLOW)
    const lane = side => [from, to].map(([a, b]) => [a - side * 6.4 * Math.sin(turn), b + side * 6.4 * Math.cos(turn)])
    if (n < 2) for (const side of [-1, 1]) line(lane(side), 0.16, side * (n ? -1 : 1) > 0 ? RED : WHITE, [2.4, 2.4])
  })
}

function lifts({ framed, line }) {
  for (const { from, to, side } of LIFTS) {
    const z = side * (edge((from + to) / 2, side) - LIFT_DEEP / 2)
    framed((from + to) / 2, z, to - from, LIFT_DEEP, 0, 0.14, BLACK)
    framed((from + to) / 2, z - side * 0.6, to - from + 1.4, LIFT_DEEP + 1, 0, 0.16, YELLOW)
    framed((from + to) / 2, z - side * 0.9, to - from + 2, LIFT_DEEP + 1.6, 0, 0.16, RED)
  }
  line([[62, 30], [40, 25.5], [34, 25.5]], 0.16, YELLOW)
}

function hatches({ framed, plate }) {
  for (const [x, z, long, wide] of [[74, 10.4, 6, 3], [62, 10, 3, 2], [-9, 11.2, 6, 3], [-51, 13.6, 6, 3], [118, 3.4, 2, 1.4], [-88, 19, 2, 1.4], [92, -14, 3, 2], [20, -2, 2, 1.4], [-132, 14, 3, 2], [-140, -17, 2, 1.4]]) {
    framed(x, z, long, wide, 0, 0.12, WHITE)
    plate(x, z, long - 0.4, wide - 0.4, 0, IRON)
  }
  for (const [x, z] of [[80, 5], [46, 4.4], [12, 5], [2, -8], [-24, 3], [90, 2], [-60, -28], [-30, -35], [10, -36], [108, -9]]) {
    framed(x, z, 1.1, 0.7, 0, 0.14, YELLOW)
    framed(x, z, 1.5, 1.1, 0, 0.08, WHITE)
  }
}

function numbers(g) {
  g.save()
  g.translate(HALF - 12, 0.4)
  g.rotate(Math.PI / 2)
  g.font = '700 11.5px "Helvetica Neue", Arial, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.setLineDash([])
  g.lineJoin = 'round'
  g.strokeStyle = WHITE
  g.lineWidth = 0.42
  g.scale(1.15, 1)
  g.strokeText(NUMBER, 0, 0)
  g.restore()
}

function outline(g, inset) {
  g.beginPath()
  const both = [...outlineOf(1).map(([x, z]) => [x, z - inset]), ...outlineOf(-1).toReversed().map(([x, z]) => [x, inset - z])]
  both.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z))
  g.closePath()
}

export function paintMarks(renderer) {
  const wide = matchMedia('(pointer: coarse)').matches ? 4096 : Math.min(8192, renderer.capabilities.maxTextureSize), canvas = Object.assign(document.createElement('canvas'), { width: wide, height: wide / 4 }), g = canvas.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, wide, wide / 4)
  g.setTransform(wide / LONG, 0, 0, wide / 4 / WIDE, wide / 2, wide / 8)
  const paint = painter(g)
  g.save()
  outline(g, 0.5)
  g.clip()
  for (const part of [catapults, landingStrip, wires, hatches]) part(paint)
  numbers(g)
  g.restore()
  outline(g, 0.2)
  g.setLineDash([])
  g.strokeStyle = WHITE
  g.lineWidth = 0.34
  g.stroke()
  lifts(paint)
  const marks = new THREE.CanvasTexture(canvas)
  marks.flipY = false
  marks.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy())
  marks.generateMipmaps = true
  marks.minFilter = THREE.LinearMipmapLinearFilter
  return marks
}
