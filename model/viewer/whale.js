import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createFoam } from './foam.js'
import { dapple } from './dapple.js'
import { origin, seenHeight, submerged, weather } from './sea.js'

const { clamp, damp, lerp, randFloat, smoothstep } = THREE.MathUtils
const LENGTH = 13.5, HALF = LENGTH / 2, GIRTH = 1.4, GRAVITY = 9.81
const CALM_ENOUGH = 1.5, SPEED_OF_SOUND = 340
const VISITS = { first: [50, 110], between: [150, 330] }
const AWAY = [62, 82], CLEAR_OF_BOAT = 45
const DEPTH = 17, LAUNCH = [8.0, 9.2], STEEP = [1.0, 1.2], ROLL = [1.7, 2.5]
const BREATH_SECONDS = 7, BETWEEN_BREACHES = [9, 15]

const OUT_OF_THE_BLUE = 165, SWALLOWED = 175, ALONGSIDE = 16, SECONDS_ALONGSIDE = 26, SHARPEST = 0.17, STEEPEST = 0.55, DEEPEST = 60, FASTEST = 9.5, PATIENCE = 75

const BEND_DECLARE = 'uniform float uStroke, uBeat, uArch, uFins, uTurn;'
const BEND = /* glsl */`
  float along = position.x, tailward = smoothstep(0.1, -0.5, along), fin = max(abs(position.z) - 0.075, 0.0) * step(-0.1, along);
  transformed.y += uBeat * 0.09 * sin(uStroke + along * 3.0) * pow(tailward, 1.5) + uArch * 0.45 * along * along + uFins * fin;
  transformed.z -= uTurn * along * along;
  transformed.x += 0.35 * abs(uFins) * fin;`

