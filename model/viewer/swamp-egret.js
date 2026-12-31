import * as THREE from 'three'
import { chance } from './swamp-land.js'
import { NECK, SPREAD, STANDS, TRUNK } from './swamp-egret-form.js'
import { SUNWARD } from './swamp-sky.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 2 * Math.PI, v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const SHEET = [1536, 1876], CLOSE = [1536, 1024], EYE = [568, 317]
const BODY = 0, TUFT = 1, LEG = 2, PLUME = 3, WATERY = 4

/** each pose is drawn from its own picture: metres per point, the point at the origin, where it lies on the sheet, and the turn that carries it onto the close picture of the head */
const UPRIGHT = { outlines: [STANDS], metres: 0.000685, from: [420, 610.2], down: 0, eye: [715, 88], turn: [3.27724, -0.19561] }
const GLIDING = { outlines: [TRUNK, NECK], metres: 0.000712, from: [880, 500], down: 1216, eye: [1245, 383], turn: [3.40796, 0.04314] }

const toHead = ({ eye, turn }, x, y) => [EYE[0] + (x - eye[0]) * turn[0] - (y - eye[1]) * turn[1], EYE[1] + (x - eye[0]) * turn[1] + (y - eye[1]) * turn[0]]
const feathered = (x, y) => !(x > 470 && y > 255 && y < 402 || x > 745 && y < 445 || x > 960)

class Coat {
  constructor(pose) { Object.assign(this, { pose, position: [], normal: [], uv: [], close: [], lay: [], index: [] }) }
  get count() { return this.position.length / 3 }
  /** `x` and `y` are picture points and `z` is metres; the colour comes from `seen` when that is another point */
  corner(x, y, z, n, kind, a, b, head = 0, seen = [x, y]) {
    const { metres, from, down } = this.pose, [hx, hy] = toHead(this.pose, ...seen)
    this.position.push((x - from[0]) * metres, (from[1] - y) * metres, z)
    this.normal.push(n.x, n.y, n.z)
    this.uv.push(seen[0] / SHEET[0], 1 - (seen[1] + down) / SHEET[1])
    this.close.push(hx / CLOSE[0], 1 - hy / CLOSE[1], head)
    this.lay.push(kind, a, b)
  }
  weave(rows, columns, first) {
    for (let i = 0; i < rows; i++) for (let k = 0; k < columns; k++) { const o = first + i * (columns + 1) + k; this.index.push(o, o + columns + 1, o + 1, o + 1, o + columns + 1, o + columns + 2) }
  }
  build() {
    facing(this)
    const geometry = new THREE.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['close', 3], ['lay', 3]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size))
    geometry.setIndex(this.index)
    return geometry
  }
}

function facing({ position, normal, index }) {
  const at = o => v3(position[3 * o], position[3 * o + 1], position[3 * o + 2])
  for (let k = 0; k < index.length; k += 3) {
    const [a, b, c] = index.slice(k, k + 3), from = at(a), face = at(b).sub(from).cross(at(c).sub(from))
    let agrees = 0
    for (const o of [a, b, c]) agrees += face.x * normal[3 * o] + face.y * normal[3 * o + 1] + face.z * normal[3 * o + 2]
    if (agrees < 0) [index[k + 1], index[k + 2]] = [c, b]
  }
}

