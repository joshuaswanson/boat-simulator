import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const GIRTH = 1.02, SHOULDER = 10.1, TIP = 12.45, WIDE = 1024, TALL = 2048, ROUND = 128
const JOINTS = [0.55, 5.55, 6.25, 8.65, SHOULDER], CASES = [[0.75, 5.45], [6.4, 8.55]], CONDUITS = [[0, 0.35, 9.75], [2.62, 0.35, 8.5]]
const BLACK = '#1b1c1e', RED = '#96281d'
const { clamp } = THREE.MathUtils

const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')
const row = y => TALL * (1 - y / TIP), across = metres => WIDE * metres / (2 * Math.PI * GIRTH)

function scatter(count, draw) {
  for (let i = 0; i < count; i++) draw(WIDE * Math.random(), TIP * Math.random(), Math.random())
}

function paintCoat() {
  const g = canvasOf(WIDE, TALL), block = (from, to, colour, start = 0, end = 1) => { g.fillStyle = colour; g.fillRect(WIDE * start, row(to), WIDE * (end - start), row(from) - row(to)) }
  block(0, TIP, '#d4d2c8')
  block(6.25, 8.65, '#cbc8bb')
  block(SHOULDER, TIP, '#dad8cf')
  block(0, 0.55, BLACK)
  block(5.55, 6.25, BLACK)
  block(8.65, 8.95, BLACK)
  for (let k = 0; k < 4; k++) {
    block(0.55, 2.0, BLACK, k / 4, k / 4 + 0.125)
    block(8.95, SHOULDER, BLACK, k / 4 + 0.125, k / 4 + 0.25)
  }
  block(5.36, 5.42, RED)
  block(10.32, 10.37, RED)
  g.font = '600 20px "Helvetica Neue", Arial, sans-serif'
  g.textAlign = 'center'
  for (const u of [0.17, 0.67]) {
    g.save()
    g.translate(WIDE * u, row(3.7))
    g.rotate(-Math.PI / 2)
    g.scale(1, 0.96)
    g.fillStyle = BLACK
    g.font = '700 74px "Helvetica Neue", Arial, sans-serif'
    g.fillText('U S  N A V Y', 0, 26)
    g.restore()
    g.fillStyle = RED
    g.font = '600 11px "Helvetica Neue", Arial, sans-serif'
    g.fillText('NO STEP', WIDE * u, row(6.7))
    g.fillStyle = '#2a2b2d'
    g.fillText('FS 7 MOTOR  2 STG', WIDE * u, row(8.2))
  }
  scatter(900, (x, y, chance) => {
    const long = 20 + 240 * chance
    const run = g.createLinearGradient(0, row(y), 0, row(y) + long)
    run.addColorStop(0, `rgba(58,52,42,${0.10 * Math.random()})`)
    run.addColorStop(1, 'rgba(58,52,42,0)')
    g.fillStyle = run
    g.fillRect(x, row(y), 1 + 4 * Math.random(), long)
  })
  scatter(1500, (x, y, chance) => {
    g.fillStyle = chance < 0.5 ? `rgba(40,38,34,${0.35 * Math.random()})` : `rgba(240,238,230,${0.22 * Math.random()})`
    g.fillRect(x, row(y), 1 + 5 * Math.random() ** 4, 1 + 2 * Math.random() ** 2)
  })
  for (const y of JOINTS) {
    const grime = g.createLinearGradient(0, row(y + 0.12), 0, row(y - 0.12))
    grime.addColorStop(0, 'rgba(38,34,28,0)')
    grime.addColorStop(0.5, 'rgba(38,34,28,0.42)')
    grime.addColorStop(1, 'rgba(38,34,28,0)')
    g.fillStyle = grime
    g.fillRect(0, row(y + 0.12), WIDE, row(y - 0.12) - row(y + 0.12))
  }
  const scorched = g.createLinearGradient(0, row(1.7), 0, row(0))
  scorched.addColorStop(0, 'rgba(26,21,17,0)')
  scorched.addColorStop(1, 'rgba(26,21,17,0.8)')
  g.fillStyle = scorched
  g.fillRect(0, row(1.7), WIDE, TALL)
  return Object.assign(new THREE.CanvasTexture(g.canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })
}

