import * as THREE from 'three'
import { chance, noise } from './swamp-land.js'

const TAU = 2 * Math.PI, { lerp, clamp } = THREE.MathUtils

function page(width, height) {
  const canvas = document.createElement('canvas')
  Object.assign(canvas, { width, height })
  return canvas.getContext('2d', { willReadFrequently: true })
}

/** a texture whose pixels are let go once the graphics card has them */
function handedOver(map) {
  map.onUpdate = () => { map.image.data = null }
  return map
}

/** a picture whose clear parts carry its average colour, so that leaves keep their hue at their edges */
function picture(pen, { repeats = false, colour = true } = {}) {
  const { width, height } = pen.canvas, { data } = pen.getImageData(0, 0, width, height), mean = [0, 0, 0]
  let total = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue
    for (let k = 0; k < 3; k++) mean[k] += data[i + k]
    total++
  }
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 40) for (let k = 0; k < 3; k++) data[i + k] = mean[k] / total
  const map = new THREE.DataTexture(new Uint8Array(data.buffer), width, height)
  Object.assign(map, { flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true })
  Object.assign(pen.canvas, { width: 0, height: 0 })
  if (colour) map.colorSpace = THREE.SRGBColorSpace
  if (repeats) map.wrapS = map.wrapT = THREE.RepeatWrapping
  return handedOver(map)
}

const shade = (h, s, l) => `hsl(${h} ${s}% ${l}%)`
function stroke(pen, points, width, colour) {
  pen.strokeStyle = colour
  pen.lineWidth = width
  pen.beginPath()
  points.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y))
  pen.stroke()
}
function blade(pen, x, y, angle, long, wide, colour) {
  const c = Math.cos(angle), s = Math.sin(angle)
  pen.fillStyle = colour
  pen.beginPath()
  pen.moveTo(x, y)
  pen.quadraticCurveTo(x + c * long * 0.45 - s * wide, y + s * long * 0.45 + c * wide, x + c * long, y + s * long)
  pen.quadraticCurveTo(x + c * long * 0.45 + s * wide, y + s * long * 0.45 - c * wide, x, y)
  pen.fill()
}

/** four different sprays of bald cypress, each growing from the foot of its quarter: soft flat feathers with air between them */
export function cypressSprays() {
  const pen = page(2048, 2048), random = chance(41), half = 1024
  pen.lineCap = 'round'
  function feather(x, y, way, long, bend, hue, light) {
    const points = [[x, y]], steps = Math.round(long / 5.2)
    for (let i = 1; i <= steps; i++) {
      const turn = way + bend * (i / steps) ** 2, [px, py] = points[i - 1]
      points.push([px + Math.cos(turn) * 5.2, py + Math.sin(turn) * 5.2])
    }
    points.forEach(([px, py], i) => {
      const t = i / steps, turn = way + bend * t * t, reach = 27 * Math.min(1, 0.35 + 2.4 * t) * (1 - t ** 3.5) + 2
      for (const flank of [-1, 1]) blade(pen, px, py, turn + flank * (1.12 - 0.35 * t), reach * (0.85 + 0.3 * random()), 1.75, shade(hue + 7 * random(), 40, light + 9 * random()))
    })
    stroke(pen, points, 2, shade(hue - 16, 34, light - 6))
  }
  for (let q = 0; q < 4; q++) {
    const left = q % 2 * half, top = (q >> 1) * half
    pen.save()
    pen.beginPath()
    pen.rect(left + 4, top + 4, half - 8, half - 8)
    pen.clip()
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k - 2) * 0.36 + 0.24 * (random() - 0.5), long = (620 + 330 * random()) * (1 - 0.12 * Math.abs(k - 2)), bend = 0.7 * (random() - 0.5), points = []
      for (let i = 0; i <= 30; i++) {
        const t = i / 30, turn = a + bend * t * t
        points.push([left + half / 2 + Math.cos(turn) * long * t, top + half - 8 + Math.sin(turn) * long * t])
      }
      stroke(pen, points, 5, shade(22, 22, 20))
      for (let i = 5; i < 31; i++) {
        if (random() < 0.24) continue
        const side = i % 2 ? 1 : -1, [x, y] = points[i], [bx, by] = points[i - 1], t = i / 30
        feather(x, y, Math.atan2(y - by, x - bx) + side * (0.95 - 0.45 * t + 0.35 * (random() - 0.5)), (105 + 105 * random()) * Math.sin(Math.PI * (0.22 + 0.62 * t)), 0.5 * (random() - 0.3) * -side, 74 + 20 * random(), 27 + 15 * random())
      }
    }
    pen.restore()
  }
  return picture(pen)
}

