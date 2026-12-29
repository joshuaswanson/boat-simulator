const SECONDS = 4, BLADES_HEARD = 32
export const BLADES_PER_SECOND = BLADES_HEARD / SECONDS

function noise(seed) {
  let s = seed
  return () => {
    s = s + 0x6D2B79F5 | 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1
  }
}

export function paddling(rate) {
  const n = Math.round(rate * SECONDS), out = new Float32Array(n), hiss = noise(31), chance = noise(8)
  for (let k = 0; k < BLADES_HEARD; k++) {
    const start = Math.round((k + 0.10 * chance()) / BLADES_HEARD * n), strength = 0.75 + 0.3 * chance(), glug = 150 + 45 * chance()
    let low = 0, lower = 0, phase = 0
    for (let i = 0; i < 0.42 * rate; i++) {
      const t = i / rate, slap = Math.exp(-t * 26) * Math.min(t / 0.004, 1), wash = 0.42 * Math.exp(-((t - 0.12) ** 2) / 0.007)
      low += (hiss() - low) * 0.22
      lower += (low - lower) * 0.03
      phase += 2 * Math.PI * glug * (1 + 1.6 * t) / rate
      out[(start + i + n) % n] += strength * ((low - lower) * (1.5 * slap + wash) + 0.22 * Math.sin(phase) * Math.exp(-t * 17) * Math.min(t / 0.01, 1))
    }
  }
  const most = out.reduce((a, v) => Math.max(a, Math.abs(v)), 0)
  return out.map(v => 0.8 * v / most)
}
