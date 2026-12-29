import * as THREE from 'three'
import { AFTERDECK } from './dreadnought/afterdeck.js'
import { DECK } from './dreadnought-plan.js'

const { clamp } = THREE.MathUtils
const GRAVITY = 9.81, GIRTH = 0.90, ROLLS = 0.0035, SKIDS = 0.20, SWING = 0.95, BOUNCE = 0.34, STEP = 1 / 120
const RED = 'red', WHITE = 'white', IRON = 'iron'
const BODY = [[RED, -1.45, 0.02], [RED, -1.44, 0.34], [RED, -1.22, 0.36], [RED, -1.20, 0.52], [RED, -0.95, 0.72], [WHITE, -0.45, 0.88], [WHITE, -0.44, 0.885], [RED, -0.10, 0.90], [RED, 0.10, 0.90], [WHITE, 0.40, 0.85], [WHITE, 0.41, 0.85], [RED, 0.78, 0.72], [RED, 1.02, 0.55], [RED, 1.05, 0.02]]
const FEELERS = [[-1.42, 0.40], [-0.95, 0.74], [-0.45, 0.88], [0, 0.90], [0.45, 0.85], [0.95, 0.68], [1.62, 0.70]]
const BERTHS = [[-21.8, 5.2, 0.28], [-21.8, -5.2, -0.28]]

function clearance(x, z) {
  const { columns, rows, cell, clear } = AFTERDECK, u = clamp((x - AFTERDECK.x) / cell, 0, columns - 1.001), v = clamp((z - AFTERDECK.z) / cell, 0, rows - 1.001)
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (c, r) => Math.max(clear[r * columns + c], -0.25)
  return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
}

function coats() {
  const paint = (color, roughness, metalness = 0) => {
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness })
    material.customProgramCacheKey = () => 'mine'
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vOwn;
        float chance(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float lump(vec3 p) { vec3 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(mix(chance(i), chance(i + vec3(1, 0, 0)), f.x), mix(chance(i + vec3(0, 1, 0)), chance(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(chance(i + vec3(0, 0, 1)), chance(i + vec3(1, 0, 1)), f.x), mix(chance(i + vec3(0, 1, 1)), chance(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float grime = lump(vOwn * 2.3) * 0.6 + lump(vOwn * 7.0) * 0.4, scuffed = lump(vec3(vOwn.x * 70.0, vOwn.yz * 16.0)) * 0.5 + lump(vOwn * 90.0) * 0.5, girth = length(vOwn.yz);
        diffuseColor.rgb *= 0.74 + 0.40 * grime;
        float bare = smoothstep(0.76, 0.84, scuffed + 0.10 * smoothstep(0.80, 0.90, girth));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.11, 0.10), 0.6 * bare);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * (0.85 + 0.35 * grime);')
    }
    return material
  }
  return { [RED]: paint(0xb8240f, 0.46), [WHITE]: paint(0xd8d5cb, 0.5), [IRON]: paint(0x3b3b39, 0.5, 0.5) }
}

function build(paints) {
  const mine = new THREE.Group(), add = (shape, coat) => mine.add(new THREE.Mesh(shape, paints[coat]))
  for (let from = 0; from < BODY.length - 1;) {
    let to = from + 1
    while (to < BODY.length - 1 && BODY[to][0] === BODY[from][0]) to++
    add(new THREE.LatheGeometry(BODY.slice(from, to + 1).map(([, along, r]) => new THREE.Vector2(r, along)), 56).rotateZ(-Math.PI / 2), BODY[from][0])
    from = to
  }
  for (const at of [-0.445, 0.405]) add(new THREE.TorusGeometry(at < 0 ? 0.884 : 0.852, 0.016, 8, 56).rotateY(Math.PI / 2).translate(at, 0, 0), IRON)
  for (let k = 0; k < 6; k++) {
    const a = k * Math.PI / 3, out = [Math.cos(a), Math.sin(a)]
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.78, 10).rotateZ(Math.PI / 2).translate(1.23, 0.60 * out[0], 0.60 * out[1]), RED)
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.60, 10).translate(0, 0.30, 0).rotateX(a).translate(1.62, 0, 0), RED)
  }
  add(new THREE.TorusGeometry(0.62, 0.085, 10, 44).rotateY(Math.PI / 2).translate(1.62, 0, 0), RED)
  add(new THREE.CylinderGeometry(0.10, 0.16, 0.26, 18).rotateZ(-Math.PI / 2).translate(1.62, 0, 0), IRON)
  for (let k = 0; k < 12; k++) add(new THREE.SphereGeometry(0.026, 8, 6).translate(-1.21, 0.44 * Math.cos(k * Math.PI / 6), 0.44 * Math.sin(k * Math.PI / 6)), IRON)
  mine.traverse(part => { if (part.isMesh) Object.assign(part, { castShadow: true, receiveShadow: true }) })
  mine.rotation.order = 'YXZ'
  return mine
}

function contact() {
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vAt; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * exp(-9.0 * vAt.y * vAt.y) * (1.0 - smoothstep(0.55, 0.98, abs(vAt.x)))); }',
  }))
  shade.renderOrder = -0.4
  return shade
}

