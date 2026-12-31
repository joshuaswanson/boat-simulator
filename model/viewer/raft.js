import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createField } from './field.js'
import { createMirror } from './mirror.js'
import { swungIn } from './oar-room.js'
import { createPond } from './pond.js'
import { LOOSE, createCargo } from './raft-cargo.js'
import { DRIVE, Raft } from './raft-motion.js'
import { paintCanvas } from './raft-paint.js'
import { LANTERN, OAR, SAIL, SEAT, STERN, THOLE, deck, hull } from './raft-plan.js'
import { createRigging } from './raft-rigging.js'
import { rememberRest, skin, worn } from './raft-skin.js'
import { WIND, createWash, seenHeight, weather } from './sea.js'
import { rainfall } from './weather.js'
import { createWreckage } from './wreckage.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const SECONDS_BEFORE_ANOTHER = 4, SWING = 0.42, TRAILS = -1.45, BLADE = 1.72
const SAIL_HOLDS = 190, OAR_HOLDS = [9, 16], HANGS = 0.21
const HUNG = { oarport: 'port', bladeport: 'port', oarstar: 'starboard', bladestar: 'starboard', wire: 'lantern', tin: 'lantern', glass: 'lantern', flame: 'lantern', canvas: 'sail', spar: 'sail', sparlash: 'sail' }

export const framing = {
  makesItsOwnSpray: true, overTheCrests: true,
  outside: new THREE.Vector3(-5.6, 2.7, 5.4), target: new THREE.Vector3(0.1, 0.75, 0), farTarget: new THREE.Vector3(0, 5.2, 0), nearest: 1.5, farthest: 90, lowest: 0.35,
  astern: new THREE.Vector3(-7.2, 2.7, 2.6), asternTarget: new THREE.Vector3(0.2, 0.8, 0), arrived: 0.1, riding: [1e3, 2e3],
  shadow: { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 18, far: 46 }, sunTarget: 0, sunFollows: true,
  seat: { eye: SEAT, roundTheSheet: 0, lookAhead: -0.16, steadying: 0.45 },
}