/** a point on the outline swept round: `s` counts stations, `a` turns from the bird's right side over its back */
function skinOf(pose, outline) {
  const { metres } = pose, last = outline.length - 1, mixed = []
  let gone = [0]
  for (let i = 1; i <= last; i++) gone.push(gone[i - 1] + metres * Math.hypot(outline[i][0] - outline[i - 1][0], outline[i][1] - outline[i - 1][1]))
  const top = outline.findIndex(([x, y], i) => i > last / 2 && Math.hypot(x - pose.eye[0], y - pose.eye[1]) < 100 && toHead(pose, x, y)[0] > 440), headFrom = top < 0 ? Infinity : top
  const skin = (s, a) => {
    const i = clamp(Math.floor(s), 0, last - 1), f = s - i, p = outline[i], q = outline[i + 1]
    for (let k = 0; k < 6; k++) mixed[k] = lerp(p[k], q[k], f)
    const [x, y, wx, wy, high, wide] = mixed, c = Math.cos(a), n = Math.sin(a), ux = wy, uy = -wx, lean = clamp((p[4] - q[4]) / Math.max((gone[i + 1] - gone[i]) / metres, 1e-3), -0.35, i > last - 3 ? 2 : 0.35)
    const normal = v3(ux * n / high + wx * lean / high, -(uy * n / high + wy * lean / high), c / wide).normalize()
    return { x: x + ux * high * n, y: y + uy * high * n, z: metres * wide * c, high, wide, normal, way: v3(wx, -wy, 0), gone: lerp(gone[i], gone[i + 1], f), seen: [x + ux * high * n * 0.95, y + uy * high * n * 0.95], head: smoothstep(i + f, headFrom, headFrom + 6) }
  }
  return Object.assign(skin, { last, headFrom, outline })
}

function covered(coat, skin, round = 40) {
  const first = coat.count
  for (let i = 0; i <= skin.last; i++) for (let k = 0; k <= round; k++) { const p = skin(i, TAU * k / round); coat.corner(p.x, p.y, p.z, p.normal, BODY, p.z, p.gone, p.head, p.seen) }
  coat.weave(skin.last, round, first)
  for (const end of [0, skin.last]) {
    const p = skin(end, 0), rim = first + end * (round + 1), tip = coat.count, [x, y] = skin.outline[end], n = p.way.clone().multiplyScalar(end ? 1 : -1)
    coat.corner(x + 2 * n.x, y - 2 * n.y, 0, n, BODY, 0, p.gone, p.head, [x, y])
    for (let k = 0; k < round; k++) coat.index.push(tip, rim + k, rim + k + 1)
  }
}

const EYEBALL = 35
function eyes(coat, skin) {
  const { pose } = coat, scale = Math.hypot(...pose.turn), radius = EYEBALL / scale, onSkin = (x, y, side) => {
    let best = Infinity, z = 0
    for (let s = skin.headFrom; s < skin.last; s += 0.25) {
      const [ax, ay, wx, wy, high, wide] = skin.outline[Math.floor(s)], along = Math.abs((x - ax) * wx + (y - ay) * wy), across = ((x - ax) * wy - (y - ay) * wx) / high
      if (along < best) best = along, z = pose.metres * wide * Math.sqrt(Math.max(1 - across * across, 0))
    }
    return side * z
  }
  for (const side of [1, -1]) {
    const first = coat.count, flat = onSkin(...pose.eye, side), rings = 7, round = 28
    for (let i = 0; i <= rings; i++) for (let k = 0; k <= round; k++) {
      const r = i / rings, a = TAU * k / round, x = pose.eye[0] + radius * r * Math.cos(a), y = pose.eye[1] + radius * r * Math.sin(a), rim = onSkin(x, y, side), dome = radius * pose.metres * 0.42
      coat.corner(x, y, lerp(flat, rim, r) + side * (dome * Math.sqrt(1 - r * r * 0.999) - 0.0002), v3(0.75 * r * Math.cos(a), -0.75 * r * Math.sin(a), side).normalize(), WATERY, r, 0, 1)
    }
    coat.weave(rings, round, first)
  }
}

