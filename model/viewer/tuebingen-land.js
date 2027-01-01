import * as THREE from 'three'
import { level } from './level.js'

const FOLDER = new URL('tuebingen/', import.meta.url)
const fetched = name => fetch(new URL(name, FOLDER))
async function picture(name) {
  const sheet = await createImageBitmap(await (await fetched(name)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), { width, height } = sheet
  const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
  pen.drawImage(sheet, 0, 0)
  return { width, height, data: pen.getImageData(0, 0, width, height).data }
}
const [sheet, daylight, houses, trees, loop, stones] = await Promise.all([picture('land.webp'), picture('daylight.webp'), fetched('buildings.bin').then(found => found.arrayBuffer()), fetched('trees.bin').then(found => found.arrayBuffer()), fetched('lane.json').then(found => found.json()), fetched('stonework.json').then(found => found.json())])

/** the land does not repeat: a tile is wider than all of it */
export const TILE = 2048, WIDE = sheet.width, DEEP = sheet.height
export const SUNWARD = new THREE.Vector3(-0.42, 0.62, 0.66).normalize()
const LOWEST = -4, STEP = 0.002, WALLED_IN = 30
const high = Float32Array.from({ length: WIDE * DEEP }, (_, o) => (sheet.data[4 * o] * 256 + sheet.data[4 * o + 1]) * STEP + LOWEST), shore = Float32Array.from({ length: WIDE * DEEP }, (_, o) => sheet.data[4 * o + 2] / 4 - 32)
const { floor, hypot, max, min } = Math
/** the street lies open in front of the white house at the end of Mühlstraße's arcaded wall, where the survey lets the hill run down over it: [x, z, x, z, height] */
const CLEARED = [1293, 329, 1303, 344, 8.5]
for (let j = CLEARED[1]; j < CLEARED[3]; j++) for (let i = CLEARED[0]; i < CLEARED[2]; i++) high[j * WIDE + i] = min(high[j * WIDE + i], CLEARED[4])

function between(field, x, z) {
  const u = min(max(x - 0.5, 0), WIDE - 1.001), v = min(max(z - 0.5, 0), DEEP - 1.001), i = floor(u), j = floor(v), f = u - i, g = v - j, o = j * WIDE + i
  return (field[o] * (1 - f) + field[o + 1] * f) * (1 - g) + (field[o + WIDE] * (1 - f) + field[o + WIDE + 1] * f) * g
}
const beyond = (x, z) => max(-x, x - WIDE, -z, z - DEEP, 0)
export const heightAt = (x, z) => between(high, x, z)
/** the ground, or the bed of the river, above its usual level */
export const groundAt = (x, z) => beyond(x, z) ? max(heightAt(x, z), WALLED_IN) : heightAt(x, z)
export const bankAt = (x, z) => groundAt(x, z) - level.value
/** how far out from the nearest bank a place on the water is, below 0 on land */
export const fromLand = (x, z) => between(shore, x, z) - beyond(x, z)
export function awayFrom(field, x, z, out) {
  const dx = field(x + 0.7, z) - field(x - 0.7, z), dz = field(x, z + 0.7) - field(x, z - 0.7), steep = hypot(dx, dz) || 1
  return out.set(dx / steep, dz / steep)
}
export const lanes = loop, stonework = stones

const MAIN_WIDE = 17
/** every bridge as the game needs it: where it starts, which way it goes, its deck and how high its underside stands at a share `t` of its length, and its piers as boxes [x, z, way x, way z, half along, half across] */
export const crossings = stones.bridges.map(({ main, line, wide, piers }) => {
  const a = line[0], b = line[line.length - 1], way = [b[0] - a[0], b[1] - a[1]], total = hypot(...way), [c, s] = way.map(v => v / total), broad = main ? MAIN_WIDE : max(wide, 2.4), rise = main ? 2.3 : total > 80 && wide > 8 ? 0.7 : 0.25, deep = main ? 0.95 : wide > 8 ? 1.0 : 0.45
  const deck = t => { const u = t * (line.length - 1), k = min(floor(u), line.length - 2); return line[k][2] + (line[k + 1][2] - line[k][2]) * (u - k) }
  const under = t => {
    const k = piers.findIndex((p, i) => t >= p && t <= (piers[i + 1] ?? 2)), from = piers[k], to = piers[k + 1]
    if (to === undefined || k < 0) return deck(t) - deep
    const u = 2 * (t - from) / (to - from) - 1
    return deck(t) - deep - rise * (1 - Math.sqrt(max(1 - 0.94 * u * u, 0))) / (1 - Math.sqrt(0.06))
  }
  return { main, x: a[0], z: a[1], c, s, total, wide: broad, piers, deck, under, feet: piers.slice(1, -1).map(t => [a[0] + way[0] * t, a[1] + way[1] * t, c, s, min(1.1, 0.03 * total), broad / 2 + 0.3]) }
})
/** how far a place is outside a box lying at any angle, below 0 inside it */
export function fromBox([x, z, c, s, along, across], px, pz) {
  const dx = px - x, dz = pz - z, a = Math.abs(dx * c + dz * s) - along, b = Math.abs(dz * c - dx * s) - across
  return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0)
}
for (const { feet } of crossings) for (const box of feet) {
  const reach = Math.ceil(hypot(box[4], box[5]) + 12)
  for (let j = max(floor(box[1]) - reach, 0); j < min(box[1] + reach, DEEP); j++) for (let i = max(floor(box[0]) - reach, 0); i < min(box[0] + reach, WIDE); i++) {
    const o = j * WIDE + i
    if (shore[o] > 0) shore[o] = min(shore[o], fromBox(box, i + 0.5, j + 0.5))
  }
}

