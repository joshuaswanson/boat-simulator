import * as THREE from 'three'
import { measureClearance, measureRock } from './submersible-clearance.js'
import { CRUST_GLSL, ENDING, random, solid } from './submersible-matter.js'
import { SKIDS, DEEPEST } from './submersible-plan.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const SEEN = 38, STEP = 1.5, UP = new THREE.Vector3(0, 1, 0), SEABED = DEEPEST - SKIDS
const SHY = [{ x: 3.4, r: 2.9 }, { x: 1, r: 3.1 }, { x: -2, r: 2.9 }]
const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v) }

const MOVES = {
  crab: `float side_ = abs(p.z), out_ = smoothstep(0.050, 0.100, side_) * (1.0 - smoothstep(0.030, 0.046, p.x));
    p.y += 0.014 * out_ * own.z * max(sin(own.y * 6.2832 + p.x * 170.0 + sign(p.z) * 1.6), 0.0);
    p.z += 0.007 * out_ * own.z * cos(own.y * 6.2832 + p.x * 170.0 + sign(p.z) * 1.6);
    p.y += 0.004 * smoothstep(0.050, 0.100, p.x) * sin(uTime * 1.3 + own.x * 40.0);`,
  shrimp: `p.z += p.x * 0.10 * sin(uTime * (2.0 + own.x) + own.x * 60.0); p.y += max(p.x - 0.028, 0.0) * 0.5 * sin(uTime * 5.0 + own.x * 90.0);`,
  rattail: `float back_ = 0.26 - p.x; p.z += (0.010 + 0.105 * back_ * back_ * 2.0) * sin(own.y * 6.2832 + p.x * 11.0) * own.z;`,
  eelpout: `float back_ = 0.22 - p.x; p.z += (0.004 + 0.16 * back_ * back_ * 2.0) * sin(uTime * (0.7 + 0.5 * own.x) + own.x * 50.0 + p.x * 15.0) + 0.05 * (own.x - 0.5) * sin(p.x * 13.0);`,
  octopus: `float ear_ = smoothstep(0.075, 0.110, abs(p.z)) * smoothstep(0.050, 0.095, p.y), beat_ = sin(own.y * 6.2832);
    p.y += ear_ * (abs(p.z) - 0.075) * 0.95 * sin(own.y * 6.2832 - 5.0 * (abs(p.z) - 0.075));
    float skirt_ = smoothstep(0.0, -0.20, p.y), shut_ = 0.30 + 0.26 * sin(uTime * 0.55 + own.x * 30.0 + p.y * 3.0);
    p.xz *= 1.0 - shut_ * skirt_; p.y -= 0.22 * shut_ * skirt_ * length(p.xz);
    p.x -= 0.10 * skirt_ * sin(uTime * 0.7 + own.x * 20.0 + p.y * 6.0) * length(p.xz);`,
  jelly: `float beat_ = pow(0.5 + 0.5 * sin(uTime * (1.7 + own.x) + own.x * 70.0), 3.0), low_ = clamp(1.0 - p.y / 0.135, 0.0, 1.0);
    p.xz *= 1.0 - 0.24 * beat_ * low_ * low_; p.y += 0.016 * beat_ * low_;
    float hang_ = max(-p.y, 0.0); p.xz += hang_ * 0.30 * vec2(sin(uTime * 0.9 + p.y * 9.0 + own.x * 9.0), cos(uTime * 0.7 + p.y * 8.0 + own.x * 5.0)); p.xz *= 1.0 + 0.5 * hang_;`,
  seapig: `p.x += 0.006 * sin(uTime * 0.6 + p.x * 40.0 + own.x * 30.0) * smoothstep(0.05, 0.0, p.y); p.x += 0.10 * max(p.y - 0.085, 0.0) * sin(uTime * 0.7 + own.x * 20.0);`,
  sealily: `p.x += p.y * p.y * 0.34 * sin(uTime * 0.42 + own.x * 9.0) + 0.12 * p.y * p.y; p.z += p.y * p.y * 0.20 * cos(uTime * 0.35 + own.x * 7.0);`,
  brittlestar: '', sponge: '',
}
const GROUNDED = ['crab', 'eelpout', 'seapig', 'sealily', 'brittlestar', 'sponge'], KEEPS = { rattail: 0.47, octopus: 0.44, jelly: 0.30 }, HANGS = { rattail: 0, octopus: 0.14, jelly: 0.34 }
const SHEEN = { octopus: 0.42, jelly: 0.9, seapig: 0.42, eelpout: 0.30, shrimp: 0.45, rattail: 0.14, crab: 0.16, sealily: 0.25, brittlestar: 0.10, sponge: 0.55 }
const SPECKLES = { rattail: 170, octopus: 60, crab: 260, seapig: 130, eelpout: 120, shrimp: 500, brittlestar: 220, sealily: 90, sponge: 150, jelly: 40 }

