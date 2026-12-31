import * as THREE from 'three'
import { chance } from './swamp-land.js'
import { Shape } from './swamp-plants.js'
import { NOISE_GLSL } from './swamp-sky.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 2 * Math.PI, v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const LONG = 2.9
const FORWARD = 0.36

/** from snout to tail: half its width, how far it rises above and hangs below its middle line, and how square its section is */
const OUTLINE = [
  [0, 0.001, 0.001, 0.001, 1], [0.0012, 0.034, 0.014, 0.011, 0.95], [0.006, 0.064, 0.030, 0.020, 0.8], [0.016, 0.083, 0.040, 0.027, 0.7], [0.032, 0.088, 0.036, 0.030, 0.65], [0.052, 0.083, 0.033, 0.033, 0.62], [0.075, 0.091, 0.036, 0.038, 0.62], [0.098, 0.112, 0.046, 0.046, 0.62],
  [0.118, 0.132, 0.062, 0.066, 0.66], [0.138, 0.144, 0.070, 0.082, 0.74], [0.156, 0.140, 0.070, 0.090, 0.86], [0.18, 0.130, 0.076, 0.084, 0.95], [0.215, 0.152, 0.092, 0.095, 0.95], [0.26, 0.182, 0.110, 0.108, 0.92], [0.33, 0.232, 0.126, 0.126, 0.88],
  [0.40, 0.246, 0.130, 0.130, 0.86], [0.46, 0.212, 0.124, 0.118, 0.88], [0.51, 0.158, 0.114, 0.100, 0.92], [0.57, 0.118, 0.106, 0.088, 0.95], [0.66, 0.084, 0.096, 0.076, 1], [0.77, 0.052, 0.080, 0.062, 1], [0.88, 0.028, 0.058, 0.044, 1], [0.96, 0.012, 0.032, 0.024, 1], [1, 0.003, 0.006, 0.006, 1],
]
function outline(t) {
  let k = 1
  while (k < OUTLINE.length - 2 && OUTLINE[k][0] < t) k++
  const [a, b] = [OUTLINE[k - 1], OUTLINE[k]], before = OUTLINE[Math.max(k - 2, 0)], after = OUTLINE[Math.min(k + 1, OUTLINE.length - 1)], span = b[0] - a[0], f = clamp((t - a[0]) / span, 0, 1), f2 = f * f, f3 = f2 * f
  return [1, 2, 3, 4].map(i => {
    const rise = (b[i] - a[i]) / span, tangent = (from, to) => { const other = (to[i] - from[i]) / Math.max(to[0] - from[0], 1e-6); return Math.sign(rise) === Math.sign(other) ? Math.sign(rise) * Math.min(Math.abs(other), 2 * Math.abs(rise)) : 0 }
    return (2 * f3 - 3 * f2 + 1) * a[i] + (f3 - 2 * f2 + f) * span * tangent(before, b) + (-2 * f3 + 3 * f2) * b[i] + (f3 - f2) * span * tangent(a, after)
  })
}
const EYE = { t: 0.112, z: 0.060, y: 0.071 }, bump = (d, w) => Math.exp(-((d / w) ** 2))
/** the line where the jaws close, dipping and rising along the snout and curling up behind the eye */
const lips = t => -0.004 + 0.007 * Math.sin(t * 118 + 0.6) * smoothstep(t, 0.008, 0.03) - 0.010 * smoothstep(t, 0.06, 0.09) + 0.022 * smoothstep(t, 0.108, 0.134)

/** the horny plates of the back: rows of keeled squares that draw together into two crests along the tail and then one */
function armour(t, z, wide) {
  const from = smoothstep(t, 0.150, 0.165), tail = smoothstep(t, 0.50, 0.60), single = smoothstep(t, 0.735, 0.775), rows = lerp(43, 40, tail) * t, row = Math.floor(rows), along = rows - row
  if (!from || t > 0.985) return 0
  const nape = t < 0.225, across = z / Math.max(wide, 0.01), columns = nape ? 3.0 : lerp(4.6, 2.4, tail), u = across * columns + (nape ? 0.5 : 0.5) * (1 - single), column = Math.abs(u - Math.round(u)), index = Math.abs(Math.round(u) - 0.5 * (1 - single))
  const shell = clamp((0.44 - column) / 0.10, 0, 1) * clamp(along / 0.10, 0, 1) * clamp((1 - along) / 0.09, 0, 1), keel = Math.max(1 - 2.9 * column, 0) ** 1.2 * smoothstep(along, 0.0, 0.72) * clamp((1 - along) / 0.12, 0, 1)
  const crest = tail * (single ? 1 : index < 1 ? 1 : 0), edge = 1 - smoothstep(Math.abs(across), lerp(0.70, 0.86, tail), 0.97), gap = nape ? smoothstep(Math.sin((t - 0.165) * 105), -0.55, -0.1) : 1, varied = 0.85 + 0.3 * Math.abs(Math.sin(row * 12.9898 + index * 78.233))
  return from * edge * gap * varied * (0.0055 * shell * (1 - 0.6 * tail) + keel * lerp(0.0135, 0.040 * crest * (1 - 0.35 * smoothstep(t, 0.80, 0.98)) + 0.004, tail))
}

