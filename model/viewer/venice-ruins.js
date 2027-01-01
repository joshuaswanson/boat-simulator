import * as THREE from 'three'
import { level } from './level.js'
import { AFLOAT, BRICK, EXPOSED, PAVING, PLASTER, Pile, STONE, WITHIN, WOOD } from './masonry.js'
import { pour } from './venice-parts.js'
import { BITES, bites } from './venice-skin.js'
import { brokenEnds } from './venice-stonework.js'
import { houseAt } from './venice-sight.js'
import { QUAY, SPRINGS, TILE, carve, chance, fromHouses, fromLand, nearest } from './venice-land.js'

const { cos, sin, PI, max, min, hypot, random } = Math, { clamp, lerp } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0), COPIES = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => [i * TILE, j * TILE])), wrapped = v => v - TILE * Math.floor(v / TILE)
const STOREY = 3.4, COURSE = 0.15, PIECES = 150, PUFFS = 90, FALLS = 9.81, SINKS_AT = 1.4, STOPS_AT = -3.3, STAYS_DOWN = 4

/** a rough lump of masonry or a stick of timber, put down at any angle */
function lump(pile, kind, colour, [w, h, d], place, turn, seed) {
  const own = new Pile().of(kind, colour, seed, 0.7), at = new THREE.Vector3(), rough = chance(seed * 9973)
  own.mark = pile.mark
  own.box(-w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2)
  if (kind !== WOOD) own.box(-w * 0.34, -h * 0.75, -d * 0.3, w * (0.1 + 0.3 * rough()), h * 0.3, d * 0.62)
  pour(pile, own, p => at.set(...p).applyEuler(turn).toArray().map((v, i) => v + place[i]))
}
const RUBBLE = [[BRICK, [0.86, 0.74, 0.68]], [BRICK, [0.95, 0.84, 0.76]], [STONE, [0.62, 0.59, 0.53]], [PLASTER, [0.55, 0.40, 0.28]]]

