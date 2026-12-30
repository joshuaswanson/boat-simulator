const ring = (rate, seconds, tones, grit) => {
  const out = new Float32Array(Math.round(seconds * rate))
  let rough = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    rough += (Math.random() * 2 - 1 - rough) * 0.35
    let sum = grit.level * rough * Math.exp(-t * grit.fades)
    for (const { pitch, level, fades, after = 0 } of tones) if (t > after) sum += level * Math.sin(2 * Math.PI * pitch * (t - after)) * Math.exp(-(t - after) * fades) * Math.min((t - after) * 900, 1)
    out[i] = sum
  }
  return out
}

/** the steel shoe grating into gravel, heard up through the pole */
export const knock = rate => ring(rate, 0.5, [{ pitch: 172, level: 0.45, fades: 22 }, { pitch: 418, level: 0.22, fades: 34 }, { pitch: 1130, level: 0.06, fades: 45 }], { level: 0.35, fades: 16 })

/** a spruce board knocking against its neighbours on the way out */
export const clatter = rate => ring(rate, 0.6, [0, 0.07, 0.17, 0.23].flatMap((after, k) => [{ pitch: 330 + 60 * k, level: 0.4 / (1 + k * 0.5), fades: 38, after }, { pitch: 870 + 110 * k, level: 0.2 / (1 + k * 0.5), fades: 52, after }]), { level: 0.12, fades: 14 })
