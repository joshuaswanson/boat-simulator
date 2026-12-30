import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createSounder } from './beneath.js'
import { breaker } from './breaker.js'
import { createDeckWater } from './deck.js'
import { createFlotsam } from './flotsam.js'
import { Kayak } from './kayak-motion.js'
import { createPaddle } from './kayak-paddle.js'
import { BULWARKS, LINES, STERN, breadth, deckHeights } from './kayak-plan.js'
import { PARTS, THINGS, known, skin, worn } from './kayak-skin.js'
import { overturn } from './kayak-sounds.js'
import { createMirror } from './mirror.js'
import { createPond } from './pond.js'
import { WIND, createWash, seenHeight, weather } from './sea.js'
import { rainfall } from './weather.js'

const { clamp, damp, smoothstep } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)
const LIES_FOR = 11, RUDDER_TURNS = 0.55, PEGS_SLIDE = 0.045, SCOOPED = 0.15, LETS_GO_AFTER = 1.1
const STOWED = { fore: ['pump', 'chart'], aft: ['sparea', 'spareb'], inside: ['bottle', 'sponge'], hands: ['paddle'] }

export const framing = {
  makesItsOwnSpray: true, softest: 1.1, overTheCrests: true,
  outside: new THREE.Vector3(3.9, 1.7, 3.9), target: new THREE.Vector3(0, 0.30, 0), farTarget: new THREE.Vector3(0, 4.4, 0), nearest: 1.4, farthest: 80, lowest: 0.28,
  astern: new THREE.Vector3(-5.6, 1.9, 1.9), asternTarget: new THREE.Vector3(0, 0.45, 0), arrived: 0.1, riding: [1e3, 2e3],
  shadow: { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 18, far: 46 }, sunTarget: 0, sunFollows: true,
  seat: { eye: new THREE.Vector3(-0.32, 0.80, 0), roundTheSheet: 0, lookAhead: -0.30, steadying: 0.45 },
}

