import * as THREE from 'three'
import { createField, updateField } from './field.js'
import { SKY_GLSL, flash, lace, squall, weather, hazed } from './sea.js'
import { worn } from './motoryacht-skin.js'

const { clamp, smoothstep } = THREE.MathUtils
export const POOL = { x: 2.4, deck: 7.65, rim: 0.635, level: 0.52, radius: 1.045 }
const N = 46, CELL = 2.2 / (N - 2), STEP = 1 / 180, MOST_STEPS = 9, FASTEST = 5, DAMPING = 0.9, BREAKING = 1.1, SPOKES = 48, REFILL = 0.004, OUTER = 1.42
const floorAt = r => r < 0.72 ? 0.04 : 0.17

export class SloshingPool {
  constructor() {
    const n = N * N
    Object.assign(this, { n, bed: new Float32Array(n), depth: new Float32Array(n), u: new Float32Array(n), v: new Float32Array(n), foam: new Float32Array(n), change: new Float32Array(n), wet: new Uint8Array(n), brim: [], owed: 0, pouring: new Float32Array(SPOKES), soaked: new Float32Array(SPOKES), poured: 0, leapt: [] })
    for (let i = 0; i < n; i++) {
      const x = this.xOf(i), z = this.zOf(i), r = Math.hypot(x, z)
      this.wet[i] = r < POOL.radius ? 1 : 0
      this.bed[i] = floorAt(r)
    }
    this.cells = Array.from({ length: n }, (_, i) => i).filter(i => this.wet[i])
    this.brim = this.cells.filter(i => [1, -1, N, -N].some(d => !this.wet[i + d])).map(i => ({ i, spoke: this.spokeOf(this.xOf(i), this.zOf(i)), x: this.xOf(i), z: this.zOf(i) }))
    this.wide = 2 * Math.PI * POOL.radius / this.brim.length
    this.full = this.cells.reduce((sum, i) => sum + (POOL.level - this.bed[i]) * CELL * CELL, 0)
    this.renew()
  }

