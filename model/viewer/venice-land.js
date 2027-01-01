import * as THREE from 'three'
import { level } from './level.js'

const FOLDER = new URL('venice/', import.meta.url)

/** the exact numbers held by a picture's pixels */
async function pixels(name) {
  const picture = await createImageBitmap(await (await fetch(new URL(name, FOLDER))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), { width, height } = picture
  const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })
  pen.drawImage(picture, 0, 0)
  return { width, height, data: pen.getImageData(0, 0, width, height).data }
}

const [plan, room, daylight] = await Promise.all([fetch(new URL('plan.json', FOLDER)).then(found => found.json()), pixels('room.webp'), pixels('daylight.webp')])
export { plan, daylight }
export const TILE = plan.tile, QUAY = plan.quay, SUNWARD = new THREE.Vector3(...plan.sun)
export const CROWN = 3.05, SPRINGS = 0.7
/** the shortest way from one place to another on land that repeats */
export const nearest = d => d - TILE * Math.round(d / TILE)
export const N = room.width, CELL = TILE / N
const STEP = 0.03, wrap = i => ((i % N) + N) % N
const layer = (channel, from) => Float32Array.from({ length: N * N }, (_, o) => room.data[4 * o + channel] * STEP - from)
const toHouses = layer(0, 1.5), toLand = layer(1, 1.5), bed = layer(2, 6.6)

function between(field, x, z) {
  const u = x / CELL - 0.5, v = z / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = wrap(i), b = wrap(i + 1), c = wrap(j) * N, d = wrap(j + 1) * N
  return (field[c + a] * (1 - f) + field[c + b] * f) * (1 - g) + (field[d + a] * (1 - f) + field[d + b] * f) * g
}
export const groundAt = (x, z) => between(bed, x, z)
export const bankAt = (x, z) => groundAt(x, z) - level.value
export const drawnBankAt = bankAt

/** how far a place is from the nearest wall, and from the nearest wall or quay: below 0 within them */
export const fromHouses = (x, z) => between(toHouses, x, z)
export const fromLand = (x, z) => between(toLand, x, z)
export function awayFrom(field, x, z, out) {
  const dx = field(x + 0.35, z) - field(x - 0.35, z), dz = field(x, z + 0.35) - field(x, z - 0.35), steep = Math.hypot(dx, dz) || 1
  return out.set(dx / steep, dz / steep)
}

/** the water stands so high over the quays that a boat of this draught can float across them */
export const crossesQuays = ({ draught }) => level.value > QUAY + draught + 0.06
const CLEARANCE = 0.15
export const bars = ({ high }) => high + level.value > CROWN - CLEARANCE
export const BUTTRESS = 0.42

/** the solid parts of the bridges for one boat: the whole width where she is too tall to pass, and only the feet of the arch otherwise */
export function solidOf({ x, z, nx, nz, span, wide, fallen }, shape) {
  const half = span / 2 + 0.3, along = wide / 2
  return bars(shape) && !fallen ? [[x, z, nx, nz, half, along]] : [-1, 1].map(side => [x + side * nx * (half - BUTTRESS / 2 - 0.15), z + side * nz * (half - BUTTRESS / 2 - 0.15), nx, nz, BUTTRESS / 2 + 0.15, along])
}
/** how far a place is outside a box lying at any angle, below 0 inside it */
export function fromBox([x, z, nx, nz, across, along], px, pz) {
  const dx = nearest(px - x), dz = nearest(pz - z), a = Math.abs(dx * nx + dz * nz) - across, b = Math.abs(dz * nx - dx * nz) - along
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0)
}

const FELT = 6
export function roomFor(shape) {
  const tall = toHouses.slice(), low = (crossesQuays(shape) ? toHouses : toLand).slice()
  for (const bridge of plan.bridges) for (const box of solidOf(bridge, shape)) {
    const span = Math.ceil((FELT + box[4] + box[5]) / CELL), ci = Math.floor(box[0] / CELL), cj = Math.floor(box[1] / CELL)
    for (let j = -span; j <= span; j++) for (let i = -span; i <= span; i++) {
      const o = wrap(cj + j) * N + wrap(ci + i), far = fromBox(box, (ci + i + 0.5) * CELL, (cj + j + 0.5) * CELL)
      if (far < low[o]) low[o] = far
      if (far < tall[o]) tall[o] = far
    }
  }
  return { tall, low }
}

const paired = flat => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i], flat[2 * i + 1]])
export const lanes = { small: paired(plan.lanes.small), large: paired(plan.lanes.large) }

let ground = null
const HOLLOW = -3.2
/** Opens a hole of radius `r`, drawn out `long` times as far along a face that looks along (nx, nz), into what is solid, so that a boat can enter it; `house` when the wall of a building has gone with it. */
export function carve({ x, z, r, nx, nz, long, house }) {
  const half = THREE.DataUtils.toHalfFloat, span = Math.ceil(r * Math.max(long, 1) / CELL) + 9, ci = Math.floor(x / CELL), cj = Math.floor(z / CELL)
  for (let j = -span; j <= span; j++) for (let i = -span; i <= span; i++) {
    const o = wrap(cj + j) * N + wrap(ci + i), dx = nearest((ci + i + 0.5) * CELL - x), dz = nearest((cj + j + 0.5) * CELL - z), within = (r - Math.hypot((dx * nz - dz * nx) / long, dx * nx + dz * nz)) * Math.min(long, 1)
    toLand[o] = Math.max(toLand[o], within)
    if (house) toHouses[o] = Math.max(toHouses[o], within)
    if (within > 0.1) bed[o] = Math.min(bed[o], HOLLOW)
    if (ground) for (const [c, v] of [[0, bed[o]], [2, toLand[o]], [3, toHouses[o]]]) ground.image.data[4 * o + c] = half(v)
  }
  if (ground) ground.needsUpdate = true
}

