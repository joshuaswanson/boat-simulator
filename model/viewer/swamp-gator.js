import * as THREE from 'three'
import { LINES } from './swamp-gator-form.js'
import { NOISE_GLSL } from './swamp-sky.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 2 * Math.PI, v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** the side picture fixes the scale: metres per point, the snout's tip, and the height that rides at the origin */
const METRES = 0.00137, SNOUT = 2143, NOSE = 1.044, LEVEL = 380.6, SOLE = 474
const EYE = { x: 1900, y: 263, z: 0.080 }, NOSTRIL = { x: 2094, z: 0.034 }
const along = px => NOSE + (px - SNOUT) * METRES, above = py => (LEVEL - py) * METRES
const through = (value, from, to) => { let k = 1; while (k < from.length - 1 && from[k] < value) k++; return lerp(to[k - 1], to[k], (value - from[k - 1]) / (from[k] - from[k - 1])) }
const BODY = 0, TOE = 1, SHANK = 2

class Hide {
  constructor() { Object.assign(this, { position: [], normal: [], seen: [], over: [], index: [] }) }
  get count() { return this.position.length / 3 }
  /** `px`, `py` are points of the side picture and `z` metres; `seen` is the point its colour comes from */
  corner(px, py, z, n, kind, seen = [px, py]) {
    this.position.push(along(px), above(py), z)
    this.normal.push(n.x, n.y, n.z)
    this.seen.push(...seen, kind)
    this.over.push(through(px, [25, 1130, 1590, 1765, 1900, 2143], [14, 720, 1085, 1262, 1350, 1518]), through(px, [1610, 1900, 2143], [0, 840, 1513]))
  }
  weave(rows, columns, first) {
    for (let i = 0; i < rows; i++) for (let k = 0; k < columns; k++) { const o = first + i * (columns + 1) + k; this.index.push(o, o + 1, o + columns + 1, o + 1, o + columns + 2, o + columns + 1) }
  }
  build() {
    const { position, normal, index } = this, at = o => v3(position[3 * o], position[3 * o + 1], position[3 * o + 2])
    for (let k = 0; k < index.length; k += 3) {
      const [a, b, c] = index.slice(k, k + 3), from = at(a), face = at(b).sub(from).cross(at(c).sub(from))
      let agrees = 0
      for (const o of [a, b, c]) agrees += face.x * normal[3 * o] + face.y * normal[3 * o + 1] + face.z * normal[3 * o + 2]
      if (agrees < 0) [index[k + 1], index[k + 2]] = [c, b]
    }
    const geometry = new THREE.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['seen', 3], ['over', 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size))
    geometry.setIndex(index)
    return geometry
  }
}