export function createVessel({ renderer, scene, drift, spray, sound }) {
  const washed = createWash(), ship = new Raft(drift), boat = ship.group, root = new THREE.Group(), fromStern = new THREE.Group(), model = new THREE.Group()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), tip = new THREE.Vector3(), neck = new THREE.Vector3(), way = new THREE.Vector3(), feather = new THREE.Quaternion(), scratch = new THREE.Vector4()
  const swing = { x: 0, z: 0, dx: 0, dz: 0, was: new THREE.Vector3(), pull: new THREE.Vector3(), turn: new THREE.Quaternion() }
  const hung = Object.fromEntries(['port', 'starboard', 'lantern', 'sail'].map(name => [name, new THREE.Group()])), flow = { volume: 0, stir: 0 }
  let sounder, mirror, pond, wreckage, pieces, cargo, rigging, slam = 0, sinceSplash = 9, lostFor = 0, frayed = 0, flicker = 1
  const worked = [0, 0]
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  washed.uFoundered.value = true
  washed.uDrowned.value = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  hung.port.position.set(THOLE.x, THOLE.y, -THOLE.z)
  hung.starboard.position.copy(THOLE)
  hung.lantern.position.copy(LANTERN)
  hung.sail.position.set(SAIL.at.x, 0.4, 0)

  const aboardWater = {
    flow, surface: undefined, meshes: [],
    planeAt({ x, y, z }, _, out) {
      const e = 0.12, sea = seenHeight(x, z)
      return out.set((seenHeight(x + e, z) - sea) / e, -1, (seenHeight(x, z + e) - sea) / e, sea - y)
    },
    depthOver(eye, body) { return clamp(this.planeAt(eye, body, scratch).w, -1, 9) },
  }

  function emit(x, y, z, spread, kind, size) {
    velocity.set(x + ship.flow.x - drift.x, y, z + ship.flow.z - drift.y)
    spray.emit(point, velocity, spread, kind, size)
  }

  function pull(dt) {
    const { phase } = ship, driving = phase < DRIVE, u = driving ? phase / DRIVE : (phase - DRIVE) / (1 - DRIVE), eased = (1 - Math.cos(Math.PI * u)) / 2
    for (const oar of ship.oars) {
      if (oar.lost) continue
      const { side } = oar, group = side > 0 ? hung.starboard : hung.port
      oar.aft = swungIn(oar.aft ?? 0, dt, ship, boat, 3, (share, k, point) => {
        const far = OAR.outboard * (0.5 + 0.25 * k)
        return point.set(THOLE.x + far * Math.sin(TRAILS * share), THOLE.y, side * (THOLE.z + far * Math.cos(TRAILS * share)))
      })
      const working = Math.abs(oar.effort) > 0.07 && oar.aft < 0.15
      const swept = working ? lerp(driving ? 1 - eased : eased, driving ? eased : 1 - eased, oar.backing) : 0.62, swing = lerp(SWING * (2 * swept - 1), TRAILS, oar.aft)
      boat.localToWorld(point.set(THOLE.x + 2.1 * Math.sin(swing), THOLE.y, side * (THOLE.z + 2.1 * Math.cos(swing))))
      const above = working && driving ? lerp(0.16, -0.12, Math.min(Math.sin(Math.PI * u) * 2.6, 1)) : 0.17 + 0.12 * Math.sin(Math.PI * u)
      const dip = ship.upright > 0.3 ? Math.asin(clamp((point.y - seenHeight(point.x, point.z) - above) / 2.1, -0.24, 0.52)) : 0.4
      oar.swing = damp(oar.swing ?? swing, swing, 12, dt)
      oar.dip = damp(oar.dip ?? dip, dip, 12, dt)
      oar.edge = damp(oar.edge ?? 0, working && driving ? 1 : 0, 9, dt)
      way.set(Math.sin(oar.swing) * Math.cos(oar.dip), -Math.sin(oar.dip), side * Math.cos(oar.swing) * Math.cos(oar.dip))
      group.quaternion.setFromUnitVectors(point.set(0, 0, side), way).multiply(feather.setFromAxisAngle(point, side * oar.edge * Math.PI / 2))
      for (const [end, reach] of [[tip, OAR.outboard], [neck, BLADE]]) boat.localToWorld(end.copy(way).multiplyScalar(reach).add(group.position))
      const under = seenHeight(tip.x, tip.z) - tip.y
      if (oar.wet && under > 0) {
        const astern = -Math.sign(oar.effort), dx = astern * Math.cos(ship.heading), dz = -astern * Math.sin(ship.heading)
        pond.touch(neck.x + dx * 0.06, neck.z + dz * 0.06, tip.x + dx * 0.06, tip.z + dz * 0.06, 0.08, 0.0042, 0.010)
        pond.touch(neck.x - dx * 0.07, neck.z - dz * 0.07, tip.x - dx * 0.07, tip.z - dz * 0.07, 0.07, -0.0050, 0.026)
      }
      if (under > 0 !== (oar.under ?? false)) {
        oar.under = under > 0
        if (working && driving === oar.under) {
          pond.swirl(tip.x, tip.z, 0.16, side * (oar.under ? 1 : -1) * 0.05)
          point.copy(tip).setY(seenHeight(tip.x, tip.z) + 0.02)
          for (let i = 0; i < 9; i++) emit((Math.random() - 0.5) * 0.9, 0.4 + 0.9 * Math.random(), (Math.random() - 0.5) * 0.9, 0.3, 'drop', 0.4)
          sound.splash(0.06 + 0.05 * Math.random(), side * 0.5)
        }
      }
      if (!oar.under && Math.random() < 9 * dt * (oar.dripping = Math.max((oar.dripping ?? 0) - dt / 2.4, 0))) {
        point.lerpVectors(neck, tip, Math.random())
        pond.touch(point.x, point.z, point.x, point.z, 0.022, -0.010, 0.04)
        emit(0, 0, 0, 0.02, 'drop', 0.3)
      } else if (oar.under) oar.dripping = 1
    }
  }

  const ALONG = Array.from({ length: 9 }, (_, i) => -2.45 + 0.62 * i)
  let turnOf = 0
  function wash(dt) {
    const pace = Math.hypot(ship.motion.x - ship.flow.x, ship.motion.z - ship.flow.z), lively = clamp(pace * 0.5 + Math.abs(ship.motion.y - ship.rise) * 0.9 + Math.hypot(ship.spin.x, ship.spin.z) * 0.8, 0, 1.6)
    for (let k = 0; k < 4; k++) {
      turnOf = (turnOf + 1) % (2 * ALONG.length)
      const side = turnOf % 2 ? 1 : -1, x = ALONG[turnOf >> 1]
      boat.localToWorld(point.set(x, 0, side * 1.36))
      boat.localToWorld(neck.set(x + 0.55, 0, side * 1.36))
      const heave = 0.0035 * lively * Math.sin(7 * x + 5 * ship.y + turnOf)
      pond.touch(point.x, point.z, neck.x, neck.z, 0.09, heave, 0.020 * smoothstep(lively, 0.25, 1.1))
    }
    const rough = smoothstep(weather.force, 3, 9), tossed = lively * rough + 1.2 * ship.awash * smoothstep(weather.force, 4, 8)
    for (let i = Math.floor(320 * tossed * dt + Math.random()); i > 0; i--) {
      const x = lerp(-2.3, 2.3, Math.random()), z = (Math.random() * 2 - 1) * 1.35
      boat.localToWorld(point.set(x, 0.36, z))
      if (seenHeight(point.x, point.z) < point.y - 0.22) continue
      const r = Math.random()
      emit(0.8 * (Math.random() - 0.5) + WIND.x * weather.wind * 0.05, (0.8 + 2.2 * Math.random() ** 2) * (0.6 + 0.8 * tossed), 0.8 * (Math.random() - 0.5) + WIND.y * weather.wind * 0.05, 0.6, r < 0.12 ? 'spatter' : r < 0.18 ? 'mist' : 'drop', 0.45 + 0.35 * rough)
    }
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12)
    for (let i = 0; i < 380 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 8 + 50 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.4) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1 + 1.6 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.15, z), velocity, 1.7, Math.random() < 0.8 ? 'smoke' : 'plume', 1 + 1.7 * Math.random())
    }
  }

  function comeAdrift(dt) {
    const { sail } = pieces
    frayed += dt * Math.max(ship.strain - SAIL_HOLDS, 0) / 900 + dt * 0.5 * Math.max(-ship.upright, 0)
    if (!sail.adrift && frayed > 1) {
      sail.adrift = true
      ship.sailing = 0
      rigging.part()
      wreckage.release(sail)
      sound.splash(0.5)
    }
    const tossed = smoothstep(weather.force, 7, 11) * (0.25 + 1.1 * Math.hypot(ship.spin.x, ship.spin.z) + 0.25 * ship.hit + 2 * ship.tumbling) + 6 * Math.max(-ship.upright, 0)
    ship.oars.forEach((oar, i) => {
      worked[i] += tossed * dt
      if (oar.lost || worked[i] < OAR_HOLDS[i]) return
      oar.lost = true
      wreckage.release(oar.side > 0 ? pieces.starboard : pieces.port)
      sound.splash(0.25, oar.side * 0.5)
    })
    lostFor = ship.over > 2 || (sail.adrift || ship.oars.some(oar => oar.lost)) && weather.force < 7 ? lostFor + dt : 0
  }

  function rattle(t, dt) {
    const shaken = clamp(ship.strain / SAIL_HOLDS, 0, 1.4), bent = 0.012 * shaken * (Math.sin(t * 9.1) + 0.6 * Math.sin(t * 14.7 + 1)) + 0.035 * shaken
    if (!pieces.sail.adrift) hung.sail.rotation.z = damp(hung.sail.rotation.z, -bent, 14, dt)
  }

  function sway(t, dt) {
    const { pull: felt, turn, was } = swing
    felt.copy(ship.motion).sub(was).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 25).negate()
    was.copy(ship.motion)
    felt.y -= 9.81
    felt.x += WIND.x * weather.wind * 0.10 * (1 + ship.gust)
    felt.z += WIND.y * weather.wind * 0.10 * (1 + ship.gust)
    felt.applyQuaternion(turn.copy(ship.turn).invert())
    for (let i = 0; i < 4; i++) {
      const h = dt / 4
      swing.dx += (felt.x * Math.cos(swing.x) + felt.y * Math.sin(swing.x)) / HANGS * h - 1.1 * swing.dx * h
      swing.dz += (felt.z * Math.cos(swing.z) + felt.y * Math.sin(swing.z)) / HANGS * h - 1.1 * swing.dz * h
      for (const [k, least, most] of [['x', -1.2, 0.42], ['z', -0.9, 0.9]]) {
        swing[k] += swing[`d${k}`] * h
        if (swing[k] < least || swing[k] > most) swing[`d${k}`] *= -0.25
        swing[k] = clamp(swing[k], least, most)
      }
    }
    hung.lantern.rotation.set(-swing.z, 0, swing.x)
    const drowned = seenHeight(boat.localToWorld(point.copy(LANTERN)).x, point.z) > point.y - 0.2
    flicker = damp(flicker, drowned ? 0 : 0.86 + 0.14 * Math.sin(t * 11.3 + 2 * Math.sin(t * 5.1)), drowned ? 20 : 3, dt)
    worn.uLit.value = flicker * lerp(1, 0.35, weather.fair)
    worn.uLantern.value.set(Math.sin(swing.x), -Math.cos(swing.x) * Math.cos(swing.z), Math.sin(swing.z)).multiplyScalar(0.225).add(LANTERN)
  }

  return {
    get cargo() { return cargo },
    get rigging() { return rigging },
    ship, washed, root, model: fromStern, aboardWater,
    get slam() { return slam },
    get wrecked() { return lostFor > SECONDS_BEFORE_ANOTHER },
    get fate() { return ship.over ? 'You capsized' : 'You are adrift' },
    async load() {
      const [{ scene: craft }, light] = await Promise.all([new GLTFLoader().setPath('raft/').setMeshoptDecoder(MeshoptDecoder).loadAsync('raft.glb'), new THREE.TextureLoader().loadAsync('raft/day.webp')])
      Object.assign(light, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
      renderer.initTexture(light)
      worn.uDay.value = light
      const prints = { sail: paintCanvas() }, whole = new THREE.Group(), moving = [], loose = []
      whole.add(craft, ...Object.values(hung))
      whole.updateMatrixWorld(true)
      craft.traverse(part => {
        if (!part.isMesh) return
        const { name } = part.material
        rememberRest(part)
        part.material = skin(name, prints)
        part.castShadow = part.receiveShadow = true
        part.frustumCulled = false
        if (LOOSE.has(name)) loose.push(part)
        if (HUNG[name]) moving.push([hung[HUNG[name]], part])
      })
      for (const [group, part] of moving) group.attach(part)
      model.add(whole)
      const oar = group => ({ group, parent: whole, home: group.position.clone(), flat: new THREE.Vector3(0, 1, 0) })
      pieces = { port: oar(hung.port), starboard: oar(hung.starboard), sail: { group: hung.sail, parent: whole, home: hung.sail.position.clone(), flat: new THREE.Vector3(1, 0, 0) } }
      wreckage = createWreckage(root, ship)
      rigging = createRigging(moving.find(([, part]) => part.material.name === 'sparlash')[1], hung.sail, root, ship)
      cargo = createCargo(loose, root, whole, ship, wreckage, (level, pan) => sound.splash(level, pan))
      pond = createPond(renderer)
      sounder = createSounder(renderer, root, root)
      mirror = createMirror(renderer, scene, root, [], { sunlit: true })
      return { hull, deck }
    },
    embark(heading) {
      breaker.curls = true
      ship.heading = heading
      this.renew()
    },
    release() { pond.still() },
    renew() {
      wreckage.gather()
      for (const piece of Object.values(pieces)) piece.adrift = false
      ship.renew()
      cargo.restow()
      rigging.rig()
      slam = lostFor = frayed = worked[0] = worked[1] = 0
    },
    sound(camera) {
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      mirror(camera, ship.surface)
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      comeAdrift(dt)
      cargo.update(dt)
      wreckage.update(dt)
      rigging.update(dt)
      rattle(t, dt)
      sway(t, dt)
      pull(dt)
      wash(dt)
      blowOffTheCrests(dt)
      pond.update(dt, ship, 0)
      const wet = Math.max(rainfall(), clamp(2.5 * ship.awash, 0, 1), slam, ship.upright < 0 ? 1 : 0), hit = clamp((ship.hit - 1.8) / 5, 0, 1)
      worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? 1.2 : 0.03, dt)
      slam = Math.max(slam * Math.exp(-2.2 * dt), 0.8 * hit)
      sinceSplash += dt
      if (hit > 0.3 && sinceSplash > 0.9) {
        sinceSplash = 0
        sound.splash(0.15 + 0.4 * hit)
      }
    },
  }
}