/** what shows through a hole: broken courses round its edge, rooms behind a house's wall, and packed earth below the paving */
function behind({ r, long, high, y, house, wide, deep, seed, whose }) {
  const pile = Object.assign(new Pile(), { whose }), chance_ = chance(seed), jag = Array.from({ length: 40 }, chance_)
  pile.mark = house ? WITHIN : EXPOSED
  if (house) {
    for (let up = -1.3 * r * high; up < 1.3 * r * high; up += COURSE) for (const side of [-1, 1]) for (const [near, far, eaten] of [[-0.12, -0.26, 1.0], [-0.26, -0.46, 0.90]]) {
      const edge = long * max(r * r * eaten * eaten - (up / high) ** 2, 0) ** 0.5 + 0.34 * (chance_() - 0.45), low = y + up
      if (low < QUAY - 0.2 || edge > 1.4 * r * long) continue
      const s0 = side * max(edge, 0), s1 = side * 1.9 * r * long
      pile.of(BRICK, [0.88, 0.76, 0.69].map(v => v * (0.72 + 0.34 * chance_())), chance_(), 0.8).box(min(s0, s1), low, far, max(s0, s1), low + COURSE - 0.004, near, { back: false })
    }
    for (let floor = QUAY + 0.12; floor < y + 1.2 * r * high; floor += STOREY) {
      const top = floor + STOREY - 0.12, near = -0.44
      if (top < y - 1.2 * r * high) continue
      pile.of(PLASTER, [[0.50, 0.45, 0.36], [0.36, 0.42, 0.40], [0.52, 0.36, 0.28]][Math.floor(chance_() * 3)], chance_(), 0.7)
      pile.face([[-wide, floor, -deep], [wide, floor, -deep], [wide, top, -deep], [-wide, top, -deep]]).face([[-wide, floor, near], [-wide, floor, -deep], [-wide, top, -deep], [-wide, top, near]]).face([[wide, floor, -deep], [wide, floor, near], [wide, top, near], [wide, top, -deep]])
      pile.of(WOOD, [0.16, 0.105, 0.065], chance_()).face([[-wide, floor, near], [wide, floor, near], [wide, floor, -deep], [-wide, floor, -deep]]).face([[-wide, top, -deep], [wide, top, -deep], [wide, top, near], [-wide, top, near]])
      for (let s = -wide + 0.25; s < wide; s += 0.62) {
        const broken = hypot(s / long, (top - y) / high) < 1.25 * r, from = broken ? -0.45 - 0.7 * chance_() : near
        pile.of(WOOD, [0.13, 0.085, 0.05], chance_()).box(s - 0.08, top - 0.22, -deep, s + 0.08, top, from)
      }
      pile.of(PAVING, [0.8, 0.8, 0.8], 0.4).box(-wide, floor - 0.14, -deep, wide, floor - 0.005, near - 0.25 * chance_(), { back: false })
    }
  }
  const GRID = 14, rim = house ? -0.16 : -0.03, row = j => Array.from({ length: GRID + 1 }, (_, i) => {
    const s = 1.22 * (2 * i / GRID - 1), t = 1.22 * (2 * j / GRID - 1), far = hypot(s, t), dent = far < 1 ? Math.sqrt(1 - far * far) : 0
    return [s * r * long, min(y + t * r * high, QUAY - 0.05 - 0.02 * jag[i]), rim - dent * r * (0.82 + 0.3 * jag[(i * 7 + j * 11) % 40])]
  })
  if (y - r * high < QUAY) {
    pile.of(BRICK, [0.42, 0.34, 0.28], seed).sheet(Array.from({ length: GRID + 1 }, (_, j) => row(j)))
    pile.mark = EXPOSED
    const heap = Math.round(7 + 16 * min(r, 2.4))
    for (let k = 0; k < heap; k++) {
      const s = r * long * 1.5 * (chance_() - 0.5), out = -0.75 * r * chance_(), size = 0.10 + 0.24 * chance_() * min(r, 1.4), [kind, colour] = RUBBLE[Math.floor(chance_() * RUBBLE.length)]
      lump(pile, kind, colour, [size * 1.7, size * 0.8, size], [s, max(min(y - 0.62 * r * high, QUAY - 0.1), -0.7) + 0.4 * r * chance_() ** 2, out], new THREE.Euler(6 * chance_(), 6 * chance_(), 6 * chance_()), chance_())
    }
  }
  return pile
}