/** height in red for the bumps, roughness in green */
function pressRelief() {
  const g = canvasOf(WIDE, TALL), tone = (height, rough, alpha = 1) => `rgba(${255 * height},${255 * rough},0,${alpha})`
  g.fillStyle = tone(0.5, 0.42)
  g.fillRect(0, 0, WIDE, TALL)
  for (const [from, to] of CASES) {
    g.save()
    g.beginPath()
    g.rect(0, row(to), WIDE, row(from) - row(to))
    g.clip()
    g.lineWidth = 2.5
    for (let k = -90; k < 180; k++) for (const lean of [-1, 1]) {
      g.strokeStyle = tone(lean > 0 ? 0.56 : 0.45, 0.5, 0.35)
      g.beginPath()
      g.moveTo(k * 12, row(from))
      g.lineTo(k * 12 + lean * 0.5 * (row(from) - row(to)), row(to))
      g.stroke()
    }
    g.restore()
  }
  scatter(5000, (x, y, chance) => {
    g.fillStyle = tone(0.35 + 0.3 * chance, 0.3 + 0.5 * Math.random(), 0.25)
    g.fillRect(x, row(y), 2 + 12 * Math.random(), 2 + 34 * Math.random())
  })
  const groove = (draw, width = 2) => { g.strokeStyle = tone(0.12, 0.75); g.lineWidth = width; g.beginPath(); draw(); g.stroke() }
  const fastener = (x, y) => {
    g.fillStyle = tone(0.2, 0.7)
    g.beginPath()
    g.arc(x, row(y), 3.4, 0, 7)
    g.fill()
    g.fillStyle = tone(0.85, 0.3)
    g.beginPath()
    g.arc(x, row(y), 2.3, 0, 7)
    g.fill()
  }
  for (const y of JOINTS) for (const off of [-0.13, 0.13]) {
    groove(() => { g.moveTo(0, row(y + 1.45 * off)); g.lineTo(WIDE, row(y + 1.45 * off)) })
    for (let k = 0; k < 72; k++) fastener((k + 0.5) * WIDE / 72, y + off)
  }
  const hatch = (u, y, w, h) => {
    const x = WIDE * u - across(w) / 2, top = row(y + h / 2), tall = row(y - h / 2) - top
    groove(() => g.roundRect(x, top, across(w), tall, 7), 2.5)
    for (let k = 0; k <= 4; k++) for (const side of [0, 1]) {
      fastener(x + 7 + (across(w) - 14) * k / 4, y + (side ? 1 : -1) * (h / 2 - 0.045))
      if (k && k < 4) fastener(x + 7 + (across(w) - 14) * side, y + (h / 2 - 0.045) * (k / 2 - 1))
    }
  }
  for (const u of [0.11, 0.31, 0.52, 0.86]) hatch(u, 5.9, 0.42, 0.3)
  for (const u of [0.2, 0.56, 0.92]) hatch(u, 9.5, 0.5, 0.62)
  hatch(0.24, 0.3, 0.36, 0.24)
  hatch(0.74, 0.3, 0.36, 0.24)
  for (let k = 0; k < 8; k++) groove(() => { g.moveTo((k + 0.5) * WIDE / 8, row(SHOULDER + 0.2)); g.lineTo((k + 0.5) * WIDE / 8, row(TIP - 0.3)) }, 1)
  return Object.assign(new THREE.CanvasTexture(g.canvas), { anisotropy: 8 })
}

const points = pairs => pairs.map(([r, y]) => new THREE.Vector2(r, y))
const turned = pairs => new THREE.LatheGeometry(points(pairs), ROUND)
/** turned with a hard edge at every point */
const cut = pairs => mergeGeometries(pairs.slice(1).map((to, i) => new THREE.LatheGeometry(points([pairs[i], to]), 96)))
const flange = (y, r, proud, half) => cut([[r - 0.01, y - half - proud], [r + proud, y - half], [r + proud, y + half], [r - 0.01, y + half + proud]])

function unrolled(shape) {
  const { position, uv } = shape.attributes
  for (let i = 0; i < position.count; i++) uv.setY(i, position.getY(i) / TIP)
  return shape
}

/** a cable cover standing on the skin, faired down to it at both ends */
function conduit(turn, from, to, { wide = 0.115, high = 0.105, tapers = 0.34 } = {}) {
  const rows = [], sides = 14, ends = 8
  for (let k = 0; k <= ends; k++) rows.push([from + tapers * k / ends, Math.sin(k / ends * Math.PI / 2)])
  for (let k = ends; k >= 0; k--) rows.push([to - tapers * k / ends, Math.sin(k / ends * Math.PI / 2)])
  const at = [], uv = [], index = []
  rows.forEach(([y, swell], r) => {
    for (let s = 0; s <= sides; s++) {
      const a = Math.PI * s / sides, side = Math.cos(a) * wide * (0.45 + 0.55 * swell), out = GIRTH - 0.02 + (high + 0.02) * swell * Math.sin(a) ** 0.55
      at.push(side, y, out)
      uv.push(turn / (2 * Math.PI) + 0.02 * s / sides, y / TIP)
      if (r && s) index.push((r - 1) * (sides + 1) + s, r * (sides + 1) + s, (r - 1) * (sides + 1) + s - 1, r * (sides + 1) + s, r * (sides + 1) + s - 1, (r - 1) * (sides + 1) + s - 1)
    }
  })
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  shape.setIndex(index)
  shape.computeVertexNormals()
  return shape.rotateY(turn)
}

