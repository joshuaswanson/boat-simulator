import * as THREE from 'three'
import { chance } from './land-noise.js'

const HIGHEST = 200, SHADES = 1024
const DEEP_RED = [0.275, 0.098, 0.062], RED = [0.375, 0.152, 0.092], ORANGE = [0.435, 0.218, 0.132], PINK = [0.42, 0.225, 0.155], BUFF = [0.47, 0.330, 0.225], BROWN = [0.235, 0.155, 0.112]
/** the beds the canyon is cut through, each with how well it stands up to the weather, and how wide the blocks are that it breaks into */
const beds = []
{
  const random = chance(5150), pick = (...list) => list[Math.floor(list.length * random())]
  for (let low = -12; low < HIGHEST;) {
    const massive = random() < 0.30, thick = massive ? 3.5 + 6 * random() : 0.45 + 2.1 * random() ** 1.6, soft = !massive && random() < 0.42
    const hue = low < 5 ? pick(BROWN, BROWN, PINK) : massive ? pick(RED, ORANGE, RED, ORANGE, PINK) : soft ? pick(DEEP_RED, DEEP_RED, BROWN, RED) : pick(ORANGE, RED, BUFF, PINK, RED), shade = 0.85 + 0.3 * random()
    beds.push({ low, high: low + thick, hard: soft ? 0.25 * random() : 0.72 + 0.28 * random(), blocks: massive ? 7 + 8 * random() : 1.6 + 3.5 * random(), hue: hue.map(c => c * shade) })
    low += thick
  }
}
const found = new Int16Array(4 * (HIGHEST + 20))
for (let i = 0, k = 0; i < found.length; i++) { while (k < beds.length - 1 && beds[k].high < i / 4 - 12) k++; found[i] = k }
const answer = { hard: 0, blocks: 0, edge: 0 }
export function bedding(stratum) {
  let k = found[Math.max(0, Math.min(found.length - 1, Math.floor(4 * (stratum + 12))))]
  while (k < beds.length - 1 && beds[k].high < stratum) k++
  const { low, high, hard, blocks } = beds[k], share = (stratum - low) / (high - low)
  return Object.assign(answer, { hard, blocks, edge: Math.abs(2 * share - 1) ** 4 })
}

/** the colour of the stone by how high its bed lies, and how hard it is */
export const shades = { value: null }, SHADED = [-12, HIGHEST + 12]
{
  const data = new Uint8Array(4 * SHADES)
  for (let i = 0; i < SHADES; i++) {
    const y = SHADED[0] + (i + 0.5) / SHADES * SHADED[1], bed = beds.find(({ high }) => high >= y) ?? beds.at(-1)
    data.set([...bed.hue.map(c => 255 * Math.sqrt(c)), 255 * bed.hard], 4 * i)
  }
  shades.value = Object.assign(new THREE.DataTexture(data, 1, SHADES), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true })
}