/** The town as crashes have left it, and what flies about while they happen. `here` is where the boat is; she stays at the middle of the scene. */
export function createRuins({ land, material, spray, drift, water }) {
  const made = [], point = new THREE.Vector3(), velocity = new THREE.Vector3(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), spun = new THREE.Quaternion(), flat = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), nothing = new THREE.Matrix4().makeScale(0, 0, 0), euler = new THREE.Euler()

  function lay(pile) {
    const geometry = pile.geometry(), meshes = COPIES.map(([x, z]) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(x, 0, z)
      mesh.receiveShadow = true
      land.add(mesh)
      return mesh
    })
    return () => { geometry.dispose(); meshes.forEach(mesh => mesh.removeFromParent()) }
  }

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
    transparent: true, depthWrite: false, uniforms: { uLevel: level },
    vertexShader: 'attribute vec4 at, look;\nvarying vec2 vAt;\nvarying vec4 vLook;\nuniform float uLevel;\nvarying float vAbove;\nvoid main() { vAbove = (at.y + position.y * at.w - uLevel) / at.w; vAt = position.xy; vLook = look; vec4 p = modelViewMatrix * vec4(at.xyz, 1.0); p.xy += position.xy * at.w; gl_Position = projectionMatrix * p; p.z += min(at.w, -0.5 * p.z); vec4 front = projectionMatrix * p; gl_Position.z = front.z / front.w * gl_Position.w; if (look.x >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vAt;
      varying vec4 vLook;
      varying float vAbove;
      float hash_(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float soft_(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash_(i), hash_(i + vec2(1, 0)), f.x), mix(hash_(i + vec2(0, 1)), hash_(i + 1.0), f.x), f.y); }
      void main() {
        float r = length(vAt), age = vLook.x;
        vec2 q = vAt * 1.6 + vLook.y * 40.0 + age * 0.4;
        float body = soft_(q) * 0.5 + soft_(q * 2.1 + 7.0) * 0.3 + soft_(q * 4.7 + 3.0) * 0.2, alpha = smoothstep(0.25, 0.75, body + 0.35 * (1.0 - r)) * (1.0 - smoothstep(0.35, 1.0, r)) * vLook.z * smoothstep(0.0, 0.6, vAbove) * smoothstep(0.0, 0.04, age) * pow(1.0 - age, 1.6);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(mix(vec3(0.30, 0.25, 0.20), vec3(0.54, 0.48, 0.40), smoothstep(-0.7, 0.8, vAt.y + 0.8 * (body - 0.5))), alpha);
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
    water.ripples.plop(x % (64 * TILE), z % (64 * TILE), 1.2 + 2.5 * size, 0.18 + 0.3 * size)
  }

  function fly(dt, here, base) {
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
            one_.vy = floats ? (level.value - one_.y) * 3 : max(one_.vy * drag, -SINKS_AT)
            one_.down += dt
          }
          const x = one_.x + one_.vx * dt, z = one_.z + one_.vz * dt, high = fromLand(x, z) < 0 ? QUAY + 0.06 : -Infinity
          if (one_.y > high - 0.35) { one_.x = x; one_.z = z } else { one_.vx *= -0.3; one_.vz *= -0.3 }
          one_.y += one_.vy * dt
          if (fromLand(one_.x, one_.z) < 0 && one_.y < QUAY + 0.06 && one_.y > QUAY - 0.6 && one_.vy < 0) {
            Object.assign(one_, { y: QUAY + 0.06, vy: -0.25 * one_.vy, vx: 0.55 * one_.vx, vz: 0.55 * one_.vz, rate: 0.5 * one_.rate })
            if (one_.vy < 0.5) one_.rests = true
          }
          if (!wet && one_.y < level.value) {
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

  /** how far the building goes on in a direction from a place within it */
  function within(x, z, dx, dz, most) {
    let far = 0.4
    while (far < most && fromHouses(x + dx * (far + 0.3), z + dz * (far + 0.3)) < -0.05) far += 0.3
    return far
  }

  return {
    burst, puff, fell: false,
    get room() { return made.length < BITES },
    /** Breaks a hole of radius `r`, drawn out `long` and `high` times that, in a wall or quay that looks along (nx, nz); a blow beside an old hole widens it. */
    breach({ x, y, z, nx, nz, r, long = 1, high = 1, house }) {
      const old = made.find(one_ => one_.house === house && hypot(nearest(one_.x - x), one_.y - y, nearest(one_.z - z)) < 0.75 * one_.r + 0.2)
      if (!old && made.length >= BITES) return null
      const k = old ? made.indexOf(old) : made.length, hole = old ?? { x: wrapped(x), y, z: wrapped(z), nx, nz, long, high, r: 0, house, seed: random(), clear() {} }
      hole.r = min(old ? Math.cbrt(old.r ** 3 + r ** 3) + 0.05 : r, house ? 4.6 : 2.6)
      if (old) for (const [side, one_] of [['long', long], ['high', high]]) old[side] += (one_ - old[side]) * r ** 3 / (old.r ** 3 + 1e-3)
      if (!old) {
        const ix = x - 0.8 * nx, iz = z - 0.8 * nz
        hole.wide = house ? min(within(ix, iz, nz, -nx, 5.6), within(ix, iz, -nz, nx, 5.6)) : 0
        hole.deep = house ? 0.8 + within(ix, iz, -nx, -nz, 4.5) : 0
        hole.whose = house ? houseAt(hole.x, hole.z) : 0
        made.push(hole)
      }
      hole.clear()
      const own = behind({ ...hole, wide: min(hole.wide, 1.3 * hole.r * hole.long + 0.5) }), pile = new Pile()
      pour(pile, own, ([s, up, out]) => [hole.x + s * hole.nz + out * hole.nx, up, hole.z - s * hole.nx + out * hole.nz])
      hole.clear = lay(pile)
      bites.uBites.value[k].set(hole.x, hole.y, hole.z, hole.r)
      bites.uBitten.value = made.length
      bites.uDrawnOut.value[k].set(hole.nx, hole.nz, hole.long, hole.high)
      carve(hole)
      return hole
    },
    /** splinters and planks out of a wooden boat */
    splinter({ x, z, nx, nz, hit, slide }, many) {
      for (let k = 0; k < many; k++) {
        const kick = hit * (0.15 + 0.5 * random()), along = 0.5 * slide * random() + 0.3 * hit * (random() - 0.5)
        throwOut(STICK, x + 0.5 * (random() - 0.5), level.value + 0.3 + 0.3 * random(), z + 0.5 * (random() - 0.5), -nx * kick + nz * along, 0.6 + 0.4 * hit * random(), -nz * kick - nx * along)
      }
    },
    /** Knocks the face off thick masonry without breaking through it. */
    chip({ x, y, z, nx, nz, r, long, high }) {
      if (made.length >= BITES) return
      const k = made.push({ x: wrapped(x), y, z: wrapped(z), r, house: null }) - 1
      bites.uBites.value[k].set(made[k].x, y, made[k].z, -r)
      bites.uDrawnOut.value[k].set(nx, nz, long, high)
      bites.uBitten.value = made.length
    },
    /** Brings an arch down: what was struck is driven the way the boat was going, and the rest drops where it stood. */
    collapse(bridge, { x: metX, z: metZ, nx: awayX, nz: awayZ, hit, slide }) {
      const cut = 0.40 * bridge.span, w = bridge.wide / 2, pile = new Pile(), { x, z, nx, nz } = bridge, struckAt = nearest(metX - x) * nx + nearest(metZ - z) * nz, goingX = slide * awayZ - hit * awayX, goingZ = -slide * awayX - hit * awayZ
      if (bites.uFell.value >= bites.uFallen.value.length) return false
      const slot = bites.uFell.value++
      bridge.fallen = this.fell = true
      bites.uFallen.value[slot].set(x, z, nx, nz)
      bites.uFallenSize.value[slot].set(cut, w + 0.45, SPRINGS, 0)
      brokenEnds(pile, bridge, cut)
      lay(pile)
      for (let i = 0; i < 150; i++) {
        const s = 2 * cut * (random() - 0.5), t = 2 * w * (random() - 0.5), shape = i % 5 === 0 ? CLUMP : i % 3 ? BLOCK : LOOSE, push = (0.35 + 0.45 * random()) * Math.exp(-(((s - struckAt) / 1.6) ** 2))
        throwOut(shape, x + s * nx - t * nz, 2.6 + 1.3 * random() - 0.4 * Math.abs(s) / cut, z + s * nz + t * nx, goingX * push + 0.8 * (random() - 0.5), 0.22 * hit * push - 0.8 * random(), goingZ * push + 0.8 * (random() - 0.5))
      }
      for (let i = 0; i < 46; i++) puff(x + 2 * cut * (random() - 0.5) * nx, 0.8 + 2.6 * random(), z + 2 * cut * (random() - 0.5) * nz, 0.9 + 1.5 * random(), 2.4, 0.34)
      return true
    },
    /** `base` is the corner of the tile the land is drawn from */
    update(dt, here, base) {
      if (busy <= 0 || !dt) return
      busy -= dt
      fly(dt, here, base)
    },
  }
}