/** small loose feathers all over, rooted in the skin and combed back, so the outline is never a hard edge */
function tufts(coat, skin, count, random) {
  const { pose } = coat, flying = pose === GLIDING
  for (let n = 0; n < count; n++) {
    const s = 2 + (skin.last - 2) * (n + random()) / count, a = TAU * random(), root = skin(s, a), [hx, hy] = toHead(pose, root.x, root.y), onHead = s > skin.headFrom - 8
    if (onHead && !feathered(hx, hy) || !flying && root.high > 62 && Math.abs(root.normal.z) > 0.62) continue
    const slim = smoothstep(root.high, 30, 90), pit = flying ? slim * smoothstep(root.normal.y, 0.05, 0.3) * (1 - smoothstep(root.normal.y, 0.75, 0.95)) : 0, nape = onHead && hx < 420 && root.normal.y > 0.2 ? 1.5 : 1, bare = onHead ? smoothstep(hx, 380, 760) : 0
    const long = lerp(lerp(0.017, 0.007, bare) * nape, 0.034, slim) * (1 + 0.9 * pit) * (0.7 + 0.6 * random()), wide = long * lerp(0.62, 0.42, random()), rises = lerp(lerp(0.20, 0.10, bare), 0.15, slim) * (1 + 1.6 * pit) * (0.5 + random())
    const back = root.way.clone().multiplyScalar(-1).addScaledVector(root.normal, rises).addScaledVector(v3().crossVectors(root.way, root.normal), 0.5 * (random() - 0.5)).normalize(), across = v3().crossVectors(root.normal, back).normalize(), first = coat.count
    for (let i = 0; i <= 3; i++) for (const e of [-0.5, 0.5]) {
      const f = i / 3, reach = long * f / pose.metres, bow = -0.35 * rises * long * f * f - 0.0012
      const x = root.x + back.x * reach + (across.x * wide * e + root.normal.x * bow) / pose.metres, y = root.y - back.y * reach - (across.y * wide * e + root.normal.y * bow) / pose.metres
      coat.corner(x, y, root.z + back.z * long * f + across.z * wide * e + root.normal.z * bow, root.normal, TUFT, e + 0.5, f, root.head, root.seen)
    }
    coat.weave(3, 1, first)
  }
}

const PLUMES = { x: [18, 345], y: [560, 1408] }
function plumes(coat) {
  for (const [turned, z] of [[0, 0], [0.5, 0.012], [-0.5, -0.012], [1.05, 0.028], [-1.05, -0.028]]) {
    const first = coat.count, rows = 18, columns = 8, c = Math.cos(turned), n = Math.sin(turned)
    for (let i = 0; i <= rows; i++) for (let k = 0; k <= columns; k++) {
      const x = lerp(...PLUMES.x, k / columns), y = lerp(...PLUMES.y, i / rows), hinge = lerp(330, 205, smoothstep(i / rows, 0, 0.55)), away = Math.min(x - hinge, 0) * lerp(0.35, 0.75, i / rows)
      coat.corner(turned ? hinge + Math.max(x - hinge, 0) + away * c / 0.75 : x, y + 14 * Math.abs(n) * Math.sin(3 * k / columns), z - away * n * coat.pose.metres, v3(-0.55 * c, 0.35, n || 0.3).normalize(), PLUME, 0, 0, 0, [x, y])
    }
    coat.weave(rows, columns, first)
  }
}

function tail(coat) {
  const first = coat.count, rows = 10, columns = 12, root = [430, 507], { metres } = coat.pose, long = 0.185 / metres, wide = 0.165
  for (let i = 0; i <= rows; i++) for (let k = 0; k <= columns; k++) {
    const s = i / rows, across = k / columns - 0.5
    coat.corner(root[0] - long * (s - 0.18), root[1] + (0.004 + 0.022 * s * s + 0.10 * across * across * (0.4 + s)) / metres, wide * across, v3(0.05, 1, 0.6 * across).normalize(), PLUME, 0, 0, 0, [1024 + 512 * (1 - s), 512 + 512 * (k / columns) - coat.pose.down])
  }
  coat.weave(rows, columns, first)
}

