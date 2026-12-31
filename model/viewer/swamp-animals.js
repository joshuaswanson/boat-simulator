import * as THREE from 'three'
import { TILE, chance, groundAt, knees, logs, nearest, openness, trees } from './swamp-land.js'
import { Shape } from './swamp-plants.js'
import { NOISE_GLSL } from './swamp-sky.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils, TAU = 2 * Math.PI, v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const curve = (table, t) => { let k = 1; while (k < table.length - 1 && table[k][0] < t) k++; const a = table[k - 1], b = table[k], f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), s = f * f * (3 - 2 * f); return a.slice(1).map((v, i) => lerp(v, b[i + 1], s)) }

/** along the animal from snout to tail: half its width, how far its back rises and its belly hangs */
const GATOR = [
  [0, 0.062, 0.030, 0.020], [0.015, 0.098, 0.050, 0.035], [0.05, 0.112, 0.044, 0.045], [0.09, 0.114, 0.044, 0.050], [0.13, 0.126, 0.054, 0.060], [0.165, 0.150, 0.082, 0.075], [0.20, 0.168, 0.080, 0.090], [0.235, 0.150, 0.080, 0.100],
  [0.27, 0.155, 0.095, 0.110], [0.34, 0.215, 0.125, 0.130], [0.42, 0.250, 0.135, 0.140], [0.50, 0.230, 0.130, 0.130], [0.57, 0.165, 0.115, 0.105], [0.66, 0.105, 0.100, 0.085], [0.78, 0.060, 0.085, 0.070], [0.90, 0.028, 0.058, 0.048], [1, 0.006, 0.012, 0.012],
]
const LONG = 2.9, RINGS = 230, ROUND = 36

export function growGator() {
  const shape = new Shape(), p = v3(), n = v3(), body = (t, a) => {
    const [wide, up, down] = curve(GATOR, t), c = Math.cos(a), s = Math.sin(a), flat = Math.sign(c) * Math.abs(c) ** 0.8
    let y = s > 0 ? up * s ** 0.75 : down * -((-s) ** 0.8), z = wide * flat
    const back = smoothstep(s, 0.25, 0.7), armoured = smoothstep(t, 0.26, 0.31), row = t * 46, along = row - Math.floor(row)
    if (back && armoured) {
      const tail = smoothstep(t, 0.60, 0.72), across = lerp(z / Math.max(wide, 0.01) * 3.2, z / Math.max(wide, 0.01) * 1.1, tail), column = Math.abs(across - Math.round(across)), keel = Math.max(1 - 2.3 * column, 0) * Math.max(along, 0) ** 1.5 * (along < 0.88 ? 1 : (1 - along) / 0.12)
      y += back * armoured * keel * lerp(0.036, 0.055, tail) * (1 - smoothstep(t, 0.95, 1))
    }
    for (const side of [-1, 1]) y += 0.052 * Math.exp(-(((t - 0.168) / 0.013) ** 2) - ((z - side * 0.058) / 0.026) ** 2) * (s > 0 ? 1 : 0)
    for (const side of [-1, 1]) y += 0.016 * Math.exp(-(((t - 0.016) / 0.008) ** 2) - ((z - side * 0.026) / 0.018) ** 2) * (s > 0 ? 1 : 0)
    return p.set(LONG * (0.36 - t), y, z).clone()
  }
  for (let i = 0; i <= RINGS; i++) for (let k = 0; k <= ROUND; k++) {
    const t = i / RINGS, a = TAU * k / ROUND, at = body(t, a), e = body(Math.min(t + 0.003, 1), a), w = body(t, a + 0.06), g = body(Math.max(t - 0.003, 0), a), h = body(t, a - 0.06)
    n.crossVectors(w.sub(h), g.sub(e)).normalize()
    if (n.y * Math.sin(a) + n.z * Math.cos(a) < 0) n.negate()
    shape.corner(at, n, t, Math.sin(a), 0, t)
    if (i && k) { const o = i * (ROUND + 1) + k; shape.index.push(o - ROUND - 2, o - ROUND - 1, o - 1, o - ROUND - 1, o, o - 1) }
  }
  for (const [x, wide] of [[0.10, 0.19], [-0.52, 0.17]]) for (const side of [-1, 1]) {
    const back = x < 0 ? 1.2 : 1, knee = v3(x - 0.10 * back, -0.035, side * (wide + 0.15)), foot = v3(x + 0.04, -0.125, side * (wide + 0.21))
    shape.tube([v3(x, -0.055, side * wide * 0.45), v3(x - 0.05, -0.030, side * (wide + 0.04)), knee, knee.clone().lerp(foot, 0.6), foot], [0.07 * back, 0.062 * back, 0.046 * back, 0.036, 0.032], 10)
    for (let toe = 0; toe < 5; toe++) { const a = side * (0.15 + 0.38 * toe), out = v3(Math.cos(a), 0, Math.sin(a)); shape.tube([foot, foot.clone().addScaledVector(out, 0.05), foot.clone().addScaledVector(out, 0.105).setY(-0.138)], [0.020, 0.013, 0.003], 6) }
  }
  const eyes = new Shape()
  for (const side of [-1, 1]) eyes.tube([v3(LONG * (0.36 - 0.162), 0.108, side * 0.071), v3(LONG * (0.36 - 0.162), 0.112, side * 0.080), v3(LONG * (0.36 - 0.162), 0.112, side * 0.0865)], [0.013, 0.012, 0.002], 12)
  return [shape.build(), eyes.build()]
}

