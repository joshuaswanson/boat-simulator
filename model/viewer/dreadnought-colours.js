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

export function paintStandard() {
  const wide = 256, tall = 768, canvas = Object.assign(document.createElement('canvas'), { width: wide, height: tall }), g = canvas.getContext('2d'), r = 88
  g.fillStyle = '#5c0f0c'
  g.fillRect(0, 0, wide, tall)
  g.fillStyle = '#141312'
  for (const x of [14, wide - 24]) g.fillRect(x, 0, 10, tall)
  for (const y of [tall - 70, tall - 48]) g.fillRect(24, y, wide - 48, 10)
  g.translate(wide / 2, 210)
  g.scale(r, -r)
  const shape = (points, hollow) => {
    g.beginPath()
    for (const ring of hollow ? [points, hollow] : [points]) { ring.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); if (hollow && ring === points) g.moveTo(...hollow[0]) }
    g.fill('evenodd')
  }
  const eight = size => Array.from({ length: 8 }, (_, k) => [size * Math.cos((k + 0.5) * Math.PI / 4), size * Math.sin((k + 0.5) * Math.PI / 4)])
  shape(eight(1), eight(0.86))
  shape([[-0.56, 0.30], [0.56, 0.30], [0.56, 0.47], [-0.56, 0.47]])
  shape([[-0.56, 0.17], [0, -0.62], [0.56, 0.17], [0.367, 0.17], [0, -0.295], [-0.367, 0.17]])
  shape([[-0.27, 0.17], [0, -0.16], [0.27, 0.17]])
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
