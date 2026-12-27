import { GELCOAT, at } from './steel.js'

const REACH = 163
export const steps = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => from + (to - from) * i / count)

export function loft(s, place, rows, hex, { kind = GELCOAT, about = at(0, 0, 0), slight = false, broad = false, skip = () => false, lay = (p, along) => [p.x, along] } = {}) {
  const across = (list, i) => list[Math.min(i + 1, list.length - 1)].clone().sub(list[Math.max(i - 1, 0)])
  const normals = rows.map((row, k) => row.map((_, i) => across(row, i).cross(across(rows.map(r => r[i]), k)).normalize()))
  const outward = rows.reduce((sum, row, k) => sum + row.reduce((t, p, i) => t + normals[k][i].dot(p.clone().sub(about)), 0), 0) > 0
  const last = rows.length - 2
  if (!outward) {
    rows = rows.toReversed()
    normals.reverse().forEach(row => row.forEach(n => n.negate()))
  }
  const color = [hex >> 16 & 255, hex >> 8 & 255, hex & 255], first = s.count, wide = rows[0].length, index = slight ? s.slightIndex : s.index
  s.start(broad)
  rows.forEach((row, k) => {
    let along = 0
    row.forEach((p, i) => {
      if (i) along += p.distanceTo(row[i - 1])
      const [u, v] = lay(p, along)
      s.corner(p.clone().add(place), normals[k][i], color, kind, Math.max(-REACH, Math.min(REACH, u)), v, 0, 0)
    })
  })
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < wide - 1; i++) {
    if (skip(outward ? k : last - k, i)) continue
    const p = first + k * wide + i, q = p + 1, r = p + wide
    index.push(p, q, r + 1, p, r + 1, r)
  }
}
