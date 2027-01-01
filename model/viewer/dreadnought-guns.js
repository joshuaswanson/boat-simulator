import * as THREE from 'three'
import { FLASH, WATER, createGunSmoke } from './gun-smoke.js'
import { gunfire } from './dreadnought-sounds.js'
import { seenHeight, weather } from './sea.js'

const { clamp, smoothstep } = THREE.MathUtils
const FORWARD = 28, MIDDLE = 35, FLANKING = 42
const gun = (x, y, z, lift, inward, sleeve, mouth, bore) => {
  const a = lift * Math.PI / 180, breech = new THREE.Vector3(x, y, z), way = new THREE.Vector3(Math.cos(a), Math.sin(a), inward).normalize()
  return { breech, way, sleeve, mouth, bore, muzzle: breech.clone().addScaledVector(way, mouth) }
}
export const GUNS = [
  ...[-3.86, 3.86].map(z => gun(20.7, 17.35, z, FORWARD, 0, 1.94, 4.7, 1.02)),
  ...[-4.75, 0, 4.75].map(z => gun(14.75, 23.0, z, MIDDLE, 0, 1.58, 4.6, 0.84)),
  ...[-1, 1].map(side => gun(5.9, 25.0, 4.95 * side, FLANKING, -0.05 * side, 1.42, 4.1, 0.86)),
]
const SALVO = 3, GAP = { least: 0.16, most: 0.85 }, RELOADING = 5.5, SLIDE = 1.15, MUZZLE_SPEED = 340, AIR_HOLDS = 0.10, CLEARS_THE_FLAME = 34, GLOWS_FOR = 5, TRAILS_FOR = 1.6, TRAIL_GAP = 5, GRAVITY = 9.8, SPEED_OF_SOUND = 343, SMOULDERS = 5, BILLOWS = 92

/** how far each barrel has been driven back into its mounting, for the paint to follow */
export const slid = { uSlid: { value: new Float32Array(GUNS.length) }, uBreech: { value: GUNS.map(g => new THREE.Vector4(...g.breech, g.sleeve)) }, uBore: { value: GUNS.map(g => new THREE.Vector4(...g.way, g.bore)) } }
export const SLIDING_GLSL = {
  declared: `uniform float uSlid[${GUNS.length}];\nuniform vec4 uBreech[${GUNS.length}], uBore[${GUNS.length}];`,
  applied: /* glsl */`
    for (int i = 0; i < ${GUNS.length}; i++) {
      if (uSlid[i] < 0.001) continue;
      vec3 out_ = vShip - uBreech[i].xyz;
      float along_ = dot(out_, uBore[i].xyz);
      if (along_ > uBreech[i].w && along_ < 5.2 && length(out_ - uBore[i].xyz * along_) < 1.12 * uBore[i].w) transformed -= (inverse(toShip) * vec4(uBore[i].xyz * uSlid[i], 0.0)).xyz;
    }`,
}

const pick = (from, count) => {
  const left = [...from]
  return Array.from({ length: count }, () => left.splice(Math.floor(Math.random() * left.length), 1)[0])
}
const between = (a, b) => a + (b - a) * Math.random()

