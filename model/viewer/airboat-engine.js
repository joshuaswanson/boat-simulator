const SECONDS = 4, FIRING = 100, BEATS = 80
const FLAT_EIGHT = { banks: [0, 1, 1, 0, 1, 0, 0, 1], hums: [117, 128], cracks: [388, 430], lasts: 0.055, dies: 62, uneven: 0.05, loose: 0.02 }
const RADIAL_NINE = { banks: [0, 0, 1, 1, 0, 0, 1, 1, 1], hums: [68, 81], cracks: [235, 292], lasts: 0.095, dies: 34, uneven: 0.085, loose: 0.035 }
const SIX_TWO_STROKE = { banks: [0, 1, 0, 1, 0, 1], hums: [88, 97], cracks: [470, 530], lasts: 0.045, dies: 70, uneven: 0.03, loose: 0.02 }
const FOUR_STROKE_TRIPLE = { banks: [0, 0, 0], hums: [142], cracks: [610], lasts: 0.030, dies: 88, uneven: 0.02, loose: 0.012 }
const STERNDRIVE_V8 = { banks: [0, 1, 0, 0, 1, 0, 1, 1], hums: [94, 103], cracks: [300, 338], lasts: 0.070, dies: 46, uneven: 0.07, loose: 0.025 }
export const REFERENCE = { firing: FIRING, beats: BEATS }

function noise(seed) {
  let s = seed
  return () => {
    s = s + 0x6D2B79F5 | 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1
  }
}

function settle(samples, loudness) {
  let mean = 0, power = 0
  for (const v of samples) mean += v / samples.length
  for (let i = 0; i < samples.length; i++) power += (samples[i] -= mean) ** 2 / samples.length
  const gain = loudness / Math.sqrt(power)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.tanh(samples[i] * gain * 1.2) / 1.2
  return samples
}

function firings(rate, { banks, hums, cracks, lasts, dies, uneven, loose }) {
  const n = Math.round(rate * SECONDS), out = new Float32Array(n), hiss = noise(7), chance = noise(19), cylinders = banks.length
  const strength = banks.map(() => 1 + 0.16 * chance()), late = banks.map(() => uneven * chance())
  for (let k = 0; k < FIRING * SECONDS; k++) {
    const cylinder = k % cylinders, pipe = banks[cylinder], force = strength[cylinder] * (1 + 0.14 * chance()), start = Math.round((k + late[cylinder] + loose * chance()) / FIRING * rate), hum = hums[pipe], crack = cracks[pipe]
    for (let i = 0, count = Math.round(lasts * rate); i < count; i++) {
      const t = i / rate, rise = 1 - Math.exp(-t * 2600)
      out[(start + i + n) % n] += force * rise * (Math.exp(-t * dies) * Math.sin(2 * Math.PI * hum * t) + 0.42 * Math.exp(-t * 135) * Math.sin(2 * Math.PI * crack * t) + 0.22 * Math.exp(-t * 210) * hiss())
    }
  }
  return settle(out, 0.24)
}

export const exhaust = rate => firings(rate, FLAT_EIGHT)
export const diesel = rate => firings(rate, SIX_TWO_STROKE)
export const triple = rate => firings(rate, FOUR_STROKE_TRIPLE)
export const sterndrive = rate => firings(rate, STERNDRIVE_V8)
export const radial = rate => firings(rate, RADIAL_NINE)

export function airscrew(rate) {
  const n = Math.round(rate * SECONDS), out = new Float32Array(n), hiss = noise(31), beats = BEATS * SECONDS
  let low = 0, band = 0
  for (let i = -Math.round(0.2 * rate); i < n; i++) {
    const phase = i / n * beats, beat = phase - Math.floor(phase), chop = Math.exp(-(((beat - 0.5) / 0.13) ** 2))
    low += (hiss() - low) * 0.30
    band += (low - band) * 0.035
    if (i >= 0) out[i] = 0.75 * Math.sin(2 * Math.PI * phase) + 0.4 * Math.sin(4 * Math.PI * phase + 0.8) + 0.24 * Math.sin(6 * Math.PI * phase + 2.1) + (low - band) * (0.55 + 1.5 * chop)
  }
  return settle(out, 0.22)
}

export function waterjet(rate) {
  const n = Math.round(rate * SECONDS), out = new Float32Array(n), hiss = noise(53), blend = Math.round(0.25 * rate), raw = new Float32Array(n + blend)
  let low = 0, lower = 0, surge = 0
  for (let i = 0; i < raw.length; i++) {
    const v = hiss()
    low += (v - low) * 0.42
    lower += (low - lower) * 0.05
    surge += (hiss() - surge) * 0.0009
    raw[i] = (low - lower) * (1 + 9 * surge)
  }
  for (let i = 0; i < n; i++) out[i] = i < blend ? raw[i] * Math.sqrt(i / blend) + raw[n + i] * Math.sqrt(1 - i / blend) : raw[i]
  return settle(out, 0.2)
}