function limb(coat, path, z, { seen = p => p, fine = 10 } = {}) {
  const first = coat.count, { metres } = coat.pose
  path.forEach(([x, y, r, dz = 0], i) => {
    const [bx, by, , bz = 0] = path[Math.max(i - 1, 0)], [cx, cy, , cz = 0] = path[Math.min(i + 1, path.length - 1)], way = v3((cx - bx) * metres, (by - cy) * metres, cz - bz).normalize(), side = v3(0, 0, 1).addScaledVector(way, -way.z).normalize(), over = v3().crossVectors(side, way)
    for (let k = 0; k <= fine; k++) {
      const a = TAU * k / fine, c = Math.cos(a), n = Math.sin(a), normal = side.clone().multiplyScalar(c).addScaledVector(over, n), px = x + normal.x * r, py = y - normal.y * r
      coat.corner(px, py, z + dz + normal.z * r * metres, normal, LEG, 0, 0, 0, seen([px, py], [x, y, r], n, i / (path.length - 1)))
    }
  })
  coat.weave(path.length - 1, fine, first)
}
const eased = (points, count) => { const curve = new THREE.CatmullRomCurve3(points.map(([x, y, r]) => v3(x, y, r))); return curve.getPoints(count).map(p => [p.x, p.y, p.z]) }

const SHANKS = [
  [[478, 880, 20], [470, 935, 16], [462, 985, 14], [454, 1040, 13], [451, 1082, 16.5], [451, 1100, 18.5], [453, 1118, 16], [457, 1150, 12.5], [463, 1240, 10], [470, 1340, 9.5], [474, 1388, 12], [480, 1412, 15], [486, 1424, 9]],
  [[418, 890, 18], [406, 965, 14], [396, 1010, 13], [388, 1055, 13.5], [383, 1086, 17], [383, 1102, 18], [382, 1120, 15.5], [379, 1150, 11.5], [373, 1240, 9.5], [366, 1330, 9.5], [362, 1385, 12], [364, 1410, 15], [366, 1424, 9]],
]
/** the scales of a shank wrapped along a toe, and the dark of a claw */
const scaled = far => (p, [, , r], n) => [(far ? 373 : 463) + 7 * n, 1160 + 0.8 * (p[0] % 200)], horny = () => [640, 1437]
function standingLegs(coat) {
  SHANKS.forEach((shank, far) => {
    const z = far ? -0.030 : 0.030, foot = shank.at(-1), { metres } = coat.pose
    limb(coat, eased(shank, 46), z, { fine: 14 })
    for (const [a, long] of [[-0.46, 118], [0.03, 142], [0.50, 112], [Math.PI + (far ? 0.12 : -0.12), 78]]) {
      const c = Math.cos(a), n = Math.sin(a), at = (s, lift, r) => [foot[0] + long * s * c, 1427 - r - lift, r, long * s * n * metres]
      limb(coat, [at(-0.02, 4, 8.5), at(0.12, 3, 8), at(0.24, 1.5, 6.4), at(0.36, 0, 7.4), at(0.5, 1.5, 5.8), at(0.62, 0, 6.8), at(0.76, 1, 5.2), at(0.88, 0, 6.6), at(0.96, 0, 5.2), at(1.0, 0, 3)], z, { seen: scaled(far) })
      limb(coat, [at(0.95, 2, 3.4), at(1.03, 6, 3.2), at(1.11, 6, 2.6), at(1.19, 2, 1.6), at(1.25, -4, 0.3)], z, { seen: horny, fine: 7 })
    }
  })
}
function trailingLegs(coat) {
  for (const [z, legs] of [[0.016, [[[500, 556, 11], [440, 556, 13], [400, 554, 12.5], [330, 557, 10.5], [250, 559, 10.5], [200, 560, 14], [170, 562, 14]], [[185, 556, 9], [150, 549, 8.5], [115, 542, 8], [85, 541, 8.5], [62, 541, 8], [52, 543, 5]], [[185, 562, 9], [150, 563, 9], [110, 565, 8], [80, 569, 8], [58, 573, 8], [48, 575, 5]], [[185, 566, 9], [150, 576, 8], [110, 581, 8], [90, 585, 8], [76, 590, 6]]]], [-0.016, [[[500, 541, 11], [440, 540, 10], [400, 541, 9.5], [330, 544, 9], [250, 546, 9], [205, 545, 10]], [[215, 543, 9], [185, 534, 8.5], [150, 526, 7.5], [125, 520, 7], [108, 519, 8], [100, 520, 5]]]]]) legs.forEach((path, i) => limb(coat, eased(path, i ? 12 : 26), z + (i ? 0.005 * (i - 2) : 0), { fine: 12 }))
  for (const [z, claw] of [[0.011, [[58, 540, 5], [45, 542, 4.5], [34, 548, 3], [26, 557, 0.6]]], [0.016, [[54, 573, 5], [40, 578, 4.5], [29, 588, 3], [23, 599, 0.6]]], [0.021, [[80, 588, 5], [68, 592, 4], [59, 600, 2.5], [54, 608, 0.6]]], [-0.021, [[106, 517, 5], [92, 514, 4], [81, 519, 2.6], [75, 526, 0.6]]]]) limb(coat, claw, z, { fine: 8 })
}

