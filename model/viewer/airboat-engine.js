const CYLINDERS = 8, SECONDS = 4, FIRING = 100, BEATS = 80
const BANKS = [0, 1, 1, 0, 1, 0, 0, 1]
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

export function exhaust(rate) {
  const n = Math.round(rate * SECONDS), out = new Float32Array(n), hiss = noise(7), chance = noise(19), firings = FIRING * SECONDS
  const strength = Array.from({ length: CYLINDERS }, () => 1 + 0.16 * chance()), late = Array.from({ length: CYLINDERS }, () => 0.05 * chance())
  for (let k = 0; k < firings; k++) {
    const cylinder = k % CYLINDERS, pipe = BANKS[cylinder], force = strength[cylinder] * (1 + 0.14 * chance()), start = Math.round((k + late[cylinder] + 0.02 * chance()) / FIRING * rate), hum = pipe ? 128 : 117, crack = pipe ? 430 : 388
    for (let i = 0, lasts = Math.round(0.055 * rate); i < lasts; i++) {
      const t = i / rate, rise = 1 - Math.exp(-t * 2600)
      out[(start + i + n) % n] += force * rise * (Math.exp(-t * 62) * Math.sin(2 * Math.PI * hum * t) + 0.42 * Math.exp(-t * 135) * Math.sin(2 * Math.PI * crack * t) + 0.22 * Math.exp(-t * 210) * hiss())
    }
  }
  return settle(out, 0.24)
}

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