function createHide(kind, clock) {
  const airy = kind === 'jelly', material = solid(/* glsl */`
    attribute vec4 color;
    attribute vec3 own;
    uniform float uTime;
    varying vec4 vTint;
    varying float vSeed;
    void main() {
      vec3 p = position;
      ${MOVES[kind]}
      ${GROUNDED.includes(kind) ? 'p *= cowering((uToShip * modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz);' : ''}
      vOwn = position;
      vTint = color;
      vSeed = own.x;
      place(modelMatrix * instanceMatrix * vec4(p, 1.0), normalize(mat3(instanceMatrix) * normal));
    }`, /* glsl */`
    uniform float uTime;
    varying vec4 vTint;
    varying float vSeed;
    void main() {
      vec3 eye = (uToShip * vec4(cameraPosition, 1.0)).xyz, look = normalize(eye - vAt), facing = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
      vec3 q = vOwn * ${SPECKLES[kind].toFixed(1)} + vSeed * 40.0;
      float grain = lump(q) * 0.5 + lump(q * 2.7) * 0.3 + lump(q * 0.23) * 0.2, bright = max(max(vTint.r, vTint.g), vTint.b);
      vec3 skin = vTint.rgb * ${kind === 'jelly' ? '1.0' : '0.62'} * mix(1.0, 0.62 + 0.76 * grain, smoothstep(0.02, 0.06, bright)) * (0.80 + 0.40 * vSeed);
      vec3 light = lamplight(vAt, facing, ${SHEEN[kind].toFixed(2)});
      float rim = pow(1.0 - abs(dot(look, facing)), 3.0), gloss = pow(max(dot(facing, normalize(look + normalize(vec3(2.9, 0.4, 0.0) - vAt))), 0.0), 60.0);
      vec3 seen = skin * light * (0.30 + 0.70 * vTint.a) + light * (0.050 * rim + 0.22 * gloss * step(bright, 0.13) + 0.06 * gloss);
      float body = 1.0;
      ${airy ? /* glsl */`
      body = vOwn.y > -0.002 && bright < 0.40 ? mix(0.34, 0.92, rim) : 0.82;
      float turn_ = atan(vOwn.z, vOwn.x), when = fract(uTime * 0.055 + vSeed * 7.0), alarm = smoothstep(0.0, 0.01, when) * (1.0 - smoothstep(0.10, 0.17, when));
      seen += vec3(0.020, 0.26, 1.0) * 2.4 * alarm * pow(0.5 + 0.5 * cos(turn_ * 2.0 - uTime * 9.0), 7.0) * smoothstep(0.075, 0.0, abs(vOwn.y - 0.004));
      body = max(body, alarm * 0.6);` : ''}
      gl_FragColor = vec4(seenThrough_(seen, vFar), body);
      ${ENDING}
    }`, clock)
  material.side = THREE.DoubleSide
  if (airy) Object.assign(material, { transparent: true, depthWrite: false })
  return material
}