export function growEgret(flying) {
  const pose = flying ? GLIDING : UPRIGHT, solid = new Coat(pose), loose = new Coat(pose), trailing = new Coat(pose), skins = pose.outlines.map(outline => skinOf(pose, outline)), random = chance(flying ? 6 : 5)
  for (const skin of skins) {
    covered(solid, skin)
    tufts(loose, skin, 4200 / skins.length, random)
  }
  eyes(solid, skins.at(-1))
  if (flying) trailingLegs(solid), tail(trailing)
  else standingLegs(solid), plumes(trailing)
  return { solid: solid.build(), loose: loose.build(), trailing: trailing.build() }
}

const SPAN = 0.80, ACROSS = 0.00039, SHOULDER = [0.026, 0.034]
/** one wing laid out flat: `x` along the bird, `y` off the wing's own surface, `z` out from the shoulder; it is carried and bent by STROKE */
export function growWing() {
  const position = [], normal = [], uv = [], index = [], chords = 18, columns = SPREAD.length - 1
  for (const under of [0, 1]) {
    const first = position.length / 3
    for (let i = 0; i <= columns; i++) for (let k = 0; k <= chords; k++) {
      const t = i / columns, c = (k / chords) ** 1.4, [px, topA, topB, lowA, lowB] = SPREAD[i], lead = (topA + lowA) / 2, trail = (topB + lowB) / 2
      const arm = Math.sqrt(c) * (1 - c) ** 2 * 2.6, thick = lerp(0.021, 0.0022, t ** 0.55) * arm + 0.0006, camber = 0.13 * (trail - lead) * ACROSS * Math.sin(Math.PI * Math.min(0.10 + 0.9 * c, 1)) * lerp(1, 0.45, t)
      const joins = 1 - smoothstep(SPAN * t, 0, 0.17), full = Math.sin(Math.PI * clamp(0.08 + 0.92 * c, 0, 1)) ** 0.7
      position.push(0.128 - ACROSS * lerp(lead, trail, c) - 0.018 * joins * (1 - c), camber + (under ? -0.6 * thick - 0.060 * joins ** 1.6 * full : thick + 0.012 * joins * full), SPAN * t)
      uv.push(px / 1536, 1 - (lerp(under ? lowA : topA, under ? lowB : topB, c) + (c < 0.02 ? 5 : 0) + 1024 * under) / 2048)
      const slope = lerp(0.75, under ? 0.10 : -0.15, Math.min(c * 5, 1))
      normal.push(slope, under ? -1 : 1, under ? 0.9 * joins : 0)
      if (i && k) { const o = first + i * (chords + 1) + k; index.push(o - chords - 2, o - 1, o - chords - 1, o - chords - 1, o - 1, o) }
    }
  }
  facing({ position, normal, index })
  const geometry = new THREE.BufferGeometry()
  for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size))
  geometry.setIndex(index)
  return geometry
}