function lineAt(px) {
  const i = clamp((px - LINES[0][0]) / 4, 0, LINES.length - 1.001), k = Math.floor(i)
  return LINES[k].map((value, j) => lerp(value, LINES[k + 1][j], i - k))
}
const bump = (d, w) => Math.exp(-((d / w) ** 2))
/** rows of keeled scutes: five along the back that become two crests on the tail and one at its end */
function horns(px, z, wide) {
  const tail = 1 - smoothstep(px, 900, 1150), last = 1 - smoothstep(px, 330, 480), across = Math.abs(z) / Math.max(wide, 0.004), w = 0.10 + 0.10 * tail
  const rows = Math.max(bump(across, w) * (1 - tail), bump(across - 0.30, w) * (1 - 0.7 * tail), bump(across - 0.62, w) * lerp(0.9, 1, tail))
  return lerp(rows, bump(across, 0.45), last)
}
function skinAt(px, a) {
  const [, back, ridge, belly, points] = lineAt(px), c = Math.cos(a), s = Math.sin(a), wide = points * METRES, head = smoothstep(px, 1690, 1790), tail = 1 - smoothstep(px, 700, 1150)
  const middle = lerp(lerp(back, belly, 0.56), through(px, [1700, 1800, 1960, 2143], [360, 345, 332, 336]), head), square = s > 0 ? lerp(lerp(0.74, 0.52, tail * smoothstep(px, 100, 500)), 0.62, head) : lerp(0.72, 0.62, head)
  let z = wide * Math.sign(c) * Math.abs(c) ** (s > 0 ? square : 0.75), y = middle + (s > 0 ? (back - middle) * s ** square : (belly - middle) * (-s) ** square)
  const side = Math.abs(z)
  if (s > 0) y -= ridge * lerp(horns(px, z, wide), lerp(bump(side - 0.060, 0.034), bump(side - NOSTRIL.z, 0.030), smoothstep(px, 1960, 2060)), smoothstep(px, 1770, 1840)) * smoothstep(s, 0, 0.35)
  if (s < 0 && head) z *= 1 - 0.05 * head * smoothstep(-s, 0, 0.3) * smoothstep(px, 1850, 1950)
  return v3(px, y, z)
}
const TURNS = 1985
/** the side picture led round the blunt end of the snout, so that its scales are not drawn out where the jaws face forward */
const wrapped = (() => {
  const arc = [0]
  for (let px = TURNS + 1; px <= SNOUT; px++) arc.push(arc.at(-1) + Math.hypot(1, lineAt(px)[4] - lineAt(px - 1)[4]))
  return px => { const i = clamp(px - TURNS, 0, arc.length - 1.001), k = Math.floor(i); return px <= TURNS ? px : lerp(px, TURNS + (SNOUT - TURNS) * lerp(arc[k], arc[k + 1], i - k) / arc.at(-1), 0.7) }
})()
function trunk(hide, rings, round) {
  const first = hide.count, from = LINES[0][0], to = LINES.at(-1)[0], n = v3(), metric = p => v3(along(p.x), above(p.y), p.z)
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= round; k++) {
    const f = i / rings, px = lerp(from, to, f < 0.72 ? f / 0.72 * 0.80 : 0.80 + 0.20 * Math.sin(Math.PI / 2 * (f - 0.72) / 0.28) ** 1.0), a = TAU * k / round - Math.PI / 2, p = skinAt(px, a)
    const ahead = metric(skinAt(Math.min(px + 3, to), a)).sub(metric(skinAt(Math.max(px - 3, from), a))), about = metric(skinAt(px, a + 0.04)).sub(metric(skinAt(px, a - 0.04)))
    n.crossVectors(ahead, about).normalize()
    if (n.y * Math.sin(a) + n.z * Math.cos(a) < 0) n.negate()
    hide.corner(p.x, p.y, p.z, n, BODY, [wrapped(px), p.y])
  }
  hide.weave(rings, round, first)
  for (const end of [0, 1]) {
    const px = end ? to : from, [, back, , belly] = lineAt(px), rim = first + end * rings * (round + 1), tip = hide.count
    hide.corner(px + (end ? 4 : -4), (back + belly) / 2, 0, v3(end ? 1 : -1, 0, 0), BODY, [end ? wrapped(px) : px, (back + belly) / 2])
    for (let k = 0; k < round; k++) hide.index.push(tip, rim + k, rim + k + 1)
  }
}

