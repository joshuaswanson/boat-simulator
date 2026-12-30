const CALLS = [{ from: 1480, to: 1050, long: 0.42 }, { from: 1620, to: 1180, long: 0.24 }, { from: 1380, to: 900, long: 0.62 }]
export const CRIES = 4

/** a herring gull's call: one long mew, or a run of short laughing notes */
export function cry(kind) {
  const notes = [[CALLS[2]], [CALLS[0], CALLS[1], CALLS[1], CALLS[1], CALLS[1]], [CALLS[0]], [CALLS[1], CALLS[1], CALLS[0]]][kind], gap = 0.07
  return rate => {
    const out = new Float32Array(Math.round((notes.reduce((sum, { long }) => sum + long + gap, 0) + 0.1) * rate))
    let start = 0
    for (const [n, { from, to, long }] of notes.entries()) {
      let turn = 0
      for (let i = 0, count = long * rate; i < count; i++) {
        const t = i / count, pitch = (from + (to - from) * t ** 1.6 + 260 * Math.sin(Math.PI * Math.min(t * 3, 1))) * (1 - 0.015 * n), open = Math.min(t * 14, 1) * (1 - t) ** 0.7
        turn += 2 * Math.PI * pitch / rate
        const rasp = 1 + 0.45 * Math.sin(turn * 0.5) + 0.25 * (Math.random() * 2 - 1)
        out[Math.floor(start) + i] += 0.42 * open * rasp * (Math.sin(turn) + 0.55 * Math.sin(2 * turn + 0.5) + 0.32 * Math.sin(3 * turn + 1.1) + 0.14 * Math.sin(4 * turn))
      }
      start += (long + gap) * rate
    }
    return out
  }
}

/** a loaded wire creaking in its sheave */
export function creak(rate) {
  const count = Math.round(0.8 * rate), out = new Float32Array(count)
  let ring = 0, speed = 0, due = 0
  for (let i = 0; i < count; i++) {
    const t = i / count, pull = Math.sin(Math.PI * t) ** 0.7
    if (--due < 0) {
      due = rate / (55 + 90 * pull) * (0.8 + 0.4 * Math.random())
      speed += 0.5 * pull * (0.6 + 0.4 * Math.random())
    }
    speed += -0.0060 * ring - 0.010 * speed
    ring += speed
    out[i] = 0.12 * ring
  }
  const peak = out.reduce((most, v) => Math.max(most, Math.abs(v)), 0)
  return out.map(v => 0.8 * v / peak)
}