const createRemains = (kind, crust) => Object.assign(solid(/* glsl */`
  attribute vec4 color;
  varying vec4 vTint;
  varying vec3 vPlain;
  void main() {
    vOwn = position;
    vTint = color;
    vPlain = normal;
    place(modelMatrix * vec4(position, 1.0), normalize(mat3(modelMatrix) * normal));
  }`, /* glsl */`
  ${CRUST_GLSL}
  uniform mat4 modelMatrix;
  varying vec4 vTint;
  varying vec3 vPlain;
  void main() {
    float side = gl_FrontFacing ? 1.0 : -1.0;
    vec3 p = vOwn, plain = normalize(vPlain) * side, share = pow(abs(plain), vec3(4.0));
    share /= share.x + share.y + share.z;
    ${kind === 'wreck' ? /* glsl */`
    vec4 broad = wrapped(p * vec3(0.55, 0.34, 0.55), share), close = wrapped(p * vec3(2.3, 1.7, 2.3) + 0.2, share);
    float fine = broad.w * 0.5 + close.w * 0.5, iron = smoothstep(0.012, 0.045, vTint.r - vTint.b) * step(vTint.g, 0.15), run = lump(p * vec3(5.0, 0.42, 5.0)) * 0.6 + lump(p * vec3(15.0, 0.9, 15.0)) * 0.4, region = lump(p * 0.55 + 7.0) * 0.6 + lump(p * 1.7) * 0.4;
    vec3 rock = vTint.rgb * (0.50 + 0.95 * fine);
    rock = mix(rock, mix(vec3(0.030, 0.021, 0.018), vec3(0.075, 0.050, 0.038), fine), iron * smoothstep(0.44, 0.66, region) * 0.85);
    rock = mix(rock, mix(vec3(0.150, 0.052, 0.014), vec3(0.27, 0.125, 0.036), fine), iron * smoothstep(0.52, 0.76, run * 0.75 + fine * 0.25) * 0.75);
    float silt = smoothstep(0.35, 0.85, plain.y + 0.5 * (fine - 0.5)), deep_ = 0.9;` : /* glsl */`
    vec4 broad = wrapped(p * 0.8, share), close = wrapped(p * 4.1 + 0.2, share);
    float fine = broad.w * 0.42 + close.w * 0.58, region = lump(p * 1.3 + 5.0) * 0.6 + lump(p * 3.7) * 0.4;
    vec3 rock = vTint.rgb * mix(0.42, 1.18, smoothstep(0.1, 0.9, fine));
    rock = mix(rock, vec3(0.115, 0.088, 0.058) * (0.5 + fine), 0.75 * smoothstep(0.50, 0.72, region + 0.3 * (0.5 - fine)) );
    rock = mix(rock, vec3(0.60, 0.585, 0.53), 0.6 * smoothstep(0.62, 0.82, lump(p * 2.1 + 30.0) * 0.6 + fine * 0.4));
    rock = mix(rock, vec3(0.30, 0.050, 0.035), 0.55 * smoothstep(0.66, 0.80, lump(p * 4.4 + 60.0) * 0.55 + lump(p * 17.0) * 0.45));
    float silt = 0.75 * smoothstep(0.62, 0.95, plain.y + 0.5 * (fine - 0.5)), deep_ = 0.8;`}
    rock = mix(rock, mix(vec3(0.13, 0.115, 0.090), vec3(0.21, 0.185, 0.145), fine), silt * 0.72);
    vec3 facing = normalize(mat3(uToShip) * mat3(modelMatrix) * normalize(plain + (broad.xyz * 0.75 + close.xyz * 0.55) * deep_ * (1.0 - 0.5 * silt)));
    vec3 seen = rock * lamplight(vAt, facing, 0.0) * (0.10 + 0.90 * vTint.a) * mix(0.35, 1.25, smoothstep(0.05, 0.60, fine));
    gl_FragColor = vec4(seenThrough_(seen, vFar), 1.0);
    ${ENDING}
  }`, { uCrust: { value: crust } }), { side: THREE.DoubleSide })

function readModels({ scene }) {
  scene.updateMatrixWorld(true)
  const shapes = {}
  scene.traverse(node => {
    if (!node.isMesh) return
    const plain = new THREE.BufferGeometry(), copy = (from, size) => {
      const to = new Float32Array(from.count * size), part = ['getX', 'getY', 'getZ', 'getW'].slice(0, size)
      for (let i = 0; i < from.count; i++) part.forEach((get, k) => { to[i * size + k] = from[get](i) })
      return new THREE.BufferAttribute(to, size)
    }
    plain.setAttribute('position', copy(node.geometry.attributes.position, 3))
    plain.setAttribute('normal', copy(node.geometry.attributes.normal, 3))
    plain.setAttribute('color', copy(node.geometry.attributes.color, 4))
    plain.setIndex(node.geometry.index)
    shapes[node.name] = plain.applyMatrix4(node.matrixWorld)
  })
  return shapes
}

function createHerd(shape, material, most) {
  const geometry = shape.clone(), own = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3), mesh = new THREE.InstancedMesh(geometry, material, most)
  geometry.setAttribute('own', own)
  mesh.frustumCulled = false
  mesh.count = 0
  return {
    mesh,
    begin() { mesh.count = 0 },
    put(matrix, seed, phase = 0, effort = 0) {
      if (mesh.count === most) return
      own.setXYZ(mesh.count, seed, phase, effort)
      mesh.setMatrixAt(mesh.count++, matrix)
    },
    end() { mesh.instanceMatrix.needsUpdate = own.needsUpdate = true },
  }
}

