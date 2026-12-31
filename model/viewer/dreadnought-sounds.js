const TAU = 2 * Math.PI, SECONDS = 6, SAMPLES_A_STEP = 12000

/** a heavy naval gun: the crack at the muzzle, the blow behind it and the long roll that follows, worked out a slice at a time */
export function* gunfire(rate) {
  const out = new Float32Array(rate * SECONDS), echoes = [[0, 1], [0.31, 0.55], [0.72, 0.42], [1.25, 0.34], [2.05, 0.22]]
  let turn = 0, body = 0, deeper = 0, roll = 0, rolling = 0, last = 0, loudest = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, noise = Math.random() * 2 - 1, sharp = noise - last
    last = noise
    turn += TAU * (27 + 95 * Math.exp(-11 * t)) / rate
    body += (noise - body) * (0.035 + 0.24 * Math.exp(-9 * t))
    deeper += (body - deeper) * (0.03 + 0.25 * Math.exp(-7 * t))
    roll += (noise - roll) * 0.013
    rolling += (roll - rolling) * 0.03
    let swell = 0
    for (const [after, share] of echoes) if (t > after) swell += share * (1 - Math.exp(-(t - after) * 14)) * Math.exp(-(t - after) * 1.5)
    const crack = 1.1 * sharp * Math.exp(-75 * t), blow = 7.5 * deeper * Math.exp(-4.2 * t), drop = 1.15 * Math.sin(turn) * Math.exp(-2.6 * t)
    out[i] = Math.tanh(1.9 * (crack + blow + drop + 13 * rolling * swell)) * Math.min(1, (SECONDS - t) * 1.2)
    loudest = Math.max(loudest, Math.abs(out[i]))
    if (i % SAMPLES_A_STEP === SAMPLES_A_STEP - 1) yield
  }
  for (let i = 0; i < out.length; i++) out[i] /= loudest
  return out
}