async function gather(renderer, scene, camera) {
  const { scene: body } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('whale.glb')
  const bend = { uStroke: { value: 0 }, uBeat: { value: 1 }, uArch: { value: 0 }, uFins: { value: 0 }, uTurn: { value: 0 } }
  body.traverse(o => {
    if (!o.isMesh) return
    Object.assign(o.material, { metalness: 0, roughness: 0.46, specularIntensity: 0.7 })
    o.material.color.setRGB(1.15, 1.2, 1.25)
    o.material.map.anisotropy = 8
    o.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, bend)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${BEND_DECLARE}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}`)
      dapple(shader)
    }
    o.frustumCulled = false
    renderer.initTexture(o.material.map)
  })
  const whale = new THREE.Group()
  whale.rotation.order = 'YZX'
  whale.scale.setScalar(LENGTH)
  whale.add(body)
  await renderer.compileAsync(whale, camera, scene)
  whale.visible = false
  scene.add(whale)
  return { whale, bend }
}

export function createWhale(renderer, scene, ship, spray, sound) {
  const foam = createFoam(scene, 10, 14)
  const at = new THREE.Vector2(), look = new THREE.Vector3(), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  const echoes = []
  let w, gathering = false, wait = randFloat(...VISITS.first), act = null, clock = 0, breaches = 0
  let heading = 0, y = -DEPTH, rise = 0, pitch = 0, roll = 0, rollTo = 0, steep = 1, speed = 3, yawing = 0, side = 1, stage = '',  toppling = 0, landed = false, blown = false, exhaling = 0

  function takePlace(eye) {
    eye.getWorldDirection(look)
    const across = Math.atan(Math.tan(eye.fov * Math.PI / 360) * eye.aspect), side = Math.random() < 0.5 ? -1 : 1
    const bearing = Math.atan2(look.z, look.x) + side * across * randFloat(0.64, 0.76)
    let reach = Math.hypot(eye.position.x, eye.position.z) + randFloat(...AWAY)
    const x = () => eye.position.x + reach * Math.cos(bearing), z = () => eye.position.z + reach * Math.sin(bearing)
    while (Math.hypot(x(), z()) < CLEAR_OF_BOAT + ship.room) reach += 5
    at.set(x() + origin.x, z() + origin.y)
    heading = -bearing + side * (Math.PI / 2 + randFloat(-0.35, 0.35))
  }

  const isWatched = () => submerged.value > 0 || ship.deep > 3
  const wrapped = angle => Math.atan2(Math.sin(angle), Math.cos(angle))
  const turnTo = next => { stage = next; clock = 0 }

  function comeOutOfTheBlue() {
    side = Math.random() < 0.5 ? -1 : 1
    const bearing = side * randFloat(0.45, 0.95), way = ship.heading - bearing
    at.set(origin.x + OUT_OF_THE_BLUE * Math.cos(way), origin.y - OUT_OF_THE_BLUE * Math.sin(way))
    heading = way + Math.PI
    y = -Math.min(ship.deep + 16, DEEPEST)
    speed = 4.5
    pitch = roll = yawing = 0
    Object.assign(w.bend.uArch, { value: 0 })
    blown = false
    turnTo('approach')
  }

  function begin(next, eye) {
    act = next
    clock = 0
    if (act === 'cruise') comeOutOfTheBlue()
    if (act === 'breathe') {
      takePlace(eye)
      Object.assign(w.bend.uArch, { value: 0 })
      y = -5
      rise = pitch = roll = 0
      blown = false
    }
    if (act === 'breach') {
      takePlace(eye)
      steep = randFloat(...STEEP)
      const eyeOnRight = (eye.position.x + origin.x - at.x) * Math.sin(heading) + (eye.position.z + origin.y - at.y) * Math.cos(heading) > 0
      rollTo = (eyeOnRight ? -1 : 1) * randFloat(...ROLL)
      y = -DEPTH
      rise = randFloat(...LAUNCH)
      pitch = steep
      roll = toppling = 0
      landed = false
      breaches--
    }
    if (act === 'swim') y = -DEPTH
  }

  const throwWater = (x, z, count, up, out, scale, forward = 0) => {
    const c = Math.cos(heading), s = Math.sin(heading)
    for (let i = 0; i < count; i++) {
      const turn = 2 * Math.PI * Math.random(), push = out * (0.25 + 0.75 * Math.random()), r = Math.random()
      point.set(x, 0, z)
      point.y = seenHeight(x, z)
      velocity.set(push * Math.cos(turn) + forward * c - ship.velocity.x, up * (0.15 + 0.85 * Math.random() ** 1.3), push * Math.sin(turn) - forward * s - ship.velocity.y)
      spray.emit(point, velocity, 0.12 * up, r < 0.72 ? 'burst' : r < 0.8 ? 'mist' : 'drop', scale * (0.6 + 0.8 * Math.random()))
    }
  }

  function crash(x, z) {
    const c = Math.cos(heading), s = Math.sin(heading)
    for (let k = -4; k <= 4; k++) {
      const along = k / 4 * HALF * 0.85, big = 1 - 0.5 * Math.abs(k) / 4
      throwWater(x + along * c, z - along * s, 330 * big, 10.5 * big, 6.5, 2.6)
      if (k % 2 === 0) foam.leave(x + along * c + origin.x, z - along * s + origin.y, 6 * big + 1)
    }
    echoes.push({ level: 0.5, wait: Math.hypot(x, z) / SPEED_OF_SOUND }, { level: 0.35, wait: Math.hypot(x, z) / SPEED_OF_SOUND + 0.35 })
  }

  function breathe(dt, x, z, surface) {
    const up = smoothstep(clock, 0, 2.2) - smoothstep(clock, BREATH_SECONDS - 3, BREATH_SECONDS)
    y = surface + lerp(-6, -0.75, up)
    pitch = 0.16 * Math.cos(Math.PI * smoothstep(clock, 0.8, BREATH_SECONDS - 0.6))
    w.bend.uArch.value = -0.35 * smoothstep(clock, 2.5, BREATH_SECONDS - 1)
    const c = Math.cos(heading), s = Math.sin(heading)
    if (clock > 1.9 && clock < 2.9) {
      if (!blown) echoes.push({ level: 0.05, wait: Math.hypot(x, z) / SPEED_OF_SOUND })
      blown = true
      spout(dt, x, z, surface)
    }
    if (up > 0.7) throwWater(x + 0.42 * LENGTH * c, z - 0.42 * LENGTH * s, 90 * dt, 0.9, 1.4, 0.9)
    if (up > 0.8 && Math.random() < 1.2 * dt) foam.leave(x + origin.x, z + origin.y, 2.2)
    return clock > BREATH_SECONDS
  }

  function cruise(dt, x, z, surface) {
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), ahead = x * c - z * s, right = x * s + z * c, beside = side * (ship.beam + ALONGSIDE)
    const away = Math.hypot(ahead, right), wanted = { approach: { ahead: 26, right: 1.8 * beside, depth: ship.deep + 4 }, alongside: { ahead: 5, right: beside, depth: ship.deep + 1.5 }, rise: { ahead: 34, right: 1.2 * beside, depth: 1.1 } }[stage]
    let course = ship.heading - side * 1.25, haste = 4.6, depth = DEEPEST
    if (wanted) {
      const along = wanted.ahead - ahead, aside = wanted.right - right, near = Math.hypot(along, aside) < 34
      course = ship.heading - (near ? clamp(0.045 * aside, -0.8, 0.8) : Math.atan2(aside, along))
      haste = near ? clamp(ship.speed + 0.1 * along, 1.8, FASTEST) : clamp(ship.speed + 1.5, 5.5, FASTEST)
      depth = Math.max(wanted.depth, 1.1)
      if (stage === 'approach' && near && Math.abs(wrapped(heading - ship.heading)) < 0.7) turnTo('alongside')
      else if (stage === 'alongside' && clock > SECONDS_ALONGSIDE) turnTo('rise')
      else if (stage === 'rise' && blown && clock > 6) turnTo('leave')
    }
    if (stage !== 'leave' && (!isWatched() || stage === 'approach' && clock > PATIENCE)) turnTo('leave')
    const crowding = Math.abs(ahead) < ship.room + 12 ? Math.max(ship.beam + 11 - side * right, 0) : 0
    at.x += 0.6 * crowding * side * s * dt
    at.y += 0.6 * crowding * side * c * dt
    const turn = clamp(0.5 * wrapped(course - heading), -SHARPEST, SHARPEST)
    yawing = damp(yawing, turn, 0.9, dt)
    heading += yawing * dt
    speed = damp(speed, haste, 0.35, dt)
    const was = pitch
    pitch = damp(pitch, clamp((surface - depth - y) * 0.05, -STEEPEST, y > surface - 7 ? 0.22 : STEEPEST), 0.55, dt)
    y += speed * Math.sin(pitch) * dt
    at.x += speed * Math.cos(pitch) * Math.cos(heading) * dt
    at.y -= speed * Math.cos(pitch) * Math.sin(heading) * dt
    roll = damp(roll, -2.2 * yawing + (stage === 'alongside' ? 0.42 * side * smoothstep(clock, 3, 9) : 0), 0.7, dt)
    const bending = dt > 0 ? (pitch - was) / dt : 0, effort = clamp(speed / 5, 0.5, 1.5), stroking = stage === 'alongside' ? smoothstep(Math.sin(clock * 0.42), -0.5, 0) : 1
    w.bend.uStroke.value += lerp(1.1, 2.1, effort) * dt
    w.bend.uBeat.value = damp(w.bend.uBeat.value, 0.1 + 0.75 * effort * stroking, 1.2, dt)
    w.bend.uArch.value = damp(w.bend.uArch.value, clamp(2.4 * bending, -0.4, 0.4), 1.5, dt)
    w.bend.uTurn.value = damp(w.bend.uTurn.value, 2.2 * yawing, 1.5, dt)
    w.bend.uFins.value = damp(w.bend.uFins.value, 0.12 * Math.sin(clock * 0.55) - 0.10 + 0.6 * Math.abs(yawing), 1.2, dt)
    if (stage === 'rise') blow(dt, x, z, surface)
    return stage === 'leave' && (away > SWALLOWED || !isWatched() && y < surface - 14)
  }

  function blow(dt, x, z, surface) {
    if (y < surface - 1.7) return
    if (!blown) {
      blown = true
      exhaling = 1
      echoes.push({ level: 0.05, wait: Math.hypot(x, z) / SPEED_OF_SOUND })
      foam.leave(x + origin.x, z + origin.y, 2.2)
    }
    exhaling -= dt
    if (exhaling > 0) spout(dt, x, z, surface)
  }

  function spout(dt, x, z, surface) {
    const nose = 0.33 * LENGTH
    for (let i = 0; i < 900 * dt; i++) {
      point.set(x + nose * Math.cos(heading), surface + 0.8, z - nose * Math.sin(heading))
      velocity.set((Math.random() - 0.5) * 1.6 - ship.velocity.x, 9 * (0.35 + 0.65 * Math.random()), (Math.random() - 0.5) * 1.6 - ship.velocity.y)
      spray.emit(point, velocity, 0.8, Math.random() < 0.6 ? 'burst' : 'mist', 1.5)
    }
  }

  function breach(dt, x, z, surface) {
    const c = Math.cos(heading), s = Math.sin(heading)
    const reach = HALF * Math.abs(Math.sin(pitch)) + GIRTH, middle = y - surface
    const out = clamp((middle + reach) / (2 * reach), 0, 1), nose = middle + HALF * Math.sin(pitch)
    if (!landed) {
      rise -= GRAVITY * out * dt
      if (nose > 0) {
        const airborne = smoothstep(out, 0.05, 0.6)
        toppling += (0.12 + 0.9 * Math.max(-rise, 0) / 3 + 0.5 * airborne) * dt * (rise < 3.5 ? 1 : 0)
        pitch -= toppling * dt
        pitch = Math.max(pitch, -0.06)
        roll = damp(roll, rollTo, 1.5 * airborne, dt)
        const foot = clamp(-middle / Math.max(Math.sin(pitch), 0.15), -HALF, HALF) * Math.cos(pitch)
        throwWater(x + foot * c, z - foot * s, (rise > 0 ? 900 : 350) * dt, rise > 0 ? 5.5 : 3, 3.2, 1.7)
        for (let i = 0; i < 420 * dt * out; i++) {
          const along = randFloat(Math.max(foot / Math.max(Math.cos(pitch), 0.2), -HALF), HALF * 0.9)
          point.set(x + along * Math.cos(pitch) * c, y + along * Math.sin(pitch) - 0.6, z - along * Math.cos(pitch) * s)
          velocity.set(-ship.velocity.x, 0.4 * rise, -ship.velocity.y)
          spray.emit(point, velocity, 2.4, Math.random() < 0.5 ? 'burst' : 'drop', 1.1)
        }
        if (rise < 0 && (pitch < 0.42 && middle < 0.7 || middle < -0.6)) {
          landed = true
          crash(x + 1.5 * c, z - 1.5 * s)
        }
      }
    } else {
      rise = damp(rise, y > surface - 1.2 ? -3.2 : -1.9, 2.2, dt)
      pitch = damp(pitch, -0.12, 1.2, dt)
      roll = damp(roll, rollTo * 1.1, 1, dt)
    }
    y += rise * dt
    const forward = nose > 0 && !landed ? 2.4 : landed ? 1 : rise / Math.tan(steep)
    at.x += forward * c * dt
    at.y -= forward * s * dt
    w.bend.uArch.value = damp(w.bend.uArch.value, landed ? 0 : 0.28 * smoothstep(out, 0.1, 0.5), 2.5, dt)
    w.bend.uFins.value = damp(w.bend.uFins.value, landed ? 0.2 : 0.9 * smoothstep(out, 0.2, 0.6), 3, dt)
    return landed && y < surface - 6
  }

  const isSeen = () => act === 'breathe' || act === 'breach' || act === 'cruise'

  return {
    summon(first = 'breathe') { wait = 0; this.first = first },
    get body() { return isSeen() ? w.whale : null },
    get state() { return { act, stage, speed, heading, side, clock, landed, y, rise, pitch, roll } },
    update(dt, eye) {
      foam.update(dt)
      for (const e of echoes) if ((e.wait -= dt) <= 0) sound(e.level)
      for (let i = echoes.length - 1; i >= 0; i--) if (echoes[i].wait <= 0) echoes.splice(i, 1)
      const calm = weather.force < CALM_ENOUGH && !ship.iced
      if (!act) {
        if (!calm) return
        wait -= ship.aloft ? 0 : dt
        if (!gathering) {
          gathering = true
          gather(renderer, scene, eye).then(arrived => { w = arrived }, console.error)
        }
        if (!w || wait > 0) return
        breaches = Math.random() < 0.45 ? 2 : 1
        begin(isWatched() ? 'cruise' : this.first ?? 'breathe', eye)
      }
      clock += dt
      const x = at.x - origin.x, z = at.y - origin.y, surface = seenHeight(x, z)
      if (act !== 'cruise') {
        w.bend.uStroke.value += (act === 'breach' && !landed ? 7 : 2) * dt
        w.bend.uBeat.value = damp(w.bend.uBeat.value, act === 'breach' && y > -HALF ? 0.25 : 1, 3, dt)
        w.bend.uTurn.value = damp(w.bend.uTurn.value, 0, 1.5, dt)
      }
      let over = false
      if (act === 'breathe') {
        at.x += 1.6 * Math.cos(heading) * dt
        at.y -= 1.6 * Math.sin(heading) * dt
        over = breathe(dt, x, z, surface)
      } else if (act === 'breach') over = breach(dt, x, z, surface)
      else if (act === 'cruise') over = cruise(dt, x, z, surface)
      else if (clock > wait) {
        if (calm && breaches > 0 && !isWatched()) begin('breach', eye)
        else act = null
      }
      w.whale.visible = isSeen()
      if (over && act !== 'cruise' && isWatched()) {
        act = 'cruise'
        side = Math.sin(ship.heading - heading) > 0 ? 1 : -1
        speed = 2.5
        yawing = 0
        turnTo('leave')
      } else if (over) {
        w.whale.visible = false
        if (act !== 'cruise' && calm && breaches > 0) {
          begin('swim')
          wait = randFloat(...BETWEEN_BREACHES)
        } else act = null
      }
      if (!act) wait = randFloat(...VISITS.between)
      if (!w.whale.visible) return
      w.whale.position.set(at.x - origin.x, y, at.y - origin.y)
      w.whale.rotation.set(roll, heading, pitch)
    },
  }
}