  xOf(i) { return (i % N - (N - 1) / 2) * CELL }
  zOf(i) { return (Math.floor(i / N) - (N - 1) / 2) * CELL }
  spokeOf(x, z) { return (Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 1) * SPOKES)) % SPOKES }

  renew() {
    for (const i of this.cells) this.depth[i] = POOL.level - this.bed[i]
    for (const field of [this.u, this.v, this.foam, this.pouring, this.soaked]) field.fill(0)
    this.volume = this.full
  }

  levelAt(x, z) {
    const i = clamp(Math.round((x - POOL.x) / CELL + (N - 1) / 2), 0, N - 1) + N * clamp(Math.round(z / CELL + (N - 1) / 2), 0, N - 1)
    return POOL.deck + this.bed[i] + (this.wet[i] ? this.depth[i] : 0)
  }

  stir(x, z, push) {
    for (const i of this.cells) {
      const far = Math.hypot(this.xOf(i) - x + POOL.x, this.zOf(i) - z)
      if (far < 0.5 && far > 0.02) {
        this.u[i] += push * (this.xOf(i) - x + POOL.x) / far * (1 - 2 * far)
        this.v[i] += push * (this.zOf(i) - z) / far * (1 - 2 * far)
        this.foam[i] = Math.min(this.foam[i] + push * 0.3, 1)
      }
    }
  }

  flow(dt, pull) {
    const { bed, depth, u, v, wet, foam, change, cells } = this, heavy = Math.max(-pull[1], 1.5), calm = v => Math.exp(-(DAMPING + BREAKING * v * v) * dt)
    for (const i of cells) {
      const here = bed[i] + depth[i], east = i + 1, south = i + N
      if (wet[east]) {
        u[i] = clamp((u[i] + dt * (pull[0] - heavy * (bed[east] + depth[east] - here) / CELL)) * calm(u[i]), -FASTEST, FASTEST)
        if (u[i] > 0 ? depth[i] < 0.002 || here < bed[east] : depth[east] < 0.002 || bed[east] + depth[east] < bed[i]) u[i] = 0
      } else u[i] = 0
      if (wet[south]) {
        v[i] = clamp((v[i] + dt * (pull[2] - heavy * (bed[south] + depth[south] - here) / CELL)) * calm(v[i]), -FASTEST, FASTEST)
        if (v[i] > 0 ? depth[i] < 0.002 || here < bed[south] : depth[south] < 0.002 || bed[south] + depth[south] < bed[i]) v[i] = 0
      } else v[i] = 0
    }
    change.fill(0)
    const most = 0.24 * CELL / dt
    for (const i of cells) {
      if (u[i]) {
        const from = u[i] > 0 ? i : i + 1, moved = clamp(u[i], -most, most) * depth[from] * dt / CELL
        change[i] -= moved
        change[i + 1] += moved
      }
      if (v[i]) {
        const from = v[i] > 0 ? i : i + N, moved = clamp(v[i], -most, most) * depth[from] * dt / CELL
        change[i] -= moved
        change[i + N] += moved
      }
    }
    for (const i of cells) {
      const rush = Math.abs(change[i]) / dt
      depth[i] = Math.max(depth[i] + change[i], 0)
      foam[i] = Math.min(Math.max(foam[i] - 0.35 * dt, 0) + Math.max(rush - 0.7, 0) * 2.2 * dt, 1)
    }
    for (const edge of this.brim) {
      const { i, spoke, x, z } = edge, r = Math.hypot(x, z), outward = Math.max((u[i - 1] * x + v[i - N] * z) / r, (u[i] * x + v[i] * z) / r, 0), over = bed[i] + depth[i] + 0.05 * outward * outward - POOL.rim
      if (over <= 0) continue
      const rate = 0.55 * Math.sqrt(2 * heavy) * over ** 1.5 + 0.4 * outward * over, lost = Math.min(rate * this.wide * dt, depth[i] * 0.5 * CELL * CELL)
      depth[i] -= lost / (CELL * CELL)
      foam[i] = Math.min(foam[i] + 3 * dt, 1)
      this.pouring[spoke] += lost
      this.poured += lost
      if (this.leapt.length < 24 && Math.random() < lost * 900) this.leapt.push([x / r, z / r, over, outward])
    }
  }

  update(dt, pull) {
    this.leapt.length = 0
    this.poured = 0
    this.pouring.forEach((_, k) => { this.pouring[k] = 0 })
    this.owed = Math.min(this.owed + dt, MOST_STEPS * STEP)
    while (this.owed >= STEP) {
      this.owed -= STEP
      this.flow(STEP, pull)
    }
    this.volume = this.cells.reduce((sum, i) => sum + this.depth[i], 0) * CELL * CELL
    const short = this.full - this.volume, still = 1 - smoothstep(Math.hypot(pull[0], pull[2]), 0.4, 1.4)
    if (short > 0) for (const i of this.cells) this.depth[i] += Math.min(REFILL * still * dt, short) / (this.cells.length * CELL * CELL)
  }
}

const TILES_GLSL = /* glsl */`
  vec3 tiles(vec3 at, bool wall) {
    vec2 grid = wall ? vec2(atan(at.z, at.x) * 40.0, at.y / 0.026) : at.xz / 0.026, cell = floor(grid), edge = abs(fract(grid) - 0.5);
    vec2 soft = fwidth(grid) + 0.02, joint = smoothstep(0.45 - soft, 0.45 + soft, edge);
    vec3 glass = mix(vec3(0.09, 0.36, 0.42), vec3(0.22, 0.58, 0.62), hash21(cell + 3.0));
    return mix(glass, vec3(0.62), 0.6 * max(joint.x, joint.y) * (1.0 - smoothstep(0.4, 1.2, max(soft.x, soft.y))));
  }`

