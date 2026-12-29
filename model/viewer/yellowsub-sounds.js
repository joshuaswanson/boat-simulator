const TAU = 2 * Math.PI
const noise = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1 }

export function putter(rate) {
  const roll = noise(17), out = new Float32Array(rate * 2)
  let low = 0
  for (let k = 0; k < 16; k++) {
    const from = Math.round((k + 0.10 * (k % 4 === 1)) * rate / 8), loud = [1, 0.72, 0.85, 0.66][k % 4], pitch = [92, 78, 86, 74][k % 4]
    for (let i = 0; i < rate / 7; i++) {
      const t = i / rate
      low += (roll() - low) * 0.12
      out[(from + i) % out.length] += loud * (Math.sin(TAU * pitch * t * (1 - 0.9 * t)) * Math.exp(-26 * t) * 0.55 + low * Math.exp(-38 * t) * 1.5)
    }
  }
  return out
}

export function toot(rate) {
  return Float32Array.from({ length: rate }, (_, i) => {
    const t = i / rate, reed = f => [1, 0.55, 0.38, 0.2, 0.12].reduce((sum, a, k) => sum + a * Math.sin(TAU * f * (k + 1) * t), 0)
    return Math.tanh(reed(311) * 0.6 + reed(392) * 0.5) * 0.34
  })
}

export function burble(rate) {
  const roll = noise(71), out = new Float32Array(rate * 4)
  for (let k = 0; k < 90; k++) {
    const from = Math.floor((roll() * 0.5 + 0.5) * out.length), pitch = 260 + 620 * (roll() * 0.5 + 0.5), loud = 0.05 + 0.10 * (roll() * 0.5 + 0.5)
    for (let i = 0; i < rate * 0.09; i++) {
      const t = i / rate
      out[(from + i) % out.length] += loud * Math.sin(TAU * pitch * t * (1 + 5 * t)) * Math.exp(-42 * t) * Math.min(t * 700, 1)
    }
  }
  return out
}