function skinAt(t, a) {
  const [wide, up, down, square] = outline(t), c = Math.cos(a), s = Math.sin(a), z0 = wide * Math.sign(c) * Math.abs(c) ** square, over = s > 0
  let y = over ? up * s ** square : -down * (-s) ** (square * 0.9), z = z0
  const head = 1 - smoothstep(t, 0.135, 0.16), side = Math.sign(z) || 1, ridge = Math.abs(z)
  if (head) {
    if (over) {
      y += head * (0.026 * bump(t - EYE.t, 0.0125) * bump(ridge - EYE.z, 0.026) + 0.012 * bump(t - 0.0125, 0.0062) * bump(ridge - 0.018, 0.019) - 0.010 * bump(t - 0.0125, 0.0026) * bump(ridge - 0.021, 0.0075))
      y += head * (0.0055 * bump(ridge - 0.040, 0.012) * smoothstep(t, 0.03, 0.05) * (1 - smoothstep(t, 0.085, 0.10)) - 0.007 * bump(z, 0.026) * bump(t - 0.10, 0.016) + 0.004 * smoothstep(t, 0.120, 0.128) * bump(ridge - 0.072, 0.014))
    }
    const jaw = bump(y - lips(t), 0.0042) * smoothstep(Math.abs(c), 0.35, 0.7) * smoothstep(t, 0.002, 0.008) * (1 - smoothstep(t, 0.126, 0.134))
    z -= side * 0.0085 * jaw
    if (y < lips(t)) z -= side * 0.006 * head * (1 - smoothstep(t, 0.09, 0.13)) * smoothstep(Math.abs(c), 0.3, 0.8)
    if (!over) y -= 0.0
  }
  const trunk = smoothstep(t, 0.15, 0.2) * (1 - smoothstep(t, 0.50, 0.58)), flank = 1 - Math.abs(s)
  z += side * trunk * flank * 0.007 * (Math.sin(t * 260 + 3 * Math.sin(9 * s)) * 0.5 + Math.sin(t * 97 + 5 * s))
  if (over) y += armour(t, z, wide)
  return v3(LONG * (FORWARD - t), y, z)
}

function loftGator(shape, rings, round) {
  const n = v3(), stations = Array.from({ length: rings + 1 }, (_, i) => { const f = i / rings; return f < 0.34 ? 0.165 * (f / 0.34) ** 1.15 : 0.165 + 0.835 * ((f - 0.34) / 0.66) })
  let girth = 0
  for (let i = 0; i <= rings; i++) {
    const t = stations[i]
    girth = outline(t)[0]
    for (let k = 0; k <= round; k++) {
      const a = TAU * k / round - Math.PI / 2, at = skinAt(t, a), e = Math.min(0.0011, 1 - t || 0.0011), along = skinAt(Math.min(t + e, 1), a).sub(skinAt(Math.max(t - e, 0), a)), about = skinAt(t, a + 0.035).sub(skinAt(t, a - 0.035))
      n.crossVectors(along, about).normalize()
      if (n.y * Math.sin(a) + n.z * Math.cos(a) < 0) n.negate()
      shape.corner(at, n, (k / round - 0.5) * 2.6 * (girth + 0.05), t, Math.sin(a), t)
      if (i && k) { const o = i * (round + 1) + k; shape.index.push(o - round - 2, o - round - 1, o - 1, o - round - 1, o, o - 1) }
    }
  }
}

