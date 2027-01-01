import * as THREE from 'three'
import { gunfire } from './dreadnought-sounds.js'
import { breadth } from './galleon-plan.js'
import { FLASH, WATER, createGunSmoke } from './gun-smoke.js'
import { seenHeight } from './sea.js'
import { createShotSplashes, crownOf, spoutOf, throughOf } from './shot-splash.js'

const { clamp, smoothstep } = THREE.MathUtils
const PORTS = [11.4, 8.2, 5.0, 1.8, -1.4, -4.6, -7.8, -11.0], PROUD = 1.16, HALF_THICK = 0.25
const sheer = x => (x > 0 ? 0.0042 : 0.0032) * x * x
const planking = (x, y, side) => new THREE.Vector3(x, y, side * breadth(x, y))

function gunAt(x, side) {
  const y = 1.98 + sheer(x), e = 0.06
  const along = planking(x + e, y + sheer(x + e) - sheer(x), side).sub(planking(x - e, y + sheer(x - e) - sheer(x), side)), up = planking(x, y + e, side).sub(planking(x, y - e, side))
  const out = along.clone().cross(up).normalize()
  if (out.z * side < 0) out.negate()
  const rise = out.clone().cross(up).normalize().cross(out).normalize()
  if (rise.y < 0) rise.negate()
  const port = planking(x, y, side).addScaledVector(rise, -0.02), way = out.clone().addScaledVector(rise, 0.02).normalize()
  return { side, port, way, muzzle: port.clone().addScaledVector(way, PROUD) }
}
export const GUNS = [1, -1].flatMap(side => PORTS.map(x => gunAt(x, side)))

const BROADSIDE = 3, GAP = { least: 0.14, most: 0.9 }, RELOADING = 7, RUNS_BACK = 1.02, RUN_OUT = [3.4, 5.8]
const MUZZLE_SPEED = 235, AIR_HOLDS = 0.22, GRAVITY = 9.8, SPEED_OF_SOUND = 343, BALL = 0.13, SEEN_FROM_AFAR = 0.0019, SMOULDERS = 4, STRIKES = [65, 140]
const LAID_AT = [-0.005, 0.13], STOPPED_BELOW = 30, PASSES_BY = 0.4, MOST_BLOWS = 6, SKIPS_BELOW = 0.17, SKIPS_ABOVE = 55, MOST_SKIPS = 4, THICKEST_CREST = 11, LOST_AT = 850

/** how far each gun has run back through its port, for the ironwork to follow */
export const ran = { uRan: { value: new Float32Array(GUNS.length) }, uPort: { value: GUNS.map(g => g.port) }, uAimed: { value: GUNS.map(g => g.way) } }
export const RUNNING_GLSL = {
  declared: `uniform float uRan[${GUNS.length}];\nuniform vec3 uPort[${GUNS.length}], uAimed[${GUNS.length}];`,
  applied: /* glsl */`
    for (int i = 0; i < ${GUNS.length}; i++) {
      if (uRan[i] < 0.001) continue;
      vec3 out_ = vShip - uPort[i];
      float along_ = dot(out_, uAimed[i]);
      if (along_ > -0.45 && along_ < 1.3 && length(out_ - uAimed[i] * along_) < ${HALF_THICK.toFixed(2)}) transformed -= (inverse(toShip) * vec4(uAimed[i] * uRan[i], 0.0)).xyz;
    }`,
}

const between = (a, b) => a + (b - a) * Math.random(), anyTurn = () => 2 * Math.PI * Math.random()
const pick = (from, count) => {
  const left = [...from]
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(Math.random() * left.length), 1)[0])
}

