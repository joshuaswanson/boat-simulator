const TAU = 2 * Math.PI, SECONDS = 6

function loud(samples, level) {
  let power = 0
  for (const v of samples) power += v * v / samples.length
  const gain = level / Math.sqrt(power)
  return samples.map(v => Math.tanh(v * gain))
}
const sung = (seconds, level, sing) => rate => loud(Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => sing(i / rate)), level)
const within = (t, from, long) => t > from && t < from + long ? Math.sin(Math.PI * (t - from) / long) : 0

/** wind in the crowns of tall planes: hiss that swells and sinks over a whole number of turns */
function rustle(rate) {
  const many = rate * SECONDS, out = new Float32Array(many)
  let a = 0, b = 0
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < many; i++) {
    const hiss = 2 * Math.random() - 1, u = i / many
    a += (hiss - a) * 0.42
    b += (a - b) * 0.055
    if (pass) out[i] = (a - b) * (0.55 + 0.25 * Math.sin(TAU * u) + 0.20 * Math.sin(TAU * 3 * u + 1))
  }
  const seam = Math.floor(rate * 0.25)
  for (let i = 0; i < seam; i++) out[many - seam + i] = out[many - seam + i] * (1 - i / seam) + out[seam - i] * i / seam
  return loud(out, 0.10)
}
/** a blackbird: a few round fluted notes, then a thin scratch */
const blackbird = sung(2.2, 0.10, t => [[0, 0.24, 2050, 250], [0.28, 0.20, 2500, -350], [0.52, 0.34, 1850, 420], [0.92, 0.22, 2350, -200], [1.18, 0.30, 2000, 300]].reduce((sum, [from, long, pitch, bend]) => { const u = (t - from) / long; return sum + within(t, from, long) ** 0.7 * Math.sin(TAU * (pitch + bend * u * 0.5) * (t - from)) }, 0) + 0.25 * within(t, 1.56, 0.4) * Math.sin(TAU * (5200 + 900 * Math.sin(TAU * 23 * t)) * t))
/** a great tit sawing its two notes */
const tit = sung(1.5, 0.08, t => [0, 0.34, 0.68, 1.02].reduce((sum, from) => sum + within(t, from, 0.13) ** 0.6 * Math.sin(TAU * 4300 * t) + within(t, from + 0.15, 0.15) ** 0.6 * Math.sin(TAU * 3400 * t), 0))
const mallard = sung(1.9, 0.12, t => [0, 0.34, 0.62, 0.88, 1.13].reduce((sum, from, k) => { const e = within(t, from, 0.2) ** 0.5 * (1 - 0.13 * k), f = 245 - 12 * k; let s = 0; for (let h = 1; h < 15; h++) s += Math.sin(TAU * f * h * t) * (h > 3 && h < 9 ? 1 : 0.35) / 4; return sum + e * s * (0.6 + 0.4 * Math.sin(TAU * 61 * t)) }, 0))
/** a church bell struck once across the roofs */
const bell = pitch => sung(6, 0.14, t => [[0.5, 0.55, 5], [1, 0.8, 3.4], [1.19, 0.7, 2.6], [1.5, 0.35, 1.8], [2.003, 1, 2.2], [2.51, 0.35, 1.1], [3.01, 0.4, 0.9], [4.17, 0.3, 0.5]].reduce((sum, [part, share, dies]) => sum + share * Math.exp(-t / dies * 2.2) * Math.sin(TAU * pitch * part * t), 0) * Math.min(t * 400, 1))
const CALLS = [['blackbird', blackbird, 0.16, 6500, 5], ['tit', tit, 0.09, 8000, 3], ['mallard', mallard, 0.13, 2600, 2]], QUARTERS = [95, 200]

/** `near` is how close the collegiate church stands, and `shade` how deep under trees the listener is */
export function createRiverside(sound) {
  let next = 2, toll = 25, left = 2, shaded = 0
  return (dt, hush, { near, shade }) => {
    shaded += (shade - shaded) * (1 - Math.exp(-dt))
    sound.motor('rustle', rustle, (0.10 + 0.34 * shaded) * hush, 1, 2600 + 2600 * shaded)
    if (dt <= 0) return
    toll -= dt
    if (toll < 0) {
      sound.chime(`quarter${left % 2}`, bell(left % 2 ? 262 : 220), (0.05 + 0.34 * near) * hush, 800 + 3600 * near)
      toll = --left > 0 ? 1.9 : QUARTERS[0] + (QUARTERS[1] - QUARTERS[0]) * Math.random()
      if (left <= 0) left = 2 + 2 * Math.floor(3 * Math.random())
    }
    next -= dt
    if (next > 0) return
    next = 1.6 + 8 * Math.random() ** 1.5
    let pick = 10 * Math.random()
    const [name, sing, loudness, cutoff] = CALLS.find(call => (pick -= call[4]) < 0) ?? CALLS[0], close = 0.15 + 0.85 * Math.random() ** 2
    sound.chime(name, sing, loudness * close * hush, cutoff * (0.35 + 0.65 * close))
  }
}
