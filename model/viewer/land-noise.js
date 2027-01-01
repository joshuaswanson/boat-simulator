import * as THREE from 'three'

const { lerp } = THREE.MathUtils
export function chance(seed) {
  let s = seed | 0
  return () => {
    s = s + 0x6D2B79F5 | 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177) | 0
  h = Math.imul(h ^ h >>> 13, 1274126177)
  return ((h ^ h >>> 16) >>> 0) / 4294967296
}

/** smooth noise which repeats after `px` by `py` cells */
export function noise(x, y, px, py, seed) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), at = (a, b) => hash(((i + a) % px + px) % px, ((j + b) % py + py) % py, seed)
  return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v)
}

export function layered(x, y, cells, octaves, seed) {
  let sum = 0, share = 0.5, total = 0
  for (let k = 0; k < octaves; k++) {
    sum += share * noise(x * cells, y * cells, cells, cells, seed + k)
    total += share
    share *= 0.5
    cells *= 2
  }
  return sum / total
}