const CELL = 1
export const grid = { cell: CELL, deep: 1024 }
export function room() {
  const across = TILE / CELL, field = new Float32Array(across * grid.deep).fill(-20)
  for (let j = 0; j < DEEP; j++) for (let i = 0; i < WIDE; i++) field[j * across + i] = shore[j * WIDE + i]
  return { low: field, tall: field }
}

/** for the shaders: the bed, nothing, and how far the bank is, over one tile */
export function groundMap() {
  const ACROSS = 1024, apart = TILE / ACROSS, data = new Uint16Array(4 * ACROSS * ACROSS), half = THREE.DataUtils.toHalfFloat
  for (let j = 0, o = 0; j < ACROSS; j++) for (let i = 0; i < ACROSS; i++, o += 4) {
    const x = (i + 0.5) * apart, z = (j + 0.5) * apart
    data[o] = half(heightAt(x, z))
    data[o + 2] = half(max(fromLand(x, z), 0))
  }
  return Object.assign(new THREE.DataTexture(data, ACROSS, ACROSS, THREE.RGBAFormat, THREE.HalfFloatType), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true })
}

export const fromAbove = new URL('ground.webp', FOLDER).href
/** how much of the sky each spot sees, half a metre, five and twelve metres over the ground */
export const daylightMap = () => Object.assign(new THREE.DataTexture(new Uint8Array(daylight.data.buffer), daylight.width, daylight.height), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true })
/** for a shader: `sky_` is the sky a spot sees, `up` metres over the ground, and the rest of its light is what the sunny ground and walls throw back */
export const DAYLIGHT = {
  common: `uniform sampler2D uDaylight;
  float sky_;
  float seenSky_(vec2 at, float up) {
    vec3 v = texture2D(uDaylight, at / vec2(${WIDE}.0, ${DEEP}.0)).rgb;
    return up < 5.0 ? mix(v.r, v.g, clamp((up - 0.5) / 4.5, 0.0, 1.0)) : mix(v.g, v.b, clamp((up - 5.0) / 7.0, 0.0, 1.0));
  }`,
  lights: `#include <lights_fragment_maps>
  iblIrradiance *= sky_ * (0.45 + 0.55 * sky_);
  radiance *= sky_ * sky_;
  irradiance += vec3(1.0, 0.86, 0.66) * (0.10 + 0.62 * sky_ * (1.0 - sky_));`,
}
/** every building: where its foot is, the colour of its roof, and its faces as [is it roof, corners] */
export function* buildings() {
  const view = new DataView(houses)
  let at = 4
  for (let n = view.getUint32(0, true); n; n--) {
    const foot = view.getInt16(at, true) / 100, many = view.getUint16(at + 2, true), clay = new THREE.Color().setRGB(...[4, 5, 6].map(o => view.getUint8(at + o) / 255), THREE.SRGBColorSpace).toArray(), faces = []
    at += 8
    for (let k = 0; k < many; k++) {
      const roof = view.getUint8(at) === 1, corners = view.getUint8(at + 1)
      at += 2
      faces.push([roof, Array.from({ length: corners }, (_, c) => [view.getUint16(at + 6 * c, true) / 30, view.getInt16(at + 6 * c + 4, true) / 100, view.getUint16(at + 6 * c + 2, true) / 30])])
      at += 6 * corners
    }
    yield { foot, clay, faces }
  }
}
export const standing = Array.from({ length: trees.byteLength / 10 }, (_, k) => {
  const [x, z, y, tall, wide] = new Uint16Array(trees, 10 * k, 5)
  return { x: x / 30, z: z / 30, y: (y - 1000) / 100, tall: tall / 100, wide: wide / 100 }
})
/** the stairs beside the white tower stand out over the water, on a round foot */
export const ROUND_THE_TOWER = { x: 1264.4, z: 363.7, r: 4.95 }
const quay = stones.walls[0]
for (let k = 1; k < quay.length; k++) {
  const [[x0, z0], [x1, z1]] = [quay[k - 1], quay[k]], long = hypot(x1 - x0, z1 - z0), { x, z, r } = ROUND_THE_TOWER
  for (let i = max(Math.ceil(x0 - 0.5), 0); i + 0.5 < x1; i++) for (let j = max(floor(z0) - 30, 0); j < min(z0 + 30, DEEP); j++) {
    const o = j * WIDE + i, face = z0 + (z1 - z0) * (i + 0.5 - x0) / (x1 - x0) + 0.5
    shore[o] = min(shore[o], (j + 0.5 - face) * (x1 - x0) / long, hypot(i + 0.5 - x, j + 0.5 - z) - r)
  }
}