/** how far down a great weight has pressed whatever stands on each spot, or 0 where none has */
export const pressed = {
  down: new Float32Array(N * N), any: { value: 0 }, many: 0, from: Infinity, to: -1,
  at(o) { return this.down[o] },
  put(o, high) {
    this.many += (high > 0) - (this.down[o] > 0)
    this.down[o] = high
    const row = Math.floor(o / N)
    this.from = Math.min(this.from, row)
    this.to = Math.max(this.to, row)
    if (ground) ground.image.data[4 * o + 1] = THREE.DataUtils.toHalfFloat(high)
  },
  /** sends the rows that have changed to the graphics chip, without the rest of the map */
  done(renderer) {
    this.any.value = this.many > 0 ? 1 : 0
    if (!ground || this.to < this.from) return
    const gl = renderer.getContext(), { __webglTexture: known } = renderer.properties.get(ground)
    if (known) {
      renderer.state.activeTexture(gl.TEXTURE0)
      renderer.state.bindTexture(gl.TEXTURE_2D, known)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, this.from, N, this.to - this.from + 1, gl.RGBA, gl.HALF_FLOAT, ground.image.data.subarray(4 * N * this.from, 4 * N * (this.to + 1)))
    } else ground.needsUpdate = true
    Object.assign(this, { from: Infinity, to: -1 })
  },
}

/** Takes something that was moored about (x, z), and is there no longer, out of what is solid. */
export function unmoor(x, z) {
  const REACH = 6, FELT_TO = 6, half = THREE.DataUtils.toHalfFloat, span = Math.ceil(REACH / CELL), wide = span + Math.ceil(FELT_TO / CELL), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), dry = (i, j) => bed[wrap(cj + j) * N + wrap(ci + i)] > 0, edges = []
  for (let j = -wide; j <= wide; j++) for (let i = -wide; i <= wide; i++) if (dry(i, j) && !(dry(i - 1, j) && dry(i + 1, j) && dry(i, j - 1) && dry(i, j + 1))) edges.push([i, j])
  const others = [...plan.posts, ...plan.boats].filter(one => !one.gone && Math.hypot(nearest(one.x - x), nearest(one.z - z)) < REACH + FELT_TO + 6)
  for (let j = -span; j <= span; j++) for (let i = -span; i <= span; i++) {
    const o = wrap(cj + j) * N + wrap(ci + i), px = (ci + i + 0.5) * CELL, pz = (cj + j + 0.5) * CELL
    if (dry(i, j)) continue
    let far = FELT_TO
    for (const [a, b] of edges) far = Math.min(far, Math.hypot(a - i, b - j) * CELL - CELL / 2)
    for (const one of others) far = Math.min(far, fromMoored(one, px, pz))
    if (far > toLand[o]) toLand[o] = far
    if (ground) ground.image.data[4 * o + 2] = half(toLand[o])
  }
  if (ground) ground.needsUpdate = true
}
const MOORED = [[2.7, 0.76], [3.2, 0.93], [5.4, 0.70]], POST = 0.14
function fromMoored({ x, z, turn, kind }, px, pz) {
  const dx = nearest(px - x), dz = nearest(pz - z)
  if (turn === undefined) return Math.hypot(dx, dz) - POST
  const c = Math.cos(turn), s = Math.sin(turn), [half, beam] = MOORED[kind], a = Math.abs(dx * c - dz * s) - half, b = Math.abs(dx * s + dz * c) - beam
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0)
}

/** the bed's height, what is solid, and how far off the banks are, for the water to be drawn by */
export const groundNow = () => ground
export function groundMap() {
  const data = new Uint16Array(4 * N * N), half = THREE.DataUtils.toHalfFloat
  for (let o = 0; o < N * N; o++) data.set([half(bed[o]), 0, half(toLand[o]), half(toHouses[o])], 4 * o)
  const map = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType)
  return ground = Object.assign(map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true })
}

/** how much of the sky each place sees, and how much light the sunny walls about it give back, at three heights */
export function daylightMaps() {
  const wide = daylight.width / 2, high = daylight.height
  return [0, wide].map(from => {
    const data = new Uint8Array(4 * wide * high)
    for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) for (let c = 0; c < 4; c++) data[4 * (j * wide + i) + c] = daylight.data[4 * (j * 2 * wide + i + from) + c]
    return Object.assign(new THREE.DataTexture(data, wide, high), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true })
  })
}
/** the same two, for something at one place just above the water */
export function daylightAt(x, z) {
  const wide = daylight.width / 2, i = Math.floor((x / TILE - Math.floor(x / TILE)) * wide), j = Math.floor((z / TILE - Math.floor(z / TILE)) * daylight.height), o = 4 * j * 2 * wide
  return { sky: daylight.data[o + 4 * i] / 255, bounce: daylight.data[o + 4 * (i + wide)] / 510 }
}

export function chance(seed) {
  let s = seed | 0
  return () => {
    s = s + 0x6D2B79F5 | 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}
