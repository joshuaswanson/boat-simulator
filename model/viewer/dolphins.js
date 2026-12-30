import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createFoam } from './foam.js'
import { dapple } from './dapple.js'
import { origin, seenHeight, submerged, weather } from './sea.js'

const { clamp, randFloat, damp, smoothstep } = THREE.MathUtils
const POD = 5, LENGTH = 3.4, NOSE = 1.4, SPEED = 5, GRAVITY = 9.81
const CALM_ENOUGH = 3.5
const ABEAM = [24, 34], ASTERN = 55, GONE_AHEAD = 65, LONGEST_VISIT = 70, SHARPEST_TURN = 0.25
const CRUISING_DEPTH = 1.8, OUT_OF_SIGHT = 3.5
const BETWEEN_LEAPS = [2.2, 5.5], SECONDS_APART = 0.35

const DEEPEST = 32, COMPANY = [9, 15], OUT_OF_THE_BLUE = 130, SWALLOWED = 140, LONGEST_COMPANY = 130, HURRY = 8.5, FASTEST = 11, BETWEEN_BREATHS = [16, 34], WITHIN_REACH = 3.4, SECONDS_TO_ROLL = 1.7, NIMBLEST = 1.6

const TRACK_STEP = 0.6
const VISITS = { first: [20, 45], between: [80, 180] }

const BEND_DECLARE = 'uniform float uStroke, uBeat, uArch, uTurn;'
const BEND = /* glsl */`
  float along = -position.x / 2.5, tailward = smoothstep(0.5, -0.5, along);
  transformed.y += 2.5 * (uBeat * 0.075 * sin(uStroke + along * 2.4) * mix(0.25, 1.0, pow(tailward, 1.4)) - uArch * 0.42 * along * along);
  transformed.z += 2.5 * uTurn * along * along;`

