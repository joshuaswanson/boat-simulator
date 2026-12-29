import * as THREE from 'three'
import { WIND, weather } from './sea.js'

const RED = '#a92d1f', BLUE = '#27478f', GOLD = '#c7a02c', INK = '#1d1b1a', CLOTH = '#a32417'
const WIDE = 512, TALL = 948

function shield(g, grow) {
  const outline = [[-52, -196], [52, -196], [60, -150], [112, -170], [150, -128], [124, -84], [196, -52], [214, 118], [184, 178], [0, 262], [-184, 178], [-214, 118], [-196, -52], [-124, -84], [-150, -128], [-112, -170], [-60, -150]]
  g.beginPath()
  outline.forEach(([x, y]) => g.lineTo(x * grow, y * grow + 6 * (grow - 1)))
  g.closePath()
}

function anchors(g) {
  const parts = new Path2D()
  for (const side of [-1, 1]) {
    const at = (x, y) => [x * side, y], line = points => { points.forEach(([x, y], i) => (i ? parts.lineTo(...at(x, y)) : parts.moveTo(...at(x, y)))); parts.closePath() }
    line([[-92, -2], [-62, -26], [28, 34], [150, 96], [150, 0], [120, 0], [156, -62], [192, 0], [170, 0], [178, 138], [66, 186], [58, 206], [8, 200], [44, 148], [58, 162], [112, 136], [100, 112], [-10, 52]])
    for (const [x, y, r] of [[82, 0, 34], [84, -72, 32], [0, -112, 38]]) { const [cx, cy] = at(x, y); parts.moveTo(cx + r, cy); parts.arc(cx, cy, r, 0, 2 * Math.PI) }
    line([[66, -72], [102, -72], [100, 0], [64, 0]])
    line([[10, -136], [92, -92], [76, -60], [0, -92]])
  }
  return parts
}

function emblem(g) {
  shield(g, 1.09)
  g.fillStyle = INK
  g.fill()
  shield(g, 0.98)
  g.fillStyle = RED
  g.fill()
  const parts = anchors(g)
  Object.assign(g, { lineWidth: 11, strokeStyle: GOLD, lineJoin: 'round' })
  g.stroke(parts)
  g.fillStyle = BLUE
  g.fill(parts)
  g.fillStyle = GOLD
  for (const [x, y] of [[82, 0], [84, -72], [0, -112], [-82, 0], [-84, -72]]) { g.beginPath(); g.ellipse(x, y, 11, 16, 0.3, 0, 7); g.fill() }
  for (const side of [-1, 1]) {
    g.beginPath()
    g.arc(130 * side, 116, 17, 0, 7)
    Object.assign(g, { fillStyle: RED, lineWidth: 6 })
    g.fill()
    g.stroke()
    g.lineWidth = 8
    g.beginPath()
    g.moveTo(26 * side, 56)
    g.lineTo(84 * side, 88)
    g.stroke()
  }
  g.fillStyle = RED
  g.beginPath()
  for (const [x, y] of [[0, 74], [70, 136], [0, 190], [-70, 136]]) g.lineTo(x, y)
  g.closePath()
  g.fill()
  g.lineWidth = 7
  g.stroke()
  g.fillStyle = '#efece4'
  g.font = '700 38px Georgia'
  g.textAlign = 'center'
  g.fillText('IET', 0, 146)
}

