const SECONDS = 4, TAU = 2 * Math.PI

function loud(samples, level) {
  let power = 0
  for (const v of samples) power += v * v / samples.length
  const gain = level / Math.sqrt(power)
  return samples.map(v => Math.tanh(v * gain))
}

/** crickets and cicadas: steady trills at whole numbers of beats, so that the loop has no seam */
export function insects(rate) {
  const n = rate * SECONDS, out = new Float32Array(n), singers = [[4310, 47, 1, 0.5], [4480, 41, 0.8, 0.45], [5230, 61, 0.55, 0.6], [3870, 29, 0.6, 0.4], [6120, 83, 0.35, 0.7], [2940, 13, 0.30, 0.35]]
  for (const [pitch, trills, share, open] of singers) for (let i = 0; i < n; i++) {
    const t = i / rate, beat = (t * trills / 1) % 1, pulse = beat < open ? Math.sin(Math.PI * beat / open) ** 2 : 0, swell = 0.55 + 0.45 * Math.sin(TAU * t / SECONDS + pitch) * Math.sin(TAU * 2 * t / SECONDS + trills)
    out[i] += share * pulse * swell * Math.sin(TAU * pitch * t)
  }
  return loud(out, 0.10)
}

const calls = (seconds, sing) => rate => {
  const out = new Float32Array(Math.round(rate * seconds))
  for (let i = 0; i < out.length; i++) out[i] = sing(i / rate)
  return loud(out, 0.16)
}
const within = (t, from, long) => t > from && t < from + long ? Math.sin(Math.PI * (t - from) / long) : 0

/** the deep double note of a bullfrog */
const bullfrog = calls(1.6, t => [0, 0.55, 1.0].reduce((sum, from, k) => {
  const e = within(t, from, 0.46) ** 0.6, f = 96 + 26 * Math.sin(Math.PI * Math.max(t - from, 0) / 0.46) + 4 * k
  return sum + e * [1, 2, 3, 4, 5, 6, 8].reduce((s, h) => s + Math.sin(TAU * f * h * t) * [0.5, 0.9, 1, 0.55, 0.4, 0.3, 0.15][[1, 2, 3, 4, 5, 6, 8].indexOf(h)], 0) * (0.7 + 0.3 * Math.sin(TAU * 33 * t))
}, 0))
/** a green tree frog's quick nasal barks */
const treeFrog = calls(1.8, t => Array.from({ length: 6 }, (_, k) => within(t, k * 0.27, 0.15) ** 0.5 * (Math.sin(TAU * 920 * t) + 0.9 * Math.sin(TAU * 2740 * t) + 0.4 * Math.sin(TAU * 1830 * t)) * (0.5 + 0.5 * Math.sin(TAU * 118 * t))).reduce((a, b) => a + b, 0))
const clicks = calls(1.2, t => Array.from({ length: 9 }, (_, k) => { const s = t - k * (0.09 + 0.004 * k); return s > 0 ? Math.exp(-s * 95) * Math.sin(TAU * 1650 * s) : 0 }).reduce((a, b) => a + b, 0))
/** a warbler's rising buzz with a snap at its end */
const warbler = calls(1.7, t => {
  const e = within(t, 0, 1.25) ** 0.7, f = 3900 + 1900 * (t / 1.25) ** 1.4
  return e * Math.sin(TAU * f * t + 2.6 * Math.sin(TAU * 38 * t)) + 1.1 * within(t, 1.29, 0.09) * Math.sin(TAU * (7400 - 16000 * (t - 1.29)) * t)
})
const CALLS = [['bullfrog', bullfrog, 0.55, 1300, 4], ['treefrog', treeFrog, 0.20, 5200, 3], ['clicks', clicks, 0.30, 6000, 3], ['warbler', warbler, 0.10, 9000, 2]]

export function createChorus(sound) {
  let next = 1.5
  return (dt, hush) => {
    sound.motor('insects', insects, 0.42 * hush, 1, 9000)
    next -= dt
    if (next > 0) return
    next = 0.6 + 3.8 * Math.random() ** 1.5
    let pick = Math.random() * 12
    const [name, sing, level, cutoff] = CALLS.find(call => (pick -= call[4]) < 0) ?? CALLS[0], near = 0.15 + 0.85 * Math.random() ** 2
    sound.chime(name, sing, level * near * hush, cutoff * (0.35 + 0.65 * near))
  }
}