function bendable(material) {
  const bend = { uStroke: { value: randFloat(0, 6.3) }, uBeat: { value: 1 }, uArch: { value: 0 }, uTurn: { value: 0 } }
  const own = material.clone()
  own.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, bend)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${BEND_DECLARE}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}`)
    dapple(shader)
  }
  own.customProgramCacheKey = () => 'dolphin'
  return { own, bend }
}

async function gather(renderer, scene, camera) {
  const { scene: model } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('dolphin.glb')
  const pod = Array.from({ length: POD }, () => {
    const body = model.clone(), size = randFloat(0.85, 1.05)
    let bend
    body.traverse(o => {
      if (!o.isMesh) return
      const made = bendable(o.material)
      bend = made.bend
      o.material = made.own
      Object.assign(o.material, { metalness: 0, roughness: 0.28 })
      o.material.color.setRGB(0.95, 1.02, 1.12)
      if (o.material.map) renderer.initTexture(o.material.map)
    })
    const dolphin = new THREE.Group()
    dolphin.rotation.order = 'YZX'
    dolphin.scale.setScalar(size * LENGTH / 2.5)
    body.rotation.y = Math.PI
    dolphin.add(body)
    dolphin.visible = false
    return { dolphin, bend }
  })
  await renderer.compileAsync(pod[0].dolphin, camera, scene)
  for (const { dolphin } of pod) scene.add(dolphin)
  return pod
}

export function createDolphins(renderer, scene, ship, splash, sound) {
  const foam = createFoam(scene, 16, 6)
  const lead = new THREE.Vector2(), point = new THREE.Vector3()
  let pod, gathering = false, wait = randFloat(...VISITS.first), visiting = false, leaving = false, visit = 0, heading = 0, abeam = 0, sinceLeap = 0
  let depth = CRUISING_DEPTH, leading = 0, pace = SPEED, untilCrossing = 0

  const track = []
  function layTrack() {
    const last = track[track.length - 1]
    if (Math.hypot(lead.x - last.x, lead.y - last.z) < TRACK_STEP) return
    track.push({ x: lead.x, z: lead.y, heading })
    if (track.length > 60) track.shift()
  }
  function along(back) {
    const last = track[track.length - 1], behind = back - Math.hypot(lead.x - last.x, lead.y - last.z)
    if (behind < 0) return { x: lead.x - back * Math.cos(heading), z: lead.y + back * Math.sin(heading), way: heading }
    const k = Math.min(behind / TRACK_STEP, track.length - 1.001), i = track.length - 1 - Math.floor(k), f = k - Math.floor(k), a = track[i], b = track[i - 1]
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, way: a.heading + wrapped(b.heading - a.heading) * f }
  }

  const isWatched = () => submerged.value > 0 || ship.deep > 3
  const fromBoat = () => {
    const x = lead.x - origin.x, z = lead.y - origin.y, c = Math.cos(ship.heading), s = Math.sin(ship.heading)
    return { ahead: x * c - z * s, right: x * s + z * c }
  }
  const wrapped = angle => Math.atan2(Math.sin(angle), Math.cos(angle))

  function arrive(camera) {
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), watched = isWatched()
    const beyondBoat = camera.position.x * s + camera.position.z * c > 0 ? -1 : 1
    abeam = beyondBoat * ((watched ? ship.beam : ship.room) + randFloat(...(watched ? COMPANY : ABEAM)))
    const bearing = randFloat(0.5, 1.1), ahead = watched ? OUT_OF_THE_BLUE * Math.cos(bearing) : -ASTERN, right = watched ? beyondBoat * OUT_OF_THE_BLUE * Math.sin(bearing) : abeam
    lead.set(origin.x + ahead * c + right * s, origin.y - ahead * s + right * c)
    heading = ship.heading + (watched ? Math.PI : 0)
    depth = watched ? clamp(ship.deep + 6, CRUISING_DEPTH, DEEPEST) : CRUISING_DEPTH
    leading = 0
    pace = SPEED
    track.length = 0
    for (let k = 40; k >= 0; k--) track.push({ x: lead.x - k * TRACK_STEP * Math.cos(heading), z: lead.y + k * TRACK_STEP * Math.sin(heading), heading })
    untilCrossing = randFloat(14, 24)
    visiting = true
    leaving = false
    visit = 0
    pod.forEach((d, i) => Object.assign(d, {
      back: i * 3.4 + randFloat(0, 1.8), out: (i % 2 ? 1 : -1) * randFloat(1.2, 4.2), up: 0, sway: randFloat(0, 6.3), restless: 0, roll: 0, spin: 0, untilSpin: randFloat(6, 25), heading, at: null,
      y: watched ? -depth : -OUT_OF_SIGHT, rise: 0, pitch: 0, leaping: false, airborne: false, dived: false, rest: randFloat(0.5, 4) + (watched ? 14 : 0), pace: randFloat(8, 10),
    }))
    for (const [i, d] of pod.entries()) d.wander = { home: i * 2.6, back: d.back, out: d.out, up: 0 }
  }

  function wanderInPod(d, dt, watched) {
    d.restless -= dt
    if (d.restless < 0) {
      d.restless = randFloat(3.5, 8)
      Object.assign(d.wander, { back: d.wander.home + randFloat(-1.5, 3), out: Math.sign(d.out) * randFloat(1, 4.6) * (Math.random() < 0.25 ? -1 : 1), up: randFloat(-2.4, 2.4) })
    }
    const ease = watched ? 0.3 : 0
    for (const way of ['back', 'out', 'up']) d[way] = damp(d[way], d.wander[way], ease, dt)
  }

  function turnBody(d, x, z, dt, watched) {
    const here = { x: x + origin.x, z: z + origin.y }, before = d.at ?? here, vx = (here.x - before.x) / Math.max(dt, 1e-3), vz = (here.z - before.z) / Math.max(dt, 1e-3)
    d.at = here
    const speed = Math.hypot(vx, vz), way = speed > 0.5 ? Math.atan2(-vz, vx) : heading, was = d.heading
    d.heading += clamp(wrapped(way - d.heading) * (1 - Math.exp(-4 * dt)), -NIMBLEST * dt, NIMBLEST * dt)
    const turning = dt > 0 ? clamp((d.heading - was) / dt, -1.2, 1.2) : 0
    d.untilSpin -= dt
    if (d.untilSpin < 0 && watched && !d.airborne && d.y < -3) {
      d.untilSpin = randFloat(12, 30)
      d.spin = 1
    }
    d.spin = Math.max(d.spin - dt / SECONDS_TO_ROLL, 0)
    d.roll = damp(d.roll, d.airborne ? 0 : -1.1 * turning, 3, dt)
    d.bend.uTurn.value = damp(d.bend.uTurn.value, d.airborne ? 0 : 0.55 * turning, 4, dt)
    return Math.max(speed, 1)
  }

  function underTheKeel(x, z) {
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), ahead = Math.abs(x * c - z * s), right = Math.abs(x * s + z * c)
    return (ship.keel + 3) * (1 - smoothstep(right, ship.beam + 2.5, ship.beam + 12)) * (1 - smoothstep(ahead, ship.room + 3, ship.room + 16))
  }

  function swim(d, dt, watched) {
    wanderInPod(d, dt, watched)
    const back = d.back + 0.8 * Math.sin(visit * 0.31 + d.sway), out = d.out + 0.5 * Math.sin(visit * 0.23 + 2 * d.sway)
    const slot = along(Math.max(back, 0)), c = Math.cos(d.heading), s = Math.sin(d.heading)
    const x = slot.x - origin.x + out * Math.sin(slot.way), z = slot.z - origin.y + out * Math.cos(slot.way)
    const surface = seenHeight(x, z), wasAirborne = d.airborne
    d.airborne = d.y > surface
    if (d.airborne) {
      d.leaping = false
      d.rise -= GRAVITY * dt
    } else {
      d.rest -= dt
      if (!d.leaping && !leaving && d.rest < 0 && sinceLeap > SECONDS_APART && d.y < surface - 0.9 && d.y > surface - WITHIN_REACH && d.rise > -0.6) {
        d.leaping = true
        d.launch = randFloat(4.2, 6.4)
        d.rest = randFloat(...(depth > WITHIN_REACH ? BETWEEN_BREATHS : BETWEEN_LEAPS))
        sinceLeap = 0
      }
      const ducking = watched ? underTheKeel(x, z) : 0
      const level = ducking > 0.3 ? Math.max(depth, ship.deep + ducking) : d.rest < 0 && !leaving ? CRUISING_DEPTH : Math.max(depth - (depth > WITHIN_REACH ? d.up : 0), CRUISING_DEPTH)
      const gap = surface - level - d.y, haste = clamp(Math.abs(gap) - 3, 0, 9) * 0.32 + (ducking > 0.3 ? 1.6 : 0)
      const wanted = d.leaping ? d.launch : clamp(1.4 * gap, -1.6 - haste, 1.3 + haste)
      d.rise = damp(d.rise, wanted, d.leaping ? 6 : 2.4, dt)
    }
    d.y += d.rise * dt
    const ahead = NOSE * Math.cos(d.pitch) * (1 - 0.45 * d.bend.uArch.value), nose = d.y + NOSE * Math.sin(d.pitch) - surface, tail = d.y - NOSE * Math.sin(d.pitch) - surface
    if (d.airborne && !wasAirborne) {
      d.dived = false
      splash(point.set(x, surface, z), d.heading, 0.5)
      sound(0.02)
      foam.leave(x + origin.x, z + origin.y, 1.5)
    }
    if (d.airborne && !d.dived && d.rise < 0 && nose < 0) {
      const power = clamp(-d.rise / 4, 0.7, 1.3)
      d.dived = true
      splash(point.set(x + ahead * c, surface, z - ahead * s), d.heading, power)
      sound(0.05 * power)
      foam.leave(x + ahead * c + origin.x, z - ahead * s + origin.y, 2.4 * power)
    }
    if (nose * tail < 0) {
      const along = ahead * (nose + tail) / (tail - nose)
      splash(point.set(x + along * c, surface, z - along * s), d.heading, 5 * Math.abs(d.rise) / 4 * dt)
    }
    const speed = turnBody(d, x, z, dt, watched), gliding = watched && !d.leaping && d.rise < 0.6 && Math.sin(visit * 0.7 + 3 * d.sway) < -0.35
    d.pitch = damp(d.pitch, Math.atan2(d.rise, speed), d.airborne || d.leaping ? 14 : 5, dt)
    d.bend.uBeat.value = damp(d.bend.uBeat.value, d.airborne ? 0 : gliding ? 0.12 : watched ? clamp(0.55 + 0.06 * speed + 0.12 * d.rise, 0.5, 1.15) : 1, d.airborne ? 9 : 3, dt)
    d.bend.uArch.value = damp(d.bend.uArch.value, d.airborne ? 1 : 0, 5, dt)
    d.bend.uStroke.value += d.pace * (watched ? clamp(speed / SPEED, 0.6, 1.5) : 1) * dt
    d.dolphin.position.set(x, d.y, z)
    d.dolphin.rotation.set(d.roll + 2 * Math.PI * smoothstep(d.spin, 0, 1), d.heading, d.pitch)
    return d.y < surface - OUT_OF_SIGHT
  }

  function followBoat(dt) {
    const { ahead, right } = fromBoat(), course = ship.heading - clamp(0.03 * (abeam - right), -0.45, 0.45)
    heading += clamp(wrapped(course - heading), -SHARPEST_TURN * dt, SHARPEST_TURN * dt)
    pace = damp(pace, SPEED, 1, dt)
    depth = damp(depth, leaving ? OUT_OF_SIGHT + 1 : CRUISING_DEPTH, 0.6, dt)
    if (ahead > GONE_AHEAD || visit > LONGEST_VISIT) leaving = true
  }

  function keepCompany(dt) {
    const { ahead, right } = fromBoat(), inFront = ship.room + 24
    const hurry = clamp(ship.speed + 2.5, HURRY, FASTEST)
    untilCrossing -= dt
    if (untilCrossing < 0) {
      leading = inFront
      if (ahead > ship.room + 18) {
        abeam = -Math.sign(abeam) * (ship.beam + randFloat(...COMPANY))
        untilCrossing = randFloat(16, 28)
      }
    } else if (Math.abs(right) > ship.beam + 5) leading = 0.5 * ship.room * Math.sin(visit * 0.17)
    const along = leading - ahead, aside = abeam - right, joining = Math.hypot(along, aside) > 55
    const off = leaving ? Math.sign(abeam) * 1.4 : joining ? Math.atan2(aside, along) : clamp(0.05 * aside, -0.9, 0.9)
    const sharpest = (joining ? 0.5 : 0.7) * dt
    heading += clamp(wrapped(ship.heading - off - heading), -sharpest, sharpest)
    pace = damp(pace, leaving || joining ? hurry : clamp(ship.speed / Math.max(Math.cos(off), 0.5) + 0.15 * along, 2.8, hurry), 0.8, dt)
    depth = damp(depth, leaving ? DEEPEST + 10 : clamp(ship.deep - 1, CRUISING_DEPTH, DEEPEST), 0.3, dt)
    if (visit > LONGEST_COMPANY) leaving = true
  }

  return {
    summon() { wait = 0 },
    get pod() { return visiting ? pod : [] },
    update(dt, camera) {
      foam.update(dt)
      const calm = weather.force < CALM_ENOUGH && !ship.iced
      if (!visiting) {
        if (!calm) return
        wait -= ship.aloft ? 0 : dt
        if (!gathering) {
          gathering = true
          gather(renderer, scene, camera).then(arrived => { pod = arrived }, console.error)
        }
        if (!pod || wait > 0) return
        arrive(camera)
      }
      visit += dt
      sinceLeap += dt
      const watched = isWatched()
      if (watched) keepCompany(dt)
      else followBoat(dt)
      lead.x += Math.cos(heading) * pace * dt
      lead.y -= Math.sin(heading) * pace * dt
      layTrack()
      if (!calm) leaving = true
      const sunk = pod.map(d => swim(d, dt, watched)).every(Boolean), { ahead, right } = fromBoat()
      visiting = !(leaving && (watched ? Math.hypot(ahead, right) > SWALLOWED : sunk))
      for (const { dolphin } of pod) dolphin.visible = visiting
      if (!visiting) wait = randFloat(...VISITS.between)
    },
  }
}