const SCALY = /* glsl */`
  {
    vec2 scale_ = vec2(vOwn.x * 62.0, vOwn.z * 58.0 + vOwn.y * 58.0);
    scale_.x += 0.5 * mod(floor(scale_.y), 2.0);
    vec2 tile_ = abs(fract(scale_) - 0.5);
    float seam_ = smoothstep(0.34, 0.50, max(tile_.x, tile_.y)) * (1.0 - smoothstep(0.3, 1.0, fwidth(scale_.x) + fwidth(scale_.y))), tone_ = hash_(floor(scale_)), above_ = smoothstep(-0.45, 0.10, vLies.y);
    vec3 hide_ = mix(vec3(0.030, 0.031, 0.020), vec3(0.066, 0.062, 0.036), tone_ * 0.6 + 0.4 * cloudy_(vOwn.xz * 7.0));
    hide_ = mix(hide_, vec3(0.105, 0.098, 0.060), 0.35 * smoothstep(0.5, 0.75, cloudy_(vOwn.xz * 3.0 + 4.0)));
    diffuseColor.rgb = mix(vec3(0.30, 0.27, 0.16), hide_, above_) * (1.0 - 0.72 * seam_);
    vec2 lean_ = (fract(scale_) - 0.5) * (1.0 - smoothstep(0.3, 1.0, fwidth(scale_.x) + fwidth(scale_.y)));
    bumped_ = vec3(lean_.x, 0.0, lean_.y) * 0.85 + vec3(smooth_(vOwn.xz * 38.0) - 0.5, 0.0, smooth_(vOwn.zx * 41.0) - 0.5) * 0.5;
  }`

function hide() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.50 })
  material.customProgramCacheKey = () => 'swamp gator'
  material.onBeforeCompile = shader => {
    shader.uniforms.uSwim = material.userData.swim
    const bend = 'float along_ = max(0.10 - position.x, 0.0); float wag_ = sin(uSwim.x - along_ * 2.4) * uSwim.y * along_ * along_ * 0.13 + uSwim.z * along_ * along_ * 0.10;\n'
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uSwim;\nvarying vec3 vOwn, vLies;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvOwn = position;\nvLies = normal;\n${bend}transformed.z += wag_;`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOwn, vLies;\nuniform mat3 normalMatrix;\nvec3 bumped_;\n${NOISE_GLSL}`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + normalMatrix * bumped_);').replace('#include <color_fragment>', `#include <color_fragment>\n${SCALY}`)
  }
  return material
}