const LEGS = [
  { x: 0.30, wide: 0.150, out: [[0, -0.035, 0.05], [-0.045, -0.030, 0.105], [-0.095, -0.045, 0.165], [-0.040, -0.095, 0.205], [0.015, -0.123, 0.222]], thick: [0.066, 0.060, 0.044, 0.034, 0.029], toes: 5, reach: 0.085, spread: 0.40 },
  { x: -0.40, wide: 0.150, out: [[0, -0.02, 0.03], [0.075, -0.015, 0.115], [0.115, -0.040, 0.185], [0.020, -0.095, 0.215], [-0.050, -0.122, 0.225], [0.010, -0.128, 0.240]], thick: [0.098, 0.088, 0.066, 0.044, 0.034, 0.032], toes: 4, reach: 0.125, spread: 0.30 },
]
function limbs(shape, claws, sides) {
  for (const { x, wide, out, thick, toes, reach, spread } of LEGS) for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3(out.map(([dx, y, z]) => v3(x + dx, y, side * (wide * 0.55 + z)))), steps = 16, path = curve.getPoints(steps), widths = new THREE.CatmullRomCurve3(thick.map((r, i) => v3(i, r, 0))).getPoints(steps).map(p => p.y), first = shape.count
    shape.tube(path, widths, sides, { around: 2.2 * thick[1] * 2.6, along: 1, flutes: a => 1 + 0.06 * Math.sin(2 * a) })
    for (let o = first; o < shape.count; o++) { shape.uv[2 * o + 1] = 2 + shape.uv[2 * o + 1]; shape.sway[2 * o] = 0.45 }
    const foot = path.at(-1)
    for (let toe = 0; toe < toes; toe++) {
      const a = side * (0.05 + spread * (toe - 0.8)), way = v3(Math.cos(a), 0, Math.sin(a)), long = reach * (1 - 0.13 * Math.abs(toe - 1.6)), at = s => foot.clone().addScaledVector(way, long * s), from = shape.count
      shape.tube([at(0).setY(foot.y + 0.004), at(0.35).setY(foot.y + 0.007), at(0.7).setY(foot.y - 0.001), at(1).setY(foot.y - 0.006)], [0.019, 0.0145, 0.0125, 0.008], 9, { around: 0.12, along: 1 })
      for (let o = from; o < shape.count; o++) { shape.uv[2 * o + 1] = 2.4 + shape.uv[2 * o + 1]; shape.sway[2 * o] = 0.45 }
      claws.tube([at(0.95).setY(foot.y - 0.003), at(1.12).setY(foot.y - 0.003), at(1.26).setY(foot.y - 0.016)], [0.0068, 0.0048, 0.0006], 7)
    }
  }
}

export function growGator(fine = true) {
  const body = new Shape(), horn = new Shape(), teeth = new Shape(), eyes = new Shape(), random = chance(19)
  loftGator(body, fine ? 560 : 170, fine ? 112 : 40)
  limbs(body, horn, fine ? 22 : 10)
  for (const side of [-1, 1]) {
    if (fine) for (let k = 0; k < 17; k++) {
      const t = 0.012 + 0.0058 * k, [wide] = outline(t), y = lips(t), big = [3, 4, 9, 10].includes(k) ? 1.5 : 0.75 + 0.4 * random(), z = side * (wide * 0.985 - 0.0035), at = v3(LONG * (FORWARD - t) + 0.004 * (random() - 0.5), y + 0.0075, z - side * 0.001)
      teeth.tube([at, at.clone().add(v3(0.001, -0.0095 * big, side * 0.0010)), at.clone().add(v3(0.0005, -0.0165 * big, side * 0.0002))], [0.0029 * big, 0.0023 * big, 0.0003], 7)
    }
    const c = v3(LONG * (FORWARD - EYE.t), EYE.y - 0.002, side * (EYE.z + 0.009)), look = v3(0.30, 0.16, side).normalize(), aside = v3().crossVectors(look, v3(0, 1, 0)).normalize(), high = v3().crossVectors(aside, look), n = v3()
    const rings = 9, round = 18, first = eyes.count
    for (let i = 0; i <= rings; i++) for (let k = 0; k <= round; k++) {
      const polar = 0.5 * Math.PI * 1.15 * i / rings, a = TAU * k / round
      n.copy(look).multiplyScalar(Math.cos(polar)).addScaledVector(aside, Math.sin(polar) * Math.cos(a)).addScaledVector(high, Math.sin(polar) * Math.sin(a))
      eyes.corner(c.clone().addScaledVector(n, 0.0165), n, Math.sin(polar) * Math.cos(a), Math.sin(polar) * Math.sin(a))
      if (i && k) { const o = first + i * (round + 1) + k; eyes.index.push(o - round - 2, o - round - 1, o - 1, o - round - 1, o, o - 1) }
    }
    for (const lid of [1, -1]) {
      const path = Array.from({ length: 11 }, (_, i) => { const a = Math.PI * i / 10, open = lid > 0 ? 0.62 : 0.50; return c.clone().addScaledVector(aside, 0.0185 * Math.cos(a)).addScaledVector(high, lid * 0.0185 * open * Math.sin(a)).addScaledVector(look, 0.0165 * Math.sqrt(Math.max(1 - Math.cos(a) ** 2 - (open * Math.sin(a)) ** 2, 0.02))) }), from = body.count
      body.tube(path, path.map((_, i) => 0.0026 + 0.0030 * Math.sin(Math.PI * i / 10)), 8, { around: 0.03, along: 1 })
      for (let o = from; o < body.count; o++) { body.uv[2 * o] = 1.5 * body.position[3 * o + 2] + body.position[3 * o + 1]; body.uv[2 * o + 1] = FORWARD - body.position[3 * o] / LONG; body.sway[2 * o] = 0.8 }
    }
  }
  return [body.build(), eyes.build(), horn.build(), ...fine ? [teeth.build()] : []]
}

