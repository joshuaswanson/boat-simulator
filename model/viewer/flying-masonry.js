import * as THREE from 'three'
import { chance } from './chance.js'
import { level } from './level.js'
import { AFLOAT, BRICK, Pile, STONE, WOOD } from './masonry.js'
import { pour } from './venice-parts.js'

const { cos, sin, PI, max, min, random } = Math, { clamp } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0), PIECES = 150, PUFFS = 90, FALLS = 9.81, SINKS_AT = 1.4, STOPS_AT = -3.3, STAYS_DOWN = 4

/** a rough lump of masonry or a stick of timber, put down at any angle */
export function lump(pile, kind, colour, [w, h, d], place, turn, seed) {
  const own = new Pile().of(kind, colour, seed, 0.7), at = new THREE.Vector3(), rough = chance(seed * 9973)
  own.mark = pile.mark
  own.box(-w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2)
  if (kind !== WOOD) own.box(-w * 0.34, -h * 0.75, -d * 0.3, w * (0.1 + 0.3 * rough()), h * 0.3, d * 0.62)
  pour(pile, own, p => at.set(...p).applyEuler(turn).toArray().map((v, i) => v + place[i]))
}
/** What flies about while masonry breaks. `restsAt(x, z)` is how high the ground is where a piece can come to lie, or null over water. */
export function createFlying({ land, material, spray, drift, water, restsAt, tile, surface = () => level.value, dust: [shadowed, sunlit] = [[0.30, 0.25, 0.20], [0.54, 0.48, 0.40]] }) {
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), matrix = new THREE.Matrix4(), spun = new THREE.Quaternion(), flat = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), nothing = new THREE.Matrix4().makeScale(0, 0, 0), euler = new THREE.Euler()
  const shapes = [
    { kind: BRICK, colour: [0.90, 0.78, 0.70], size: [0.46, 0.20, 0.24] }, { kind: BRICK, colour: [0.86, 0.74, 0.68], size: [0.25, 0.07, 0.12] }, { kind: STONE, colour: [0.72, 0.70, 0.64], size: [0.62, 0.34, 0.40] }, { kind: WOOD, colour: [0.22, 0.14, 0.08], size: [1.1, 0.07, 0.10] },
  ].map(({ kind, colour, size }, k) => {
    const pile = new Pile()
    pile.mark = AFLOAT
    lump(pile, kind, colour, size, [0, 0, 0], euler.set(0, 0, 0), 0.13 + 0.2 * k)
    const geometry = pile.geometry(), mesh = new THREE.InstancedMesh(geometry, material, PIECES)
    geometry.setAttribute('paint', new THREE.InstancedBufferAttribute(new Float32Array(4 * PIECES).fill(1), 4))
    Object.assign(mesh, { count: 0, frustumCulled: false, receiveShadow: true })
    land.add(mesh)
    return { mesh, next: 0, pieces: [], floats: kind === WOOD }
  })
  const [CLUMP, LOOSE, BLOCK, STICK] = shapes

  const puffs = Array.from({ length: PUFFS }, () => ({ age: 1, lasts: 1 })), cloud = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2)), at = new THREE.InstancedBufferAttribute(new Float32Array(4 * PUFFS), 4), look = new THREE.InstancedBufferAttribute(new Float32Array(4 * PUFFS), 4)
  cloud.instanceCount = PUFFS
  cloud.setAttribute('at', at).setAttribute('look', look)
  const dust = new THREE.Mesh(cloud, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uLevel: level, uShadowed: { value: new THREE.Vector3(...shadowed) }, uSunlit: { value: new THREE.Vector3(...sunlit) } },
    vertexShader: 'attribute vec4 at, look;\nvarying vec2 vAt;\nvarying vec4 vLook;\nuniform float uLevel;\nvarying float vAbove;\nvoid main() { vAbove = (at.y + position.y * at.w - uLevel) / at.w; vAt = position.xy; vLook = look; vec4 p = modelViewMatrix * vec4(at.xyz, 1.0); p.xy += position.xy * at.w; gl_Position = projectionMatrix * p; p.z += min(at.w, -0.5 * p.z); vec4 front = projectionMatrix * p; gl_Position.z = front.z / front.w * gl_Position.w; if (look.x >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vAt;
      varying vec4 vLook;
      varying float vAbove;
      uniform vec3 uShadowed, uSunlit;
      float hash_(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float soft_(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash_(i), hash_(i + vec2(1, 0)), f.x), mix(hash_(i + vec2(0, 1)), hash_(i + 1.0), f.x), f.y); }
      void main() {
        float r = length(vAt), age = vLook.x;
        vec2 q = vAt * 1.6 + vLook.y * 40.0 + age * 0.4;
        float body = soft_(q) * 0.5 + soft_(q * 2.1 + 7.0) * 0.3 + soft_(q * 4.7 + 3.0) * 0.2, alpha = smoothstep(0.25, 0.75, body + 0.35 * (1.0 - r)) * (1.0 - smoothstep(0.35, 1.0, r)) * vLook.z * smoothstep(0.0, 0.6, vAbove) * smoothstep(0.0, 0.04, age) * pow(1.0 - age, 1.6);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(mix(uShadowed, uSunlit, smoothstep(-0.7, 0.8, vAt.y + 0.8 * (body - 0.5))), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  Object.assign(dust, { frustumCulled: false, visible: false })
  land.add(dust)
  let nextPuff = 0, busy = 0

  function throwOut(shape, x, y, z, vx, vy, vz) {
    const piece = { x, y, z, vx, vy, vz, turn: new THREE.Quaternion().random(), spin: new THREE.Vector3().randomDirection(), rate: 2 + 9 * random(), wet: false, down: 0, rests: false }
    shape.pieces[shape.next] = piece
    shape.next = (shape.next + 1) % PIECES
    busy = 30
  }
  function puff(x, y, z, size, speed, thick, along = 0, alongZ = 0) {
    const one_ = puffs[nextPuff = (nextPuff + 1) % PUFFS]
    Object.assign(one_, { x, y, z, vx: along + speed * (random() - 0.5), vy: 0.35 * speed * random(), vz: alongZ + speed * (random() - 0.5), size, age: 0, lasts: 1.8 + 2.6 * random(), seed: random(), thick })
    busy = 30
  }

  /** The masonry broken out of a hole, `volume` cubic metres of it: it springs back from the face as fast as it was hit, and is dragged along the way the boat was going. */
  function burst({ x, y, z, nx, nz, r, long = 1, high = 1 }, { volume, hit, slide }, timber) {
    const many = Math.round(clamp(3 + 42 * volume ** 0.7, 3, 110)), strength = clamp(volume ** 0.5 / 2, 0.02, 1), swept = 0.55 * slide
    for (let k = 0; k < many; k++) {
      const a = 2 * PI * random(), far = r * Math.sqrt(random()), s = far * cos(a) * long, kick = hit * (0.10 + 0.55 * random() ** 2), along = swept * (0.3 + 0.9 * random()) + 0.25 * hit * (random() - 0.5), shape = random() < 0.55 ? LOOSE : random() < 0.72 ? CLUMP : timber && random() < 0.5 ? STICK : BLOCK
      throwOut(shape, x + nz * s + 0.2 * nx, y + far * sin(a) * high, z - nx * s + 0.2 * nz, nx * kick + nz * along, hit * 0.35 * random() ** 1.5, nz * kick - nx * along)
    }
    for (let k = 0; k < 2 + 24 * strength; k++) puff(x + r * 1.4 * (random() - 0.5) + 0.4 * nx, y + r * (random() - 0.2), z + r * 1.4 * (random() - 0.5) + 0.4 * nz, 0.35 + 1.1 * r * (0.4 + random()), 0.3 + 0.35 * hit, 0.16 + 0.22 * strength, swept * nz, -swept * nx)
  }

  function splash(x, z, here, size) {
    point.set(x - here.x, 0.05, z - here.y)
    for (let k = 0; k < 4 + 9 * size; k++) {
      velocity.set(1.6 * (random() - 0.5) - drift.x, (0.8 + 2.4 * random()) * (0.6 + size), 1.6 * (random() - 0.5) - drift.y)
      spray.emit(point, velocity, 0.8, random() < 0.25 ? 'sheet' : 'drop', 0.3 + 0.8 * size)
    }
    water.ripples.plop(x % (64 * tile), z % (64 * tile), 1.2 + 2.5 * size, 0.18 + 0.3 * size)
  }

  /** `base` is the corner of the tile the land is drawn from */
  function fly(dt, here, base) {
    if (busy <= 0 || !dt) return
    busy -= dt
    shapes.forEach(shape => {
      const { mesh, pieces, floats } = shape
      pieces.forEach((one_, k) => {
        if (!one_.rests) {
          const { wet } = one_
          one_.vy -= FALLS * dt
          if (wet) {
            const drag = Math.exp(-5 * dt)
            one_.vx *= drag
            one_.vz *= drag
            one_.vy = floats ? (surface(one_.x, one_.z) - one_.y) * 3 : max(one_.vy * drag, -SINKS_AT)
            one_.down += dt
          }
          const x = one_.x + one_.vx * dt, z = one_.z + one_.vz * dt, floor = restsAt(x, z), high = floor === null ? -Infinity : floor + 0.06
          if (one_.y > high - 0.35) { one_.x = x; one_.z = z } else { one_.vx *= -0.3; one_.vz *= -0.3 }
          one_.y += one_.vy * dt
          const under = restsAt(one_.x, one_.z)
          if (under !== null && one_.y < under + 0.06 && one_.y > under - 0.6 && one_.vy < 0) {
            Object.assign(one_, { y: under + 0.06, vy: -0.25 * one_.vy, vx: 0.55 * one_.vx, vz: 0.55 * one_.vz, rate: 0.5 * one_.rate })
            if (one_.vy < 0.5) one_.rests = true
          }
          if (!wet && one_.y < surface(one_.x, one_.z)) {
            one_.wet = true
            one_.rate *= 0.25
            splash(one_.x, one_.z, here, shape === BLOCK ? 0.9 : shape === CLUMP ? 0.5 : 0.15)
          }
          if (one_.y < STOPS_AT || floats && one_.down > STAYS_DOWN * 20) one_.rests = one_.gone = true
          if (wet && floats) one_.turn.slerp(flat.setFromAxisAngle(UP, one_.down * 0.1 + k), 1 - Math.exp(-2 * dt))
          else one_.turn.premultiply(spun.setFromAxisAngle(one_.spin, one_.rate * dt))
        }
        mesh.setMatrixAt(k, one_.gone ? nothing : matrix.compose(point.set(one_.x - base.x, one_.y, one_.z - base.y), one_.turn, one))
      })
      mesh.count = pieces.length
      mesh.instanceMatrix.needsUpdate = true
    })
    dust.visible = false
    puffs.forEach((one_, k) => {
      if (one_.age < 1) {
        dust.visible = true
        const drag = Math.exp(-1.6 * dt)
        one_.age = min(one_.age + dt / one_.lasts, 1)
        one_.vx *= drag; one_.vz *= drag; one_.vy = one_.vy * drag + 0.10 * dt
        one_.x += one_.vx * dt; one_.y += one_.vy * dt; one_.z += one_.vz * dt
        at.setXYZW(k, one_.x - base.x, one_.y, one_.z - base.y, one_.size * (1 + 2.0 * Math.sqrt(one_.age)))
      }
      look.setXYZW(k, one_.age, one_.seed ?? 0, one_.thick ?? 0, 0)
    })
    at.needsUpdate = look.needsUpdate = true
  }

  return { burst, puff, throwOut, CLUMP, LOOSE, BLOCK, STICK, fly }
}
