import * as THREE from 'three'
import { chance } from './land-noise.js'

const { clamp } = THREE.MathUtils, SECONDS = 7, SEAM = 0.5
/** water in tumult: many bands of hiss under which the heavier falls come and go */
const tumult = (seed, low, high, heavy) => rate => {
  const random = chance(seed), many = rate * SECONDS, over = Math.floor(rate * SEAM), whole = new Float32Array(many + over), out = new Float32Array(many)
  let a = 0, b = 0, swell = 0, wanted = 0, power = 0
  for (let i = 0; i < whole.length; i++) {
    const hiss = 2 * random() - 1
    if (i % Math.floor(rate * 0.09) === 0) wanted = random() ** 2
    swell += (wanted - swell) * 9 / rate
    a += (hiss - a) * high
    b += (a - b) * low
    whole[i] = (a - b) * (0.65 + heavy * swell)
  }
  for (let i = 0; i < many; i++) {
    const k = Math.min(i / over, 1)
    out[i] = k < 1 ? whole[i] * Math.sqrt(k) + whole[many + i] * Math.sqrt(1 - k) : whole[i]
    power += out[i] ** 2 / many
  }
  return out.map(v => Math.tanh(0.16 * v / Math.sqrt(power)))
}
const roar = tumult(3, 0.004, 0.045, 0.9), rushing = tumult(8, 0.06, 0.42, 1.3)

/** `near` is how violent the water is about the listener, and `about` how much of it can be heard up and down the canyon */
export function createRoar(sound) {
  let close = 0, far = 0
  return (dt, hush, { near, about }) => {
    const eased = 1 - Math.exp(-1.6 * dt)
    close += (near - close) * eased
    far += (about - far) * eased
    sound.motor('roar', roar, clamp(0.10 + 1.5 * far + 0.9 * close, 0, 1.7) * hush, 1, 500 + 1500 * close)
    sound.motor('rushing', rushing, clamp(0.05 + 0.35 * far + 0.9 * close, 0, 1.1) * hush, 1, 1600 + 5200 * close)
  }
}
