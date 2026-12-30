const NOTES = [{ from: 520, to: 640, long: 0.16, gap: 0.05 }, { from: 700, to: 760, long: 0.20, gap: 0.05 }, { from: 780, to: 860, long: 0.34, gap: 0.03 }, { from: 830, to: 470, long: 0.85, gap: 0 }]

/** a rooster's crow: two short notes, a rising third and a long falling last one */
export function crow(rate) {
  const out = new Float32Array(Math.round((NOTES.reduce((sum, { long, gap }) => sum + long + gap, 0) + 0.1) * rate))
  let start = 0
  for (const { from, to, long, gap } of NOTES) {
    let turn = 0
    for (let i = 0, count = Math.floor(long * rate); i < count; i++) {
      const t = i / count, pitch = (from + (to - from) * t ** 1.5) * (1 + 0.012 * Math.sin(t * long * 190) + 0.02 * (Math.random() - 0.5)), open = Math.min(t * 12, 1) * Math.min((1 - t) * 5, 1)
      turn += 2 * Math.PI * pitch / rate
      const throat = 1 + 0.35 * Math.sin(turn * 0.5)
      out[Math.floor(start) + i] = 0.30 * open * throat * (Math.sin(turn) + 0.8 * Math.sin(2 * turn + 0.4) + 0.6 * Math.sin(3 * turn + 1) + 0.25 * Math.sin(4 * turn + 2))
    }
    start += (long + gap) * rate
  }
  return out
}