export function createBroadside({ ship, model, drift, sound }) {
  const group = new THREE.Group(), smoke = createGunSmoke(drift, { count: 2400, pale: 1 }), splashes = createShotSplashes(drift), glare = new THREE.PointLight(0xffa04a, 0, 90, 1.7)
  const iron = new THREE.MeshStandardMaterial({ color: 0x1c1b1a, roughness: 0.55, metalness: 0.5 }), round = new THREE.SphereGeometry(BALL, 24, 16)
  const balls = Array.from({ length: 2 * BROADSIDE }, () => ({ body: new THREE.Mesh(round, iron), speed: new THREE.Vector3(), flying: false, skips: 0, blows: 0, inside: 0 }))
  const recoils = GUNS.map(() => ({ since: 99, smoulders: 0 }))
  const at = new THREE.Vector3(), way = new THREE.Vector3(), across = new THREE.Vector3(), over = new THREE.Vector3(), speed = new THREE.Vector3(), spot = new THREE.Vector3(), facing = new THREE.Vector3(), heading = new THREE.Vector3(), probe = new THREE.Vector3(), before = new THREE.Vector3(), eye = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
  let waiting = [], sinceFired = RELOADING, burning = 0, tremor = 0, nextBall = 0, ready = false
  for (const { body } of balls) {
    body.visible = false
    body.frustumCulled = false
    group.add(body)
  }
  group.add(splashes.mesh, smoke.mesh, glare)

  const level = p => seenHeight(p.x, p.z)
  const isDry = ({ muzzle }) => { model.localToWorld(probe.copy(muzzle)); return probe.y > level(probe) + 0.15 }
  const outward = (turn, forward, aside) => speed.copy(way).multiplyScalar(forward).addScaledVector(across, Math.cos(turn) * aside).addScaledVector(over, Math.sin(turn) * aside)

  function aim({ muzzle, way: along }) {
    at.copy(muzzle).applyMatrix4(model.matrixWorld)
    way.copy(along).transformDirection(model.matrixWorld)
    across.crossVectors(way, UP).normalize()
    over.crossVectors(across, way)
  }

  function blaze() {
    smoke.emit(at, outward(0, 3, 0), { lasts: 0.13, size: 5.2, grows: 5, dense: 1, heat: FLASH, drag: 0, spin: 0 })
    for (let i = 0; i < 74; i++) {
      const far = Math.random()
      smoke.emit(spot.copy(at).addScaledVector(way, 3.2 * far), outward(anyTurn(), 4 + 52 * far, between(0, 6.5) * (0.4 + far)), { lasts: between(7, 14), size: between(0.35, 0.8) + 0.5 * far, grows: between(1.8, 3.8), dense: between(0.6, 0.95), heat: far < 0.35 ? between(0.4, 0.8) : 0, cools: 9, drag: between(3, 4.6) })
    }
    for (let i = 0; i < 26; i++) smoke.emit(at, outward(anyTurn(), between(16, 75), between(0, 5)), { lasts: between(0.5, 1), size: between(0.25, 0.5), grows: between(0.8, 1.7), dense: 0.9, heat: between(1.2, 1.7), cools: between(4.5, 8), drag: 6 })
    for (let i = 0; i < 34; i++) smoke.emit(at, outward(anyTurn(), between(12, 48), between(0, 9)), { lasts: between(0.5, 1.8), size: between(0.025, 0.07), grows: 0, dense: 1, heat: 0.7, cools: 0.7, falls: 0.9 })
  }

  function loose() {
    const ball = balls[nextBall = (nextBall + 1) % balls.length]
    Object.assign(ball, { flying: true, skips: 0, blows: 0, inside: 0 })
    ball.body.visible = true
    ball.body.position.copy(at)
    const far = between(...STRIKES), pace = MUZZLE_SPEED * between(0.92, 1.06)
    ball.speed.copy(way).setY(0).normalize()
    spot.copy(at).addScaledVector(ball.speed, far)
    ball.speed.setY(ship.shotMeets ? between(...LAID_AT) : (level(spot) - at.y) / far + GRAVITY * far / (2 * pace * pace)).multiplyScalar(pace).addScaledVector(across, between(-5, 5))
    ball.speed.x += drift.x
    ball.speed.z += drift.y
  }

  function discharge(index) {
    const gun = GUNS[index]
    if (!isDry(gun)) return
    aim(gun)
    loose()
    blaze()
    recoils[index].since = 0
    recoils[index].smoulders = SMOULDERS
    burning = 1
    tremor = Math.min(tremor + 0.10, 0.2)
    glare.position.copy(at).addScaledVector(way, 1.5)
    ship.roll.speed += 0.006 * gun.side
    sound.boom('gunfire', { level: 1.5, rate: between(1.35, 1.6), cutoff: 9000 })
  }

  function mist(from, lean, amount, hard) {
    for (let i = 0; i < amount; i++) {
      const turn = anyTurn(), wide = between(0.1, 0.6)
      speed.set(lean.x + Math.cos(turn) * wide, lean.y, lean.z + Math.sin(turn) * wide).multiplyScalar(between(0.2, 1) * hard)
      smoke.emit(from, speed, { lasts: between(1.6, 3.4), size: between(0.3, 0.7), grows: between(1.4, 3), dense: between(0.04, 0.10), heat: WATER, drag: 2.6 })
    }
  }

  function crown(from, lean, big) {
    splashes.burst(from, crownOf(lean, big))
    mist(from, lean, 16 * big, 11)
    if (lean.y < 0.75) return
    splashes.burst(from, spoutOf(1.25 * big), 0.2)
  }

  function burstThrough(from, along, big) {
    splashes.burst(from, throughOf(along, big))
    mist(from, along, 22, 26)
  }

  function heard(from, loud) {
    const far = Math.max(from.length(), 20)
    sound.boom(Math.random() < 0.5 ? 'splash-1' : 'splash-2', { level: loud * clamp(90 / far, 0.12, 1), rate: between(0.62, 0.85), delay: far / SPEED_OF_SOUND, cutoff: 5000 })
  }

  /** how far the shot has to go through the water before it is out in the air again */
  function crestAhead(from) {
    for (let through = 1; through <= THICKEST_CREST; through += 0.5) {
      probe.copy(from).addScaledVector(heading, through)
      if (probe.y > level(probe) + 0.1) return through
    }
    return 0
  }

  function meet(ball) {
    const { position } = ball.body, fast = ball.speed.length(), e = 0.8
    position.y = level(position)
    facing.set(seenHeight(position.x - e, position.z) - seenHeight(position.x + e, position.z), 2 * e, seenHeight(position.x, position.z - e) - seenHeight(position.x, position.z + e)).normalize()
    heading.copy(ball.speed).divideScalar(fast)
    const steep = -heading.dot(facing)
    if (steep < SKIPS_BELOW && fast > SKIPS_ABOVE && ball.skips < MOST_SKIPS) {
      ball.skips++
      crown(position, spot.copy(facing).multiplyScalar(0.8).addScaledVector(heading, 0.55).clone(), 0.8 + 0.6 * fast / MUZZLE_SPEED)
      ball.speed.addScaledVector(facing, fast * steep * between(1.35, 1.6)).multiplyScalar(between(0.66, 0.8))
      position.y += 0.2
      return heard(position, 0.5)
    }
    const through = fast > SKIPS_ABOVE ? crestAhead(position) : 0
    crown(position, facing.clone().addScaledVector(heading, through ? -0.15 : -0.1), through ? 1.8 : 2.2)
    heard(position, 0.9)
    if (!through) return void (ball.flying = ball.body.visible = false)
    ball.speed.multiplyScalar(Math.exp(-0.09 * through))
    ball.inside = through / ball.speed.length()
    ball.body.visible = false
  }

  /** a shot that has met something ashore flies on through it, glances off, or is done for */
  function strike(ball, { at: met, kept, glances }) {
    const { position } = ball.body
    heading.copy(ball.speed).normalize()
    position.copy(met)
    ball.speed.multiplyScalar(kept)
    if (glances) {
      ball.speed.addScaledVector(glances, -1.5 * ball.speed.dot(glances))
      position.addScaledVector(glances, 0.15)
    } else position.addScaledVector(heading, PASSES_BY)
    if (++ball.blows >= MOST_BLOWS || ball.speed.length() < STOPPED_BELOW) ball.flying = ball.body.visible = false
  }

  function fly(dt) {
    for (const ball of balls) if (ball.flying) {
      const { position } = ball.body, steps = Math.ceil(ball.speed.length() * dt / 2)
      for (let k = 0; k < steps && ball.flying; k++) {
        const part = dt / steps
        if (!ball.inside) ball.speed.multiplyScalar(Math.exp(-AIR_HOLDS * part)).y -= GRAVITY * part
        before.copy(position)
        position.addScaledVector(ball.speed, part)
        position.x -= drift.x * part
        position.z -= drift.y * part
        const met = ball.inside ? null : ship.shotMeets?.(before, position, ball.speed)
        if (met) strike(ball, met)
        else if (ball.inside) {
          ball.inside = Math.max(ball.inside - part, 0)
          if (ball.inside) continue
          position.y = Math.max(position.y, level(position) + 0.15)
          ball.body.visible = true
          burstThrough(position, heading.copy(ball.speed).normalize().clone(), 1.7)
        } else if (position.y < level(position)) meet(ball)
      }
      ball.body.scale.setScalar(Math.max(1, position.distanceTo(eye) * SEEN_FROM_AFAR / BALL))
      if (position.length() > LOST_AT) ball.flying = ball.body.visible = false
    }
  }

  function runBack(dt) {
    recoils.forEach((r, i) => {
      r.since += dt
      ran.uRan.value[i] = RUNS_BACK * (1 - (1 - smoothstep(r.since, 0, 0.16)) ** 2) * (1 - smoothstep(r.since, ...RUN_OUT))
      if (r.smoulders <= 0) return
      r.smoulders -= dt
      if (Math.random() > 16 * dt * r.smoulders / SMOULDERS) return
      aim(GUNS[i])
      at.addScaledVector(way, -ran.uRan.value[i])
      smoke.emit(at, outward(anyTurn(), between(0.6, 1.8), 0.2), { lasts: between(2, 4), size: 0.12, grows: 0.9, dense: 0.4, drag: 1.6 })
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
        const sides = [1, -1].map(side => [...GUNS.keys()].filter(i => GUNS[i].side === side && isDry(GUNS[i]))).filter(guns => guns.length)
        if (!sides.length) return
        let when = 0
        waiting = pick(sides[Math.floor(Math.random() * sides.length)], BROADSIDE).map((index, k) => ({ index, in: when += k ? between(GAP.least, GAP.most) : 0 }))
        sinceFired = 0
      },
    },
    see(camera) { camera.getWorldPosition(eye) },
    advance(dt) {
      ready ||= sound.prepared('gunfire', gunfire)
      sinceFired += dt
      for (const shot of waiting) if ((shot.in -= dt) <= 0) discharge(shot.index)
      waiting = waiting.filter(shot => shot.in > 0)
      tremor *= Math.exp(-3.2 * dt)
      burning *= Math.exp(-9 * dt)
      glare.intensity = 1500 * burning
      fly(dt)
      runBack(dt)
      splashes.advance(dt)
      smoke.advance(dt)
    },
    clear() {
      waiting = []
      splashes.clear()
      sinceFired = RELOADING
      burning = tremor = 0
      smoke.clear()
      ran.uRan.value.fill(0)
      for (const r of recoils) Object.assign(r, { since: 99, smoulders: 0 })
      for (const ball of balls) ball.flying = ball.body.visible = false
    },
  }
}
