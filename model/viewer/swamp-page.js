import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { clearAway } from './ashore.js'
import { advanceSea, origin, setForce, weather } from './sea.js'
import { createSpray, settling } from './weather.js'
import { createHelmView } from './helm.js'
import { createPad } from './pad.js'
import { createSound } from './sound.js'
import { createLine } from './title.js'
import { createPicker } from './picker.js'
import { PLACES } from './boats.js'
import { arrivalAt, crossTo, remember } from './crossing.js'
import { hold, measure } from './swamp-boats.js'
import { SUNWARD } from './swamp-sky.js'
import { TRUNK, bankAt, channelAt, drawnBankAt, kneesNear, level, logsNear, nearest, stiltsNear, trunksNear } from './swamp-land.js'
import { flowAt } from './swamp-flow.js'
import { findWays, kneeGirth, postsOf, trunkGirth } from './swamp-ways.js'
import { UNREFLECTED } from './swamp-water.js'
import { createSwamp } from './swamp.js'
import { createChorus } from './swamp-sounds.js'
import { shadeByCanopy } from './swamp-shade.js'
import { createGlow } from './glow.js'
import { createAir, markCover } from './swamp-air.js'

const EXPOSURE = 1.12, { clamp, damp, lerp, smoothstep } = THREE.MathUtils, UP = new THREE.Vector3(0, 1, 0)
const touchFirst = matchMedia('(pointer: coarse)').matches
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
renderer.toneMapping = THREE.NeutralToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = touchFirst ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap
if (!touchFirst) softenShadows()
shadeByCanopy()
document.body.prepend(renderer.domElement)
weather.sheltered = true
settling.uSettling.value = 1
setForce(0)

/** leaves high overhead cast blurred shadows, since the sun is not a point: a round average about three texels wide each way */
function softenShadows() {
  const whole = THREE.ShaderChunk.shadowmap_pars_fragment, start = whole.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), end = whole.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', start)
  THREE.ShaderChunk.shadowmap_pars_fragment = `${whole.slice(0, start)}#if defined( SHADOWMAP_TYPE_PCF )
    vec2 texel_ = 1.0 / shadowMapSize, spot_ = shadowCoord.xy * shadowMapSize - 0.5, corner_ = floor(spot_);
    float whole_ = 0.0;
    shadow = 0.0;
    for (int j = -2; j <= 3; j++) for (int i = -2; i <= 3; i++) {
      vec2 at_ = corner_ + vec2(i, j), off_ = at_ - spot_;
      float share_ = max(1.0 - dot(off_, off_) / 9.0, 0.0);
      shadow += share_ * texture2DCompare(shadowMap, (at_ + 0.5) * texel_, shadowCoord.z);
      whole_ += share_;
    }
    shadow /= whole_;
  ${whole.slice(end)}`
}

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2000)
scene.fog = new THREE.FogExp2(0, 0)
const drift = new THREE.Vector2(), spray = createSpray(drift), sound = createSound(document.getElementById('sound'))
const { boats: BOATS, first: FIRST } = PLACES.swamp, arrival = arrivalAt('swamp'), here = new THREE.Vector2()
async function hire(name) {
  const { createVessel, framing } = await BOATS[name].fetch(), vessel = createVessel({ renderer, scene, light: SUNWARD, drift, spray, sound }), { ship } = vessel
  ship.bed = (x, z) => bankAt(here.x + x, here.y + z)
  const helm = createHelmView(renderer.domElement, ship, framing.seat), { hull } = await vessel.load(() => {})
  helm.camera.layers.enable(UNREFLECTED)
  markCover(vessel.root)
  for (const mesh of vessel.aboardWater?.meshes ?? []) mesh.layers.disableAll()
  return { name, framing, vessel, ship, helm, hull, boat: ship.group, shape: measure(name, hull, vessel.model.position.x), way: hold(ship) }
}
camera.layers.enable(UNREFLECTED)
spray.points.layers.set(UNREFLECTED)
scene.add(spray.points)
let { name: berthed, framing, vessel, ship, helm, hull, boat, shape, way } = await hire(arrival?.boat ?? FIRST)
scene.add(vessel.root)

