const TAU = 2 * Math.PI
const noise = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1 }

/** a pair of six-cylinder four-strokes at some 470 turns a minute, not quite in step */
export function diesels(rate) {
  const roll = noise(41), out = new Float32Array(rate * 4)
  for (const [beats, share, tone] of [[94, 1, 58], [95, 0.8, 54]]) for (let k = 0; k < beats; k++) {
    const from = Math.round((k + 0.03 * roll()) * out.length / beats), loud = share * [1, 0.82, 0.92, 0.78, 0.96, 0.86][k % 6] * (1 + 0.10 * roll())
    let low = 0
    for (let i = 0; i < rate * 0.11; i++) {
      const t = i / rate
      low += (roll() - low) * 0.10
      out[(from + i) % out.length] += loud * (0.42 * Math.sin(TAU * tone * t * (1 - 1.1 * t)) * Math.exp(-24 * t) + 1.1 * low * Math.exp(-42 * t) + 0.06 * Math.sin(TAU * 940 * t) * Math.exp(-190 * t)) * Math.min(t * 900, 1)
    }
  }
  return out
}

/** the electric alarm bell, its hammer rattling on a brass gong */
export function alarmBell(rate) {
  const strikes = 17, out = new Float32Array(rate)
  for (let k = 0; k < strikes; k++) {
    const from = Math.round(k * rate / strikes), loud = 1 - 0.18 * (k % 2)
    for (let i = 0; i < rate * 0.4; i++) {
      const t = i / rate
      let ring = 0
      for (const [pitch, share, fades] of [[1180, 0.5, 7], [2260, 0.42, 9], [3170, 0.30, 12], [4390, 0.16, 18], [5820, 0.08, 26]]) ring += share * Math.sin(TAU * pitch * t) * Math.exp(-fades * t)
      out[(from + i) % out.length] += 0.12 * loud * ring
    }
  }
  return out
}