export function growEgret(flying) {
  const white = new Shape(), dark = new Shape(), gold = new Shape()
  const body = flying ? [v3(0.22, 0.02), v3(0.12, 0.01), v3(-0.02, 0), v3(-0.18, 0), v3(-0.34, 0.01), v3(-0.44, 0.02)] : [v3(0.14, 0.14), v3(0.10, 0.09), v3(0.02, 0.02), v3(-0.10, -0.05), v3(-0.24, -0.12), v3(-0.36, -0.18)]
  const flowing = (points, radii, sides, extra) => {
    const steps = 24, along = new THREE.CatmullRomCurve3(points).getPoints(steps), widths = new THREE.CatmullRomCurve3(radii.map((w, i) => v3(i, w, 0))).getPoints(steps).map(q => Math.max(q.y, 0.002))
    white.tube(along, widths, sides, extra)
  }
  flowing(body, [0.030, 0.062, 0.088, 0.080, 0.045, 0.006], 22, { flutes: a => 1 + 0.10 * Math.sin(a) })
  const neck = flying ? [v3(0.20, 0.02), v3(0.27, -0.055), v3(0.33, -0.02), v3(0.31, 0.065), v3(0.36, 0.085), v3(0.42, 0.075)] : [v3(0.12, 0.13), v3(0.20, 0.20), v3(0.215, 0.29), v3(0.15, 0.38), v3(0.135, 0.47), v3(0.175, 0.545), v3(0.235, 0.555)], fine = new THREE.CatmullRomCurve3(neck).getPoints(26)
  white.tube(fine, fine.map((_, i) => i > 25 ? 0.008 : i > 21 ? 0.0235 : lerp(0.036, 0.017, i / 22)), 12)
  const tip = fine.at(-1), pointing = flying ? v3(1, -0.02, 0) : v3(1, -0.08, 0)
  gold.tube([tip.clone().addScaledVector(pointing, -0.018), tip.clone().addScaledVector(pointing, 0.05), tip.clone().addScaledVector(pointing, 0.135)], [0.0125, 0.0078, 0.0012], 9)
  for (const side of [-1, 1]) {
    dark.tube([v3(tip.x - 0.022, tip.y + 0.008, side * 0.0165), v3(tip.x - 0.022, tip.y + 0.008, side * 0.0225)], [0.0055, 0.001], 8)
    if (flying) dark.tube([v3(-0.30, -0.02, side * 0.025), v3(-0.55, -0.02, side * 0.02), v3(-0.80, -0.035, side * 0.018)], [0.010, 0.0065, 0.004], 7)
    else {
      dark.tube([v3(-0.05, -0.08, side * 0.035), v3(-0.02, -0.28, side * 0.04), v3(-0.045, -0.30, side * 0.04), v3(-0.02, -0.56, side * 0.045)], [0.011, 0.0068, 0.0075, 0.0055], 7)
      for (const a of [-0.5, 0, 0.5, Math.PI]) dark.tube([v3(-0.02, -0.553, side * 0.045), v3(-0.02 + 0.075 * Math.cos(a), -0.563, side * 0.045 + 0.075 * Math.sin(a))], [0.005, 0.002], 5)
      flowing([v3(0.09, 0.07, side * 0.062), v3(-0.04, 0.0, side * 0.082), v3(-0.20, -0.09, side * 0.060), v3(-0.38, -0.175, side * 0.018)], [0.018, 0.052, 0.044, 0.004], 20, { flutes: a => 0.80 + 0.12 * Math.cos(2 * a) })
    }
  }
  return [white, dark, gold].map(shape => shape.build())
}