function limb(hide, path, side, round, { kind = TOE, seen }) {
  const first = hide.count
  path.forEach(([px, py, r, z], i) => {
    const before = path[Math.max(i - 1, 0)], after = path[Math.min(i + 1, path.length - 1)], way = v3((after[0] - before[0]) * METRES, (before[1] - after[1]) * METRES, after[3] - before[3]).normalize(), out = v3(0, 0, 1).addScaledVector(way, -way.z).normalize(), over = v3().crossVectors(out, way)
    for (let k = 0; k <= round; k++) {
      const a = TAU * k / round, n = out.clone().multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a)), x = px + n.x * r, y = py - n.y * r
      hide.corner(x, y, side * (z + n.z * r * METRES), v3(n.x, n.y, side * n.z), kind, seen(i / (path.length - 1), Math.sin(a), k / round))
    }
  })
  hide.weave(path.length - 1, round, first)
}
const eased = (points, count) => {
  const place = new THREE.CatmullRomCurve3(points.map(p => v3(p[0], p[1], p[3] / METRES))), girth = new THREE.CatmullRomCurve3(points.map((p, i) => v3(i, p[2], 0)))
  return Array.from({ length: count + 1 }, (_, i) => { const f = i / count, p = place.getPoint(f); return [p.x, p.y, girth.getPoint(f).y, p.z * METRES] })
}
const LEGS = [
  { path: [[1612, 346, 46, 0.055], [1574, 362, 39, 0.145], [1560, 385, 33, 0.195], [1592, 410, 28, 0.222], [1635, 435, 20, 0.236], [1664, 452, 15, 0.242], [1684, 462, 11, 0.246]], toes: [-0.62, -0.25, 0.10, 0.45, 0.85], long: 74, strip: [[1668, 452], [1734, 463]], claw: [1748, 466] },
  { path: [[1096, 335, 58, 0.040], [1138, 325, 46, 0.140], [1146, 345, 41, 0.190], [1112, 384, 34, 0.222], [1086, 420, 26, 0.236], [1096, 446, 19, 0.244], [1140, 456, 15, 0.256], [1172, 462, 11, 0.262]], toes: [-0.40, -0.06, 0.28, 0.66], long: 92, strip: [[1150, 448], [1222, 456]], claw: [1235, 460] },
]
function legs(hide, fine) {
  for (const { path, toes, long, strip, claw } of LEGS) for (const side of [1, -1]) {
    const bones = eased(path, fine ? 40 : 12), reach = [0]
    for (let i = 1; i < bones.length; i++) reach.push(reach[i - 1] + Math.hypot((bones[i][0] - bones[i - 1][0]) * METRES, (bones[i][1] - bones[i - 1][1]) * METRES, bones[i][3] - bones[i - 1][3]))
    limb(hide, bones, side, fine ? 28 : 10, { kind: SHANK, seen: (s, n, a) => [2 * Math.PI * 0.05 * a, reach[Math.round(s * (reach.length - 1))]] })
    const [fx, , , fz] = path.at(-1)
    toes.forEach((a, i) => {
      const reach = long * (1 - 0.12 * Math.abs(i - 1.6)), at = (s, lift, r) => [fx - 14 + reach * s * Math.cos(a), SOLE - r - lift, r, fz + reach * s * Math.sin(a) * METRES]
      limb(hide, [at(0, 3, 10), at(0.25, 4, 9.5), at(0.45, 1, 7.4), at(0.6, 2, 7.6), at(0.78, 0, 5.8), at(0.92, 0, 5.4), at(1, 0, 3.6)], side, fine ? 12 : 6, { seen: (s, n) => [lerp(strip[0][0], strip[1][0], s), lerp(strip[0][1], strip[1][1], s) - 6 * n] })
      if (fine) limb(hide, [at(0.95, 1, 4.2), at(1.06, 3, 3.8), at(1.16, 2, 2.6), at(1.25, -3, 0.4)], side, 8, { seen: () => claw })
    })
  }
}
export function growGator(fine = true) {
  const hide = new Hide()
  trunk(hide, fine ? 620 : 170, fine ? 112 : 36)
  legs(hide, fine)
  return hide.build()
}

