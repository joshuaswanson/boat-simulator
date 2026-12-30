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

function struck(rate, seconds, partials, thud, seed) {
  const roll = noise(seed), out = new Float32Array(Math.round(rate * seconds))
  let low = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    low += (roll() - low) * thud.tone
    out[i] = low * thud.loud * Math.exp(-t / thud.fades)
    for (const [pitch, loud, fades] of partials) out[i] += loud * Math.sin(2 * Math.PI * pitch * t) * Math.exp(-t / fades) * (1 - Math.exp(-t * 900))
    out[i] *= Math.min((seconds - t) * 12, 1)
  }
  return out
}

export const clang = rate => struck(rate, 2.2, [[71, 0.36, 0.22], [138, 0.24, 0.30], [223, 0.16, 0.55], [391, 0.10, 0.62], [618, 0.06, 0.44], [977, 0.035, 0.30], [1530, 0.02, 0.16]], { tone: 0.14, loud: 1.5, fades: 0.07 }, 71)
export const rung = rate => struck(rate, 0.6, [[310, 0.07, 0.09], [742, 0.05, 0.12], [1385, 0.025, 0.08]], { tone: 0.20, loud: 0.7, fades: 0.030 }, 131)
export const footfall = rate => struck(rate, 0.4, [[64, 0.22, 0.05], [112, 0.10, 0.04]], { tone: 0.08, loud: 0.9, fades: 0.035 }, 173)

export function klaxon(rate) {
  return looped(rate, 1, t => {
    const saw = f => 2 * ((f * t) % 1) - 1
    return Math.tanh(2.2 * (saw(230) * 0.5 + saw(460) * 0.35 + saw(692) * 0.25)) * 0.45
  })
}

/** one ring or echo at a time, so that it can be worked out over many frames */
export function* ping(rate) {
  const roll = noise(97), TAU = 2 * Math.PI, out = new Float32Array(Math.round(rate * 5.5))
  const ring = (after, loud, pitch, fades, swells) => {
    const from = Math.round(after * rate)
    for (let i = 0; from + i < out.length && i < 8 * fades * rate; i++) {
      const t = i / rate, turn = TAU * pitch * (t + 0.0012 * Math.exp(-9 * t))
      out[from + i] += loud * (1 - Math.exp(-t / swells)) * Math.exp(-t / fades) * (Math.sin(turn) + 0.10 * Math.sin(2 * turn) + 0.03 * Math.sin(3.01 * turn))
    }
  }
  ring(0, 0.42, 1180, 0.34, 0.004)
  yield
  for (let k = 0; k < 26; k++) {
    const late = (k + 1 + 0.6 * roll()) * 0.055
    ring(late, 0.075 * Math.exp(-late * 1.3), 1180 * (1 + 0.004 * roll()), 0.45, 0.05)
    yield
  }
  for (let k = 0; k < 5; k++) {
    ring(2.35 + 0.07 * k + 0.02 * roll(), 0.022, 1168 * (1 + 0.003 * roll()), 0.38, 0.07)
    yield
  }
  const last = Math.round(rate * 0.4)
  for (let i = 0; i < last; i++) out[out.length - 1 - i] *= i / last
  return out
}
