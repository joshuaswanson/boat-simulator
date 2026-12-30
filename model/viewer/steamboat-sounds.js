const SECONDS = 4, SPLASHES = 16
export const REFERENCE_BUCKETS = SPLASHES / SECONDS

/** four seconds of buckets slapping the water and pouring off again */
export function paddling(rate) {
  const count = SECONDS * rate, out = new Float32Array(count)
  let low = 0, lower = 0, wash = 0
  for (let i = 0; i < count; i++) {
    const noise = Math.random() * 2 - 1, beat = i / count * SPLASHES % 1
    low += 0.32 * (noise - low)
    lower += 0.045 * (noise - lower)
    wash += 0.012 * (noise - wash)
    out[i] = (low - lower) * (0.16 + 0.75 * Math.exp(-5.5 * beat) * Math.min(beat * 26, 1)) + 2.6 * wash * (0.35 + 0.9 * Math.exp(-7 * beat))
  }
  for (let i = 0, blend = 0.1 * rate; i < blend; i++) out[count - 1 - i] = out[count - 1 - i] * (i / blend) + out[Math.floor(blend) - i] * (1 - i / blend)
  const peak = out.reduce((most, v) => Math.max(most, Math.abs(v)), 0)
  return out.map(v => 0.9 * v / peak)
}

/** one deep cough of spent steam up a 'scape pipe */
export function chuff(rate) {
  const count = Math.round(0.7 * rate), out = new Float32Array(count)
  let low = 0, body = 0, pushed = 0
  for (let i = 0; i < count; i++) {
    const t = i / rate, noise = Math.random() * 2 - 1, blow = Math.min(t / 0.018, 1) * (Math.exp(-t * 9) + 0.22 * Math.exp(-t * 3.4))
    low += 0.22 * (noise - low)
    pushed += 0.05 * (noise - pushed)
    body = Math.sin(2 * Math.PI * (74 - 22 * t) * t) * Math.exp(-t * 13)
    out[i] = 0.8 * low * blow + 1.5 * pushed * blow + 0.42 * body
  }
  return out
}

/** a pipe blown with steam: its harmonics, a breathy edge and the scoop up to pitch as the valve opens */
export function pipe(pitches, lasts, breath = 0.10) {
  return rate => {
    const count = Math.round((lasts + 0.35) * rate), out = new Float32Array(count), turns = pitches.map(() => 0)
    let air = 0
    for (let i = 0; i < count; i++) {
      const t = i / rate, open = Math.min(t / 0.05, 1) * (t < lasts ? 1 : Math.exp(-(t - lasts) * 16)), bend = (1 - 0.045 * Math.exp(-t * 22)) * (t < lasts ? 1 : 1 - 0.35 * (t - lasts)) * (1 + 0.0035 * Math.sin(2 * Math.PI * 5.3 * t))
      air += 0.25 * (Math.random() * 2 - 1 - air)
      let sound = 0
      pitches.forEach((pitch, k) => {
        turns[k] += 2 * Math.PI * pitch * bend / rate
        sound += (Math.sin(turns[k]) + 0.30 * Math.sin(2 * turns[k] + 0.4) + 0.16 * Math.sin(3 * turns[k])) / pitches.length
      })
      out[i] = open * (0.62 * sound * (1 + 0.6 * air) + breath * 3 * air)
    }
    return out
  }
}

export const WHISTLED = [233, 294, 349]
const C = 523.25, note = steps => C * 2 ** (steps / 12)
const [D, E, G, A] = [2, 4, 7, 9]
const beats = (...pairs) => pairs.reduce(({ at, notes }, [steps, long]) => ({ at: at + long, notes: [...notes, { at, long, steps, pitch: note(steps) }] }), { at: 0, notes: [] }).notes
export const PER_BEAT = 0.23
/** "Oh! Susanna", 1848 */
export const TUNE = beats([0, 0.5], [D, 0.5], [E, 1], [G, 1], [G, 1.5], [A, 0.5], [G, 1], [E, 1], [0, 1.5], [D, 0.5], [E, 1], [E, 1], [D, 1], [0, 1], [D, 3], [0, 0.5], [D, 0.5], [E, 1], [G, 1], [G, 1.5], [A, 0.5], [G, 1], [E, 1], [0, 1.5], [D, 0.5], [E, 1], [E, 1], [D, 1], [D, 1], [0, 3])
export const HIGHEST = A