async function loadPicture(renderer, name) {
  const map = await new THREE.TextureLoader().loadAsync(`kayak/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 4, format: THREE.RedFormat })
  renderer.initTexture(map)
  return map
}

export function createVessel({ renderer, scene, light, drift, spray, sound }) {
  const ship = new Kayak(drift), boat = ship.group, root = new THREE.Group(), model = new THREE.Group(), fromStern = new THREE.Group(), washed = createWash()
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), hung = Object.fromEntries(PARTS.map(name => [name, new THREE.Group()])), things = [], cables = [], end = new THREE.Vector3(), start = new THREE.Vector3()
  let sounder, mirror, pond, paddle, flotsam, slam = 0, sinceSplash = 9, goneFor = 0, heard = 0, wentOver = false
  hung.card.position.x = LINES.card
  hung.rudder.position.x = LINES.stock
  fromStern.position.x = STERN
  model.position.x = -STERN
  fromStern.add(model)
  boat.add(fromStern)
  root.add(boat)
  const hull = { ...LINES, kind: 'kayak' }, deck = deckHeights(), deckWater = createDeckWater(deck, hull, light, -STERN, washed), { flow } = deckWater
  deckWater.meshes.forEach((mesh, i) => { mesh.renderOrder = -0.45 + 0.1 * i })
  fromStern.add(...deckWater.meshes)

  function emit(outX, up, outZ, spread, kind, size) {
    velocity.set(outX, up, outZ).applyAxisAngle(UP, ship.heading)
    velocity.x += ship.velocity.x - drift.x
    velocity.z += ship.velocity.y - drift.y
    spray.emit(point, velocity, spread, kind, size)
  }

  function breakOn(spot, dt) {
    const { x, z, rise, nx, nz, flare, isBow } = spot, c = Math.cos(ship.heading), s = Math.sin(ship.heading), outX = nx * c + nz * s, outZ = nz * c - nx * s
    const facing = clamp(-(outX * WIND.x + outZ * WIND.y), 0, 1), curling = smoothstep(breaker.height * Math.exp(-((breaker.x - x) ** 2 + (breaker.z - z) ** 2) / 24), 0.7, 3), ploughing = isBow ? smoothstep(ship.speed, 0.9, 2.4) : 0
    const rough = smoothstep(weather.force, 2, 6.5), afloat = ship.over ? 0 : 1
    const hit = afloat * Math.min(smoothstep(rise, 0.8, 3.4) * rough * (isBow ? 0.8 : 0.10 + 0.4 * facing) + (isBow ? 0.8 : 0.5) * curling * (0.3 + 0.7 * facing), 1.3)
    spot.burst = Math.max(spot.burst - 3.2 * dt, hit)
    const strength = Math.max(spot.burst, 0.07 * ploughing * afloat)
    if (strength < 0.05) return 0
    const huge = 1 + 0.45 * smoothstep(weather.force, 8, 12) * Math.min(spot.burst, 1)
    for (let i = 0; i < (isBow ? 60 : 32) * strength * dt + Math.random() - 0.4; i++) {
      const power = (0.25 + 0.95 * Math.random() ** 1.5) * (0.5 + strength), r = Math.random(), along = 0.45 * (Math.random() - 0.5)
      point.set(x + along * c + outX * 0.06, 0, z - along * s + outZ * 0.06)
      point.y = Math.max(seenHeight(point.x, point.z), -2) + 0.04
      const out = (0.7 + 1.1 * flare) * power * huge, rises = (0.8 + 2.2 * rough * Math.min(spot.burst + 0.15, 1)) * huge * power
      velocity.set(outX * out + ship.velocity.x * 0.45 - drift.x, rises, outZ * out + ship.velocity.y * 0.45 - drift.y)
      const kind = strength < 0.3 ? r < 0.10 ? 'mist' : 'drop' : r < 0.22 ? 'burst' : r < 0.22 + 0.10 * Math.min(spot.burst, 1) ? 'plume' : r < 0.46 ? 'sheet' : r < 0.54 ? 'mist' : 'drop'
      spray.emit(point, velocity, 0.42 * huge, kind, kind === 'plume' ? 0.3 + 0.3 * huge * Math.random() : kind === 'drop' ? 0.6 : 0.32 + 0.3 * Math.random())
    }
    return Math.min(hit, 1)
  }

  function blowOffTheCrests(dt) {
    const fury = smoothstep(weather.force, 8, 12)
    for (let i = 0; i < 380 * fury * dt; i++) {
      const a = 2 * Math.PI * Math.random(), r = 9 + 55 * Math.random(), x = r * Math.cos(a), z = r * Math.sin(a), y = seenHeight(x, z)
      if (y < 1.4) continue
      velocity.set(WIND.x * weather.wind * 0.6 - drift.x, 1 + 1.6 * Math.random(), WIND.y * weather.wind * 0.6 - drift.y)
      spray.emit(point.set(x, y + 0.15, z), velocity, 1.7, Math.random() < 0.8 ? 'smoke' : 'plume', 1 + 1.7 * Math.random())
    }
  }

  function steer() {
    const turned = -RUDDER_TURNS * ship.rudder, [aside, high] = LINES.yoke, [eyeX, eyeY, eyeZ] = LINES.cable
    hung.rudder.rotation.y = turned
    hung.card.rotation.y = -ship.heading
    hung.pegport.position.x = -PEGS_SLIDE * ship.rudder
    hung.pegstar.position.x = PEGS_SLIDE * ship.rudder
    for (const { mesh, side } of cables) {
      start.set(LINES.stock + side * aside * Math.sin(turned), high, side * aside * Math.cos(turned))
      end.set(eyeX, eyeY, side * eyeZ)
      mesh.position.lerpVectors(start, end, 0.5)
      mesh.scale.y = start.distanceTo(end)
      mesh.quaternion.setFromUnitVectors(UP, end.sub(start).normalize())
    }
  }

  const aboard = names => things.some(({ name, loose }) => !loose && names.includes(name))

  /** waves breaking over the deck work the gear out from under its cords, and a capsize empties the cockpit */
  function comeAdrift(dt) {
    if (ship.respite) return
    const swept = 0.40 * slam ** 2 * smoothstep(weather.force, 6, 10), leeward = Math.sign(WIND.x * Math.sin(ship.heading) + WIND.y * Math.cos(ship.heading)) || 1
    for (const [place, names] of Object.entries(STOWED)) {
      const kept = things.filter(({ name, loose }) => !loose && names.includes(name))
      if (!kept.length) continue
      const hold = grips[place]
      hold.shaken += dt * (place === 'hands' ? ship.lost ? 1 / LETS_GO_AFTER : 0 : place === 'inside' ? 0.3 * swept + (ship.over > 1 ? 0.45 : 0) : swept + (ship.over ? 0.12 : 0))
      if (hold.shaken < hold.gives) continue
      for (const thing of kept) {
        flotsam.toss(thing, leeward * (0.8 + 0.4 * Math.random()), ship.over ? 0 : 0.25)
        thing.speed.x += WIND.x * weather.wind * 0.03
        thing.speed.z += WIND.y * weather.wind * 0.03
      }
      showCords()
    }
  }

  function showCords() {
    for (const place of ['fore', 'aft']) {
      const laden = aboard(STOWED[place])
      hung[`laden${place}`].visible = laden
      hung[`bare${place}`].visible = !laden
    }
  }

  const grips = {}
  function stowAll() {
    for (const thing of things) flotsam.stow(thing)
    for (const place of Object.keys(STOWED)) grips[place] = { shaken: 0, gives: place === 'hands' ? 1 : 0.7 + 1.1 * Math.random() }
    showCords()
  }

  function capsize() {
    if (ship.over && !wentOver) sound.chime('overturn', overturn, 0.5 * heard, 1800)
    wentOver = ship.over > 0
    if (!ship.cameUp) return
    ship.cameUp = false
    LINES.cockpit.forEach((within, g) => { if (within) flow.depth[g] = Math.max(flow.depth[g], SCOOPED) })
    sound.splash(0.3 * heard)
    for (let i = 0; i < 160; i++) {
      const along = 4.4 * (Math.random() - 0.5), side = Math.random() < 0.5 ? -1 : 1
      boat.localToWorld(point.set(along, 0.2, side * breadth(along, 0.15)))
      emit(0.6 * (Math.random() - 0.5), 0.2 + 1.1 * Math.random(), side * (0.3 + 0.7 * Math.random()), 0.3, 'drop', 0.3 + 0.25 * Math.random())
    }
  }

  function splashAboard(dt) {
    deckWater.lively(1500 * dt, (at, along, across, vigour) => {
      if (Math.random() > vigour) return
      fromStern.localToWorld(point.copy(at))
      emit(along * 0.6, 0.3 + 1.1 * vigour * Math.random(), across * 0.8, 0.6, Math.random() < 0.12 ? 'sheet' : 'drop', 0.7)
    })
  }

  function work(dt) {
    const wet = Math.max(rainfall(), 0.8 * slam, ship.over ? 1 : 0)
    worn.uWet.value = damp(worn.uWet.value, wet, wet > worn.uWet.value ? ship.over ? 8 : 0.6 : 0.03, dt)
    washed.uFoundered.value = Math.cos(boat.rotation.x) < 0.2
  }

  function gather(name, meshes) {
    const group = new THREE.Group(), box = new THREE.Box3()
    for (const mesh of meshes) box.expandByObject(mesh)
    const at = box.getCenter(new THREE.Vector3())
    group.position.copy(at)
    group.updateMatrixWorld(true)
    for (const mesh of meshes) group.attach(mesh)
    things.push({ name, group, at, long: name === 'paddle' ? 1.4 : 0.5, afloat: 0.01 })
  }

  function reeveCables() {
    for (const side of [1, -1]) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, 1, 6), new THREE.MeshStandardMaterial({ color: 0x9a9a98, roughness: 0.3, metalness: 0.9 }))
      cables.push({ mesh, side })
      model.add(mesh)
    }
  }

  return {
    ship, washed, root, model: fromStern, aboardWater: deckWater, bulwarks: BULWARKS,
    get slam() { return slam },
    get wrecked() { return goneFor > 0 },
    async load() {
      const [{ scene: craft }, day] = await Promise.all([new GLTFLoader().setPath('kayak/').setMeshoptDecoder(MeshoptDecoder).loadAsync('kayak.glb'), loadPicture(renderer, 'day')])
      worn.uDay.value = day
      const whole = new THREE.Group(), skins = {}, moving = [], loose = Object.fromEntries([...THINGS, 'paddle'].map(name => [name, []]))
      whole.add(craft, ...Object.values(hung))
      whole.updateMatrixWorld(true)
      craft.traverse(part => {
        if (!part.isMesh) return
        const { thing, part: joint, look } = known(part.material.name)
        part.material = skins[look] ??= skin(look)
        part.castShadow = part.receiveShadow = look !== 'dome'
        part.frustumCulled = false
        if (thing || joint === 'paddle') loose[thing ?? joint].push(part)
        else if (joint) moving.push([part, hung[joint]])
      })
      for (const [part, group] of moving) group.attach(part)
      for (const [name, meshes] of Object.entries(loose)) gather(name, meshes)
      model.add(whole)
      reeveCables()
      flotsam = createFlotsam(things, { root, model, ship, drift, breadth, long: 0.5, afloat: 0.01 })
      stowAll()
      pond = createPond(renderer)
      paddle = createPaddle(things.find(({ name }) => name === 'paddle'), { ship, boat, drift, emit, point, sound, pond })
      sounder = createSounder(renderer, boat, model)
      mirror = createMirror(renderer, scene, root, deckWater.meshes, { sunlit: true })
      return { hull, deck }
    },
    embark(heading) {
      breaker.curls = true
      ship.embark(heading)
      this.renew()
    },
    renew() {
      ship.renew()
      flow.depth.fill(0)
      stowAll()
      paddle.reset()
      slam = goneFor = 0
      wentOver = false
      washed.uFoundered.value = false
    },
    sound(camera) {
      worn.uToShip.value.copy(model.matrixWorld).invert()
      sounder(camera)
      mirror(camera, 0)
      heard = clamp(4 / Math.max(camera.getWorldPosition(point).distanceTo(boat.position), 4), 0.06, 1)
    },
    release() {
      heard = 0
      pond.still()
    },
    advance(t, dt, helm, throttle) {
      ship.step(t, dt, helm, throttle)
      model.updateWorldMatrix(true, false)
      deckWater.update(t, dt, ship, fromStern)
      ship.carry(flow, dt)
      steer()
      paddle.update(dt, heard)
      pond.update(dt, ship, 0)
      capsize()
      comeAdrift(dt)
      flotsam.advance(t, dt)
      work(dt)
      splashAboard(dt)
      blowOffTheCrests(dt)
      goneFor = ship.over > LIES_FOR ? goneFor + dt : 0
      let hardest = 0
      for (const spot of ship.spots) hardest = Math.max(hardest, breakOn(spot, dt))
      slam = Math.max(slam * Math.exp(-1.7 * dt), hardest * 0.8)
      sinceSplash += dt
      if (hardest > 0.5 && sinceSplash > 1.1) {
        sinceSplash = 0
        sound.splash(0.35 * hardest)
      }
    },
  }
}
