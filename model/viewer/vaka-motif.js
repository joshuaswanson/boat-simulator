import * as THREE from 'three'
import { boomAt, luffAt } from './vaka-cloth.js'

const SIZE = 2048, UMBER = '#2a120a', OCHRE = '#6e1f0e'
export const SPREAD = { wide: 10.4, left: -1.4 }
const TAU = 2 * Math.PI, PER = SIZE / SPREAD.wide
const across = out => (out - SPREAD.left) * PER, down = up => SIZE - (up + 0.3) * PER

const between = (s, t) => { const a = luffAt(s), b = boomAt(s, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }

function shape(g, points, fill) {
  g.beginPath()
  for (const [x, y] of points) g.lineTo(across(x), down(y))
  g.closePath()
  g.fillStyle = fill
  g.fill()
}

function stroke(g, points, wide, colour) {
  g.beginPath()
  for (const [x, y] of points) g.lineTo(across(x), down(y))
  Object.assign(g, { lineWidth: wide * PER, strokeStyle: colour, lineCap: 'round', lineJoin: 'round' })
  g.stroke()
}

/** a band of shark's teeth between two lines drawn on the sail, each given as a share of the way along and across it */
function teeth(g, count, foot, tip, colour) {
  for (let k = 0; k < count; k++) shape(g, [foot(k / count), foot((k + 1) / count), tip((k + 0.5) / count)], colour)
}

function spiral(g, [cx, cy], turns, from, to, wide, colour, hand = 1, start = 0) {
  const points = Array.from({ length: 140 }, (_, i) => { const t = i / 139, a = start + hand * turns * TAU * t, r = from + (to - from) * t; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] })
  stroke(g, points, wide, colour)
}

export function sailMotif() {
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), g = canvas.getContext('2d'), line = (from, to) => k => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]
  for (const [near, far] of [[0, 0.045], [1, 0.955]]) {
    const steps = Array.from({ length: 60 }, (_, i) => i / 59)
    shape(g, [...steps.map(s => between(s, near)), ...steps.toReversed().map(s => between(s, far))], UMBER)
  }
  teeth(g, 26, k => between(0.20 + 0.78 * k, 0.062), k => between(0.20 + 0.78 * k, 0.135), OCHRE)
  teeth(g, 26, k => between(0.20 + 0.78 * k, 0.938), k => between(0.20 + 0.78 * k, 0.865), OCHRE)
  const row = (s, from, to) => line(between(s, from), between(s, to))
  for (const [low, high, count, colour] of [[0.135, 0.165, 5, UMBER], [0.215, 0.180, 7, OCHRE], [0.225, 0.262, 8, UMBER]]) teeth(g, count, row(low, 0.10, 0.90), row(high, 0.10, 0.90), colour)
  for (const s of [0.170, 0.220, 0.275, 0.286]) stroke(g, [0, 0.25, 0.5, 0.75, 1].map(row(s, 0.08, 0.92)), 0.035, UMBER)
  const heart = [2.02, 4.28], ring = (r, a) => [heart[0] + r * Math.cos(a), heart[1] + r * Math.sin(a)]
  for (let k = 0; k < 24; k++) shape(g, [ring(0.98, TAU * k / 24), ring(0.98, TAU * (k + 1) / 24), ring(1.26, TAU * (k + 0.5) / 24)], k % 2 ? OCHRE : UMBER)
  stroke(g, Array.from({ length: 97 }, (_, i) => ring(0.93, TAU * i / 96)), 0.055, UMBER)
  spiral(g, heart, 1.6, 0.06, 0.74, 0.125, UMBER)
  spiral(g, heart, 1.6, 0.06, 0.74, 0.075, OCHRE, 1, Math.PI)
  for (const [s, t, size, hand] of [[0.62, 0.21, 0.42, 1], [0.62, 0.79, 0.42, -1], [0.78, 0.17, 0.30, 1], [0.78, 0.83, 0.30, -1]]) {
    const at = between(s, t)
    spiral(g, at, 1.35, 0.03, size, 0.075, UMBER, hand, hand > 0 ? 2.4 : 0.7)
    for (let k = 0; k < 5; k++) { const a = (hand > 0 ? 2.0 : 1.1) + hand * -0.5 * k, p = r => [at[0] + r * Math.cos(a), at[1] + r * Math.sin(a)]; stroke(g, [p(size + 0.09), p(size + 0.22)], 0.04, OCHRE) }
  }
  return Object.assign(new THREE.CanvasTexture(canvas), { flipY: false, anisotropy: 8 })
}