const SINKS_FROM_SIGHT = 0.5, LEVEL = 1.53, OFF_THE_BED = 0.35, bedUnder = at => bankAt(here.x + at.x, here.y + at.z) + OFF_THE_BED
const controls = new OrbitControls(camera, renderer.domElement)
Object.assign(controls, { enableDamping: true, dampingFactor: 0.06, enablePan: false, maxPolarAngle: LEVEL })
const FITS = 1.05, BEHIND = new THREE.Vector3(-0.886, 0.148, 0.380), lookedAt = () => Math.min(framing.target.y, 0.72 + 0.07 * hull.length)
function frameBoat() {
  controls.minDistance = framing.nearest
  controls.maxDistance = Math.max(26, 2.2 * hull.length)
}
let stoodBack = null
/** a longer boat is seen from further off, and going back to a shorter one restores where she was seen from */
function viewFrom(seen) {
  const now = seen.length(), kept = stoodBack && Math.abs(now - stoodBack.to) < 0.3 ? stoodBack.from : now, to = Math.max(kept, FITS * hull.length)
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
    onward = towardLane() >= 0 ? 1 : -1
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
again.addEventListener('click', () => { vessel.renew(); depthDial.value = 0; fitDepthDial(); again.blur() })

const depthDial = document.querySelector('#depth input'), depthLabel = document.querySelector('#depth output'), BARELY_UNDER = 0.25, DEEPEST_CHANNEL = 3.8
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

const RISES = 1.1, STAGES = [[-1.0, 'Drought'], [-0.25, 'Low water'], [0.35, 'Normal water'], [1.1, 'High water'], [Infinity, 'Flood']]
const dial = document.querySelector('#storm input'), stage = document.querySelector('#storm output')
dial.addEventListener('input', () => { stage.textContent = STAGES.find(([most]) => Number(dial.value) <= most)[1] })
dial.addEventListener('change', () => dial.blur())
/** the water rises and falls to where it is set, and the ways out are found afresh once it stands still */
function flood(dt) {
  const wanted = Number(dial.value), before = level.value
  if (before === wanted) return
  level.value += clamp((wanted - before) * 2, -RISES, RISES) * dt
  if (Math.abs(wanted - level.value) > 0.005) return
  level.value = wanted
  fitDepthDial()
  ways = findWays(shape)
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

const GRIPS = 1.8, WATCHES = 15, wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
let onward = 1, driven = 0.25
/** the place in the middle of the bayou that the boat is nearest */
function nearestWay() {
  let x = here.x, near = Infinity
  for (let i = -30; i <= 30; i++) {
    const far = Math.hypot(i, nearest(channelAt(here.x + i) - here.y))
    if (far < near) [near, x] = [far, here.x + i]
  }
  return { x, near }
}

/** the bearings to places further along the bayou, measured along its own curve from where the boat is nearest it */
function bearings(...lengths) {
  let { x } = nearestWay()
  const over = here.y - nearest(here.y - channelAt(x)) - channelAt(x)
  let gone = 0, z = channelAt(x)
  return lengths.map(length => {
    while (gone < length) {
      const was = z
      x += 0.5 * onward
      z = channelAt(x)
      gone += Math.hypot(0.5, z - was)
    }
    return Math.atan2(here.y - over - z, x - here.x)
  })
}

/** keeps to the middle of the bayou, slowing for its bends and leaning away from trunks ahead, with a practised hold on her */
function pilot(dt) {
  const out = findOut(dt)
  if (out) return out
  const { heading } = ship, { looks, cruises, creeps, swings, broad, effort } = shape, c = Math.cos(heading), s = Math.sin(heading), [close, aim, ...later] = bearings(4, looks, looks + 7, looks + 14, looks + 21)
  let turn = wrap(aim - heading), crowded = 0
  const bend = Math.max(...later.map(b => Math.abs(wrap(b - close)))), watched = WATCHES + 0.5 * hull.length
  trunksNear(here.x, here.y, watched, (tree, dx, dz) => {
    const along = dx * c - dz * s, left = -dx * s - dz * c, clear = TRUNK[tree.kind] * tree.size * 1.75 + broad + 0.9
    if (along < 0.5 || Math.abs(left) > clear) return
    const risk = (1 - Math.abs(left) / clear) * (1 - along / watched)
    turn -= Math.sign(left) * 1.4 * risk
    crowded = Math.max(crowded, risk)
  })
  const wanted = lerp(cruises, creeps, smoothstep(Math.max(bend, Math.abs(turn), 1.5 * crowded), 0.15, 0.9)), missing = wanted - way.pace, limit = effort ?? Math.min(ship.cruise ?? 1, 0.75)
  way.turn(way.turning + (clamp(turn * 1.1, -swings, swings) - way.turning) * (1 - Math.exp(-3 * dt)))
  way.grip(1 - Math.exp(-GRIPS * dt))
  driven = clamp(driven + 0.12 * missing * dt, 0, limit)
  return { helm: clamp(turn * 1.7 - way.turning * 0.8, -1, 1), throttle: clamp(driven + 0.11 * missing, shape.backs ? -0.3 : 0, limit) }
}

const OUT_OF_THE_TREES = 5.5, ASTRAY = 8, STALLED = 3, ADRIFT = 0.9, FRUITLESS = 9
let ways = null, astray = false, course = [], waited = 0, least = Infinity, fruitless = 0, ended = null
function forget() {
  astray = false
  course = []
  waited = fruitless = 0
  least = Infinity
}

/** off the bayou she is handled out between the trees, ahead or astern, coming about wherever there is room */
function findOut(dt) {
  const { near } = nearestWay()
  if (near < OUT_OF_THE_TREES) {
    if (astray) {
      onward = towardLane() >= 0 ? 1 : -1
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

/** how far her heading agrees with the bayou's own course */
function towardLane() {
  const { x } = nearestWay(), slope = channelAt(x + 0.5) - channelAt(x - 0.5)
  return Math.cos(ship.heading) - slope * Math.sin(ship.heading)
}

/** a boat that cannot go astern by herself is poled back when she is asked to */
function poleBack(dt, asked) {
  if (!asked || shape.backs || way.pace > 1.2) return false
  const pace = lerp(1.1, 0.25, aground)
  way.haul(-pace * Math.cos(ship.heading), pace * Math.sin(ship.heading), 1 - Math.exp(-3 * dt), dt)
  return true
}

const drives = new THREE.Vector2(), flow = new THREE.Vector2(), ahead = new THREE.Vector2(), onHull = new THREE.Vector2(), SOUNDED = [-0.42, -0.21, 0, 0.21, 0.42]
let bumped = 0, aground = 0, driftwood = null
/** the nearest place to (x, z) along one part of the boat, all measured from amidships */
function nearestOn([x0, z0, x1, z1], x, z) {
  const dx = x1 - x0, dz = z1 - z0, k = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1)
  return onHull.set(x0 + k * dx, z0 + k * dz)
}

/** something solid and upright stops the boat and turns her aside; `dx`, `dz` say where it stands from her */
function strike(dx, dz, girth, parts, tree) {
  const c = Math.cos(ship.heading), s = Math.sin(ship.heading), x = dx * c - dz * s, z = dx * s + dz * c
  let deepest = 0
  for (const part of parts) {
    const met = nearestOn(part, x, z), offX = met.x - x, offZ = met.y - z, far = Math.hypot(offX, offZ), reach = girth + part[4]
    if (far >= reach || far < 1e-4) continue
    const nx = (offX * c + offZ * s) / far, nz = (offZ * c - offX * s) / far, armX = met.x * c + met.y * s, armZ = met.y * c - met.x * s, going = drives.copy(way.way).add(flow), turning = way.turning
    const eased = Math.min(reach - far, 0.3)
    deepest = Math.max(deepest, eased)
    advanceSea(nx * eased, nz * eased, 0)
    const into = going.x * nx + going.y * nz + turning * (armZ * nx - armX * nz)
    if (into >= 0) continue
    const hit = -into
    way.push(nx * hit * 1.25, nz * hit * 1.25)
    way.turn(turning + clamp((armZ * nx - armX * nz) * hit * 0.28 * Math.min(5.5 / shape.length, 1) ** 2, -1.6, 1.6))
    if (hit > 0.8 && !bumped) {
      bumped = 1
      sound.crack(clamp(hit / 14, 0.08, 0.6))
      if (tree) shake(tree, hit)
    }
  }
  return deepest
}

function fendOff() {
  const reach = 6 + 0.5 * hull.length, low = shape.parts.slice(0, 1), tall = astray && shape.folds ? low : shape.parts
  trunksNear(here.x, here.y, reach, (tree, dx, dz) => strike(dx, dz, trunkGirth(tree), tall, tree))
  stiltsNear(here.x, here.y, reach, (post, dx, dz) => strike(dx, dz, post.girth, post.tall ? tall : low))
  kneesNear(here.x, here.y, reach, (knee, dx, dz) => { if (kneeGirth(knee)) strike(dx, dz, kneeGirth(knee), low) })
  logsNear(here.x, here.y, reach, (log, dx, dz) => postsOf(log, (x, z, girth) => strike(dx + x, dz + z, girth, low)))
  if (!(ship.deep > PASSES_BENEATH)) driftwood?.near(here, reach, (log, dx, dz) => postsOf({ ...log, y: level.value }, (x, z, girth) => {
    const into = strike(dx + x, dz + z, girth, low), far = Math.hypot(dx + x, dz + z) || 1
    if (into) driftwood.pushed(log, (dx + x) / far * into * 0.6, (dz + z) / far * into * 0.6, x, z)
  }))
}

/** a flood takes the boat along with it, all but what the mud holds */
function goWithTheFlow(dt) {
  flowAt(here.x, here.y, flow).multiplyScalar(1 - aground)
  advanceSea(flow.x * dt, flow.y * dt, 0)
}

const PASSES_BENEATH = 0.9, HOLDS_FAST = 9, WORKS_FREE = 0.5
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
  const { stern, length, hullWide, apart, draught } = shape, middle = stern + length / 2, beam = apart || BILGE * hullWide, places = []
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

const passing = new Map(), aside = new THREE.Vector2(), beside = new THREE.Vector2()
/** the camera slips round whichever side of a trunk is nearer instead of going through it */
function roundTrunks(dt) {
  const { x, y, z } = camera.position, long = Math.hypot(x, z) || 1, ax = x / long, az = z / long, seen = new Set()
  beside.set(0, 0)
  trunksNear(here.x + x, here.y + z, 5, (tree, dx, dz) => {
    const room = TRUNK[tree.kind] * tree.size * (1.15 + 2.5 * Math.exp(-Math.max(y + level.value + 0.4, 0) / 1.25)) + 0.6, along = dx * ax + dz * az, across = dz * ax - dx * az
    if (Math.abs(along) >= room || Math.abs(across) >= 2 * room) return
    seen.add(tree)
    if (!passing.has(tree)) passing.set(tree, across > 0 ? -1 : 1)
    const side = passing.get(tree), needed = Math.max(Math.sqrt(room * room - along * along) + side * across, 0) * side
    beside.x -= az * needed
    beside.y += ax * needed
  })
  for (const tree of passing.keys()) if (!seen.has(tree)) passing.delete(tree)
  aside.lerp(beside, 1 - Math.exp(-9 * dt))
  camera.position.x += aside.x
  camera.position.z += aside.y
}

const chorus = createChorus(sound), speck = new THREE.Vector3(), flies = new THREE.Vector3()
function shake(tree, hit) {
  for (let i = 0; i < 40 * Math.min(hit, 5); i++) {
    const a = Math.random() * 6.283, r = 3 * Math.sqrt(Math.random())
    spray.emit(speck.set(tree.x - here.x + 256 * Math.round((here.x - tree.x) / 256) + r * Math.cos(a), 5 + 7 * Math.random(), tree.z - here.y + 256 * Math.round((here.y - tree.z) / 256) + r * Math.sin(a)), flies.set(-drift.x, 0, -drift.y), 0.5, 'drop', 0.5)
  }
}

function fail(e) {
  document.getElementById('error').textContent = 'The swamp could not be loaded. Reload the page to try again.'
  document.body.classList.add('stranded')
  console.error(e)
}

const picker = createPicker(document.getElementById('boats'), BOATS, berthed, name => changeBoat(name)), places = createPicker(document.getElementById('places'), PLACES, 'swamp', name => goTo(name))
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

async function goTo(place) {
  if (place === 'swamp' || changing || onDrawn) return
  places.show(place)
  await new Promise(drawn => { onDrawn = drawn })
  crossTo(place, still, { boat: berthed, aboard, auto, force: arrival?.force, heard: sound.wanted })
}

const from = new THREE.Vector2(), start = new THREE.Vector2()
function putAt(x, z) {
  start.set(x, z)
  from.copy(origin)
  here.copy(start)
}

/** a boat too deep or too long for where the last one lay is put in the middle of the bayou beside it */
function berth(heading) {
  let clear = true
  const c = Math.cos(heading), s = -Math.sin(heading), reach = 0.5 * shape.length + shape.broad
  for (const share of SOUNDED) clear &&= bankAt(here.x + share * shape.length * c, here.y + share * shape.length * s) < -shape.draught - 0.1
  trunksNear(here.x, here.y, reach + 2, () => { clear = false })
  if (clear) return heading
  const { x } = nearestWay(), slope = channelAt(x + 0.5) - channelAt(x - 0.5)
  putAt(x, channelAt(x))
  return Math.atan2(-slope, 1) + (Math.cos(heading) >= 0 ? 0 : Math.PI)
}

function castOff(heading) {
  vessel.embark(heading)
  vessel.settle?.()
  Object.assign(ship, { byHand: !auto, aboard })
  ways = findWays(shape)
  forget()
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
  remember('swamp', name)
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

const wentUnder = () => ship.sunk || ship.levelAt && ship.y < ship.levelAt(0, 0) - 2.5
const howSheWasLost = () => vessel.fate ?? (wentUnder() ? 'You sank' : ship.over ? 'You capsized' : 'You were swamped')
let fitted = () => {}

async function begin() {
  const swamp = createSwamp({ renderer, scene }), air = createAir(renderer, swamp.sun, swamp.shade.canopy), glow = createGlow(renderer, { above: 2.2, strength: 0.16 }), toBoat = new THREE.Matrix4()
  driftwood = swamp.driftwood
  fitted = () => {
    swamp.fit(hull, shape)
    heading = ship.heading
    last = performance.now()
  }
  let t = 20, last = performance.now(), heading = 0, nextRing = 1
  putAt(0, channelAt(0))
  castOff(Math.atan2(-(channelAt(1) - channelAt(-1)) / 2, 1))
  fitted()
  camera.position.applyAxisAngle(UP, heading)
  resize()
  camera.position.multiplyScalar(1 + 0.9 * clamp(1 - camera.aspect, 0, 0.6))
  setAuto(arrival?.auto ?? true)
  setAboard(arrival?.aboard ?? false)
  if (arrival?.heard !== undefined) sound.carryOn(arrival.heard)
  remember('swamp', berthed)

  function advance(dt) {
    t += dt
    const steer = auto ? pilot(dt) : { helm: pressed(HELM, -pad.push.x), throttle: Math.min(pressed(THROTTLE, pad.push.y), shape.flies ? shape.effort : 1) }
    Object.assign(ship, { byHand: !auto, aboard })
    const backing = !auto && steer.throttle < -0.3
    if (poleBack(dt, backing)) steer.helm = steer.throttle = 0
    bumped = Math.max(bumped - 3 * dt, 0)
    fendOff()
    takeTheGround(dt, backing)
    goWithTheFlow(dt)
    vessel.advance(t, dt, steer.helm, steer.throttle)
    restOnTheBed(dt)
    flood(dt)
    here.set(start.x + origin.x - from.x, start.y + origin.y - from.y)
    spray.update(dt)
    const turned = ship.heading - heading
    heading = ship.heading
    if (Math.abs(turned) < 1) camera.position.applyAxisAngle(UP, turned * (aboard ? 1 : 0.999))
    nextRing -= dt
    if (nextRing < 0) {
      nextRing = 0.5 + 2.5 * Math.random()
      const a = 6.283 * Math.random(), r = 5 + 17 * Math.random()
      swamp.water.ripples.plop((here.x + r * Math.cos(a)) % 16384, (here.y + r * Math.sin(a)) % 16384, 0.5 + 1.6 * Math.random() ** 2, 0.16 + 0.12 * Math.random())
    }
    showReadiness()
    document.body.classList.toggle('wrecked', Boolean(vessel.wrecked))
    if (vessel.wrecked) fate.textContent = howSheWasLost()
  }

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
    camera.position.x -= aside.x
    camera.position.z -= aside.y
    if (framing.closest) controls.minDistance = framing.closest(speck.subVectors(camera.position, controls.target).normalize())
    controls.maxPolarAngle = framing.depths ? Math.max(LEVEL, Math.acos(clamp((bedUnder(camera.position) - controls.target.y) / camera.position.distanceTo(controls.target), -0.95, 0))) : LEVEL
    controls.update()
    roundTrunks(dt || 0.016)
    camera.position.y = Math.max(camera.position.y, framing.depths ? -Infinity : 0.3, bedUnder(camera.position))
    camera.lookAt(controls.target)
    camera.updateMatrixWorld()
    if (aboard) helm.update(dt, dt > 0)
    const eye = aboard ? helm.camera : camera
    eye.getWorldDirection(speck)
    ahead.set(speck.x, speck.z).setLength(Math.max(20 - 0.5 * Math.hypot(eye.position.x, eye.position.z), 4))
    goUnder(eye.position.y)
    vessel.sound(eye)
    toBoat.copy(vessel.model.matrixWorld).invert()
    renderer.toneMappingExposure = EXPOSURE * (vessel.exposure ?? 1)
    const blown = shape.fan && ship.running ? ship.revs ** 1.5 : 0
    swamp.update(dt, here, ahead, { heading: ship.heading, pace: way.way.length(), blown, aboard, spread: 0.45 * lerp(shape.length, 2 * shape.hullWide, Math.abs(Math.cos(Math.atan2(-eye.position.z, eye.position.x) - ship.heading))) }, toBoat, eye)
    if (!drowned) swamp.water.reflect(eye, touchFirst ? 0.4 : 0.6)
    air.draw(scene, eye, { here, time: t })
    glow()
    chorus(paused ? 0 : dt, (shape.fan ? lerp(1, 0.25, smoothstep(blown, 0.03, 0.46)) : shape.motor ? 0.6 : 1) * (aboard ? 1 - 0.75 * (vessel.enclosed ?? 0) : drowned ? 0.2 : 1), swamp.rot.heard)
    if (!onDrawn) return
    holdPicture()
    changing = true
    onDrawn()
    onDrawn = null
  }
  if (['127.0.0.1', 'localhost'].includes(location.hostname)) window.swamp = { lane: channelAt, trunks: trunksNear, get ship() { return ship }, get vessel() { return vessel }, get helm() { return helm }, get shape() { return shape }, get way() { return way }, get changing() { return changing }, changeBoat, goTo, putAt, setPaused, here, camera, controls, renderer, scene, swamp, advance, frame, origin, setAboard, setAuto, get auto() { return auto }, get way_() { return { near: nearestWay().near, astray, backing: course[0]?.gear < 0, course } } }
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
begin().catch(fail)