/** the two striped mines adrift on the after deck: heavy rollers that trundle downhill and fetch up against whatever stands there */
export function createMines(ship, clang) {
  const group = new THREE.Group(), paints = coats(), before = { pitch: 0, roll: 0 }
  const mines = BERTHS.map(() => ({ body: build(paints), shade: contact(), x: 0, z: 0, yaw: 0, vx: 0, vz: 0, turning: 0, spin: 0, quiet: 0 }))
  for (const { body, shade } of mines) group.add(body, shade)
  let owed = 0

  function strike(mine, armX, armZ, nx, nz, deep) {
    mine.x += nx * deep
    mine.z += nz * deep
    const closing = (mine.vx - mine.turning * armZ) * nx + (mine.vz + mine.turning * armX) * nz
    if (closing >= 0) return 0
    const lever = armX * nz - armZ * nx, push = -(1 + BOUNCE * clamp(-closing * 2, 0, 1)) * closing / (1 + lever * lever / SWING)
    mine.vx += push * nx
    mine.vz += push * nz
    mine.turning += push * lever / SWING
    return -closing
  }

  function ring(mine, hit) {
    if (hit < 0.35 || mine.quiet > 0) return
    mine.quiet = 0.25
    clang(clamp(hit / 4, 0.06, 0.8), mine)
  }

  function roll(mine, pullX, pullZ, dt) {
    const c = Math.cos(mine.yaw), s = Math.sin(mine.yaw), along = pullX * c + pullZ * s, across = -pullX * s + pullZ * c
    let skid = mine.vx * c + mine.vz * s, run = -mine.vx * s + mine.vz * c
    run += across * dt / 1.5
    run -= Math.sign(run) * Math.min(Math.abs(run), (ROLLS * GRAVITY + 0.035 * Math.abs(run)) * dt)
    skid += along * dt
    skid -= Math.sign(skid) * Math.min(Math.abs(skid), SKIDS * GRAVITY * dt)
    mine.turning += (0.045 * run - mine.turning) * 1.6 * dt
    mine.vx = skid * c - run * s
    mine.vz = skid * s + run * c
    mine.x += mine.vx * dt
    mine.z += mine.vz * dt
    mine.yaw += mine.turning * dt
    mine.spin += run / GIRTH * dt
    mine.quiet -= dt
    for (const [reach, r] of FEELERS) {
      const armX = reach * Math.cos(mine.yaw), armZ = reach * Math.sin(mine.yaw), x = mine.x + armX, z = mine.z + armZ, room = clearance(x, z)
      if (room >= r) continue
      let nx = clearance(x + 0.2, z) - clearance(x - 0.2, z), nz = clearance(x, z + 0.2) - clearance(x, z - 0.2)
      const long = Math.hypot(nx, nz)
      if (long < 1e-4) continue
      nx /= long
      nz /= long
      ring(mine, strike(mine, armX, armZ, nx, nz, Math.min(r - room, 0.05)))
    }
  }

  function jostle(a, b) {
    for (const [reachA, rA] of FEELERS) for (const [reachB, rB] of FEELERS) {
      const armAX = reachA * Math.cos(a.yaw), armAZ = reachA * Math.sin(a.yaw), armBX = reachB * Math.cos(b.yaw), armBZ = reachB * Math.sin(b.yaw)
      const dx = a.x + armAX - b.x - armBX, dz = a.z + armAZ - b.z - armBZ, gap = Math.hypot(dx, dz) || 1e-3, deep = rA + rB - gap
      if (deep <= 0) continue
      const nx = dx / gap, nz = dz / gap, shareX = (a.vx + b.vx) / 2, shareZ = (a.vz + b.vz) / 2
      for (const mine of [a, b]) { mine.vx -= shareX; mine.vz -= shareZ }
      const hit = strike(a, armAX, armAZ, nx, nz, Math.min(deep, 0.06) / 2) + strike(b, armBX, armBZ, -nx, -nz, Math.min(deep, 0.06) / 2)
      for (const mine of [a, b]) { mine.vx += shareX; mine.vz += shareZ }
      ring(a, hit)
    }
  }

  function show({ body, shade, x, z, yaw, spin }) {
    body.position.set(x, DECK + GIRTH, z)
    body.rotation.set(spin, -yaw, 0)
    shade.position.set(x, DECK + 0.015, z)
    shade.rotation.y = -yaw
  }

  function advance(dt) {
    if (dt <= 0) return
    const pitching = clamp((ship.pitch.speed - before.pitch) / dt, -0.4, 0.4), rolling = clamp((ship.roll.speed - before.roll) / dt, -0.4, 0.4)
    before.pitch = ship.pitch.speed
    before.roll = ship.roll.speed
    const pullX = -GRAVITY * Math.sin(ship.pitch.value) + DECK * pitching, pullZ = GRAVITY * Math.sin(ship.roll.value) - DECK * rolling
    owed = Math.min(owed + dt, 0.1)
    for (; owed >= STEP; owed -= STEP) {
      for (const mine of mines) roll(mine, pullX, pullZ, STEP)
      jostle(...mines)
    }
    mines.forEach(show)
  }

  function renew() {
    mines.forEach((mine, k) => {
      const [x, z, yaw] = BERTHS[k]
      Object.assign(mine, { x, z, yaw, vx: 0, vz: 0, turning: 0, quiet: 0 })
      show(mine)
    })
    Object.assign(before, { pitch: ship.pitch.speed, roll: ship.roll.speed })
  }

  renew()
  return { group, mines, advance, renew }
}