export function createGuns(ship, drift, spray, sound) {
  const group = new THREE.Group(), smoke = createGunSmoke(drift, { count: 2100 }), glare = new THREE.PointLight(0xffa04a, 0, 340, 1.6)
  const steel = new THREE.MeshStandardMaterial({ color: 0x191817, roughness: 0.5, metalness: 0.6 }), shape = new THREE.LatheGeometry([[0, 1.5], [0.18, 1.25], [0.42, 0.7], [0.55, 0], [0.55, -1.1], [0.48, -1.2], [0, -1.2]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 20)
  const streak = new THREE.CylinderGeometry(0.62, 0.02, 1, 16, 12, true).translate(0, -0.5, 0)
  const shells = Array.from({ length: 2 * SALVO }, () => {
    const body = new THREE.Mesh(shape, steel.clone()), tail = new THREE.Mesh(streak, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uHeat: { value: 0 } },
      vertexShader: 'varying float vBack; varying vec3 vOut, vSeen; void main() { vBack = -position.y; vOut = normalMatrix * vec3(position.x, 0.0, position.z); vec4 p = modelViewMatrix * vec4(position, 1.0); vSeen = p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform float uHeat; varying float vBack; varying vec3 vOut, vSeen; void main() { float facing = abs(dot(normalize(vOut), normalize(vSeen))); float body = facing * facing * pow(1.0 - vBack, 1.4) * uHeat; gl_FragColor = vec4(mix(vec3(1.0, 0.86, 0.50), vec3(1.0, 0.24, 0.02), sqrt(vBack)) * body * 1.25, 0.85 * body); }',
    }))
    tail.position.y = -1
    tail.renderOrder = 3
    body.material.emissive.set(0xff5a14)
    body.add(tail)
    body.scale.setScalar(1.3)
    return { body, tail, speed: new THREE.Vector3(), flying: false, age: 0, trailed: 0 }
  })
  const recoils = GUNS.map(() => ({ since: 99, smoulders: 0 })), at = new THREE.Vector3(), way = new THREE.Vector3(), across = new THREE.Vector3(), over = new THREE.Vector3(), speed = new THREE.Vector3(), before = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  let waiting = [], sinceFired = RELOADING, burning = 0, tremor = 0, ear = 60, nextShell = 0, ready = false
  for (const { body } of shells) {
    body.visible = false
    group.add(body)
  }
  group.add(smoke.mesh, glare)

  function aim({ muzzle, way: along }) {
    at.copy(muzzle).applyMatrix4(ship.group.matrixWorld)
    way.copy(along).transformDirection(ship.group.matrixWorld)
    across.crossVectors(way, up).normalize()
    over.crossVectors(across, way)
  }

  const outward = (turn, forward, aside) => speed.copy(way).multiplyScalar(forward).addScaledVector(across, Math.cos(turn) * aside).addScaledVector(over, Math.sin(turn) * aside)

  function burst() {
    smoke.emit(at, outward(0, 4, 0), { lasts: 0.20, size: 34, grows: 22, dense: 1, heat: FLASH, drag: 0, spin: 0 })
    for (let i = 0; i < BILLOWS; i++) {
      const far = (i + Math.random()) / BILLOWS, wide = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(far * 1.15, 1))
      smoke.emit(over.copy(at).addScaledVector(way, 19 * far), outward(2 * Math.PI * Math.random(), 8 + 84 * far, 31 * wide * Math.random()), {
        lasts: between(6, 11), size: between(1.8, 3.2) + 3.3 * wide, grows: between(5.5, 10.5), dense: between(0.6, 0.95), heat: between(0.95, 1.45), cools: between(2.1, 4.6), drag: between(3.3, 4.6),
      })
      over.crossVectors(across, way)
    }
    for (let i = 0; i < 34; i++) smoke.emit(at, outward(2 * Math.PI * (i + Math.random()) / 34, between(-5, 12), between(42, 78)), { lasts: between(2, 4), size: 1.5, grows: between(4, 7), dense: 0.5, heat: 0.95, cools: 5, drag: 5.5 })
    for (let i = 0; i < 80; i++) smoke.emit(at, outward(2 * Math.PI * Math.random(), between(22, 105), between(3, 32)), { lasts: between(0.9, 2.8), size: between(0.08, 0.24), grows: 0, dense: 1, heat: 0.62, cools: 0.45, falls: 0.8 })
  }

  function flattenTheSea() {
    const c = Math.hypot(way.x, way.z) || 1, x = at.x + way.x / c * 14, z = at.z + way.z / c * 14
    for (let i = 0; i < 330; i++) {
      const turn = 2 * Math.PI * Math.random(), r = 21 * Math.sqrt(Math.random()), out = between(12, 40)
      over.set(x + r * Math.cos(turn), 0, z + r * Math.sin(turn))
      over.y = seenHeight(over.x, over.z) + 0.3
      speed.set(Math.cos(turn) * out - drift.x, between(2, 9), Math.sin(turn) * out - drift.y)
      spray.emit(over, speed, 2, Math.random() < 0.6 ? 'smoke' : 'plume', between(2.5, 5.5))
    }
  }

  function loose() {
    const shell = shells[nextShell = (nextShell + 1) % shells.length]
    shell.flying = shell.body.visible = true
    shell.age = shell.trailed = 0
    shell.body.position.copy(at).addScaledVector(way, CLEARS_THE_FLAME)
    shell.speed.copy(way).multiplyScalar(MUZZLE_SPEED * between(0.94, 1.06)).addScaledVector(across, between(-5, 5))
    shell.speed.x += drift.x
    shell.speed.z += drift.y
  }

  function discharge(index) {
    const { muzzle, way: along } = GUNS[index]
    aim(GUNS[index])
    loose()
    burst()
    flattenTheSea()
    recoils[index].since = 0
    recoils[index].smoulders = SMOULDERS
    burning = 1
    tremor = Math.min(tremor + 0.42, 0.75)
    glare.position.copy(at).addScaledVector(way, 3)
    ship.recoil(along, muzzle)
    sound.boom('gunfire', { level: 2.9 * clamp(75 / ear, 0.35, 1), rate: between(0.78, 0.96), delay: ear / SPEED_OF_SOUND * 0.35, cutoff: 15000 })
  }

  function explode(met) {
    smoke.emit(met, speed.set(0, 2, 0), { lasts: 0.22, size: 9, grows: 30, dense: 1, heat: FLASH, drag: 0, spin: 0 })
    for (let i = 0; i < 60; i++) smoke.emit(met, speed.randomDirection().multiplyScalar(between(4, 34)), { lasts: between(4, 9), size: between(1.2, 2.6), grows: between(3, 7), dense: between(0.6, 0.95), heat: between(0.5, 1.3), cools: between(3, 6), drag: between(2.5, 4) })
    const far = met.length()
    sound.boom('gunfire', { level: 1.6 * clamp(160 / far, 0.2, 1), rate: 0.75, delay: far / SPEED_OF_SOUND, cutoff: 3000 })
  }

  function strikeTheSea({ x, z }) {
    const far = Math.hypot(x, z)
    over.set(x, seenHeight(x, z), z)
    for (let i = 0; i < 70; i++) {
      const turn = 2 * Math.PI * Math.random(), high = Math.random(), out = between(2, 20) * (1.15 - high)
      speed.set(Math.cos(turn) * out - drift.x, 16 + 62 * high, Math.sin(turn) * out - drift.y)
      smoke.emit(over, speed, { lasts: between(8, 14), size: between(7, 12), grows: between(9, 18), dense: 1, heat: WATER, falls: 1 })
    }
    sound.boom('gunfire', { level: 0.5 * clamp(420 / far, 0.2, 1), rate: 0.6, delay: far / SPEED_OF_SOUND, cutoff: 420 })
  }

  function fly(dt) {
    for (const shell of shells) if (shell.flying) {
      shell.speed.multiplyScalar(Math.exp(-AIR_HOLDS * dt)).y -= GRAVITY * dt
      const { position } = shell.body
      before.copy(position)
      position.addScaledVector(shell.speed, dt)
      shell.age += dt
      const heat = Math.exp(-shell.age / GLOWS_FOR * 2.2)
      shell.body.material.emissiveIntensity = 5 * heat
      shell.tail.material.uniforms.uHeat.value = heat
      shell.tail.scale.set(2.2, 12 + 34 * heat, 2.2)
      if (shell.age < TRAILS_FOR) for (shell.trailed += shell.speed.length() * dt; shell.trailed > TRAIL_GAP; shell.trailed -= TRAIL_GAP) smoke.emit(over.copy(position).addScaledVector(shell.speed, -shell.trailed / MUZZLE_SPEED), speed.copy(shell.speed).multiplyScalar(0.05), { lasts: between(1.6, 3.4), size: 0.6, grows: between(1.2, 2.4), dense: 0.34 * (1 - shell.age / TRAILS_FOR), heat: 0.5 * heat, cools: 7, drag: 3 })
      position.x -= drift.x * dt
      position.z -= drift.y * dt
      shell.body.quaternion.setFromUnitVectors(up, way.copy(shell.speed).normalize())
      const met = ship.shotMeets?.(before, position, shell.speed, true)
      if (!met && position.y > seenHeight(position.x, position.z)) continue
      shell.flying = shell.body.visible = false
      if (met) explode(met.at)
      else strikeTheSea(position)
    }
  }

  function slide(dt) {
    recoils.forEach((r, i) => {
      r.since += dt
      slid.uSlid.value[i] = SLIDE * smoothstep(r.since, 0, 0.05) * (1 - smoothstep(r.since, 0.22, 1.7))
      if (r.smoulders <= 0) return
      r.smoulders -= dt
      if (Math.random() > 14 * dt * r.smoulders / SMOULDERS) return
      aim(GUNS[i])
      at.addScaledVector(way, -slid.uSlid.value[i])
      smoke.emit(at, outward(0, between(1.5, 4), 0), { lasts: between(2.5, 4.5), size: 0.5, grows: 2.2, dense: 0.34, drag: 1.6 })
    })
  }

  return {
    group,
    get tremor() { return tremor },
    action: {
      label: 'Fire',
      get readiness() { return waiting.length ? 0 : clamp(sinceFired / RELOADING, 0, 1) },
      act() {
        if (this.readiness < 1) return
        let after = 0
        waiting = pick(GUNS.keys(), SALVO).map((index, k) => ({ index, in: after += k ? between(GAP.least, GAP.most) : 0 }))
        sinceFired = 0
      },
    },
    listen(from) { ear = Math.max(from.distanceTo(GUNS[3].muzzle), 1) },
    advance(dt) {
      ready ||= sound.prepared('gunfire', gunfire)
      sinceFired += dt
      for (const shot of waiting) shot.in -= dt
      for (const shot of waiting) if (shot.in <= 0) discharge(shot.index)
      waiting = waiting.filter(shot => shot.in > 0)
      tremor *= Math.exp(-2.8 * dt)
      burning *= Math.exp(-5 * dt)
      glare.intensity = 26000 * burning
      fly(dt)
      slide(dt)
      smoke.advance(dt)
    },
    clear() {
      waiting = []
      sinceFired = RELOADING
      burning = tremor = 0
      smoke.clear()
      slid.uSlid.value.fill(0)
      for (const r of recoils) Object.assign(r, { since: 99, smoulders: 0 })
      for (const shell of shells) shell.flying = shell.body.visible = false
    },
  }
}
