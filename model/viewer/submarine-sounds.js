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
  const PITCH = 587, roll = noise(97), TAU = 2 * Math.PI, out = new Float32Array(Math.round(rate * 5.5))
  const ring = (after, loud, pitch, fades, swells) => {
    const from = Math.round(after * rate)
    for (let i = 0; from + i < out.length && i < 8 * fades * rate; i++) {
      const t = i / rate, turn = TAU * pitch * (t + 0.0012 * Math.exp(-9 * t))
      out[from + i] += loud * (1 - Math.exp(-t / swells)) ** 2 * Math.exp(-t / fades) * (Math.sin(turn) + 0.10 * Math.sin(0.5 * turn) + 0.025 * Math.sin(2 * turn))
    }
  }
  ring(0, 0.50, PITCH, 0.50, 0.002)
  yield
  for (let k = 0; k < 26; k++) {
    const late = (k + 1 + 0.6 * roll()) * 0.055
    ring(late, 0.075 * Math.exp(-late * 1.3), PITCH * (1 + 0.004 * roll()), 0.55, 0.09)
    yield
  }
  for (let k = 0; k < 5; k++) {
    ring(2.35 + 0.07 * k + 0.02 * roll(), 0.026, 0.99 * PITCH * (1 + 0.003 * roll()), 0.45, 0.11)
    yield
  }
  const last = Math.round(rate * 0.4)
  for (let i = 0; i < last; i++) out[out.length - 1 - i] *= i / last
  return out
}

/** pumps driving a heavy hatch round on its hinge */
export function hydraulics(rate) {
  const roll = noise(211)
  let hiss = 0
  return looped(rate, 2, t => {
    hiss += (roll() - hiss) * 0.25
    return [[148, 0.10], [296, 0.07], [444, 0.035], [1184, 0.012]].reduce((sum, [f, a]) => sum + a * Math.sin(2 * Math.PI * f * t + 0.5 * Math.sin(2 * Math.PI * 6 * t)), 0) + 0.10 * hiss
  })
}

/** a solid rocket: a tearing roar full of crackle over a deep rumble */
export function rocket(rate) {
  const roll = noise(307)
  let low = 0, middle = 0, tear = 0
  return looped(rate, 5, () => {
    const hit = roll()
    low += (hit - low) * 0.012
    middle += (hit - middle) * 0.11
    tear = roll() > 0.996 ? 1 : tear * 0.985
    return Math.tanh(4.2 * low + 0.85 * middle * (0.55 + 1.3 * tear) + 0.16 * hit * tear)
  })
}

/** the gas that throws a missile out of its tube, a slice at a time */
export function* ejection(rate) {
  const seconds = 3.6, roll = noise(401), out = new Float32Array(Math.round(rate * seconds))
  let body = 0, rumble = 0, turn = 0, loudest = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, hit = roll()
    turn += 2 * Math.PI * (30 + 58 * Math.exp(-5 * t)) / rate
    body += (hit - body) * (0.02 + 0.16 * Math.exp(-3.2 * t))
    rumble += (hit - rumble) * 0.012
    out[i] = Math.tanh(1.6 * (0.95 * Math.sin(turn) * Math.exp(-2.4 * t) + 4.2 * body * Math.exp(-2.0 * t) * (1 - Math.exp(-40 * t)) + 5 * rumble * Math.exp(-1.0 * t))) * Math.min(1, (seconds - t) * 2)
    loudest = Math.max(loudest, Math.abs(out[i]))
    if (i % 12000 === 11999) yield
  }
  return out.map(v => v / loudest)
}

/** a nuclear explosion heard from miles off: one crack, a blow in the chest, then thunder that will not end */
export function* explosion(rate) {
  const seconds = 15, roll = noise(503), out = new Float32Array(Math.round(rate * seconds)), echoes = [[0, 1], [0.42, 0.55], [1.3, 0.62], [2.6, 0.42], [4.1, 0.36], [6.2, 0.24], [8.7, 0.15]]
  let body = 0, low = 0, deeper = 0, turn = 0, loudest = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, hit = roll()
    turn += 2 * Math.PI * (19 + 46 * Math.exp(-3 * t)) / rate
    body += (hit - body) * (0.012 + 0.42 * Math.exp(-7 * t))
    low += (hit - low) * 0.006
    deeper += (low - deeper) * 0.02
    let rolling = 0
    for (const [at, share] of echoes) if (t > at) rolling += share * Math.exp(-0.85 * (t - at)) * (1 - Math.exp(-9 * (t - at) - 0.2))
    out[i] = Math.tanh(1.9 * (1.3 * hit * Math.exp(-34 * t) + 1.1 * Math.sin(turn) * Math.exp(-1.15 * t) + 5.5 * body * rolling + 7 * low * rolling + 16 * deeper * Math.exp(-0.24 * t))) * Math.min(1, (seconds - t) / 3)
    loudest = Math.max(loudest, Math.abs(out[i]))
    if (i % 9000 === 8999) yield
  }
  return out.map(v => v / loudest)
}