export function broadSprays() {
  const pen = page(1024, 1024), random = chance(77), half = 512
  pen.lineCap = 'round'
  for (let q = 0; q < 4; q++) {
    const left = q % 2 * half, top = (q >> 1) * half
    pen.save()
    pen.beginPath()
    pen.rect(left + 3, top + 3, half - 6, half - 6)
    pen.clip()
    const twigs = []
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k - 4) * 0.24 + 0.2 * (random() - 0.5), long = 250 + 210 * random(), end = [left + half / 2 + Math.cos(a) * long, top + half - 6 + Math.sin(a) * long]
      twigs.push([a, long])
      stroke(pen, [[left + half / 2, top + half - 6], end], 3, shade(28, 25, 22))
    }
    for (let n = 0; n < 120; n++) {
      const [a, long] = twigs[n % 9], t = 0.28 + 0.72 * random(), x = left + half / 2 + Math.cos(a) * long * t, y = top + half - 6 + Math.sin(a) * long * t, way = a + (random() - 0.5) * 2.6, size = 38 + 26 * random(), hue = 78 + 24 * random(), light = 21 + 17 * random()
      blade(pen, x, y, way, size, size * 0.42, shade(hue, 44, light))
      stroke(pen, [[x, y], [x + Math.cos(way) * size * 0.9, y + Math.sin(way) * size * 0.9]], 1.1, shade(hue - 8, 36, light + 12))
    }
    pen.restore()
  }
  return picture(pen)
}

/** four hanks of Spanish moss, hanging from the top of their columns */
export function mossHanks() {
  const pen = page(1024, 1024), random = chance(13)
  pen.lineCap = 'round'
  for (let q = 0; q < 4; q++) {
    const left = q * 256
    for (let n = 0; n < 150; n++) {
      const share = random(), from = left + 128 + (random() - 0.5) * 150, start = 6 + 40 * random(), long = (0.22 + 0.76 * (1 - Math.abs(from - left - 128) / 95) * share ** 0.6) * 960, points = [], phase = TAU * random(), sway = 5 + 15 * random(), rate = 2 + 5 * random(), gather = (from - left - 128) * 0.45
      for (let i = 0; i <= 30; i++) {
        const t = i / 30
        points.push([clamp(from - gather * t + sway * Math.sin(rate * t * TAU * 0.6 + phase) * (0.3 + t) + 4 * Math.sin(t * 41 + phase), left + 5, left + 251), start + long * t])
      }
      const light = 34 + 30 * random()
      stroke(pen, points, 1.6 + 1.5 * random(), shade(66 + 20 * random(), 9 + 8 * random(), light))
      for (let i = 2; i < 30; i += 1) if (random() < 0.85) {
        const [x, y] = points[i], a = Math.PI / 2 + (random() - 0.5) * 2.4, reach = 8 + 17 * random()
        stroke(pen, [[x, y], [x + Math.cos(a) * reach * 0.6, y + Math.sin(a) * reach * 0.6], [x + Math.cos(a) * reach * 0.8, y + Math.sin(a) * reach + 5]], 1.1, shade(80, 12, light + 6))
      }
    }
  }
  return picture(pen)
}

export function fernFronds() {
  const pen = page(512, 1024), random = chance(5)
  for (let i = 0; i < 46; i++) {
    const t = i / 46, y = 1015 - 1000 * t, reach = 238 * Math.sin(Math.PI * (0.12 + 0.88 * (1 - t) ** 0.75)) ** 0.9
    for (const side of [-1, 1]) {
      const way = side > 0 ? -0.35 : Math.PI + 0.35, count = Math.floor(reach / 9)
      for (let n = 0; n < count; n++) {
        const along = n * 9, x = 256 + Math.cos(way) * along, py = y + Math.sin(way) * along, small = 17 * (1 - 0.75 * n / count)
        for (const flank of [-1, 1]) blade(pen, x, py, way + flank * 1.15, small, 4.4, shade(84 + 16 * random(), 46, 24 + 15 * random()))
      }
      stroke(pen, [[256, y], [256 + Math.cos(way) * reach, y + Math.sin(way) * reach]], 2, shade(76, 34, 30))
    }
  }
  stroke(pen, [[256, 1022], [256, 14]], 5, shade(52, 34, 26))
  return picture(pen)
}