/** `uStroke` is how far the arm is raised at the shoulder, how far the hand bends at the wrist, how much the feather tips flex, and how far the hand is swept back */
const STROKE = /* glsl */`
uniform vec4 uStroke;
mat3 carried_;
vec3 stroke_(vec3 flat_) {
  float hand = sign(flat_.z + 1e-6), out_ = abs(flat_.z), stride = out_ / 12.0;
  vec3 at = vec3(0.0, ${SHOULDER[1]}, ${SHOULDER[0]});
  float lift = 0.0, sweep = 0.0;
  for (int i = 0; i < 12; i++) {
    float s = stride * (float(i) + 0.5);
    lift = uStroke.x * smoothstep(0.0, 0.13, s) + uStroke.y * smoothstep(0.24, 0.46, s) + uStroke.z * smoothstep(0.36, 0.80, s);
    sweep = uStroke.w * (smoothstep(0.26, 0.44, s) - 0.42 * smoothstep(0.02, 0.16, s) * (1.0 - smoothstep(0.26, 0.40, s)));
    at += stride * vec3(-sin(sweep), cos(sweep) * sin(lift), cos(sweep) * cos(lift));
  }
  vec3 along = vec3(cos(sweep), sin(sweep) * sin(lift), sin(sweep) * cos(lift)), off = vec3(0.0, cos(lift), -sin(lift)), outward = vec3(-sin(sweep), cos(sweep) * sin(lift), cos(sweep) * cos(lift));
  float behind = max(0.10 - flat_.x, 0.0), droop = uStroke.z * behind * behind * 1.6 * smoothstep(0.05, 0.5, out_);
  carried_ = mat3(along, off, outward);
  carried_[0].z *= hand; carried_[1].z *= hand; carried_[2] = vec3(outward.xy, outward.z * hand) * hand;
  at += flat_.x * along + (flat_.y + droop) * off;
  return vec3(at.xy, at.z * hand);
}`

const RELIEF = /* glsl */`
vec3 raised_(vec3 n, vec3 at, float high) {
  vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(high) * r1 + dFdy(high) * r2));
}`
const COLOURED = /* glsl */`
  vec4 seen_ = texture2D(uSheet, vUv_);
  float near_ = smoothstep(0.0, 1.0, vClose.z);
  vec3 c_ = seen_.rgb;
  if (near_ > 0.0) c_ = mix(c_, texture2D(uClose, vClose.xy).rgb, near_);
  float high_ = dot(c_, vec3(0.333)), sheen_ = 0.85, white_ = smoothstep(0.72, 0.90, min(c_.r, c_.b) / max(max(c_.r, c_.g), 0.02)) * smoothstep(0.25, 0.5, high_);
  if (vLay.x < 0.5) {
    float turned_ = white_ * (1.0 - smoothstep(0.12, 0.50, abs(vFlank)));
    vec3 down_ = texture2D(uDown, vec2(vLay.y * 11.0, vLay.z * 8.0)).rgb;
    c_ = mix(c_, vec3(0.89, 0.89, 0.875) * (0.58 + 0.45 * down_), turned_);
    sheen_ = mix(0.34, 0.95, white_);
  } else if (vLay.x < 1.5) {
    vec4 tuft_ = texture2D(uSheet, vec2((1024.0 + 512.0 * vLay.y) / 1536.0, 1.0 - 512.0 * (1.0 - vLay.z) / 1876.0));
    diffuseColor.a = tuft_.a * 1.25;
    c_ = mix(c_, vec3(0.87, 0.87, 0.855), max(0.25, 1.0 - smoothstep(0.12, 0.50, abs(vFlank)))) * mix(0.86, 1.08, vLay.z) * mix(vec3(1.0), tuft_.rgb, 0.6);
    high_ = 0.0;
  } else if (vLay.x < 2.5) sheen_ = 0.62;
  else if (vLay.x < 3.5) { diffuseColor.a = seen_.a * 1.1; high_ = 0.0; }
  else { sheen_ = 0.05; high_ = 0.0; }
  diffuseColor.rgb *= c_;`