const straps = (turn, from, to) => Array.from({ length: Math.floor((to - from - 0.9) / 0.62) }, (_, k) => conduit(turn, from + 0.5 + 0.62 * k, from + 0.56 + 0.62 * k, { wide: 0.135, high: 0.116, tapers: 0.008 }))

function fairing() {
  const steps = 40, tall = TIP - SHOULDER
  return unrolled(turned(Array.from({ length: steps + 1 }, (_, k) => {
    const a = k / steps * Math.PI / 2
    return [Math.max(GIRTH * Math.cos(a) ** 0.78, 0.0001), SHOULDER + tall * Math.sin(a)]
  })))
}

function bell() {
  const throat = 0.23, mouth = 0.76, long = 1.02
  const wall = (thick, k) => [throat + thick + (mouth - throat) * (k / 16) ** 0.62, 0.22 - long * k / 16]
  const outside = Array.from({ length: 17 }, (_, k) => wall(0.035, 16 - k)), inside = Array.from({ length: 17 }, (_, k) => wall(0, k))
  const hoops = [0.35, 0.62, 0.86].map(f => { const [r, y] = wall(0.035, 16 * f); return new THREE.TorusGeometry(r + 0.008, 0.02, 10, 96).rotateX(Math.PI / 2).translate(0, y, 0) })
  return {
    shell: mergeGeometries([turned(outside), new THREE.LatheGeometry(points([inside[16], outside[0]]), ROUND), ...hoops.map(h => h)].map(g => g.toNonIndexed())),
    lining: mergeGeometries([turned(inside), new THREE.CircleGeometry(throat + 0.01, 48).rotateX(Math.PI / 2).translate(0, 0.2, 0)].map(g => g.toNonIndexed())),
  }
}

/** the rod with a flat disc on it that stands out of the nose in flight */
function aerospike() {
  return mergeGeometries([
    cut([[0.0001, 0], [0.082, 0], [0.082, 0.52], [0.074, 0.53], [0.062, 0.53], [0.062, 1.02], [0.055, 1.03], [0.046, 1.03], [0.046, 1.45], [0.10, 1.47]]),
    turned([[0.0001, 1.455], [0.20, 1.462], [0.236, 1.478], [0.248, 1.50], [0.240, 1.522], [0.215, 1.534], [0.0001, 1.54]]),
  ].map(g => g.toNonIndexed()))
}

/** a submarine-launched ballistic missile standing on its tail at the origin */
export function buildTrident() {
  const group = new THREE.Group(), map = paintCoat(), relief = pressRelief()
  const coat = new THREE.MeshPhysicalMaterial({ map, bumpMap: relief, bumpScale: 2.2, roughnessMap: relief, roughness: 1, clearcoat: 0.25, clearcoatRoughness: 0.35 })
  const cover = new THREE.MeshStandardMaterial({ color: 0xb9b7ad, roughness: 0.46 }), metal = new THREE.MeshStandardMaterial({ color: 0x77787a, roughness: 0.36, metalness: 0.85 })
  const carbon = new THREE.MeshStandardMaterial({ color: 0x232222, roughness: 0.62, metalness: 0.15, side: THREE.DoubleSide }), hot = new THREE.MeshStandardMaterial({ color: 0x191512, roughness: 0.9, emissive: 0xff7a24, emissiveIntensity: 0, side: THREE.DoubleSide })
  const add = (shape, material) => {
    const mesh = new THREE.Mesh(shape, material)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  }
  const { shell, lining } = bell()
  add(unrolled(new THREE.CylinderGeometry(GIRTH, GIRTH, SHOULDER, ROUND, 24, true).translate(0, SHOULDER / 2, 0)), coat)
  add(fairing(), coat)
  add(mergeGeometries([...JOINTS.map(y => flange(y, GIRTH, 0.014, 0.028)), flange(0.05, GIRTH, 0.02, 0.045), flange(TIP - 0.09, 0.09, 0.025, 0.05)]), metal)
  add(mergeGeometries(CONDUITS.map(c => conduit(...c))), cover)
  add(mergeGeometries(CONDUITS.flatMap(c => straps(...c))), metal)
  add(cut([[GIRTH - 0.001, 0.0], [GIRTH - 0.05, 0.0], [GIRTH - 0.05, 0.34], [0.62, 0.42], [0.42, 0.30], [0.26, 0.24]]), carbon)
  add(shell, carbon)
  add(lining, hot)
  const spike = add(aerospike(), metal)
  return { group, spike, hot, paints: [coat, cover], bare: [coat, cover].map(({ color }) => color.clone()), wet: share => { coat.clearcoat = 0.25 + 0.75 * clamp(share, 0, 1); coat.clearcoatRoughness = 0.35 - 0.27 * clamp(share, 0, 1) } }
}