export function createLife({ models, crust, clock, heightAt, fields, relics, across }) {
  const shapes = readModels(models), group = new THREE.Group(), roll = random(404), nearest = v => ((v + across / 2) % across + across) % across - across / 2
  const herds = Object.fromEntries(Object.entries({ crab: 150, shrimp: 700, rattail: 24, eelpout: 60, octopus: 14, jelly: 24, seapig: 90, brittlestar: 90, sealily: 50, sponge: 40 }).map(([kind, most]) => {
    const herd = createHerd(shapes[kind], createHide(kind, clock), most)
    if (kind === 'jelly') herd.mesh.renderOrder = 2.3
    group.add(herd.mesh)
    return [kind, herd]
  }))
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), lean = new THREE.Quaternion(), at = new THREE.Vector3(), normal = new THREE.Vector3(), forward = new THREE.Vector3(), right = new THREE.Vector3(), size = new THREE.Vector3(), slope = new THREE.Vector3(), away = new THREE.Vector3()
  const settled = [], climbers = [], crawlers = [], swimmers = [], from = new THREE.Vector2(Infinity, 0)
  const spread = (lo, hi) => lerp(lo, hi, roll())

  const groundNormal = (x, z, target, e = 0.22) => target.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize()
  function stand(x, y, z, up, heading, scale, target) {
    forward.set(Math.cos(heading), 0, -Math.sin(heading)).addScaledVector(up, -(Math.cos(heading) * up.x - Math.sin(heading) * up.z)).normalize()
    right.crossVectors(forward, up)
    return target.makeBasis(forward, up, right).scale(size.setScalar(scale)).setPosition(x, y, z)
  }
  const world = ({ x, z, middle, turn: a }, u, v) => [x + (u - middle) * Math.cos(a) + v * Math.sin(a), z + v * Math.cos(a) - (u - middle) * Math.sin(a)]
  const remains = relics.map(relic => {
    const p = shapes[relic.kind].attributes.position, points = []
    for (let i = 0; i < p.count; i++) {
      const [x, z] = world(relic, p.getX(i), p.getZ(i))
      points.push(x, relic.root - relic.sunk + p.getY(i), z)
    }
    return { x: relic.x, z: relic.z, clearance: measureClearance(points) }
  })
  const sites = [...fields, ...remains]
  function clearance(x, y, z) {
    let least = 99
    for (const site of sites) {
      const u = nearest(x - site.x), v = nearest(z - site.z)
      if (u * u + v * v < 400) least = Math.min(least, site.clearance.at(site.x + u, y, site.z + v))
    }
    return least
  }
  const roomAt = (x, z, high) => Math.min(clearance(x, heightAt(x, z) + 0.06, z), clearance(x, heightAt(x, z) + high, z)) - 0.10
  const place = (kind, x, z, scale, sunk = 0, tilted = 1) => {
    if (roomAt(x, z, kind === 'sealily' ? 0.6 * scale : 0.1) < { sealily: 0.34, sponge: 0.12, brittlestar: 0.16 }[kind] * scale) return
    const up = tilted ? groundNormal(x, z, normal) : normal.copy(UP)
    settled.push({ kind, x, z, y: heightAt(x, z) - sunk, seed: roll(), matrix: stand(0, 0, 0, up, roll() * 6.283, scale, new THREE.Matrix4()) })
  }

  const BROAD = { crab: 0.135, seapig: 0.09, eelpout: 0.25 }
  function crawl_(one) {
    const room = roomAt(one.x, one.z, 0.16) - BROAD[one.kind] * one.scale
    one.reach = Math.min(one.reach, room / 1.42)
    if (one.reach < 0.05) return
    if (crawlers.some(other => Math.hypot(other.x - one.x, other.z - one.z) < BROAD[one.kind] * one.scale + BROAD[other.kind] * other.scale + 0.02)) return
    crawlers.push(one)
  }
  function lay(count, spot) {
    for (let k = 0, tries = 0; k < count && tries < 90; tries++) {
      const [x, z] = spot(), before = crawlers.length
      crawl_({ kind: 'eelpout', x, z, lift: spread(0.025, 0.05), seed: roll(), scale: spread(0.8, 1.35), reach: 0.12, facing: roll() * 6.283, every: 30 })
      k += crawlers.length - before
    }
  }
  for (let k = 0; k < 760; k++) place('brittlestar', roll() * across, roll() * across, spread(0.7, 1.5))
  for (let clump = 0; clump < 46; clump++) {
    const x = roll() * across, z = roll() * across, kind = roll() < 0.55 ? 'sealily' : 'sponge'
    for (let k = 0; k < 3 + 7 * roll(); k++) place(kind, x + 1.6 * (roll() + roll() - 1), z + 1.6 * (roll() + roll() - 1), spread(0.6, 1.5), 0, 0)
  }
  for (let herd = 0; herd < 22; herd++) {
    const x = roll() * across, z = roll() * across, facing = roll() * 6.283
    for (let k = 0; k < 9 + 14 * roll(); k++) {
      const a = x + 4.2 * (roll() + roll() - 1), b = z + 4.2 * (roll() + roll() - 1)
      crawl_({ kind: 'seapig', x: a, z: b, seed: roll(), scale: spread(0.8, 1.5), reach: 0.35, facing: facing + spread(-0.5, 0.5), every: 40 })
    }
  }
  const roam = (x, z, spreadBy, count) => {
    for (let k = 0; k < count; k++) {
      const a = roll() * 6.283, r = spreadBy * Math.sqrt(roll()), u = x + r * Math.cos(a), v = z + r * Math.sin(a)
      crawl_({ kind: 'crab', x: u, z: v, seed: roll(), scale: spread(0.65, 1.35), reach: 0.7, every: spread(6, 14) })
    }
  }
  const swim = (kind, x, z, reach, high, scale, pace) => swimmers.push({ kind, x, z, reach, high, scale, pace, seed: roll(), way: roll() < 0.5 ? 1 : -1, along: roll() * 6.283, beat: roll(), body: new THREE.Vector3(NaN, 0, 0), before: new THREE.Vector3(), heading: 0, pitch: 0, going: 0 })

  const WANDERS = [-1, -0.5, 0, 0.5, 1].flatMap(a => [-1, -0.5, 0, 0.5, 1].map(b => [a, b])).sort((a, b) => Math.hypot(...b) - Math.hypot(...a))
  function buried({ p, walk }, { walks }, point, margin) {
    return walks.some(other => {
      if (other === walk) return false
      const j = Math.round((point.y - other.foot) / other.high * other.rows)
      if (j < 0 || j > other.rows + 3) return false
      const ring = other.first + Math.min(j, other.rows) * other.sides
      let a = 0, c = 0, wide = 0
      for (let i = 0; i < other.sides; i += 4) { a += p.getX(ring + i) * 4 / other.sides; c += p.getZ(ring + i) * 4 / other.sides }
      const facing = Math.atan2(point.z - c, point.x - a) / (2 * Math.PI) * other.sides
      for (let i = -5; i < 6; i++) for (const b of [-4, 0, 4]) {
        const v = other.first + clamp(j + b, 0, other.rows) * other.sides + ((Math.round(facing) + i) % other.sides + other.sides) % other.sides
        wide = Math.max(wide, Math.hypot(p.getX(v) - a, p.getZ(v) - c))
      }
      return Math.hypot(point.x - a, point.z - c) < wide + margin
    })
  }
  const nearby = Array.from({ length: 49 }, () => new THREE.Vector3())
  function footing({ p, walk, scale }, row, column) {
    const j = clamp(row * walk.rows, 8, walk.rows - 9), wide = 0.105 * scale, i = ((column % 1) + 1) % 1 * walk.sides, spot = (b, a, target) => {
      const j1 = clamp(j + b, 0, walk.rows - 1), j0 = Math.floor(j1), i0 = Math.floor(i + a), f = j1 - j0, g = i + a - i0, index = (m, n) => walk.first + (j0 + m) * walk.sides + ((i0 + n) % walk.sides + walk.sides) % walk.sides
      target.set(0, 0, 0)
      for (const [m, n, w] of [[0, 0, (1 - f) * (1 - g)], [1, 0, f * (1 - g)], [0, 1, (1 - f) * g], [1, 1, f * g]]) target.addScaledVector(slope.fromBufferAttribute(p, index(m, n)), w)
      return target
    }
    const down = wide / Math.max(walk.high / walk.rows, 0.01), about = wide / Math.max(spot(0, 1, nearby[0]).distanceTo(spot(0, -1, nearby[1])) / 2, 0.004)
    let k = 0
    for (let b = -3; b < 4; b++) for (let a = -3; a < 4; a++) spot(b / 3 * down, a / 3 * Math.min(about, walk.sides / 6), nearby[k++])
    right.set(0, 0, 0); forward.set(0, 0, 0); at.set(0, 0, 0)
    for (let m = 0; m < 7; m++) for (let n = 0; n < 7; n++) {
      right.addScaledVector(nearby[m * 7 + n], n - 3)
      forward.addScaledVector(nearby[m * 7 + n], m - 3)
      at.addScaledVector(nearby[m * 7 + n], 1 / 49)
    }
    normal.crossVectors(forward, right).normalize()
    let inner = -1, outer = -1, lowest = 1
    nearby.forEach((q, n) => {
      const high = slope.copy(q).sub(at).dot(normal), reach = Math.hypot(n % 7 - 3, Math.floor(n / 7) - 3) / 3
      if (reach < 0.62) inner = Math.max(inner, high)
      outer = Math.max(outer, high)
      lowest = Math.min(lowest, high)
    })
    const lift = Math.max(inner - 0.010 * scale, outer - 0.026 * scale, 0)
    at.addScaledVector(normal, lift)
    return { rough: (outer - lowest) / scale, lift: lift / scale }
  }
  const BODY = Object.fromEntries(['crab', 'shrimp'].map(kind => {
    const p = shapes[kind].attributes.position, { min, max } = new THREE.Box3().setFromBufferAttribute(p), belly = min.y + 0.45 * (max.y - min.y)
    let long = 0, wide = 0
    for (let i = 0; i < p.count; i++) if (p.getY(i) > belly) {
      long = Math.max(long, Math.abs(p.getX(i)))
      wide = Math.max(wide, Math.abs(p.getZ(i)))
    }
    if (kind === 'crab') long = wide = Math.max(long, wide)
    return [kind, { long, wide, belly }]
  }))
  const pinched = (kind, scale, crowds) => crowds(at, forward, normal, right, BODY[kind].long * scale + 0.015, BODY[kind].wide * scale + 0.015, Math.max(BODY[kind].belly * scale, 0.011))
  function faceAlong(spin) {
    forward.set(Math.cos(spin), Math.sin(spin), Math.cos(spin * 1.7)).addScaledVector(normal, -forward.dot(normal)).normalize()
    right.crossVectors(forward, normal).normalize()
    forward.crossVectors(normal, right)
  }
  function settleClimber(one) {
    for (let attempt = 0; attempt < 60; attempt++) {
      one.row = spread(0.20, 0.86)
      one.column = roll()
      one.wander = [spread(0.15, 0.35) / one.walk.high, spread(0.03, 0.08)]
      let fits = true
      for (const [a, b] of WANDERS) {
        const { rough, lift } = footing(one, one.row + a * one.wander[0], one.column + b * one.wander[1])
        fits &&= rough < 0.095 && lift < 0.030 && !buried(one, one.field, slope.copy(at).addScaledVector(normal, 0.03), 0.20 * one.scale + 0.02) && !climbers.some(other => other.field === one.field && other.home.distanceTo(at) < 0.34)
        if (fits) {
          faceAlong(0)
          fits = !pinched('crab', one.scale, one.crowds)
        }
        if (!fits) break
      }
      if (!fits) continue
      footing(one, one.row, one.column)
      one.home = at.clone()
      climbers.push(one)
      return
    }
  }

  fields.forEach((field, f) => {
    const { geometry, walks, x, z, spires, root } = field, p = geometry.attributes.position, crowds = measureRock(geometry)
    walks.forEach(walk => {
      const tall = walk.high > 3.4
      for (let k = 0; k < (tall ? 9 : 3); k++) settleClimber({ field, walk, p, crowds, seed: roll(), scale: spread(0.45, 0.95), every: spread(7, 16) })
      const swarm = roll(), perched = []
      for (let tries = 0, wanted = tall ? 44 : 15; tries < wanted * 16 && perched.length < wanted; tries++) {
        const scale = spread(0.6, 1.1), { rough, lift } = footing({ p, walk, scale: scale * 0.62 }, spread(0.60, 0.955), swarm + 0.42 * (roll() + roll() - 1) + 1)
        if (rough > 0.12 || lift > 0.045 || buried({ p, walk }, field, at, 0.15 * scale + 0.02) || perched.some(other => other.distanceTo(at) < 0.09) || climbers.some(other => other.field === field && other.home.distanceTo(at) < 0.34)) continue
        at.addScaledVector(normal, 0.006)
        forward.set(roll() - 0.5, roll() * 1.4 - 0.5, roll() - 0.5).addScaledVector(normal, -forward.dot(normal)).normalize()
        right.crossVectors(forward, normal).normalize()
        forward.crossVectors(normal, right)
        if (pinched('shrimp', scale, crowds)) continue
        perched.push(at.clone())
        settled.push({ kind: 'shrimp', x: x + at.x, z: z + at.z, y: root + at.y, seed: roll(), matrix: new THREE.Matrix4().makeBasis(forward.clone(), normal.clone(), right.clone()).scale(size.setScalar(scale)) })
      }
    })
    for (const [u, v, , girth] of spires) {
      roam(x + u, z + v, girth + 2.2, 7)
      lay(4, () => {
        const a = roll() * 6.283, r = girth * spread(1.4, 3.4)
        return [x + u + r * Math.cos(a), z + v + r * Math.sin(a)]
      })
    }
    swim('rattail', x, z, 6.5, 1.3, 1.25, 0.20)
    swim('octopus', x, z, 7.5, 1.9, 1.0, 0.11)
    for (let k = 0; k < 3; k++) swim('jelly', x + spread(-9, 9), z + spread(-9, 9), 1.5, spread(2.5, 7), spread(0.7, 1.4), 0.04)
    if (f) swim('rattail', x + 3, z - 4, 9, 0.7, 1.0, 0.24)
  })
  const [bones, ship_] = relics
  for (const [u, v, count] of [[0.8, 0, 8], [-1.5, 1.2, 9], [-3, -1.2, 9], [-6, 0.4, 6]]) roam(...world(bones, u, v), 2.1, count)
  lay(9, () => world(bones, spread(-6, 4), spread(-3, 3)))
  for (const [u, v, reach, high, scale] of [[1.4, 1.8, 0.5, 0.45, 0.8], [-1.2, -2.0, 0.6, 0.42, 0.95], [-3.4, 2.1, 0.6, 0.40, 0.7], [0.2, 0, 4.6, 1.9, 1.15], [-4, 0, 5.4, 2.4, 0.9]]) swim('octopus', ...world(bones, u, v), reach, high, scale, 0.09)
  for (const reach of [3.6, 4.8, 6.2]) swim('rattail', ...world(bones, -1, 0), reach, 0.8 + 0.2 * reach, spread(1.0, 1.5), 0.22)
  roam(...world(ship_, -3, -4), 4.5, 12)
  roam(...world(ship_, 15, -3), 3, 8)
  for (const [u, v, reach, high] of [[8, 0, 9.5, 2.2], [8, 0, 11, 4.2], [-5, 2, 4.6, 1.2], [2, -9, 5, 0.9]]) swim('rattail', ...world(ship_, u, v), reach, high, spread(1.0, 1.6), 0.24)
  swim('octopus', ...world(ship_, 10, 0), 8, 3.4, 1.2, 0.12)
  for (let k = 0; k < 5; k++) swim('jelly', ...world(ship_, spread(-6, 18), spread(-10, 10)), 1.5, spread(4, 11), spread(0.8, 1.5), 0.04)
  for (let k = 0; k < 7; k++) place('sealily', ...world(ship_, spread(-3, 17), spread(-6.5, 6.5)), spread(0.8, 1.5), 0, 0)
  for (let k = 0; k < 26; k++) swim('jelly', roll() * across, roll() * across, 2.5, spread(1.6, 9), spread(0.6, 1.6), 0.05)
  for (let k = 0; k < 13; k++) swim('rattail', roll() * across, roll() * across, spread(6, 12), spread(0.5, 1.4), spread(0.9, 1.6), 0.22)
  for (let k = 0; k < 7; k++) swim('octopus', roll() * across, roll() * across, 9, spread(0.9, 2.4), spread(0.8, 1.3), 0.11)

  const amble = (t, { seed, every }, axis) => {
    const beat = t / every + seed * 50, k = Math.floor(beat), share = clamp((beat - k) / 0.45, 0, 1)
    return { at: lerp(hash(k, seed + axis), hash(k + 1, seed + axis), share * share * (3 - 2 * share)) * 2 - 1, busy: share > 0 && share < 1 ? Math.sin(Math.PI * share) : 0, share }
  }

  function crawl(t, dx, dz) {
    for (const one of crawlers) {
      const x0 = nearest(one.x + dx), z0 = nearest(one.z + dz)
      if (x0 * x0 + z0 * z0 > SEEN * SEEN) continue
      const a = amble(t, one, 0), b = amble(t, one, 3), u = a.at * one.reach, v = b.at * one.reach, x = one.x + u, z = one.z + v
      groundNormal(x, z, normal, one.kind === 'crab' ? 0.14 : 0.10)
      const lift = one.lift ?? (one.kind === 'crab' ? 0.004 : -0.004)
      stand(x0 + u, heightAt(x, z) + lift, z0 + v, normal, one.facing ?? one.seed * 40 + 0.8 * a.at, one.scale, matrix)
      herds[one.kind].put(matrix, one.seed, (Math.abs(u) + Math.abs(v)) * 9 + a.share * 2, a.busy)
    }
  }

  function climb(t, dx, dz) {
    for (const one of climbers) {
      const { field } = one, x = nearest(field.x + dx), z = nearest(field.z + dz)
      if (x * x + z * z > SEEN * SEEN) continue
      const a = amble(t, one, 0), b = amble(t, one, 3)
      footing(one, one.row + b.at * one.wander[0], one.column + a.at * one.wander[1])
      faceAlong(one.seed * 40 + 0.7 * a.at)
      matrix.makeBasis(forward, normal, right).scale(size.setScalar(one.scale)).setPosition(x + at.x + normal.x * 0.003, field.root + at.y + normal.y * 0.003, z + at.z + normal.z * 0.003)
      herds.crab.put(matrix, one.seed, a.share * 3, a.busy)
    }
  }

  function keepOff(body, room, hang) {
    let near = clearance(body.x, body.y, body.z), low = 0
    if (hang) {
      const under = clearance(body.x, body.y - hang, body.z)
      if (under < near) [near, low] = [under, hang]
    }
    if (near >= room) return false
    const e = 0.14, y = body.y - low
    away.set(clearance(body.x + e, y, body.z) - clearance(body.x - e, y, body.z), 0.6 * (clearance(body.x, y + e, body.z) - clearance(body.x, y - e, body.z)), clearance(body.x, y, body.z + e) - clearance(body.x, y, body.z - e))
    if (away.lengthSq() < 1e-6) away.set(0, 1, 0)
    body.addScaledVector(away.normalize(), Math.min(room - near, 0.25))
    return true
  }

  function glide(t, dt, dx, dz, ship) {
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), level = SEABED - ship.deep
    for (const one of swimmers) {
      one.along += one.way * one.pace * dt / one.reach * (1 + 0.5 * Math.sin(t * 0.11 + one.seed * 40))
      const lobed = one.reach * (1 + 0.28 * Math.cos(2 * one.along + one.seed * 20)), u = lobed * Math.cos(one.along), v = lobed * Math.sin(one.along + 0.5 * Math.sin(one.along * 2 + one.seed * 9)), x0 = nearest(one.x + dx), z0 = nearest(one.z + dz)
      if (Math.hypot(x0 + u, z0 + v) > SEEN + 6) { one.body.x = NaN; continue }
      const { body, kind, scale } = one, bob = 0.12 * one.high * Math.sin(t * 0.21 + one.seed * 30), fresh = Number.isNaN(body.x)
      at.set(one.x + u, heightAt(one.x + u, one.z + v) + one.high + bob, one.z + v)
      if (fresh) body.copy(at)
      else body.addScaledVector(at.sub(body), Math.min(dt * 0.9, dt * 1.7 * one.pace / Math.max(at.length(), 1e-3)))
      for (const { x, r } of SHY) {
        const a = body.x + x0 - one.x - x * c, b = body.y - level + 0.7, d = body.z + z0 - one.z + x * s, near = Math.hypot(a, b, d), over = r * (kind === 'jelly' ? 0.85 : 1) - near
        if (over > 0) body.addScaledVector(slope.set(a, Math.max(b, 0) * 0.6 + 0.15, d).divideScalar(Math.max(near, 0.1)), Math.min(over * 3, 1.4) * dt)
      }
      for (let k = 0; k < (fresh ? 40 : 3); k++) if (!keepOff(body, KEEPS[kind] * scale + 0.08, HANGS[kind] * scale)) break
      body.y = Math.max(body.y, heightAt(body.x, body.z) + (0.10 + HANGS[kind] * 1.5 + 0.08) * scale)
      at.set(body.x - one.x + x0, body.y, body.z - one.z + z0)
      slope.copy(body)
      if (fresh || dt <= 0) one.heading ||= Math.atan2(-Math.cos(one.along) * one.way, -Math.sin(one.along) * one.way)
      else {
        const mx = slope.x - one.before.x, my = slope.y - one.before.y, mz = slope.z - one.before.z, speed = Math.hypot(mx, mz) / dt
        if (speed > 0.01 && speed < 5) {
          const wanted = Math.atan2(-mz, mx), off = Math.atan2(Math.sin(wanted - one.heading), Math.cos(wanted - one.heading))
          one.heading += clamp(off, -2.4, 2.4) * (1 - Math.exp(-2.2 * dt))
          one.pitch = damp(one.pitch, clamp(Math.atan2(my / dt, Math.max(speed, 0.08)), -0.5, 0.5), 1.5, dt)
        }
        one.going = damp(one.going, Math.min(speed, 1.5), 2, dt)
      }
      one.before.copy(slope)
      one.beat += dt * (one.kind === 'octopus' ? 0.34 + 0.5 * one.going : 0.35 + 2.2 * one.going)
      turn.setFromAxisAngle(UP, one.heading)
      if (one.kind === 'octopus') turn.multiply(lean.setFromAxisAngle(forward.set(0, 0, 1), -(0.35 + 0.65 * smoothstep(one.going, 0.02, 0.25))))
      else if (one.kind === 'jelly') turn.setFromAxisAngle(forward.set(Math.cos(one.seed * 40), 0, Math.sin(one.seed * 40)), 0.30 * Math.sin(t * 0.13 + one.seed * 50))
      else turn.multiply(lean.setFromAxisAngle(forward.set(0, 0, 1), one.pitch - 0.10))
      herds[one.kind].put(matrix.compose(at, turn, size.setScalar(one.scale)), one.seed, one.beat, 0.55 + 0.6 * one.going)
    }
  }

  function rest(dx, dz) {
    const still = ['brittlestar', 'sealily', 'sponge', 'shrimp']
    if (Math.hypot(dx - from.x, dz - from.y) > STEP) {
      from.set(dx, dz)
      for (const kind of still) herds[kind].begin()
      for (const one of settled) {
        const x = nearest(one.x + dx), z = nearest(one.z + dz)
        if (x * x + z * z < (SEEN + STEP) ** 2) herds[one.kind].put(matrix.copy(one.matrix).setPosition(x, one.y, z), one.seed)
      }
      for (const kind of still) herds[kind].end()
    }
    for (const kind of still) herds[kind].mesh.position.set(dx - from.x, 0, dz - from.y)
  }

  return {
    group,
    relics: relics.map(({ kind, middle, turn: a }) => {
      const whole = new THREE.Group(), mesh = new THREE.Mesh(shapes[kind], createRemains(kind, crust))
      mesh.frustumCulled = false
      mesh.rotation.y = a
      mesh.position.set(-middle * Math.cos(a), 0, middle * Math.sin(a))
      return whole.add(mesh)
    }),
    advance(t, dt, dx, dz, ship) {
      const moving = ['crab', 'seapig', 'eelpout', 'rattail', 'octopus', 'jelly']
      rest(dx, dz)
      for (const kind of moving) herds[kind].begin()
      crawl(t, dx, dz)
      climb(t, dx, dz)
      glide(t, dt, dx, dz, ship)
      for (const kind of moving) herds[kind].end()
    },
  }
}