let pictures
const picture = (name, repeats) => {
  const texture = new THREE.TextureLoader().load(`./swamp/${name}.webp`)
  if (repeats) texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return { value: Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }) }
}
/** white feathers pass light on to each other, so a bird is shaded by the trees but never sharply by its own plumage */
const CLEAR_OF_ITSELF = 0.9
function glowing(shader, through) {
  shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias', `vec3(${SUNWARD.toArray().map(v => (v * CLEAR_OF_ITSELF).toFixed(3))})`))
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `reflectedLight.directDiffuse += (irradiance * 0.85 + vec3(dot(directLight.color, vec3(0.333))) * vec3(1.0, 0.97, 0.90) * ${through} * max(0.45 - dot(geometryNormal, directLight.direction), 0.0)) * BRDF_Lambert(material.diffuseColor);`))
}
export function plumage() {
  pictures ??= { uSheet: picture('egret'), uClose: picture('egret-head'), uDown: picture('down', true) }
  const material = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, alphaTest: 0.35, alphaToCoverage: true })
  material.customProgramCacheKey = () => 'swamp plumage'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, pictures)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 close, lay;\nvarying vec2 vUv_;\nvarying vec3 vClose, vLay;\nvarying float vFlank;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUv_ = uv; vClose = close; vLay = lay; vFlank = normal.z;')
    glowing(shader, '0.18')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vUv_;\nvarying vec3 vClose, vLay;\nvarying float vFlank;\nuniform sampler2D uSheet, uClose, uDown;\n${RELIEF}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOURED}`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sheen_;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vLay.x > 0.5 && vLay.x < 1.5 || vLay.x > 2.5 && vLay.x < 3.5) normal = normalize(vNormal);\nif (high_ > 0.0) normal = raised_(normal, -vViewPosition, 0.0022 * high_);')
  }
  return material
}

/** the material of a wing and the one that casts its shadow, both moved by `stroke` */
export function flightFeathers(stroke) {
  pictures.uWing ??= picture('egret-wing')
  const map = pictures.uWing.value, material = new THREE.MeshStandardMaterial({ roughness: 0.85, alphaTest: 0.5, alphaToCoverage: true, map }), shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide })
  const moved = shader => {
    shader.uniforms.uStroke = stroke
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${STROKE}`).replace('#include <begin_vertex>', 'vec3 transformed = stroke_(position);')
  }
  material.customProgramCacheKey = () => 'swamp flight feathers'
  shade.customProgramCacheKey = () => 'swamp flight feathers shade'
  shade.onBeforeCompile = moved
  material.onBeforeCompile = shader => {
    moved(shader)
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', 'stroke_(position);\nvec3 objectNormal = carried_ * vec3(normal.xy, normal.z);')
    glowing(shader, '0.62')
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('getIBLIrradiance( geometryNormal )', '(0.62 * getIBLIrradiance(geometryNormal) + 0.38 * getIBLIrradiance(-geometryNormal))'))
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${RELIEF}`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = raised_(normal, -vViewPosition, 0.0016 * dot(diffuseColor.rgb, vec3(0.333)));')
  }
  return { material, shade }
}

/** the wing's pose `beat` radians into its beat: spread and flexed upward as it presses down, folded at the wrist as it is drawn up */
export function strokeAt(beat, effort, stroke) {
  const rising = Math.max(Math.cos(beat), 0), pressing = Math.max(-Math.cos(beat), 0)
  stroke.value.set(0.12 + 0.72 * effort * Math.sin(beat), 0.10 * pressing - 0.62 * rising - 0.10, (0.42 * pressing - 0.20 * rising) * effort, 0.10 + 0.52 * rising)
}