const SEEN = /* glsl */`
  uniform sampler2D uWhole, uHead, uBelly, uFlank;
  float side_, top_, under_, face_, eye_, front_;
  vec3 fromSide_(vec2 p) {
    vec3 far = texture2D(uWhole, vec2(p.x / 2172.0, 1.0 - clamp(p.y - 215.0, 1.0, 258.0) / 728.0)).rgb;
    if (face_ <= 0.0) return far;
    vec2 q = vec2((p.x - 2143.0) / 0.336 + 1513.0, (p.y - ${EYE.y.toFixed(1)}) / 0.336 + 262.0);
    return mix(far, texture2D(uHead, vec2(q.x / 1536.0, 1.0 - clamp(q.y - 130.0, 2.0, 632.0) / 1540.0)).rgb, face_);
  }
  vec3 fromTop_(vec2 x, float z) {
    vec3 far = texture2D(uWhole, vec2(x.x / 2172.0, 1.0 - clamp(z / ${(METRES * 1.41).toFixed(6)} + 117.0, 1.0, 234.0) / 728.0 - 490.0 / 728.0)).rgb;
    if (face_ <= 0.0) return far;
    return mix(far, texture2D(uHead, vec2(x.y / 1536.0, 1.0 - (638.0 + clamp(z / ${(METRES * 0.357).toFixed(6)} + 450.0, 2.0, 900.0)) / 1540.0)).rgb, face_);
  }
  vec3 hideAt_(vec2 p, vec2 x, float z) {
    if (vSeen.z > 1.5) {
      vec3 scale = texture2D(uFlank, p * 4.4).rgb;
      return mix(vec3(dot(scale, vec3(0.333))), scale, 0.55) * vec3(1.75, 1.66, 1.66) * mix(0.42, 1.2, smoothstep(0.03, 0.20, dot(scale, vec3(0.333))));
    }
    if (vSeen.z > 0.5) return texture2D(uWhole, vec2(clamp(p.x - 1040.0, 1.0, 738.0) / 2172.0, 1.0 - (264.0 + clamp(p.y - 260.0, 1.0, 218.0)) / 728.0)).rgb;
    vec2 round_ = vec2(2122.0 - 0.75 * abs(z) / ${METRES}, p.y);
    vec3 beside = front_ < 1.0 ? fromSide_(p) : vec3(0.0);
    if (front_ > 0.0) beside = mix(beside, fromSide_(round_), front_);
    return beside * side_ + (top_ > 0.0 ? fromTop_(x, z) * top_ : vec3(0.0)) + (under_ > 0.0 ? texture2D(uBelly, vec2(z, p.x * ${METRES}) * 4.2).rgb * mix(vec3(0.62, 0.55, 0.43), vec3(0.72, 0.67, 0.56), face_) * under_ : vec3(0.0));
  }`
const HIDE = /* glsl */`
  vec3 facing_ = normalize(vFacing);
  float body_ = 1.0 - step(0.5, vSeen.z);
  face_ = smoothstep(1690.0, 1760.0, vSeen.x) * body_;
  vec2 toEye_ = (vSeen.xy - vec2(${EYE.x.toFixed(1)}, ${EYE.y.toFixed(1)})) / vec2(11.0, 8.6);
  eye_ = body_ * (1.0 - smoothstep(0.80, 1.0, length(toEye_))) * step(0.03, abs(vOwn.z));
  float ring_ = body_ * (1.0 - smoothstep(1.4, 2.4, length(toEye_)));
  top_ = smoothstep(0.50, 0.74, facing_.y + 0.10 * (1.0 - face_)) * (1.0 - ring_ * smoothstep(0.03, 0.05, abs(vOwn.z)));
  under_ = smoothstep(mix(0.32, 0.55, face_), mix(0.72, 0.9, face_), -facing_.y) * (1.0 - top_);
  side_ = 1.0 - top_ - under_;
  front_ = face_ * smoothstep(0.62, 0.86, facing_.x);
  vec3 tone_ = hideAt_(vSeen.xy, vOver, vOwn.z);
  float height_ = dot(tone_, vec3(0.333)), above_ = facing_.y;
  vec2 skin_ = vec2(vOwn.x, vOwn.y + vOwn.z);
  {
    float fine_ = smooth_(skin_ * 130.0), broad_ = cloudy_(skin_ * vec2(5.0, 4.0));
    diffuseColor.rgb = tone_ * mix(vec3(0.80, 0.80, 0.80), vec3(0.95, 0.90, 0.80), side_ * smoothstep(0.1, 0.4, height_)) * (0.80 + 0.35 * broad_);
    vec2 plot_ = vec2(vSeen.x * ${METRES}, vOwn.z) * 95.0, leaf_ = floor(plot_), jitter_ = 0.5 + 0.44 * (vec2(hash_(leaf_ + 3.0), hash_(leaf_ + 8.0)) - 0.5);
    float weed_ = step(0.62, hash_(leaf_)) * smoothstep(0.27, 0.20, length(fract(plot_) - jitter_)) * smoothstep(0.54, 0.70, smooth_(vOwn.xz * 7.0 + 3.0)) * smoothstep(0.45, 0.75, above_) * uWet * body_ * (1.0 - eye_);
    diffuseColor.rgb *= mix(1.0, 0.58, uWet);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.21, 0.035) * (0.8 + 0.4 * hash_(leaf_ + 5.0)), weed_);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.120, 0.092, 0.060) * (0.7 + 0.6 * fine_), (1.0 - uWet) * (1.0 - eye_) * 0.42 * smoothstep(0.50, 0.85, broad_ + 0.45 * smoothstep(-0.02, -0.12, vOwn.y)));
  }`