export function createPool(light, spray) {
  const water = new SloshingPool(), group = new THREE.Group(), values = new Float32Array(N * N * 4), surface = createField(values, N, N, THREE.RGBAFormat), run = new Float32Array(SPOKES * 4), spill = createField(run, SPOKES, 1, THREE.RGBAFormat)
  spill.wrapS = THREE.RepeatWrapping
  const lit = { uFlash: flash, uPour: squall, uLight: { value: light }, uGale: weather.uniforms.uGale, uFair: weather.uniforms.uFair, uLace: lace, uLit: worn.uLit, uTime: worn.uTime }
  const rings = 30, spokes = 72, position = [0, 0, 0], index = []
  for (let r = 1; r <= rings; r++) for (let s = 0; s < spokes; s++) position.push(POOL.radius * r / rings * Math.cos(2 * Math.PI * s / spokes), 0, POOL.radius * r / rings * Math.sin(2 * Math.PI * s / spokes))
  const at = (r, s) => r ? 1 + (r - 1) * spokes + s % spokes : 0
  for (let r = 0; r < rings; r++) for (let s = 0; s < spokes; s++) {
    index.push(at(r, s), at(r + 1, s + 1), at(r + 1, s))
    if (r) index.push(at(r, s), at(r, s + 1), at(r + 1, s + 1))
  }
  const disc = new THREE.BufferGeometry()
  disc.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  disc.setIndex(index)
  const top = new THREE.Mesh(disc, hazed(new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...lit, uSurface: { value: surface }, uBroken: { value: 0 } },
    vertexShader: /* glsl */`
      uniform sampler2D uSurface;
      varying vec3 vAt, vWorld;
      void main() {
        vec4 s = texture2D(uSurface, position.xz / ${(CELL * N).toFixed(4)} + 0.5);
        vAt = vec3(position.x, s.r, position.z);
        vec4 world = modelMatrix * vec4(vAt, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${SKY_GLSL}
      ${TILES_GLSL}
      uniform sampler2D uSurface, uLace;
      uniform mat4 modelMatrix;
      uniform float uLit, uTime;
      varying vec3 vAt, vWorld;
      float wave(vec2 p) { return vnoise(p * 6.0 + uTime * 0.8) * 0.5 + vnoise(p.yx * 13.0 - uTime * 1.2) * 0.3 + vnoise(p * 27.0 + uTime * 1.7) * 0.2; }
      float caustic(vec2 p) {
        float a = abs(vnoise(p * 9.0 + uTime * 0.8) - 0.5), b = abs(vnoise(p.yx * 11.0 - uTime * 0.7) - 0.5);
        return pow(1.0 - min(a, b) * 2.0, 9.0);
      }
      void main() {
        vec2 uv = vAt.xz / ${(CELL * N).toFixed(4)} + 0.5, e = vec2(1.0 / ${N.toFixed(1)}, 0.0);
        vec4 s = texture2D(uSurface, uv);
        vec2 grade = vec2(texture2D(uSurface, uv + e.xy).r - texture2D(uSurface, uv - e.xy).r, texture2D(uSurface, uv + e.yx).r - texture2D(uSurface, uv - e.yx).r) / ${(2 * CELL).toFixed(4)};
        float d = 0.02, w = wave(vAt.xz);
        vec2 ripple = vec2(wave(vAt.xz + vec2(d, 0.0)) - w, wave(vAt.xz + vec2(0.0, d)) - w) / d * (0.016 + 0.03 * s.b);
        vec3 n = normalize(vec3(-grade.x - ripple.x, 1.0, -grade.y - ripple.y)), eye = normalize(transpose(mat3(modelMatrix)) * (cameraPosition - vWorld));
        if (dot(n, eye) < 0.05) n = normalize(n + eye * (0.05 - dot(n, eye)));
        float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, eye), 0.0), 5.0);
        vec3 down = refract(-eye, n, 0.752), hit = vAt;
        float bottom = length(vAt.xz) < 0.72 ? 0.04 : 0.17, reach = max(vAt.y - bottom, 0.0) / max(-down.y, 0.08);
        float a = dot(down.xz, down.xz), b = dot(vAt.xz, down.xz), c = dot(vAt.xz, vAt.xz) - ${(POOL.radius ** 2).toFixed(4)};
        float side = (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-4);
        bool wall = side < reach;
        float path = min(reach, side);
        hit = vAt + down * path;
        vec3 open_ = skyBase(vec3(0.0, 1.0, 0.0)) * 1.5;
        float lights = caustic(hit.xz + 0.3 * n.xz) * exp(-path);
        vec3 lamp = vec3(0.35, 0.95, 1.0) * uLit * 0.42;
        vec3 body = tiles(hit, wall) * (open_ * (0.55 + 0.9 * lights) + lamp * (0.6 + 1.3 * lights));
        body *= exp(-path * vec3(1.5, 0.28, 0.20));
        body += (vec3(0.02, 0.12, 0.13) * open_ + vec3(0.02, 0.20, 0.22) * uLit * 0.35) * (1.0 - exp(-path * 1.4));
        vec3 r = reflect(-eye, n);
        r.y = abs(r.y) + 0.04;
        vec3 mirror = skyBase(normalize(mat3(modelMatrix) * r)) * mix(1.0, 0.25, smoothstep(0.75, 0.95, r.y));
        vec3 colour = mix(body, mirror, fresnel);
        float web = texture2D(uLace, vAt.xz / 0.9 + uTime * 0.02).r * 0.6 + texture2D(uLace, vAt.zx / 0.37 - uTime * 0.03).r * 0.4;
        colour = mix(colour, (open_ + 0.25 * uLit) * vec3(0.86, 0.93, 0.95), smoothstep(1.0 - 0.75 * s.b, 1.15 - 0.55 * s.b, web + 0.25 * s.b) * 0.85);
        if (s.g < 0.004) discard;
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })))
  top.receiveShadow = false
  const skirt = [], quads = [], profile = [[POOL.radius, POOL.rim + 0.006, 0], [1.22, POOL.rim + 0.008, 0.12], [1.405, POOL.rim + 0.006, 0.24], [OUTER + 0.012, 0.60, 0.3], [OUTER + 0.016, 0.3, 0.45], [OUTER + 0.02, 0.012, 0.6], [1.7, 0.011, 0.75], [2.1, 0.010, 0.9], [2.45, 0.009, 1]], around = 96
  for (let s = 0; s <= around; s++) for (const [r, y, along] of profile) skirt.push([r * Math.cos(2 * Math.PI * s / around), y, r * Math.sin(2 * Math.PI * s / around), s / around, along])
  for (let s = 0; s < around; s++) for (let p = 0; p < profile.length - 1; p++) {
    const o = s * profile.length + p, w = profile.length
    quads.push(o, o + w, o + 1, o + 1, o + w, o + w + 1)
  }
  const sheet = new THREE.BufferGeometry()
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(skirt.flatMap(v => v.slice(0, 3)), 3))
  sheet.setAttribute('place', new THREE.Float32BufferAttribute(skirt.flatMap(v => v.slice(3)), 2))
  sheet.setIndex(quads)
  const over = new THREE.Mesh(sheet, hazed(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...lit, uSpill: { value: spill } },
    vertexShader: 'attribute vec2 place;\nvarying vec2 vPlace;\nvarying vec3 vWorld;\nvoid main() { vPlace = place; vec4 world = modelMatrix * vec4(position, 1.0); vWorld = world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }',
    fragmentShader: /* glsl */`
      ${SKY_GLSL}
      uniform sampler2D uSpill, uLace;
      uniform float uTime, uLit;
      varying vec2 vPlace;
      varying vec3 vWorld;
      void main() {
        vec4 s = texture2D(uSpill, vec2(vPlace.x, 0.5));
        vec2 at = vec2(vPlace.x * 12.0, vPlace.y * 2.2);
        float strands = texture2D(uLace, vec2(at.x * 0.9, at.y * 0.45 - uTime * 0.9)).r * 0.6 + texture2D(uLace, vec2(at.x * 2.3 + 0.3, at.y - uTime * 1.6)).r * 0.4, ragged = vnoise(at * vec2(3.0, 2.0)) * 0.6 + vnoise(at * vec2(9.0, 5.0)) * 0.4;
        float front = s.g * 1.15 - vPlace.y + 0.75 * (ragged - 0.5) * smoothstep(0.55, 0.8, vPlace.y) - 0.35 * smoothstep(0.75, 1.0, vPlace.y), moving = clamp(s.r, 0.0, 1.0) * smoothstep(0.0, 0.2, s.g * 1.4 - vPlace.y);
        float wet = smoothstep(0.0, 0.10, front) * smoothstep(0.02, 0.15, s.g), foam = moving * smoothstep(0.62 - 0.4 * moving, 0.95 - 0.35 * moving, strands);
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld))), eye = normalize(cameraPosition - vWorld);
        if (dot(n, eye) < 0.0) n = -n;
        n = normalize(n + 0.35 * moving * vec3(strands - 0.5, 0.0, 0.5 - strands) + 0.03 * (ragged - 0.5));
        float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(n, eye), 0.0), 5.0);
        vec3 r = reflect(-eye, n);
        r.y = abs(r.y) + 0.05;
        vec3 sky = skyBase(normalize(r)) * 0.8, white = skyBase(vec3(0.0, 1.0, 0.0)) * 1.6 + 0.2 * uLit;
        float alpha = max(wet * mix(0.22, 1.0, fresnel), foam * 0.85);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(mix(sky * fresnel / max(wet * mix(0.22, 1.0, fresnel), 0.05), white, foam), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })))
  over.renderOrder = -0.55
  top.frustumCulled = over.frustumCulled = false
  group.add(top, over)
  group.position.set(POOL.x, POOL.deck, 0)

  const point = new THREE.Vector3(), velocity = new THREE.Vector3()
  function show() {
    const { bed, depth, foam, wet } = water
    for (let i = 0; i < water.n; i++) if (wet[i]) values.set([bed[i] + depth[i], depth[i], foam[i], 1], i * 4)
    for (let i = 0; i < water.n; i++) {
      if (wet[i]) continue
      const near = [1, -1, N, -N, N + 1, N - 1, 1 - N, -1 - N].map(d => i + d).filter(k => k >= 0 && k < water.n && wet[k])
      if (near.length) for (let c = 0; c < 3; c++) values[i * 4 + c] = near.reduce((sum, k) => sum + values[k * 4 + c], 0) / near.length
    }
    updateField(surface)
  }
  show()

  return {
    water, group,
    levelAt: (x, z) => water.levelAt(x, z),
    renew() {
      water.renew()
      run.fill(0)
      show()
    },
    update(dt, pull, carried) {
      if (dt <= 0) return
      water.update(dt, pull)
      for (let k = 0; k < SPOKES; k++) {
        const rate = water.pouring[k] / dt, near = Math.max(water.pouring[(k + 1) % SPOKES], water.pouring[(k + SPOKES - 1) % SPOKES]) / dt, flowing = clamp(Math.max(rate, 0.6 * near) * 260, 0, 1)
        run[k * 4] += (flowing - run[k * 4]) * (1 - Math.exp(-(flowing > run[k * 4] ? 14 : 2.2) * dt))
        run[k * 4 + 1] = clamp(run[k * 4 + 1] + (flowing > 0.02 ? 1.8 * flowing : -0.02) * dt, 0, 1)
      }
      updateField(spill)
      show()
      group.updateWorldMatrix(true, false)
      for (const [x, z, high, outward] of water.leapt) {
        point.set(x * 1.12, POOL.rim + 0.05 + high * Math.random(), z * 1.12).applyMatrix4(group.matrixWorld)
        const out = 0.7 + 1.1 * outward * Math.random() + 2 * high
        velocity.set(x * out, 0.8 + 3.5 * high + 1.2 * Math.random(), z * out).transformDirection(group.matrixWorld).multiplyScalar(Math.hypot(out, 1.4)).add(carried)
        spray.emit(point, velocity, 0.35, Math.random() < 0.25 ? 'sheet' : 'drop', 0.7)
      }
    },
  }
}
