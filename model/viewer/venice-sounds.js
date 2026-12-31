const TAU = 2 * Math.PI, SECONDS = 6

function loud(samples, level) {
  let power = 0
  for (const v of samples) power += v * v / samples.length
  const gain = level / Math.sqrt(power)
  return samples.map(v => Math.tanh(v * gain))
}
const sung = (seconds, level, sing) => rate => loud(Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => sing(i / rate)), level)
const within = (t, from, long) => t > from && t < from + long ? Math.sin(Math.PI * (t - from) / long) : 0

/** small water against stone: separate slaps and gulps, wrapped round so that the loop has no seam */
export function lapping(rate) {
  const n = rate * SECONDS, out = new Float32Array(n)
  let s = 5
  const random = () => { s = Math.imul(s ^ s >>> 15, 0x2C1B3C6D) + 0x6D2B79F5 | 0; return ((s ^ s >>> 14) >>> 0) / 4294967296 }
  for (let k = 0; k < 46; k++) {
    const from = Math.floor(random() * n), long = 0.05 + 0.20 * random(), pitch = 230 + 520 * random() ** 2, strong = random() ** 1.6, rises = 0.4 + 1.6 * random(), many = Math.floor(long * rate * 2)
    let low = 0
    for (let i = 0; i < many; i++) {
      const t = i / rate, e = Math.exp(-t / long * 2.4) * Math.min(t * 160, 1)
      low += 0.12 * (2 * random() - 1 - low)
      out[(from + i) % n] += strong * e * (0.7 * Math.sin(TAU * pitch * (t + rises * t * t)) + 2.2 * low)
    }
  }
  return loud(out, 0.10)
}

/** a cast bell struck once: its hum, prime, minor third, fifth and octave, each dying away at its own pace */
const bell = pitch => sung(6, 0.14, t => [[0.5, 0.55, 5], [1, 0.8, 3.4], [1.19, 0.7, 2.6], [1.5, 0.35, 1.8], [2.003, 1, 2.2], [2.51, 0.35, 1.1], [3.01, 0.4, 0.9], [4.17, 0.3, 0.5], [5.43, 0.2, 0.3]].reduce((sum, [part, share, dies]) => sum + share * Math.exp(-t / dies * 2.2) * Math.sin(TAU * pitch * part * t + 0.4 * Math.sin(TAU * 0.7 * t)), 0) * Math.min(t * 400, 1))
/** a pigeon in its courtship */
const pigeon = sung(2.4, 0.13, t => [[0, 0.22, 330], [0.30, 0.75, 400], [1.12, 0.32, 350], [1.52, 0.70, 385]].reduce((sum, [from, long, pitch]) => { const e = within(t, from, long) ** 0.6; return sum + e * Math.sin(TAU * pitch * t + 2.2 * Math.sin(TAU * 27 * t)) * (0.8 + 0.2 * Math.sin(TAU * 27 * t)) }, 0))
/** a gull a few roofs away */
const gull = sung(2.0, 0.12, t => [0, 0.46, 0.86, 1.20].reduce((sum, from, k) => { const long = 0.36 - 0.03 * k, u = (t - from) / long, e = within(t, from, long) ** 0.5, f = 1250 - 330 * Math.max(u, 0) - 40 * k; return sum + e * (Math.sin(TAU * f * (t - from)) + 0.6 * Math.sin(TAU * 2 * f * (t - from)) + 0.35 * Math.sin(TAU * 3 * f * (t - from))) }, 0))
/** swifts screaming past above the canal */
const swift = sung(1.3, 0.10, t => within(t, 0.05, 1.15) * Math.sin(TAU * (5300 + 500 * Math.sin(TAU * 1.3 * t)) * t + 1.8 * Math.sin(TAU * 88 * t)) * (0.6 + 0.4 * Math.sin(TAU * 31 * t)))
const CALLS = [['pigeon', pigeon, 0.26, 1400, 4], ['gull', gull, 0.20, 3200, 3], ['swift', swift, 0.07, 9000, 3]]

const TOLLS = [0, 2.1, 4.2, 6.3, 8.4], EVERY = [70, 150]
export function createStreets(sound) {
  let next = 2, toll = 12, struck = 0, pitch = 0
  return (dt, hush, { narrow, near }) => {
    sound.motor('lapping', lapping, (0.22 + 0.30 * narrow) * hush, 1, 2600)
    if (dt <= 0) return
    toll -= dt
    if (toll < 0) {
      sound.chime(`bell${pitch}`, bell([196, 247, 165][pitch]), (0.10 + 0.55 * near) * hush, 900 + 5000 * near)
      if (++struck < TOLLS.length + pitch * 2) toll = 2.1 + 0.05 * Math.random()
      else [struck, toll, pitch] = [0, EVERY[0] + (EVERY[1] - EVERY[0]) * Math.random(), Math.floor(3 * Math.random())]
    }
    next -= dt
    if (next > 0) return
    next = 1.5 + 9 * Math.random() ** 1.6
    let pick = Math.random() * 10
    const [name, sing, level, cutoff] = CALLS.find(call => (pick -= call[4]) < 0) ?? CALLS[0], close = 0.15 + 0.85 * Math.random() ** 2
    sound.chime(name, sing, level * close * hush, cutoff * (0.35 + 0.65 * close))
  }
}