/** stringy grey-brown bark: colour, and the slopes of its ridges in the same layout */
export function bark() {
  const width = 512, height = 1024, high = new Float32Array(width * height), colour = new Uint8Array(4 * width * height), slope = new Uint8Array(4 * width * height)
  for (let j = 0, o = 0; j < height; j++) for (let i = 0; i < width; i++, o++) {
    const u = i / width, v = j / height, drift = 0.055 * (noise(u * 4, v * 7, 4, 7, 1) - 0.5) + 0.018 * (noise(u * 12, v * 26, 12, 26, 2) - 0.5), at = ((u + drift) % 1 + 1) % 1
    const broad = 1 - Math.abs(2 * noise(at * 15, v * 4, 15, 4, 3) - 1), strands = 1 - Math.abs(2 * noise(at * 44, v * 9, 44, 9, 4) - 1), fine = noise(at * 128, v * 24, 128, 24, 5)
    high[o] = 0.40 * broad ** 0.6 * (0.6 + 0.4 * strands) + 0.38 * strands ** 0.8 + 0.22 * fine
  }
  for (let j = 0, o = 0; j < height; j++) for (let i = 0; i < width; i++, o++) {
    const h = high[o], u = i / width, v = j / height, sx = high[j * width + (i + 1) % width] - high[j * width + (i + width - 1) % width], sy = high[(j + 1) % height * width + i] - high[(j + height - 1) % height * width + i]
    const lichen = clamp((noise(u * 9, v * 14, 9, 14, 8) * 0.6 + noise(u * 40, v * 70, 40, 70, 9) * 0.4 - 0.58) * 6, 0, 1), red = noise(u * 6, v * 5, 6, 5, 12), light = 0.10 + 1.35 * h ** 2.1
    const base = [lerp(126, 134, red) * light, lerp(116, 108, red) * light, lerp(104, 88, red) * light]
    ;[150, 156, 138].forEach((l, k) => { colour[4 * o + k] = clamp(lerp(base[k], l * (0.45 + 0.7 * h), 0.5 * lichen), 0, 255) })
    colour[4 * o + 3] = 255
    slope[4 * o] = clamp(128 - 520 * sx, 0, 255)
    slope[4 * o + 1] = clamp(128 - 520 * sy, 0, 255)
    slope[4 * o + 2] = 226
    slope[4 * o + 3] = 255
  }
  return [colour, slope].map((data, k) => {
    const map = new THREE.DataTexture(data, width, height)
    Object.assign(map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true })
    if (!k) map.colorSpace = THREE.SRGBColorSpace
    return handedOver(map)
  })
}

/** fallen needles, leaves and twigs, lying over each other on black mud */
export function litter() {
  const n = 1024, pen = page(n, n), random = chance(99)
  pen.fillStyle = '#1d150d'
  pen.fillRect(0, 0, n, n)
  const repeated = draw => { for (const x of [-n, 0, n]) for (const y of [-n, 0, n]) { pen.save(); pen.translate(x, y); draw(); pen.restore() } }
  for (let k = 0; k < 5200; k++) {
    const x = n * random(), y = n * random(), a = TAU * random(), kind = random(), light = 9 + 24 * (k / 5200) * random() + 5 * random(), hue = 20 + 20 * random(), long = kind < 0.55 ? 14 + 26 * random() : 22 + 32 * random()
    if (x > 60 && x < n - 60 && y > 60 && y < n - 60) blade(pen, x, y, a, long, kind < 0.55 ? 1.6 : long * 0.26, shade(hue, 30, light))
    else repeated(() => blade(pen, x, y, a, long, kind < 0.55 ? 1.6 : long * 0.26, shade(hue, 30, light)))
    if (k % 60 === 0) repeated(() => stroke(pen, [[x, y], [x + Math.cos(a) * 90, y + Math.sin(a) * 90], [x + Math.cos(a + 0.2) * 150, y + Math.sin(a + 0.2) * 150]], 3 + 3 * random(), shade(26, 18, 18 + 10 * random())))
  }
  return picture(pen, { repeats: true })
}

/** the slopes of small wind ripples, repeating */
export function ripples() {
  const n = 256, high = new Float32Array(n * n), data = new Uint8Array(4 * n * n)
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) for (const [a, b, share, seed] of [[7, 11, 1, 1], [15, 22, 0.55, 2], [31, 44, 0.28, 3]]) high[o] += share * noise(i / n * a, j / n * b, a, b, seed)
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) {
    data[4 * o] = clamp(128 + 700 * (high[j * n + (i + 1) % n] - high[j * n + (i + n - 1) % n]), 0, 255)
    data[4 * o + 1] = clamp(128 + 700 * (high[(j + 1) % n * n + i] - high[(j + n - 1) % n * n + i]), 0, 255)
    data[4 * o + 3] = 255
  }
  const map = new THREE.DataTexture(data, n, n)
  return Object.assign(map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true })
}