export function paintChart() {
  const wide = 1024, tall = 1264, canvas = Object.assign(document.createElement('canvas'), { width: wide, height: tall }), g = canvas.getContext('2d')
  const height = (x, y) => 0.95 * Math.sin(x * 0.0041 + 0.6) * Math.cos(y * 0.0034 - 0.4) + 0.42 * Math.sin(x * 0.0113 + y * 0.0071) + 0.22 * Math.sin(x * 0.021 - y * 0.027 + 1.3) + 0.10 * Math.sin(x * 0.061 + y * 0.043) + 0.06 * Math.sin(x * 0.093 - y * 0.117)
  const image = g.createImageData(wide, tall), tones = [[0.62, [214, 190, 132]], [0.34, [189, 210, 203]], [0.02, [212, 222, 208]], [-9, [228, 222, 200]]]
  for (let y = 0, o = 0; y < tall; y++) for (let x = 0; x < wide; x++, o += 4) {
    const here = height(x, y), slope = Math.hypot(height(x + 1, y) - here, height(x, y + 1) - here) + 1e-4, old = 1 - 0.10 * (0.5 + 0.5 * Math.sin(x * 0.013 + 2 * Math.sin(y * 0.009)))
    let [r, green, b] = tones.find(([from]) => here > from)[1]
    for (const [level, dark] of [[0.62, 0.80], [0.34, 0.35], [0.02, 0.30], [-0.35, 0.25], [-0.75, 0.25]]) {
      const ink = dark * Math.max(1 - Math.abs(here - level) / slope / 1.3, 0)
      r *= 1 - ink; green *= 1 - ink; b *= 1 - ink * 0.8
    }
    image.data.set([r * old, green * old, b * old * 0.96, 255], o)
  }
  g.putImageData(image, 0, 0)
  Object.assign(g, { strokeStyle: 'rgba(50,46,40,0.45)', lineWidth: 1, fillStyle: 'rgba(46,42,38,0.8)', textAlign: 'center' })
  for (let x = 40; x < wide; x += 236) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, tall - 40); g.stroke() }
  for (let y = 40; y < tall; y += 296) { g.beginPath(); g.moveTo(40, y); g.lineTo(wide - 40, y); g.stroke() }
  g.font = 'italic 13px Georgia'
  for (let k = 0; k < 620; k++) {
    const x = 60 + (k * 379.7) % (wide - 120), y = 60 + (k * 233.3 + 17 * Math.sin(k)) % (tall - 120), deep = 0.6 - height(x, y)
    if (deep > 0.05) g.fillText(Math.round(3 + 38 * deep), x, y)
  }
  for (const [x, y, r] of [[690, 860, 128], [250, 300, 84]]) {
    Object.assign(g, { strokeStyle: 'rgba(128,40,88,0.75)', fillStyle: 'rgba(128,40,88,0.85)', lineWidth: 1.2 })
    for (const at of [r, r * 0.88, r * 0.62]) { g.beginPath(); g.arc(x, y, at, 0, 7); g.stroke() }
    for (let k = 0; k < 72; k++) { const a = k * Math.PI / 36, from = k % 3 ? 0.94 : 0.88; g.beginPath(); g.moveTo(x + r * from * Math.sin(a), y - r * from * Math.cos(a)); g.lineTo(x + r * Math.sin(a), y - r * Math.cos(a)); g.stroke() }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * 0.62 * Math.sin(a), y - r * 0.62 * Math.cos(a)); g.stroke() }
    g.font = `600 ${Math.round(r * 0.15)}px Georgia`
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.fillText(k * 30, x + r * 0.75 * Math.sin(a), y - r * 0.75 * Math.cos(a) + r * 0.05) }
  }
  Object.assign(g, { strokeStyle: 'rgba(40,40,44,0.8)', lineWidth: 1.8 })
  g.beginPath()
  ;[[180, 1130], [330, 960], [380, 720], [560, 560], [820, 470], [930, 300]].forEach(([x, y]) => g.lineTo(x, y))
  g.stroke()
  g.strokeStyle = '#3a352e'
  for (const [inset, line] of [[22, 3], [30, 1], [40, 1.5]]) { g.lineWidth = line; g.strokeRect(inset, inset, wide - 2 * inset, tall - 2 * inset) }
  for (let x = 40; x < wide - 40; x += 59) if (Math.round((x - 40) / 59) % 2) for (const y of [30, tall - 40]) { g.fillStyle = '#3a352e'; g.fillRect(x, y, 59, 10) }
  for (let y = 40; y < tall - 40; y += 59) if (Math.round((y - 40) / 59) % 2) for (const x of [30, wide - 40]) g.fillRect(x, y, 10, Math.min(59, tall - 40 - y))
  return Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 })
}

export function paintBanner() {
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDE, height: TALL }), g = canvas.getContext('2d')
  g.fillStyle = CLOTH
  g.fillRect(0, 0, WIDE, TALL)
  Object.assign(g, { fillStyle: '#76150d' })
  for (const y of [0, TALL - 34]) g.fillRect(0, y, WIDE, 34)
  g.setTransform(-1, 0, 0, 1, WIDE / 2, TALL * 0.5)
  g.scale(1.0, 1.0)
  emblem(g)
  return Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 })
}

function swallowtail(long, tall) {
  const shape = new THREE.PlaneGeometry(long, tall, 34, 8).translate(long / 2, 0, 0), { position, uv } = shape.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = Math.abs(2 * uv.getY(i) - 1)
    position.setX(i, u * long * (1 - 0.24 * (1 - v)))
    position.setY(i, position.getY(i) * (1 - 0.30 * u))
  }
  return shape
}

export function createPennants(places, time) {
  const cloth = new THREE.MeshStandardMaterial({ color: 0xa8210f, roughness: 0.85, side: THREE.DoubleSide }), blow = { value: 1 }, group = new THREE.Group()
  cloth.customProgramCacheKey = () => 'pennant'
  cloth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: time, uBlow: blow })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uBlow;').replace('#include <beginnormal_vertex>', /* glsl */`
      float f = uv.x, own = modelMatrix[3].y * 3.0, pace = uTime * (3.0 + 10.0 * uBlow) + own, wave = pace - f * 10.0;
      vec3 objectNormal = normalize(vec3(-f * 1.3 * cos(wave), 0.0, 1.0));`).replace('#include <begin_vertex>', /* glsl */`
      vec3 transformed = position;
      transformed.z += f * 0.36 * sin(wave + uv.y * 0.9) * (0.35 + 0.65 * uBlow);
      transformed.y -= (1.0 - uBlow) * f * f * 2.4 - 0.09 * f * sin(wave * 0.7);
      transformed.x *= 0.40 + 0.60 * uBlow;`)
  }
  for (const [x, y, z, long, tall] of places) {
    const staff = new THREE.Mesh(swallowtail(long, tall), cloth)
    staff.position.set(x, y, z)
    staff.castShadow = staff.userData.slight = true
    staff.frustumCulled = false
    group.add(staff)
  }
  return {
    group,
    stream(drift, heading) {
      const x = WIND.x * weather.wind - drift.x, z = WIND.y * weather.wind - drift.y
      blow.value = THREE.MathUtils.smoothstep(Math.hypot(x, z), 0, 14)
      for (const staff of group.children) staff.rotation.y = Math.atan2(-z, x) - heading
    },
  }
}