const SCALED = /* glsl */`
  uniform sampler2D uFlank, uBelly, uBack;
  /** how the skin is shared out: plated back, belly, and the smoother head */
  vec3 shares_() {
    float body = step(vSkin.y, 1.5), t = vSkin.y;
    return vec3(body * smoothstep(0.30, 0.55, vHide.x) * smoothstep(0.155, 0.175, t), body * smoothstep(0.05, -0.45, vHide.x) * smoothstep(0.10, 0.16, t), body * (1.0 - smoothstep(0.112, 0.155, t)));
  }
  vec3 skinAt_(vec2 p, vec3 shares) {
    float legs = step(1.5, vSkin.y);
    vec3 flank = texture2D(uFlank, p * mix(3.7, 6.5, legs)).rgb, belly = texture2D(uBelly, p.yx * 4.2).rgb, back = texture2D(uBack, p * 2.9).rgb, head = texture2D(uBack, p * 4.4 + 0.3).rgb;
    vec3 c = mix(flank * vec3(0.74, 0.76, 0.86), back * vec3(0.50, 0.60, 0.70), shares.x);
    c = mix(c, belly * vec3(0.52, 0.46, 0.36), shares.y);
    return mix(c, head * vec3(0.46, 0.55, 0.64), shares.z);
  }
  float relief_(vec2 p, vec3 shares) { return sqrt(dot(skinAt_(p, shares), vec3(0.34))) * mix(0.0085, 0.0034, max(shares.y, shares.z)); }`
const HIDE = /* glsl */`
  vec2 skin_ = vec2(vSkin.x, vSkin.y < 1.5 ? vSkin.y * ${LONG.toFixed(1)} : vSkin.y);
  vec3 shares_v = shares_();
  float t_ = vSkin.y, above_ = vHide.x, body_ = step(t_, 1.5), height_ = relief_(skin_, shares_v);
  {
    float fine_ = smooth_(skin_ * 130.0), broad_ = cloudy_(skin_ * vec2(5.0, 4.0)), head_ = shares_v.z;
    diffuseColor.rgb = skinAt_(skin_, shares_v) * (0.62 + 0.55 * broad_);
    float bands_ = smoothstep(0.55, 0.80, 0.5 + 0.5 * sin(t_ * 88.0 + 2.4 * broad_)) * smoothstep(0.20, 0.45, t_) * (1.0 - smoothstep(0.65, 0.92, above_)) * body_;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(2.6, 2.3, 1.7) + vec3(0.02, 0.016, 0.006), 0.6 * bands_);
    float line_ = vOwn.y - (-0.004 + 0.007 * sin(t_ * 118.0 + 0.6) * smoothstep(0.008, 0.03, t_) - 0.010 * smoothstep(0.06, 0.09, t_) + 0.022 * smoothstep(0.108, 0.134, t_));
    float jaw_ = head_ * smoothstep(0.020, -0.004, line_ + 0.010 * (broad_ - 0.5)), spots_ = smoothstep(0.50, 0.66, smooth_(skin_ * vec2(120.0, 95.0)) * 0.6 + smooth_(skin_ * 38.0) * 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.33, 0.265, 0.13), vec3(0.42, 0.37, 0.24), fine_) * (1.0 - 0.85 * spots_ * smoothstep(-0.075, 0.012, line_)), 0.85 * jaw_);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.13, 0.085), 0.42 * head_ * (1.0 - jaw_) * smoothstep(0.66, 0.82, smooth_(skin_ * vec2(430.0, 380.0))) * smoothstep(0.30, 0.65, broad_));
    diffuseColor.rgb *= 1.0 - 0.9 * head_ * exp(-line_ * line_ / 0.0000075) * (1.0 - smoothstep(0.124, 0.134, t_)) * smoothstep(0.030, 0.055, abs(vOwn.z) + 0.03 * step(t_, 0.02));
    diffuseColor.rgb *= 1.0 - 0.95 * head_ * smoothstep(0.0085, 0.0045, length(vec2((t_ - 0.0125) * ${LONG.toFixed(1)}, abs(vOwn.z) - 0.021))) * step(0.0, vOwn.y);
    vec2 plot_ = skin_ * 105.0, leaf_ = floor(plot_);
    float weed_ = step(0.74, hash_(leaf_)) * smoothstep(0.40, 0.32, length(fract(plot_) - 0.5 + 0.2 * (vec2(hash_(leaf_ + 3.0), hash_(leaf_ + 8.0)) - 0.5))) * smoothstep(0.56, 0.70, smooth_(skin_ * 9.0 + 3.0)) * smoothstep(0.25, 0.6, above_) * uWet * body_;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.18, 0.035), weed_);
    diffuseColor.rgb *= mix(1.0, 0.66, uWet);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.080, 0.052) * (0.7 + 0.6 * fine_), (1.0 - uWet) * 0.34 * smoothstep(0.45, 0.80, broad_ + 0.40 * smoothstep(0.1, -0.5, above_)));
  }`
