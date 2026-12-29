const noise = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1 }

function looped(rate, seconds, sample) {
  const long = Math.round(rate * seconds), overlap = Math.round(rate * 0.25), whole = Float32Array.from({ length: long + overlap }, (_, i) => sample(i / rate, i)), out = whole.slice(0, long)
  for (let i = 0; i < overlap; i++) {
    const k = i / overlap
    out[i] = whole[i] * Math.sqrt(k) + whole[long + i] * Math.sqrt(1 - k)
  }
  return out
}

export function rush(rate) {
  const roll = noise(7)
  let low = 0, lower = 0
  return looped(rate, 4, t => {
    low += (roll() - low) * 0.32
    lower += (low - lower) * 0.02
    return (low - lower) * (0.75 + 0.25 * Math.sin(t * 17) * Math.sin(t * 2.3)) * 0.9
  })
}

export function hum(rate) {
  const roll = noise(31)
  let air = 0
  return looped(rate, 4, t => {
    air += (roll() - air) * 0.045
    const tone = [[60, 0.16], [120, 0.10], [180, 0.03], [240, 0.028], [400, 0.012]].reduce((sum, [f, a]) => sum + a * Math.sin(2 * Math.PI * f * t), 0)
    return tone * (0.92 + 0.08 * Math.sin(2 * Math.PI * 0.5 * t)) + air * 0.8
  })
}

export function thrum(rate) {
  const roll = noise(53)
  let low = 0
  return looped(rate, 4, t => {
    low += (roll() - low) * 0.03
    const beat = 0.5 + 0.5 * Math.cos(2 * Math.PI * 7 * t / 2)
    return low * (0.7 + 1.6 * beat ** 3) + 0.10 * Math.sin(2 * Math.PI * 42 * t) * (0.6 + 0.4 * beat)
  })
}

export function klaxon(rate) {
  return looped(rate, 1, t => {
    const saw = f => 2 * ((f * t) % 1) - 1
    return Math.tanh(2.2 * (saw(230) * 0.5 + saw(460) * 0.35 + saw(692) * 0.25)) * 0.45
  })
}