/** one wing, stretched out to the side from its shoulder, with separate feathers along its edge */
export function growWing() {
  const shape = new Shape(), up = v3(0, 1, 0)
  const front = t => v3(0.10 + 0.13 * Math.sin(Math.PI * Math.min(t * 1.25, 1)) - 0.20 * t * t, 0.03 * Math.sin(Math.PI * t), 0.05 + 0.72 * t)
  for (let i = 0; i < 26; i++) {
    const t = i / 25, root = front(t * 0.97), fan = lerp(0, 1.25, smoothstep(t, 0.55, 1)), out = v3(-Math.cos(fan), -0.03, Math.sin(fan)), far = lerp(0.27, 0.30, t), side = v3(Math.sin(fan), 0, Math.cos(fan)), first = shape.count
    for (const [s, w] of [[0, 0.028], [0.5, 0.030], [0.85, 0.022], [1, 0.004]]) for (const e of [-1, 1]) shape.corner(root.clone().addScaledVector(out, far * s).addScaledVector(side, e * w).setY(root.y - 0.03 * s * s + i % 2 * 0.002), up, 0, 0)
    for (let j = 0; j < 3; j++) { const o = first + 2 * j; shape.index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
  }
  const arm = Array.from({ length: 9 }, (_, i) => front(i / 8))
  shape.tube(arm, arm.map((_, i) => lerp(0.030, 0.007, i / 8)), 9)
  return shape.build()
}

const SHY = 11, SETTLED = 34, STARTLED = 17

export function createAnimals(land, ripples) {
  const random = chance(77), lairs = [], perches = []
  for (let k = 0; k < 900 && lairs.length < 13; k++) {
    const x = TILE * random(), z = TILE * random(), y = groundAt(x, z), open = openness(x, z), basks = lairs.length % 3 === 2
    if (basks ? y > 0.02 && y < 0.22 && open < 1.75 : y < -0.7 && open > 0.35 && open < 1.05) if (lairs.every(l => Math.hypot(nearest(l.x - x), nearest(l.z - z)) > 24) && trees.every(t => Math.hypot(nearest(t.x - x), nearest(t.z - z)) > 1.9)) lairs.push({ x, z, basks, heading: TAU * random(), size: 0.72 + 0.55 * random(), swim: { value: new THREE.Vector4(6 * random(), 0, 0.7 * (random() - 0.5), 0) }, hidden: 0, beat: 6 * random() })
  }
  for (const item of [...logs.map(l => ({ x: l.x, z: l.z, y: l.y + 0.29 * l.size })), ...knees.filter(k => k.size > 0.8 && openness(k.x, k.z) < 1.35).map(k => ({ x: k.x, z: k.z, y: k.y + k.size }))]) if (openness(item.x, item.z) < 1.9 && perches.length < 16 && random() < 0.6 && perches.every(p => Math.hypot(nearest(p.x - item.x), nearest(p.z - item.z)) > 15)) perches.push({ ...item, heading: TAU * random(), beat: 6 * random() })

  const [gatorBody, gatorEyes] = growGator(), eyed = new THREE.MeshStandardMaterial({ color: 0x8a6a14, roughness: 0.12 })
  const plain = (color, roughness, extra) => new THREE.MeshStandardMaterial({ color, roughness, ...extra }), plumage = plain(0xf3f1ea, 0.85, { side: THREE.DoubleSide }), leggy = plain(0x15130f, 0.6), beaky = plain(0xd9930f, 0.4), standing = growEgret(false), soaring = growEgret(true), wing = growWing(), mirroredWing = wing.clone().scale(1, 1, -1)
  mirroredWing.index.array.reverse()
  const mesh = (geometry, material) => Object.assign(new THREE.Mesh(geometry, material), { castShadow: true, receiveShadow: true, frustumCulled: false })

  for (const gator of lairs) {
    const skin = hide()
    skin.userData.swim = gator.swim
    gator.group = new THREE.Group()
    gator.group.add(mesh(gatorBody, skin), mesh(gatorEyes, eyed))
    gator.group.scale.setScalar(gator.size)
    Object.assign(gator, { atX: gator.x, atZ: gator.z, aim: gator.heading })
    land.add(gator.group)
  }
  for (const bird of perches) {
    Object.assign(bird, { group: new THREE.Group(), stands: new THREE.Group(), flies: new THREE.Group(), wings: [mesh(wing, plumage), mesh(mirroredWing, plumage)], aloft: 0, at: v3(bird.x, bird.y + 0.56, bird.z), way: v3() })
    bird.stands.add(...standing.map((shape, i) => mesh(shape, [plumage, leggy, beaky][i])))
    bird.flies.add(...soaring.map((shape, i) => mesh(shape, [plumage, leggy, beaky][i])), ...bird.wings)
    bird.group.add(bird.stands, bird.flies)
    land.add(bird.group)
  }

  function prowl(gator, t, dt, here, base) {
    const dx = nearest(gator.atX - here.x), dz = nearest(gator.atZ - here.y), far = Math.hypot(dx, dz), { group, swim } = gator
    group.visible = far < 75
    group.position.set(here.x + dx - base.x, 0, here.y + dz - base.y)
    if (gator.basks) {
      const y = groundAt(gator.atX, gator.atZ), c = Math.cos(gator.heading), s = Math.sin(gator.heading), ahead = groundAt(gator.atX + 0.7 * c, gator.atZ - 0.7 * s), behind = groundAt(gator.atX - 0.9 * c, gator.atZ + 0.9 * s), left = groundAt(gator.atX - 0.25 * s, gator.atZ - 0.25 * c), right = groundAt(gator.atX + 0.25 * s, gator.atZ + 0.25 * c)
      group.position.y = Math.max(y, (ahead + behind) / 2) + 0.128 * gator.size
      group.rotation.set(Math.atan2(left - right, 0.5), gator.heading, Math.atan2(ahead - behind, 1.6), 'YZX')
      swim.value.z = 0.5 + 0.12 * Math.sin(t * 0.21 + gator.beat)
      return
    }
    gator.hidden = damp(gator.hidden, far < SHY ? 1 : 0, far < SHY ? 1.5 : 0.10, dt)
    if (far < SETTLED * 2) {
      const roam = Math.hypot(nearest(gator.x - gator.atX), nearest(gator.z - gator.atZ)), ax = gator.atX + 3.5 * Math.cos(gator.heading), az = gator.atZ - 3.5 * Math.sin(gator.heading), blocked = groundAt(ax, az) > -0.5 || openness(ax, az) > 1.15
      const turn = blocked ? 0.5 : roam > 13 ? 0.4 * Math.sign(Math.sin(Math.atan2(-nearest(gator.z - gator.atZ), nearest(gator.x - gator.atX)) - gator.heading)) : 0.10 * Math.sin(t * 0.13 + gator.beat), pace = 0.10 + 0.22 * Math.max(Math.sin(t * 0.09 + gator.beat), 0) + 0.9 * gator.hidden * (1 - gator.hidden)
      gator.heading += turn * dt
      gator.atX += Math.cos(gator.heading) * pace * dt * (blocked ? 0.3 : 1)
      gator.atZ -= Math.sin(gator.heading) * pace * dt * (blocked ? 0.3 : 1)
      swim.value.x += dt * (1.2 + 7 * pace)
      swim.value.y = damp(swim.value.y, 0.5 + 2 * pace, 2, dt)
      if (far < 24 && gator.hidden < 0.7 && Math.random() < dt * (2 + 9 * pace)) ripples.plop((here.x + dx + 0.9 * gator.size * Math.cos(gator.heading)) , here.y + dz - 0.9 * gator.size * Math.sin(gator.heading), 0.10 + 0.6 * pace, 0.2)
    }
    group.position.y = -0.040 * gator.size + 0.006 * Math.sin(t * 0.8 + gator.beat) - 0.75 * gator.hidden ** 1.5
    group.rotation.set(0, gator.heading, 0.035 + 0.12 * gator.hidden, 'YZX')
  }

  function wade(bird, t, dt, here, base, noise) {
    const { at, way, group } = bird, dx = nearest(at.x - here.x), dz = nearest(at.z - here.y), far = Math.hypot(dx, dz)
    if (!bird.aloft && far < STARTLED + 9 * noise) {
      bird.aloft = 0.001
      const a = Math.atan2(dz, dx) + 0.9 * (Math.random() - 0.5)
      way.set(Math.cos(a), 0, Math.sin(a))
    }
    if (bird.aloft) {
      bird.aloft += dt
      const pace = 6.8 * smoothstep(bird.aloft, 0, 1.6), rises = lerp(2.6, 0.5, smoothstep(bird.aloft, 2, 7)) * smoothstep(bird.aloft, 0, 0.4) * (at.y < 26 ? 1 : 0)
      at.addScaledVector(way, pace * dt)
      at.y += rises * dt
      const turned = 0.16 * Math.sin(bird.aloft * 0.35) * dt, c = Math.cos(turned), s = Math.sin(turned)
      way.set(way.x * c - way.z * s, 0, way.x * s + way.z * c)
      const beat = bird.aloft * lerp(17, 12.5, smoothstep(bird.aloft, 0, 3)), lift = 0.75 * Math.sin(beat) * lerp(1.15, 0.8, smoothstep(bird.aloft, 0, 3))
      bird.wings[0].rotation.set(-lift - 0.1, 0.12 * Math.cos(beat), 0)
      bird.wings[1].rotation.set(lift + 0.1, -0.12 * Math.cos(beat), 0)
      group.rotation.set(0, Math.atan2(-way.z, way.x), 0.30 * (1 - smoothstep(bird.aloft, 0.8, 3)))
      if (far > 125) Object.assign(bird, { aloft: 0 }), at.set(bird.x, bird.y + 0.56, bird.z)
    } else {
      group.rotation.set(0, bird.heading + 0.5 * Math.sin(Math.floor(t * 0.16 + bird.beat) * 2.4), 0.04 * Math.sin(t * 0.5 + bird.beat))
    }
    bird.stands.visible = !bird.aloft
    bird.flies.visible = Boolean(bird.aloft)
    group.visible = far < 140
    group.position.set(here.x + dx - base.x, at.y + (bird.aloft ? 0.03 * Math.sin(bird.aloft * 13) : 0), here.y + dz - base.y)
  }

  let t = 0
  return {
    gators: lairs, egrets: perches,
    update(dt, here, base, noise) {
      t += dt
      for (const gator of lairs) prowl(gator, t, dt, here, base)
      for (const bird of perches) wade(bird, t, dt, here, base, noise)
    },
  }
}