const EMBOSSED = /* glsl */`
  {
    vec2 px_ = dFdx(skin_), py_ = dFdy(skin_);
    vec2 slope_ = vec2(relief_(skin_ + px_, shares_v) - height_, relief_(skin_ + py_, shares_v) - height_) * 1.5;
    vec3 sx_ = dFdx(-vViewPosition), sy_ = dFdy(-vViewPosition), r1_ = cross(sy_, normal), r2_ = cross(normal, sx_);
    float det_ = dot(sx_, r1_);
    normal = normalize(abs(det_) * normal - sign(det_) * (slope_.x * r1_ + slope_.y * r2_));
  }`

const picture = name => {
  const texture = new THREE.TextureLoader().load(`./swamp/${name}.webp`)
  return Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })
}
let pictures

/** `wet` hide shines and carries duckweed; dry hide is dull with mud */
export function hide(swim, wet) {
  pictures ??= { uFlank: { value: picture('flank') }, uBelly: { value: picture('belly') }, uBack: { value: picture('back') } }
  const material = new THREE.MeshStandardMaterial({ roughness: 0.5, shadowSide: THREE.FrontSide })
  material.customProgramCacheKey = () => 'swamp gator'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uSwim: swim, uWet: { value: wet }, ...pictures })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 sway;\nuniform vec4 uSwim;\nvarying vec3 vOwn;\nvarying vec2 vSkin, vHide;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;\nvSkin = uv;\nvHide = sway;\nfloat along_ = max(0.10 - position.x, 0.0), wag_ = sin(uSwim.x - along_ * 2.4) * uSwim.y * along_ * along_ * 0.13 + uSwim.z * along_ * along_ * 0.10;\ntransformed.z += wag_;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uWet;\nvarying vec3 vOwn;\nvarying vec2 vSkin, vHide;\n${NOISE_GLSL}\n${SCALED}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${HIDE}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.78, 0.30, uWet * (0.65 + 0.35 * smooth_(skin_ * 22.0)));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${EMBOSSED}`)
  }
  return material
}

/** gold flecked eyes with an upright slit */
export function gatorEye() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.06 })
  material.customProgramCacheKey = () => 'swamp gator eye'
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vIris;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIris = uv;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vIris;\n${NOISE_GLSL}`).replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      float r_ = length(vIris), a_ = atan(vIris.y, vIris.x), slit_ = abs(vIris.x) / (0.12 * sqrt(max(1.0 - vIris.y * vIris.y / 0.62, 0.0)) + 1e-3);
      vec3 iris_ = mix(vec3(0.115, 0.078, 0.018), vec3(0.042, 0.034, 0.011), smooth_(vec2(a_ * 14.0, r_ * 5.0))) * (1.0 - 0.75 * smoothstep(0.55, 0.92, r_));
      diffuseColor.rgb = mix(vec3(0.003), iris_, smoothstep(0.8, 1.1, slit_));`)
  }
  return material
}