const EMBOSSED = /* glsl */`
  {
    float deep_ = 0.0075 * (1.0 - eye_) * mix(0.9, 0.36, face_);
    if (vSeen.z > 1.5) deep_ *= 1.3;
    vec2 px_ = dFdx(vSeen.xy), py_ = dFdy(vSeen.xy), ox_ = dFdx(vOver), oy_ = dFdy(vOver);
    vec2 slope_ = deep_ * vec2(dot(hideAt_(vSeen.xy + px_, vOver + ox_, vOwn.z + dFdx(vOwn.z)), vec3(0.333)) - height_, dot(hideAt_(vSeen.xy + py_, vOver + oy_, vOwn.z + dFdy(vOwn.z)), vec3(0.333)) - height_);
    vec3 sx_ = dFdx(-vViewPosition), sy_ = dFdy(-vViewPosition), r1_ = cross(sy_, normal), r2_ = cross(normal, sx_);
    float det_ = dot(sx_, r1_);
    normal = normalize(abs(det_) * normal - sign(det_) * (slope_.x * r1_ + slope_.y * r2_));
  }`

const picture = (name, repeats) => {
  const texture = new THREE.TextureLoader().load(`./swamp/${name}.webp`)
  if (repeats) texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return { value: Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }) }
}
let pictures

/** `wet` hide shines and carries duckweed; dry hide is dull with mud */
export function hide(swim, wet) {
  pictures ??= { uWhole: picture('gator'), uHead: picture('gator-head'), uBelly: picture('belly', true), uFlank: picture('flank', true) }
  const material = new THREE.MeshStandardMaterial({ roughness: 0.5, shadowSide: THREE.FrontSide })
  material.customProgramCacheKey = () => 'swamp gator'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uSwim: swim, uWet: { value: wet }, ...pictures })
    const varyings = 'varying vec3 vOwn, vFacing, vSeen;\nvarying vec2 vOver;'
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 seen;\nattribute vec2 over;\nuniform vec4 uSwim;\n${varyings}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position; vFacing = normal; vSeen = seen; vOver = over;\nfloat along_ = max(0.10 - position.x, 0.0), wag_ = sin(uSwim.x - along_ * 2.4) * uSwim.y * along_ * along_ * 0.13 + uSwim.z * along_ * along_ * 0.10;\ntransformed.z += wag_;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uWet;\n${varyings}\n${NOISE_GLSL}\n${SEEN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${HIDE}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.80, 0.32, uWet * (0.65 + 0.35 * smooth_(skin_ * 22.0))), 0.05, eye_);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${EMBOSSED}`)
  }
  return material
}
