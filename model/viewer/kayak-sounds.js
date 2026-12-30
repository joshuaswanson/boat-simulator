const SECONDS = 0.7

/** a blade going in: a small slap, a gulp of air pulled under and the wash behind it */
export function dip(rate) {
  const out = new Float32Array(Math.round(SECONDS * rate))
  let low = 0, lower = 0, phase = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, slap = Math.exp(-t * 34) * Math.min(t / 0.004, 1), wash = 0.40 * Math.exp(-((t - 0.20) ** 2) / 0.016), gulp = Math.exp(-((t - 0.09) ** 2) / 0.0016)
    low += (Math.random() * 2 - 1 - low) * 0.24
    lower += (low - lower) * 0.03
    phase += 2 * Math.PI * (210 + 520 * t) / rate
    out[i] = (low - lower) * (1.3 * slap + wash) + 0.16 * Math.sin(phase) * gulp
  }
  return out
}

/** a hollow hull going over: one deep thump and the cockpit filling */
export function overturn(rate) {
  const out = new Float32Array(Math.round(1.8 * rate))
  let low = 0, lower = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    low += (Math.random() * 2 - 1 - low) * 0.12
    lower += (low - lower) * 0.01
    out[i] = 0.5 * Math.sin(2 * Math.PI * 74 * t) * Math.exp(-t * 11) + 1.5 * (low - lower) * Math.min(t / 0.02, 1) * Math.exp(-t * 2.4) * (0.7 + 0.3 * Math.sin(2 * Math.PI * (7 - 2 * t) * t))
  }
  return out
}
