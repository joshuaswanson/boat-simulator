const TAU = 2 * Math.PI
const noise = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1 }

export function whirr(rate) {
  const roll = noise(29), out = new Float32Array(rate * 2)
  let air = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    air += (roll() - air) * 0.10
    out[i] = [[90, 0.10], [180, 0.12], [360, 0.07], [540, 0.045], [1080, 0.018]].reduce((sum, [f, a]) => sum + a * Math.sin(TAU * f * t + 0.5 * Math.sin(TAU * 3 * t)), 0) + 0.10 * air
  }
  return out
}

export function rumble(rate) {
  const roll = noise(61), long = rate * 5, lap = Math.round(rate * 0.5)
  let low = 0, lower = 0, crackle = 0
  const whole = Float32Array.from({ length: long + lap }, () => {
    low += (roll() - low) * 0.020
    lower += (low - lower) * 0.004
    crackle = roll() > 0.9994 ? 1 : crackle * 0.992
    return (low - lower) * 3.4 + crackle * roll() * 0.10
  })
  const out = whole.slice(0, long)
  for (let i = 0; i < lap; i++) out[i] = whole[i] * Math.sqrt(i / lap) + whole[long + i] * Math.sqrt(1 - i / lap)
  return out
}

export function thump(rate) {
  const roll = noise(13)
  let grit = 0
  return Float32Array.from({ length: Math.round(rate * 1.4) }, (_, i) => {
    const t = i / rate
    grit += (roll() - grit) * 0.09
    return 0.8 * Math.sin(TAU * (46 * t - 9 * t * t)) * Math.exp(-7 * t) * Math.min(t * 300, 1) + 0.9 * grit * Math.exp(-4 * t) * Math.min(t * 40, 1)
  })
}

export function sounding(rate) {
  const out = new Float32Array(Math.round(rate * 3.2))
  for (const [after, loud, fades] of [[0, 0.34, 0.10], [0.55, 0.05, 0.22], [0.95, 0.03, 0.30]]) for (let i = Math.round(after * rate); i < out.length; i++) {
    const t = i / rate - after
    out[i] += loud * (1 - Math.exp(-t * 700)) * Math.exp(-t / fades) * Math.sin(TAU * 2350 * t)
  }
  return out
}

export function clatter(rate) {
  const roll = noise(47)
  return Float32Array.from({ length: Math.round(rate * 0.25) }, (_, i) => {
    const t = i / rate
    return [[640, 0.30, 70], [1530, 0.22, 95], [3100, 0.14, 150]].reduce((sum, [f, a, fades]) => sum + a * Math.sin(TAU * f * t) * Math.exp(-fades * t), 0) + 0.35 * roll() * Math.exp(-240 * t)
  })
}
