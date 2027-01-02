import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { clearAway } from './ashore.js'
import { advanceSea, origin, river, setForce, waterHeight, weather } from './sea.js'
import { createSpray, settling } from './weather.js'
import { createHelmView } from './helm.js'
import { createPad } from './pad.js'
import { createSound } from './sound.js'
import { createLine } from './title.js'
import { createPicker } from './picker.js'
import { PLACES } from './boats.js'
import { arrivalAt, crossTo, remember } from './crossing.js'
import { builtOf } from './impact.js'
import { hold, measure } from './sheltered-boats.js'
import { level } from './level.js'
import { createMisfit } from './misfit.js'
import { createUnderwater } from './underwater.js'
import { createLane } from './lane.js'
import { findWays } from './ways.js'
import { UNREFLECTED } from './ripples.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils, UP = new THREE.Vector3(0, 1, 0), WATCHES = 15

/** Runs a page on which boats sail sheltered water, among the land of `place`. */
export async function sail(place) {
  const { name: PLACE, land, lanesFor, exposure: EXPOSURE } = place, { bankAt, drawnBankAt } = land
  const touchFirst = matchMedia('(pointer: coarse)').matches
  const renderer = new THREE.WebGLRenderer({ antialias: Boolean(place.smooth), powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  place.prepare(renderer, touchFirst)
  document.body.prepend(renderer.domElement)
  renderer.domElement.addEventListener('webglcontextrestored', () => location.reload())
  weather.sheltered = true
  settling.uSettling.value = 1
  setForce(0)

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2000)
  scene.fog = new THREE.FogExp2(0, 0)
  const drift = new THREE.Vector2(), spray = createSpray(drift), sound = createSound(document.getElementById('sound'))
  const { boats: BOATS, first: FIRST } = PLACES[PLACE], arrival = arrivalAt(PLACE), here = new THREE.Vector2()
  const flewFrom = new THREE.Vector3(), flewTo = new THREE.Vector3()
  /** what a shot meets ashore on its way between two places of the scene, and what becomes of it there */
  function shotMeets(from, to, speed, big = false) {
    if (!world?.gunnery) return null
    const high = place.zero?.(here.x) ?? level.value, ashore = ({ x, y, z }, out) => out.set(x + here.x, y + high, z + here.y)
    const met = world.gunnery.meets(ashore(from, flewFrom), ashore(to, flewTo), speed, { here, big })
    if (met) met.at.set(met.at.x - here.x, met.at.y - high, met.at.z - here.y)
    return met
  }
  async function hire(name) {
    const { createVessel, framing } = await BOATS[name].fetch(), vessel = createVessel({ renderer, scene, light: place.sunward, drift, spray, sound }), { ship } = vessel
    ship.bed = (x, z) => bankAt(here.x + x, here.y + z)
    if (place.roomBeside) ship.room = (x, z) => place.roomBeside(here.x + x, here.y + z)
    ship.shotMeets = shotMeets
    const helm = createHelmView(renderer.domElement, ship, framing.seat), { hull: bare } = await vessel.load(() => {}), hull = bare.legs ? { ...bare, length: 92, bottom: -21, top: 20 } : bare
    helm.camera.layers.enable(UNREFLECTED)
    place.boarded?.(vessel)
    for (const mesh of vessel.aboardWater?.meshes ?? []) mesh.layers.disableAll()
    return { name, framing, vessel, ship, helm, hull, boat: ship.group, shape: measure(name, hull, vessel.model, ship), way: hold(ship) }
  }
  camera.layers.enable(UNREFLECTED)
  spray.points.layers.set(UNREFLECTED)
  scene.add(spray.points)
  let { name: berthed, framing, vessel, ship, helm, hull, boat, shape, way } = await hire(arrival?.boat ?? FIRST)
  scene.add(vessel.root)

  const SINKS_FROM_SIGHT = 0.5, LEVEL = place.lowest ?? 1.53, OFF_THE_BED = 0.35, bedUnder = at => bankAt(here.x + at.x, here.y + at.z) + OFF_THE_BED
  const controls = new OrbitControls(camera, renderer.domElement)
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.06, enablePan: false, maxPolarAngle: LEVEL })
  const FITS = 1.05, BEHIND = new THREE.Vector3(...place.behind ?? [-0.886, 0.148, 0.380]), lookedAt = () => Math.min(framing.target.y, 0.72 + 0.07 * hull.length)
  function frameBoat() {
    controls.minDistance = framing.nearest
    controls.maxDistance = place.roams ? framing.farthest : Math.max(26, 2.2 * hull.length)
  }
  let stoodBack = null
  /** a longer boat is seen from further off, and going back to a shorter one restores where she was seen from */
  function viewFrom(seen) {
    const now = seen.length(), kept = stoodBack && Math.abs(now - stoodBack.to) < 0.3 + 0.02 * stoodBack.to ? stoodBack.from : now, to = Math.max(kept, FITS * hull.length)
    stoodBack = { from: kept, to }
    return seen.setLength(to)
  }
  frameBoat()
  controls.target.set(0, lookedAt(), 0)
  camera.position.copy(BEHIND).multiplyScalar(3.2 + 1.15 * hull.length).add(controls.target)

  const HELM = { KeyA: 1, ArrowLeft: 1, KeyD: -1, ArrowRight: -1 }, THROTTLE = { KeyW: 1, ArrowUp: 1, KeyS: -1, ArrowDown: -1 }
  const held = new Set(), steering = document.querySelectorAll('#steering button'), views = document.querySelectorAll('#view button'), pad = createPad(document.getElementById('pad'))
  const pressed = (keys, push) => clamp([...held].reduce((sum, code) => sum + (keys[code] ?? 0), push), -1, 1)
  let auto = true, aboard = false
  function setAuto(on) {
    if (on) {
      onward = place.swift || towardLane() >= 0 ? 1 : -1
      forget()
    }
    auto = on
    steering.forEach(b => b.setAttribute('aria-pressed', (b.value === 'auto') === on))
    document.body.classList.toggle('steering', !on)
    pad.release()
  }
  function setAboard(on) {
    aboard = on
    helm.setActive(on)
    controls.enabled = !on
    views.forEach(b => b.setAttribute('aria-pressed', (b.value === 'helm') === on))
  }
  steering.forEach(b => b.addEventListener('click', () => { setAuto(b.value === 'auto'); b.blur() }))
  views.forEach(b => b.addEventListener('click', () => { setAboard(b.value === 'helm'); b.blur() }))
  const pauseButton = document.getElementById('pause')
  let paused = false
  function setPaused(on) {
    paused = on
    sound.hold(on)
    pauseButton.setAttribute('aria-pressed', String(on))
    pauseButton.setAttribute('aria-label', on ? 'Play' : 'Pause')
  }
  pauseButton.addEventListener('click', () => { setPaused(!paused); pauseButton.blur() })
  const action = document.getElementById('action'), again = document.getElementById('again'), fate = document.querySelector('#lost p')
  function act() {
    if (!paused && !changing) vessel.action?.act()
  }
  function fitAction() {
    document.body.classList.toggle('acts', Boolean(vessel.action))
    action.textContent = vessel.action?.label ?? ''
  }
  function showReadiness() {
    if (!vessel.action) return
    const { readiness, left } = vessel.action
    if (left === undefined) delete action.dataset.left
    else action.dataset.left = left
    action.style.setProperty('--ready', readiness.toFixed(3))
    action.disabled = readiness < 1
  }
  action.addEventListener('click', () => { act(); action.blur() })
  addEventListener('keydown', e => {
    if (e.code === 'Escape') return setAboard(false)
    if (e.code === 'KeyF' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return act()
    if (e.code === 'Space' && !e.repeat && !e.target.closest?.('button')) {
      e.preventDefault()
      return setPaused(!paused)
    }
    if (e.metaKey || e.ctrlKey || e.altKey || !(e.code in HELM || e.code in THROTTLE)) return
    e.preventDefault()
    held.add(e.code)
    if (auto) setAuto(false)
  })
  addEventListener('keyup', e => held.delete(e.code))
  addEventListener('blur', () => held.clear())
  document.body.classList.toggle('touch', touchFirst)
  again.addEventListener('click', () => { vessel.renew(); place.mended?.(shape); if (misfit) drop(); depthDial.value = 0; fitDepthDial(); again.blur() })

  const depthDial = document.querySelector('#depth input'), depthLabel = document.querySelector('#depth output'), BARELY_UNDER = 0.25, DEEPEST_CHANNEL = place.deepest
  const orderedDepth = () => Number(depthDial.value) < BARELY_UNDER ? 0 : Number(depthDial.value)
  function orderDepth() {
    ship.order = orderedDepth()
    depthLabel.textContent = ship.order ? `${ship.order.toFixed(1)} m` : 'Surface'
  }
  depthDial.addEventListener('input', orderDepth)
  for (const end of ['pointerup', 'change']) depthDial.addEventListener(end, () => {
    depthDial.value = orderedDepth()
    depthDial.blur()
  })
  /** the dial reaches down to where she stands on the bed of the channel, as deep as the water now is */
  function fitDepthDial() {
    document.body.classList.toggle('dives', shape.dives)
    if (!shape.dives) return
    depthDial.max = (DEEPEST_CHANNEL + level.value - shape.draught).toFixed(2)
    orderDepth()
  }

  const RISES = 1.1, STAGES = place.stages
  const dial = document.querySelector('#storm input'), stage = document.querySelector('#storm output')
  dial.addEventListener('input', () => { stage.textContent = STAGES.find(([most]) => Number(dial.value) <= most)[1] })
  dial.addEventListener('change', () => dial.blur())
  /** the water rises and falls to where it is set, and the ways out are found afresh once it stands still */
  function flood(dt) {
    const wanted = Number(dial.value), before = level.value
    if (before === wanted) return
    misfit?.wake()
    level.value += clamp((wanted - before) * 2, -RISES, RISES) * dt
    if (Math.abs(wanted - level.value) > 0.005) return
    level.value = wanted
    if (place.swift) lane = createLane(lanesFor(shape), land.tile)
    fitDepthDial()
    ways = chart()
    forget()
  }

  const SOFTEST = 1, SLOWEST_FRAME = 1 / 46, FRAMES_JUDGED = 60
  let sharpness = touchFirst ? SOFTEST : 1.5, judged = 0, spent = 0
  function keepUp(seconds) {
    if (sharpness <= SOFTEST || seconds > 0.25) return
    spent += seconds
    if (++judged < FRAMES_JUDGED) return
    if (spent / judged > SLOWEST_FRAME) {
      sharpness = Math.max(SOFTEST, sharpness - 0.15)
      resize()
    }
    judged = spent = 0
  }

  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, sharpness))
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    helm.frame(camera.aspect)
  }
  addEventListener('resize', resize)

  const GRIPS = 1.8, TIGHT = 0.3, JAMMED = 5, BACKS_FOR = 6, wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  let onward = 1, driven = 0.25, lane = null, halted = 0, backing = 0
  /** wedged against something, she is drawn astern and brought round to the lane's own course before going on */
  function backOff(dt) {
    backing -= dt
    const { heading } = ship, [close, aim] = lane.bearings(here, onward, 0, 5), pace = -0.7 * smoothstep(backing, 0, 1), eased = 1 - Math.exp(-2 * dt), { swings } = shape
    way.turn(way.turning + (clamp(0.6 * wrap(0.5 * (close + close + wrap(aim - close)) - heading), -0.5 * swings, 0.5 * swings) - way.turning) * eased)
    way.haul(pace * Math.cos(heading), -pace * Math.sin(heading), eased, dt)
    driven = 0.25
    return { helm: 0, throttle: 0 }
  }
  /** keeps to the lane, slowing for its bends and leaning away from what stands ahead, with a practised hold on her */
  function pilot(dt) {
    const out = findOut(dt)
    if (out) return out
    if (backing > 0) return backOff(dt)
    halted = Math.abs(way.pace) < 0.15 ? halted + dt : 0
    if (halted > JAMMED) [backing, halted] = [BACKS_FOR, 0]
    const { heading } = ship, { looks, cruises, creeps, swings, broad, effort } = shape, c = Math.cos(heading), s = Math.sin(heading), [close, far, ...later] = lane.bearings(here, onward, 4, looks, looks + 7, looks + 14, looks + 21)
    const bend = Math.max(...later.map(b => Math.abs(wrap(b - close)))), { aside = 0, crowded = 0 } = place.beware?.(here, heading, shape, WATCHES + 0.5 * hull.length) ?? {}, { aim, run } = place.clearRun ? lane.furthest(here, onward, 0.4 * looks, looks, place.clearRun(shape)) : { aim: far, run: looks }, turn = wrap(aim - heading) + aside
    const wanted = Math.min(run < looks ? Math.max(TIGHT * run, 1.2) : Infinity, lerp(cruises, Math.min(creeps, place.roundBends ?? Infinity), smoothstep(Math.max(bend, Math.abs(wrap(far - close)), Math.abs(turn), 1.5 * crowded), 0.15, 0.9))), missing = wanted - way.pace, limit = effort ?? Math.min(ship.cruise ?? 1, 0.75)
    way.turn(way.turning + (clamp(turn * 1.1, -swings, swings) - way.turning) * (1 - Math.exp(-3 * dt)))
    way.grip(1 - Math.exp(-GRIPS * dt))
    driven = clamp(driven + 0.12 * missing * dt, 0, limit)
    return { helm: clamp(turn * 1.7 - way.turning * 0.8, -1, 1), throttle: clamp(driven + 0.11 * missing, shape.backs ? -0.3 : 0, limit) }
  }

  const BACK_ON_COURSE = 5.5, ASTRAY = 8, STALLED = 3, ADRIFT = 0.9, FRUITLESS = 9
  /** no boat can be worked back against a river, so none is charted there */
  const chart = () => place.swift ? null : findWays(shape, land, lane)
  let ways = null, astray = false, course = [], waited = 0, least = Infinity, fruitless = 0, ended = null
  function forget() {
    astray = false
    course = []
    waited = fruitless = 0
    least = Infinity
  }

  /** off her lane she is handled back to it, ahead or astern, coming about wherever there is room */
  function findOut(dt) {
    if (place.swift) return null
    if (place.hasChanged?.()) {
      ways = chart()
      forget()
    }
    const { near } = lane.nearest(here)
    if (near < BACK_ON_COURSE) {
      if (astray) {
        onward = place.swift || towardLane() >= 0 ? 1 : -1
        forget()
      }
      return null
    }
    if (!astray && near < ASTRAY) return null
    if (!astray) ways.forgive()
    astray = true
    const { heading } = ship, { cruises, swings, motor, backs } = shape, c = Math.cos(heading), s = Math.sin(heading)
    const past = ({ x, z, heading: bearing, gear }) => gear ? gear * ((x - here.x) * Math.cos(bearing) - (z - here.y) * Math.sin(bearing)) < 0.12 : Math.abs(wrap(bearing - heading)) < 0.06
    const effort = ways.left(here.x, here.y)
    waited += dt
    fruitless += dt
    if (effort < least - 2) [least, fruitless] = [effort, 0]
    while (course.length && past(course[0])) {
      course.shift()
      waited = 0
    }
    const strayed = course.length && Math.hypot(course[0].x - here.x, course[0].z - here.y) > ADRIFT + 0.6
    if (!course.length || strayed || waited > STALLED) {
      if (waited > STALLED || fruitless > FRUITLESS + 0.8 * shape.length) {
        const onto = waited <= STALLED && ended || { x: here.x + 1.5 * c, z: here.y - 1.5 * s }
        ways.shun(onto.x, onto.z)
        fruitless = 0
        least = Infinity
      }
      waited = 0
      course = ways.handle(here.x, here.y, heading)
      if (!course.falls) course = ways.handle(here.x, here.y, heading, 20000, 1.5)
      ended = course.at(-1)
      if (!course.length) return { helm: 0, throttle: 0 }
    }
    const [next] = course, { gear } = next, dx = next.x - here.x, dz = next.z - here.y, across = dx * s + dz * c
    const straight = course.findIndex(q => q.gear !== gear || Math.abs(wrap(q.heading - next.heading)) > 0.3), clear = straight < 0 ? course.length : straight
    const turn = wrap(next.heading - heading), askew = smoothstep(Math.abs(turn), 0.12, 0.5), pace = gear * Math.min(gear > 0 ? cruises : 1.2, 0.7 + 0.16 * clear) * (1 - 0.85 * askew), aside = clamp(1.5 * across, -0.5, 0.5), eased = 1 - Math.exp(-5 * dt)
    way.turn(way.turning + (clamp(turn * 2.5, -swings, swings) - way.turning) * eased)
    way.haul(pace * c + aside * s - flow.x, aside * c - pace * s - flow.y, eased, dt)
    return { helm: clamp(2 * turn, -0.6, 0.6), throttle: gear > 0 ? motor ? 0.1 : 0.45 : gear < 0 && backs && !motor ? -0.35 : 0 }
  }

  /** how far her heading agrees with the lane's own course */
  const towardLane = () => Math.cos(ship.heading - lane.course(lane.nearest(here).k))

  /** a boat that cannot go astern by herself is poled back when she is asked to */
  function poleBack(dt, asked) {
    if (!asked || shape.backs || way.pace > 1.2) return false
    const pace = lerp(1.1, 0.25, aground)
    way.haul(-pace * Math.cos(ship.heading), pace * Math.sin(ship.heading), 1 - Math.exp(-3 * dt), dt)
    return true
  }

  const drives = new THREE.Vector2(), flow = new THREE.Vector2(), ahead = new THREE.Vector2(), onHull = new THREE.Vector2(), shifted = new THREE.Vector2(), SOUNDED = [-0.42, -0.21, 0, 0.21, 0.42]
  const WORTH_FEELING = 0.6
  const LEANS_FOR = 0.7, HARDER = 1.6, felt = { left: 0, hit: 0 }
  let bumped = 0, aground = 0, world = null, ploughing = 0, slowing = 0
  /** the nearest place to (x, z) along one part of the boat, all measured from amidships */
  function nearestOn([x0, z0, x1, z1], x, z) {
    const dx = x1 - x0, dz = z1 - z0, k = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1)
    return onHull.set(x0 + k * dx, z0 + k * dz)
  }

  /** something solid and upright stops the boat and turns her aside; `dx`, `dz` say where it stands from her */
  function strike(dx, dz, girth, parts, shaken, against) {
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), x = dx * c - dz * s, z = dx * s + dz * c
    const yields = against?.weighs ? against.weighs / (against.weighs + builtOf(berthed).tonnes) : 1
    let deepest = 0
    for (const part of parts) {
      const met = nearestOn(part, x, z), offX = met.x - x, offZ = met.y - z, far = Math.hypot(offX, offZ), reach = girth + part[4]
      if (far >= reach || far < 1e-4) continue
      const nx = (offX * c + offZ * s) / far, nz = (offZ * c - offX * s) / far, armX = met.x * c + met.y * s, armZ = met.y * c - met.x * s, going = drives.copy(way.way).add(flow), turning = way.turning
      const eased = Math.min(reach - far, 0.3)
      deepest = Math.max(deepest, eased)
      const shift = eased * yields - Math.max(shifted.x * nx + shifted.y * nz, 0)
      if (shift > 0) {
        advanceSea(nx * shift, nz * shift, 0)
        shifted.x += nx * shift
        shifted.y += nz * shift
      }
      const into = going.x * nx + going.y * nz + turning * (armZ * nx - armX * nz)
      if (into >= 0) continue
      const hit = -into, arm = armZ * nx - armX * nz, fresh = felt.left <= 0 || hit > HARDER * felt.hit, hard = hit > WORTH_FEELING && fresh && !bumped, breaks = hard && against && yields === 1 && !ploughing && Boolean(place.struck), broke = breaks && place.struck({ x: here.x + dx, z: here.y + dz, dx, dz, nx, nz, hit, slide: going.x * nz - going.y * nx, faces: Math.abs(c * nx - s * nz), arm, armX, armZ, met: { x: met.x, z: met.y }, name: berthed, vessel, hull, shape, against, here })
      felt.left = LEANS_FOR
      if (hard) felt.hit = hit
      if (broke) {
        const { kept, deep, brief = 4 } = broke, pace = Math.max(kept * hit, 0.05)
        way.push(nx * hit * (1 - kept), nz * hit * (1 - kept))
        way.turn(turning + clamp(arm * hit * 0.08 * Math.min(5.5 / shape.length, 1) ** 2, -0.4, 0.4))
        ploughing = Math.min(3 * deep / pace, brief)
        slowing = pace / deep
        bumped = 1
        shaken?.(hit)
        return deepest
      }
      way.push(nx * hit * 1.25 * yields, nz * hit * 1.25 * yields)
      way.turn(turning + yields * clamp(arm * hit * 0.28 * Math.min(5.5 / shape.length, 1) ** 2, -1.6, 1.6))
      if (hard) {
        bumped = 1
        if (!breaks) sound.crack(clamp(hit / 14, 0.08, 0.6))
        shaken?.(hit)
      }
    }
    return deepest
  }

  /** broken masonry brings her to a stand as she drives on into it */
  function ploughOn(dt) {
    if (!ploughing) return
    ploughing = Math.max(ploughing - dt, 0)
    way.slow(Math.exp(-slowing * dt))
  }

  function fendOff() {
    shifted.set(0, 0)
    const reach = 6 + 0.5 * hull.length, low = shape.parts.slice(0, 1), tall = astray && shape.folds ? low : shape.parts
    place.obstruct({ here, heading: ship.heading, reach, shape, low, tall, strike, world, spray, drift, beneath: ship.deep > PASSES_BENEATH })
  }

  /** a flood takes the boat along with it, all but what the mud holds */
  const PINNED = 3, HEAVES_FOR = 4, pinned = { x: Infinity, y: Infinity, for: 0, heaving: 0, side: 1 }
  /** pinned against a rock by the river, the autopilot heaves her off to one side and then, if that fails, to the other */
  function workLoose(dt) {
    if (Math.hypot(here.x - pinned.x, here.y - pinned.y) > 0.8) Object.assign(pinned, { x: here.x, y: here.y, for: 0 })
    pinned.for = auto ? pinned.for + dt : 0
    if (pinned.for > PINNED && pinned.heaving <= 0) Object.assign(pinned, { heaving: HEAVES_FOR, side: -pinned.side, for: 0 })
    if (pinned.heaving <= 0) return
    pinned.heaving -= dt
    const course = lane.course(lane.nearest(here).k), x = Math.cos(course), z = -Math.sin(course), { side } = pinned
    way.haul(-flow.x - 0.7 * x - 1.4 * side * z, -flow.y - 0.7 * z + 1.4 * side * x, 1 - Math.exp(-3 * dt), dt)
    way.turn(way.turning + (0.5 * side - way.turning) * (1 - Math.exp(-2 * dt)))
  }
  function goWithTheFlow(dt) {
    if (!place.flowAt) return
    place.flowAt(here.x, here.y, flow).multiplyScalar(1 - aground)
    advanceSea(flow.x * dt, flow.y * dt, 0)
    if (!place.swift) return
    workLoose(dt)
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), arm = 0.35 * shape.length, [bow, stern] = [arm, -arm].map(along => {
      place.flowAt(here.x + along * c, here.y - along * s, drives)
      return -drives.x * s - drives.y * c
    })
    way.turn(way.turning + clamp(0.5 * (bow - stern) / arm, -SPINS, SPINS) * (1 - aground) * dt * 2)
  }

  const SPINS = 1.6, PASSES_BENEATH = 0.9, HOLDS_FAST = 9, WORKS_FREE = 0.5
  /** shoal water holds her keel, and lets go only the way she came; only what slides on its belly can cross a bank */
  function takeTheGround(dt, backing) {
    const c = Math.cos(ship.heading), s = -Math.sin(ship.heading), { length, draught, slides } = shape
    let backX = 0, backZ = 0
    aground = 0
    for (const share of SOUNDED) {
      const x = here.x + share * length * c, z = here.y + share * length * s, over = bankAt(x, z) + (slides ? 0 : draught)
      aground += smoothstep(over, 0, slides ? 0.10 : 0.35) / SOUNDED.length
      if (over <= -0.1) continue
      backX -= (bankAt(x + 0.8, z) - bankAt(x - 0.8, z)) * Math.min(over + 0.1, 0.6)
      backZ -= (bankAt(x, z + 0.8) - bankAt(x, z - 0.8)) * Math.min(over + 0.1, 0.6)
    }
    if (!aground) return
    const { x: goingX, y: goingZ } = way.way, steep = Math.hypot(backX, backZ) || 1, downX = backX / steep, downZ = backZ / steep, down = goingX * downX + goingZ * downZ, off = down > 0.5 * Math.hypot(goingX, goingZ)
    way.slow(Math.exp((slides ? -1.1 : astray || off ? -2 : -HOLDS_FAST) * aground * dt))
    if (slides) return
    way.turn(way.turning * Math.exp(-3 * aground * dt))
    if (!astray) {
      const slips = aground * (Math.max(-down, 0) + (backing ? WORKS_FREE : 0)) * dt
      advanceSea(downX * slips, downZ * slips, 0)
    }
    if (auto && !astray) advanceSea(clamp(2.2 * backX, -1.2, 1.2) * dt, clamp(2.2 * backZ, -1.2, 1.2) * dt, 0)
  }

  const BEDDED = 0.05, BILGE = 0.4, STEEPEST = 0.45, ALONG_THE_KEEL = [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1], ACROSS_HER = [-1, 0, 1], rests = new THREE.Vector3(), LENGTHWAYS = new THREE.Vector3(1, 0, 0), ACROSS = new THREE.Vector3(0, 0, 1)
  let raised = 0, tipped = 0, heeled = 0
  /** where the water has left too little to float her she stands on her keel, lying as the bank slopes */
  function restOnTheBed(dt) {
    if (shape.slides) return
    const { length, hullWide, apart, draught, lead } = shape, stern = shape.stern - lead, middle = stern + length / 2, beam = apart || BILGE * hullWide, places = []
    boat.updateMatrixWorld(true)
    for (const share of ALONG_THE_KEEL) for (const side of ACROSS_HER) {
      const x = stern + share * length, z = side * beam
      boat.localToWorld(rests.set(x, -draught, z))
      places.push({ x: x - middle, z, lift: drawnBankAt(here.x + rests.x, here.y + rests.z) + BEDDED - rests.y })
    }
    const touches = Math.max(0, ...places.map(p => p.lift)) > 0
    let along = 0, across = 0, spanX = 0, spanZ = 0
    if (touches) for (const { x, z, lift } of places) {
      const held = Math.max(lift, 0)
      along += x * held
      spanX += x * x
      across += z * Math.max(lift, -0.5 * beam)
      spanZ += z * z
    }
    const pitch = clamp(along / (spanX || 1), -STEEPEST, STEEPEST), bears = smoothstep(Math.max(0, ...places.map(p => p.lift)), 0.02, 0.3), roll = clamp(across / (spanZ || 1), -STEEPEST, STEEPEST) * bears
    raised = damp(raised, Math.max(0, ...places.map(({ x, z, lift }) => lift - pitch * x - roll * z - (apart ? 0 : 0.3 * draught * Math.abs(z) / beam))), 8, dt)
    tipped = damp(tipped, Math.atan(pitch), 8, dt)
    heeled = damp(heeled, -Math.atan(roll), 5, dt)
    if (raised < 1e-4 && Math.abs(tipped) < 1e-4 && Math.abs(heeled) < 1e-4) return
    boat.position.y += raised - Math.sin(tipped) * middle - draught * (1 - Math.cos(heeled))
    boat.rotateOnAxis(ACROSS, tipped)
    boat.rotateOnAxis(LENGTHWAYS, heeled)
    boat.updateMatrix()
    boat.updateMatrixWorld(true)
  }

  const speck = new THREE.Vector3(), clearView = place.clearView?.(camera, here) ?? { before() {}, after() {} }

  function fail(e) {
    document.getElementById('error').textContent = `${PLACES[PLACE].title} could not be loaded. Reload the page to try again.`
    document.body.classList.add('stranded')
    console.error(e)
  }

  const picker = createPicker(document.getElementById('boats'), BOATS, berthed, name => changeBoat(name), PLACES[PLACE].cramped), places = createPicker(document.getElementById('places'), PLACES, PLACE, name => goTo(name))
  const still = document.getElementById('still'), line = createLine(document.getElementById('changing')), nextFrame = () => new Promise(requestAnimationFrame)
  let changing = false, chosen = berthed, onDrawn = null
  THREE.DefaultLoadingManager.onProgress = (_, loaded, total) => line.fill(0.8 * loaded / Math.max(total, 4))

  function holdPicture() {
    const { domElement: seen } = renderer
    Object.assign(still, { width: seen.width, height: seen.height }).style.background = ''
    still.getContext('2d').drawImage(seen, 0, 0)
    line.empty()
    document.body.classList.add('changing')
  }

  async function goTo(to) {
    if (to === PLACE || changing || onDrawn) return
    places.show(to)
    await new Promise(drawn => { onDrawn = drawn })
    crossTo(to, still, { boat: berthed, aboard, auto, force: arrival?.force, heard: sound.wanted })
  }

  const from = new THREE.Vector2(), start = new THREE.Vector2()
  function putAt(x, z) {
    start.set(x, z)
    from.copy(origin)
    here.copy(start)
  }

  /** a boat too deep or too long for where the last one lay is put on her lane beside it */
  function berth(heading) {
    lane = createLane(lanesFor(shape), land.tile)
    if (!fits()) {
      const { k, x, z } = lane.nearest(here)
      putAt(x, z)
      return lane.course(k)
    }
    let clear = true
    const c = Math.cos(heading), s = -Math.sin(heading)
    for (const share of SOUNDED) clear &&= bankAt(here.x + share * shape.length * c, here.y + share * shape.length * s) < -shape.draught - 0.1
    if (clear && place.clearAt(here, shape, heading)) return heading
    const { k, x, z } = lane.nearest(here), course = lane.course(k)
    putAt(x, z)
    return course + (Math.cos(heading - course) >= 0 ? 0 : Math.PI)
  }

  function castOff(heading) {
    vessel.embark(heading)
    vessel.settle?.()
    letGo()
    if (!world) return
    if (!fits()) drop()
    Object.assign(ship, { byHand: !auto, aboard })
    ways = chart()
    forget()
    onward = place.swift || towardLane() >= 0 ? 1 : -1
    halted = backing = 0
    driven = shape.effort ?? 0.25
    depthDial.value = 0
    fitDepthDial()
    fitAction()
  }

  async function changeTo(name) {
    const { heading } = ship, { zoom } = helm, seen = camera.position.clone().sub(controls.target)
    helm.setActive(false)
    helm.release()
    vessel.release?.()
    scene.remove(vessel.root)
    clearAway(vessel.root, scene, renderer)
    place.mended?.(shape)
    ;({ name: berthed, framing, vessel, ship, helm, hull, boat, shape, way } = await hire(name))
    scene.add(vessel.root)
    frameBoat()
    const lies = berth(heading)
    castOff(lies)
    controls.target.y = lookedAt()
    camera.position.copy(viewFrom(seen)).applyAxisAngle(UP, lies - heading).add(controls.target)
    resize()
    setAboard(aboard)
    helm.zoom = zoom
    remember(PLACE, name)
  }

  async function changeBoat(name) {
    chosen = name
    picker.show(name)
    if (changing || onDrawn || chosen === berthed) return
    await new Promise(drawn => { onDrawn = drawn })
    await nextFrame()
    await nextFrame()
    try {
      while (chosen !== berthed) await changeTo(chosen)
      fitted()
      await renderer.compileAsync(scene, camera)
    } catch (e) {
      return fail(e)
    }
    changing = false
    await reveal()
  }

  async function reveal() {
    line.fill(1)
    await nextFrame()
    await nextFrame()
    document.body.classList.remove('changing')
  }

  const ROOMY = 0.3, ROOMY_IN_A_CURRENT = 0.6, ASIDE = 0.55
  let misfit = null
  /** how much of her lane is long, wide and deep enough to float her */
  function roominess() {
    const { points } = lane, many = 48
    let roomy = 0
    for (let k = 0; k < many; k++) {
      const [x, z] = points[Math.floor(k / many * points.length)], course = lane.course(Math.floor(k / many * points.length)), c = Math.cos(course), s = -Math.sin(course)
      roomy += [...SOUNDED, -0.5, 0.5].every(share => bankAt(x + share * shape.length * c, z + share * shape.length * s) < -shape.draught * (shape.slides ? 0 : 1) - 0.1 && (Math.abs(share) > 0.45 || [-1, 1].every(side => bankAt(x + share * shape.length * c - side * ASIDE * shape.hullWide * s, z + share * shape.length * s + side * ASIDE * shape.hullWide * c) < -0.2)))
    }
    return roomy / many
  }
  const fits = () => roominess() > (place.swift ? ROOMY_IN_A_CURRENT : ROOMY)
  /** set down where there is no room for her, she does what her weight and the land make of her */
  function drop() {
    const falls = place.misfits(world), { x, y } = here, s = Math.sin(ship.heading), c = Math.cos(ship.heading), aside = 0.8 * shape.hullWide
    letGo()
    boat.updateMatrixWorld(true)
    const leans = falls.solid(x + aside * s, y + aside * c) < falls.solid(x - aside * s, y - aside * c) ? 1 : -1
    misfit = Object.assign(createMisfit({ hull, shape, model: vessel.model, group: boat, land: falls, x, z: y, heading: ship.heading, leans }), { falls, group: boat, pressedAt: -1, pressedFrom: new THREE.Vector3(Infinity, 0, 0), turnedFrom: new THREE.Quaternion(), struckAt: -9, over: 0 })
    poseMisfit()
  }
  const lies = new THREE.Vector3()
  const laid = { at: new THREE.Vector3(), turn: new THREE.Quaternion() }
  /** whatever her own motion makes of her, she lies as the land holds her, so that all that is worked out from her pose is right */
  function holdFast(group) {
    group.updateMatrix = () => {
      group.position.copy(laid.at)
      group.quaternion.copy(laid.turn)
      THREE.Object3D.prototype.updateMatrix.call(group)
    }
  }
  function letGo() {
    if (misfit) delete misfit.group.updateMatrix
    misfit = null
  }
  function poseMisfit() {
    delete boat.updateMatrix
    lies.copy(misfit.pose(misfit.falls.zero?.(here.x) ?? level.value))
    advanceSea(lies.x - here.x, lies.z - here.y, 0)
    here.set(start.x + origin.x - from.x, start.y + origin.y - from.y)
    laid.at.copy(boat.position)
    laid.turn.copy(boat.quaternion)
    holdFast(boat)
  }
  const spot = new THREE.Vector3(), flung = new THREE.Vector3()
  /** something heavy comes down at a place on the land, as fast as `hit` */
  function dropped(x, y, z, hit, wet) {
    spot.set(x - here.x, y - (misfit.falls.zero?.(here.x) ?? level.value), z - here.y)
    for (let k = 0; k < (wet ? 60 : 24); k++) {
      const a = 2 * Math.PI * Math.random(), out = (wet ? 0.35 : 0.5) * hit * Math.random()
      spray.emit(spot, flung.set(out * Math.cos(a) - drift.x, (wet ? 0.9 : 0.3) * hit * Math.random(), out * Math.sin(a) - drift.y), wet ? 2.6 : 1.6, wet ? (Math.random() < 0.4 ? 'sheet' : 'plume') : 'smoke', 1.5 + 2 * Math.random())
    }
    if (wet) sound.splash(clamp(0.05 * hit, 0.1, 0.6))
    else {
      sound.crack(clamp(0.06 * hit, 0.1, 0.8))
      misfit.falls.dented?.(x, y, z, hit)
    }
  }
  function fallApart(dt, throttle) {
    const { falls } = misfit, hit = misfit.update(dt, throttle), heavy = clamp(hull.length / 120, 0.05, 1)
    ship.heading = misfit.heading
    poseMisfit()
    vessel.spill?.(dt, misfit, here, falls.zero?.(here.x) ?? level.value, falls, dropped)
    if (hit > 1 && misfit.aged - misfit.struckAt > 0.35) {
      misfit.struckAt = misfit.aged
      sound.crack(clamp(0.12 * hit * (0.4 + heavy), 0.1, 1))
      if (hull.length > 9) sound.groan(clamp(0.1 * hit + 0.5 * heavy, 0.1, 0.9))
      falls.struck?.(misfit, hit, { spray, drift, here })
    }
    if (falls.press && misfit.aged - misfit.pressedAt > 0.12 && (misfit.at.distanceTo(misfit.pressedFrom) > 0.08 || misfit.turn.angleTo(misfit.turnedFrom) > 0.004)) {
      misfit.pressedAt = misfit.aged
      misfit.pressedFrom.copy(misfit.at)
      misfit.turnedFrom.copy(misfit.turn)
      const crushed = falls.press(misfit, heavy)
      if (crushed > 4) sound.crack(clamp(crushed / 900, 0.05, 0.9))
    }
    misfit.over = misfit.settled ? misfit.over + dt : 0
  }

  const wentUnder = () => ship.sunk || ship.levelAt && ship.y < ship.levelAt(0, 0) - 2.5
  const howSheWasLost = () => vessel.fate ?? (wentUnder() ? 'You sank' : ship.over ? 'You capsized' : 'You were swamped')
  let fitted = () => {}

  async function begin() {
    world = await place.build({ renderer, scene, sound, touchFirst, spray, drift })
    const toBoat = new THREE.Matrix4()
    fitted = () => {
      world.fit(hull, shape)
      heading = ship.heading
      last = performance.now()
    }
    let t = 20, last = performance.now(), heading = 0, nextRing = 1
    lane = createLane(lanesFor(shape), land.tile)
    const begins = lane.nearest(place.begins(shape)), [atX, atZ] = lane.points[begins.k]
    putAt(atX, atZ)
    castOff(lane.course(begins.k))
    fitted()
    camera.position.applyAxisAngle(UP, heading)
    resize()
    camera.position.multiplyScalar(1 + 0.9 * clamp(1 - camera.aspect, 0, 0.6))
    setAuto(arrival?.auto ?? true)
    setAboard(arrival?.aboard ?? false)
    if (arrival?.heard !== undefined) sound.carryOn(arrival.heard)
    remember(PLACE, berthed)

    function advance(dt) {
      t += dt
      const steer = auto ? misfit ? { helm: 0, throttle: 0 } : pilot(dt) : { helm: pressed(HELM, -pad.push.x), throttle: Math.min(pressed(THROTTLE, pad.push.y), shape.flies ? shape.effort : 1) }
      Object.assign(ship, { byHand: !auto, aboard })
      place.breeze?.(dt, ship.heading)
      if (misfit) {
        const { x, y } = origin
        way.slow(0)
        vessel.advance(t, dt, steer.helm, steer.throttle)
        advanceSea(x - origin.x, y - origin.y, 0)
        way.slow(0)
        fallApart(dt, auto ? 0 : steer.throttle)
        flood(dt)
        return carryOn(dt)
      }
      const backing = !auto && steer.throttle < -0.3
      if (poleBack(dt, backing)) steer.helm = steer.throttle = 0
      bumped = Math.max(bumped - 3 * dt, 0)
      felt.left -= dt
      ploughOn(dt)
      fendOff()
      place.worsen?.(dt, berthed, vessel)
      takeTheGround(dt, backing)
      goWithTheFlow(dt)
      vessel.advance(t, dt, steer.helm, steer.throttle)
      restOnTheBed(dt)
      flood(dt)
      here.set(start.x + origin.x - from.x, start.y + origin.y - from.y)
      carryOn(dt)
    }
    function carryOn(dt) {
      spray.update(dt)
      const turned = ship.heading - heading
      heading = ship.heading
      if (Math.abs(turned) < 1) camera.position.applyAxisAngle(UP, turned * (aboard ? 1 : 0.999))
      nextRing -= dt
      if (nextRing < 0) {
        nextRing = 0.5 + 2.5 * Math.random()
        const a = 6.283 * Math.random(), r = 5 + 17 * Math.random()
        world.water.ripples.plop((here.x + r * Math.cos(a)) % (64 * land.tile), (here.y + r * Math.sin(a)) % (64 * land.tile), 0.5 + 1.6 * Math.random() ** 2, 0.16 + 0.12 * Math.random())
      }
      showReadiness()
      document.body.classList.toggle('wrecked', Boolean(vessel.wrecked))
      if (vessel.wrecked) fate.textContent = howSheWasLost()
    }

    const underwater = place.beneath && createUnderwater(renderer, { ...place.beneath, sunward: place.sunward })
    let drowned = false
    function goUnder(height) {
      if (height < 0 === drowned || Math.abs(height) < 0.03) return
      drowned = height < 0
      spray.points.visible = !drowned
      if (!aboard) sound.splash(drowned ? 0.5 : 0.35)
    }

    const frame = dt => {
      if (dt > 0) advance(dt)
      controls.target.y = damp(controls.target.y, lookedAt() + Math.max(boat.position.y, -SINKS_FROM_SIGHT), 6, dt || 0.016)
      clearView.before()
      if (framing.closest) controls.minDistance = framing.closest(speck.subVectors(camera.position, controls.target).normalize())
      controls.maxPolarAngle = framing.depths ? Math.max(LEVEL, Math.acos(clamp((bedUnder(camera.position) - controls.target.y) / camera.position.distanceTo(controls.target), -0.95, 0))) : LEVEL
      controls.update()
      clearView.after(dt || 0.016, controls.target, shape, ship.heading)
      camera.position.y = Math.max(camera.position.y, framing.depths ? -Infinity : 0.3 + (river.at ? waterHeight(camera.position.x, camera.position.z) : 0), place.swift ? -Infinity : bedUnder(camera.position))
      camera.lookAt(controls.target)
      camera.updateMatrixWorld()
      if (aboard) helm.update(dt, dt > 0)
      const eye = aboard ? helm.camera : camera
      eye.getWorldDirection(speck)
      ahead.set(speck.x, speck.z).setLength(Math.max(20 - 0.5 * Math.hypot(eye.position.x, eye.position.z), 4))
      goUnder(eye.position.y - (river.at ? waterHeight(eye.position.x, eye.position.z) : 0))
      vessel.sound(eye)
      toBoat.copy(vessel.model.matrixWorld).invert()
      renderer.toneMappingExposure = EXPOSURE * (vessel.exposure ?? 1)
      const blown = shape.fan && ship.running ? ship.revs ** 1.5 : 0
      world.update(dt, here, ahead, { heading: ship.heading, pace: way.way.length(), wash: shape.motor ? 1 : 0.3, blown, aboard, spread: 0.45 * lerp(shape.length, 2 * shape.hullWide, Math.abs(Math.cos(Math.atan2(-eye.position.z, eye.position.x) - ship.heading))) }, toBoat, eye)
      world.gunnery?.update(dt, here)
      if (!drowned) world.water.reflect(eye, touchFirst ? 0.4 : 0.6)
      const cabin = aboard && { long: hull.length, low: hull.bottom, high: Math.max(hull.top, 3), wide: shape.hullWide }
      world.draw(eye, here, t, () => underwater.draw(scene, eye, { high: eye.getWorldPosition(speck).y - (river.at ? waterHeight(speck.x, speck.z) : 0), here, time: t, toBoat, cabin }))
      world.listen(paused ? 0 : dt, (shape.fan ? lerp(1, 0.25, smoothstep(blown, 0.03, 0.46)) : shape.motor ? 0.6 : 1) * (aboard ? 1 - 0.75 * (vessel.enclosed ?? 0) : drowned ? 0.2 : 1), here)
      if (!onDrawn) return
      holdPicture()
      changing = true
      onDrawn()
      onDrawn = null
    }
    if (['127.0.0.1', 'localhost'].includes(location.hostname)) window[PLACE] = { get lane() { return lane }, get ship() { return ship }, get vessel() { return vessel }, get helm() { return helm }, get shape() { return shape }, get misfit() { return misfit }, get roominess() { return roominess() }, get way() { return way }, get changing() { return changing }, changeBoat, goTo, putAt, setPaused, here, camera, controls, renderer, scene, world, advance, frame, origin, setAboard, setAuto, get auto() { return auto }, get way_() { return { near: lane.nearest(here).near, astray, backing: course[0]?.gear < 0, course } } }
    frame(0.016)
    await renderer.compileAsync(scene, camera)
    renderer.domElement.classList.add('ready')
    renderer.setAnimationLoop(now => {
      if (changing) return void (last = now)
      const dt = Math.min((now - last) / 1000, 0.05)
      keepUp((now - last) / 1000)
      last = now
      frame(paused ? 0 : dt)
    })
    await reveal()
  }
  return begin().catch(fail)
}
