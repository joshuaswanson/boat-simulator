import * as THREE from 'three'

const canvasOf = (wide, high) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: high })
  return [canvas, canvas.getContext('2d')]
}
const seeded = (seed = 1) => () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 1 | 0) >>> 0) / 4294967296
const textured = (canvas, srgb = true) => Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, flipY: false, anisotropy: 8 })

export function paintCanvas() {
  const wide = 1024, high = 1024, [canvas, g] = canvasOf(wide, high), random = seeded(11), between = (a, b) => a + (b - a) * random()
  g.fillStyle = 'rgb(168,146,110)'
  g.fillRect(0, 0, wide, high)
  for (let i = 0; i < 260; i++) {
    const x = wide * random(), y = high * random(), r = between(20, 170), stain = g.createRadialGradient(x, y, 0, x, y, r), [red, green, blue] = random() < 0.55 ? [98, 78, 52] : [205, 190, 158]
    stain.addColorStop(0, `rgba(${red},${green},${blue},${between(0.03, 0.13)})`)
    stain.addColorStop(1, `rgba(${red},${green},${blue},0)`)
    g.fillStyle = stain
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  const stitched = (x0, y0, x1, y1) => {
    const long = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / long, uy = (y1 - y0) / long
    Object.assign(g, { strokeStyle: 'rgba(52,38,26,0.85)', lineWidth: 2, lineCap: 'round' })
    for (let d = 4; d < long - 4; d += between(10, 15)) {
      const x = x0 + ux * d, y = y0 + uy * d, off = between(4, 6.5)
      g.beginPath()
      g.moveTo(x - uy * off, y + ux * off)
      g.lineTo(x + ux * 4 + uy * off, y + uy * 4 - ux * off)
      g.stroke()
    }
  }
  for (const x of [262, 508, 768]) {
    g.fillStyle = 'rgba(70,52,34,0.35)'
    g.fillRect(x - 1, 0, 3, high)
    stitched(x, 0, x + between(-4, 4), high)
  }
  for (const [x, y, w, h, lean, cloth] of [[330, 610, 230, 180, 0.07, '122,112,84'], [690, 250, 170, 240, -0.09, '92,104,102'], [120, 210, 150, 130, 0.15, '176,132,84'], [600, 800, 260, 120, -0.04, '138,120,92']]) {
    g.save()
    g.translate(x, y)
    g.rotate(lean)
    g.shadowColor = 'rgba(30,20,10,0.55)'
    g.shadowBlur = 7
    g.fillStyle = `rgb(${cloth})`
    g.fillRect(-w / 2, -h / 2, w, h)
    g.shadowBlur = 0
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(${random() < 0.5 ? '40,30,20' : '220,205,175'},0.06)`
      g.fillRect(between(-w / 2, w / 3), between(-h / 2, h / 3), between(10, w / 5), between(8, h / 5))
    }
    const a = w / 2 - 7, b = h / 2 - 7
    for (const line of [[-a, -b, a, -b], [a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b]]) stitched(...line)
    g.restore()
  }
  return textured(canvas)
}
