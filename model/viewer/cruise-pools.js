import * as THREE from 'three'
import { LIDO, POOLS, TUBS } from './cruise-plan.js'

const { clamp, damp } = THREE.MathUtils
const GRAVITY = 9.81, DEEP = 1.42, FULL = LIDO - 0.28, LIP = 0.44, TUB_FULL = LIDO + 0.52, CORNER = 1.6, FADES = 0.10, REFILL = 0.004

const pitchOf = length => Math.sqrt(GRAVITY * Math.PI / length * Math.tanh(Math.PI * DEEP / length))

/** the swimming pools, whose water swings from end to end as the ship works and leaps over the coping when it swings too far */
export function createPools(ship, uniforms, spill) {
  const group = new THREE.Group()
  const pools = POOLS.map(pool => {
    const { x, z, long, wide } = pool, swing = { value: new THREE.Vector4(0, 0, 0, 0) }, shape = new THREE.PlaneGeometry(long, wide, 28, 20).rotateX(-Math.PI / 2)
    const mesh = new THREE.Mesh(shape, water({ ...uniforms, uSwing: swing, uHalf: { value: new THREE.Vector3(long / 2, wide / 2, CORNER) } }))
    mesh.position.set(x, FULL, z)
    group.add(mesh)
    return { ...pool, swing, mesh, along: { value: 0, speed: 0, pace: pitchOf(long) }, across: { value: 0, speed: 0, pace: pitchOf(wide) }, lost: 0 }
  })
  for (const { x, z, r } of TUBS) {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 36).rotateX(-Math.PI / 2), water({ ...uniforms, uSwing: { value: new THREE.Vector4(0, 0, 1, 0) }, uHalf: { value: new THREE.Vector3(r, r, r) } }))
    mesh.position.set(x, TUB_FULL, z)
    group.add(mesh)
  }
  group.traverse(part => { if (part.isMesh) Object.assign(part, { receiveShadow: true, renderOrder: -0.6 }) })
  const before = { pitch: 0, roll: 0 }

  function swingOn(mode, wanted, dt) {
    mode.speed += ((wanted - mode.value) * mode.pace ** 2 - mode.speed * (2 * FADES * mode.pace + 0.55 * Math.abs(mode.speed))) * dt
    mode.value = clamp(mode.value + mode.speed * dt, -1.35, 1.35)
  }

  function advance(dt) {
    if (dt <= 0) return
    const pitching = (ship.pitch.speed - before.pitch) / dt, rolling = (ship.roll.speed - before.roll) / dt
    before.pitch = ship.pitch.speed
    before.roll = ship.roll.speed
    const fore = -ship.pitch.value + clamp(LIDO * pitching / GRAVITY, -0.3, 0.3), abeam = ship.roll.value - clamp(LIDO * rolling / GRAVITY, -0.3, 0.3)
    for (const pool of pools) {
      const { along, across, long, wide, swing } = pool
      swingOn(along, 0.4 * long * fore, dt)
      swingOn(across, 0.4 * wide * abeam, dt)
      for (const [mode, reach, way] of [[along, long / 2, 'x'], [across, wide / 2, 'z']]) {
        const over = Math.abs(mode.value) - pool.lost - LIP
        if (over < 0.02) continue
        pool.lost = Math.min(pool.lost + over * 0.30 * dt, 0.95)
        spill(pool, way, Math.sign(mode.value) * reach, clamp(over / 0.5, 0.05, 1), dt)
      }
      if (Math.abs(along.value) + Math.abs(across.value) < 0.25) pool.lost = Math.max(pool.lost - REFILL * dt, 0)
      swing.value.set(along.value, across.value, clamp(Math.abs(along.speed) + Math.abs(across.speed), 0, 1), damp(swing.value.w, pool.lost, 3, dt))
    }
  }

  function renew() {
    for (const { along, across, swing } of pools) {
      Object.assign(along, { value: 0, speed: 0 })
      Object.assign(across, { value: 0, speed: 0 })
      swing.value.set(0, 0, 0, 0)
    }
    for (const pool of pools) pool.lost = 0
    Object.assign(before, { pitch: ship.pitch.speed, roll: ship.roll.speed })
  }

  return { group, pools, advance, renew }
}

function water(uniforms) {
  const material = new THREE.MeshStandardMaterial({ color: 0x1d8fa3, roughness: 0.06, transparent: true, opacity: 0.42, depthWrite: false })
  material.customProgramCacheKey = () => 'cruise pool'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    const swell = /* glsl */`
      uniform vec4 uSwing;
      uniform vec3 uHalf;
      uniform float uTime;
      varying vec2 vPool;
      float swung(vec2 p) {
        vec2 at = clamp(p / uHalf.xy, -1.0, 1.0) * 1.5708;
        float along = uSwing.x * sin(at.x), across = uSwing.y * sin(at.y);
        return max(along + across + 0.18 * (abs(uSwing.x) * uSwing.x * sin(at.x) * cos(2.0 * at.x)) - uSwing.w, -1.35);
      }`
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${swell}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = position.xz;\ntransformed.y += min(swung(vPool), 0.75);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${swell}
      float speck(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(speck(i), speck(i + vec2(1.0, 0.0)), f.x), mix(speck(i + vec2(0.0, 1.0)), speck(i + 1.0), f.x), f.y); }
      vec2 rippled(vec2 p) {
        vec2 slope = vec2(0.0);
        for (int i = 0; i < 7; i++) {
          float a = float(i) * 2.4 + 0.5, k = 3.2 * pow(1.42, float(i)), lost = 1.0 - smoothstep(0.25, 1.2, fwidth(p.x + p.y) * k);
          vec2 d = vec2(cos(a), sin(a));
          slope += d * cos(dot(p, d) * k + uTime * sqrt(9.81 * k * 0.55) + a * 7.0) * lost;
        }
        return slope * (0.010 + 0.035 * uSwing.z);
      }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec2 corner = abs(vPool) - uHalf.xy + uHalf.z;
        if (length(max(corner, 0.0)) > uHalf.z) discard;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 lean = vec2(swung(vPool + vec2(0.1, 0.0)) - swung(vPool - vec2(0.1, 0.0)), swung(vPool + vec2(0.0, 0.1)) - swung(vPool - vec2(0.0, 0.1))) / 0.2 + rippled(vPool);
        normal = normalize(normal - vShipX * lean.x - vShipZ * lean.y);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 drawn = vPool + 0.7 * vec2(cloud(vPool * 0.9 + uTime * 0.11), cloud(vPool * 0.9 + 9.0 - uTime * 0.13));
        float lace = 1.0 - abs(2.0 * cloud(drawn * 2.3 + uTime * 0.17) - 1.0), fine = cloud(drawn * 9.0 - uTime * 0.3);
        float churned = smoothstep(0.55, 1.0, uSwing.z) * smoothstep(0.62, 0.98, lace * (0.72 + 0.42 * fine)) * smoothstep(0.30, 0.65, cloud(vPool * 0.35 + uTime * 0.08));
        diffuseColor = mix(diffuseColor, vec4(0.85, 0.93, 0.94, 0.8), 0.6 * churned);`)
    shader.vertexShader = shader.vertexShader.replace('varying vec2 vPool;', 'varying vec2 vPool;\nvarying vec3 vShipX, vShipZ;').replace('vPool = position.xz;', 'vPool = position.xz;\nvShipX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));\nvShipZ = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));')
    shader.fragmentShader = shader.fragmentShader.replace('varying vec2 vPool;', 'varying vec2 vPool;\nvarying vec3 vShipX, vShipZ;')
  }
  return material
}
