import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { origin, setForce } from './sea.js'
import { createSpray } from './weather.js'
import { createHelmView } from './helm.js'
import { createPad } from './pad.js'
import { createSound } from './sound.js'
import { createVessel, framing } from './airboat.js'
import { LINES, STEM, STERN } from './airboat-plan.js'
import { SUNWARD } from './swamp-sky.js'
import { TRUNK, channelAt, groundAt, trunksNear } from './swamp-land.js'
import { UNREFLECTED } from './swamp-water.js'
import { createSwamp } from './swamp.js'
import { createChorus } from './swamp-sounds.js'
import { createAir, markCover } from './swamp-air.js'
import { advanceSea } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils, UP = new THREE.Vector3(0, 1, 0)
const touchFirst = matchMedia('(pointer: coarse)').matches
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
renderer.toneMapping = THREE.NeutralToneMapping
renderer.toneMappingExposure = 1.12
renderer.shadowMap.enabled = true
renderer.shadowMap.type = touchFirst ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap
if (!touchFirst) softenShadows()
document.body.prepend(renderer.domElement)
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
const vessel = createVessel({ renderer, scene, light: SUNWARD, drift, spray, sound }), { ship } = vessel, boat = ship.group
const helm = createHelmView(renderer.domElement, ship, framing.seat), here = new THREE.Vector2(), start = new THREE.Vector2(0, channelAt(0))
for (const eye of [camera, helm.camera]) eye.layers.enable(UNREFLECTED)
spray.points.layers.set(UNREFLECTED)
scene.add(vessel.root, spray.points)
ship.bed = (x, z) => groundAt(here.x + x, here.y + z)

const controls = new OrbitControls(camera, renderer.domElement)
Object.assign(controls, { enableDamping: true, dampingFactor: 0.06, enablePan: false, minDistance: 2.4, maxDistance: 26, maxPolarAngle: 1.53 })
controls.target.set(0, 1.1, 0)
camera.position.set(-8.4, 2.5, 3.6)

const HELM = { KeyA: 1, ArrowLeft: 1, KeyD: -1, ArrowRight: -1 }, THROTTLE = { KeyW: 1, ArrowUp: 1, KeyS: -1, ArrowDown: -1 }
const held = new Set(), steering = document.querySelectorAll('#steering button'), views = document.querySelectorAll('#view button'), pad = createPad(document.getElementById('pad'))
const pressed = (keys, push) => clamp([...held].reduce((sum, code) => sum + (keys[code] ?? 0), push), -1, 1)
let auto = true, aboard = false
function setAuto(on) {
  if (on && !auto) onward = Math.cos(ship.heading) >= 0 ? 1 : -1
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
addEventListener('keydown', e => {
  if (e.code === 'Escape') return setAboard(false)
  if (e.metaKey || e.ctrlKey || e.altKey || !(e.code in HELM || e.code in THROTTLE)) return
  e.preventDefault()
  held.add(e.code)
  if (auto) setAuto(false)
})
addEventListener('keyup', e => held.delete(e.code))
addEventListener('blur', () => held.clear())
document.body.classList.toggle('touch', touchFirst)
document.getElementById('again').addEventListener('click', () => vessel.renew())

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, touchFirst ? 1 : 1.5))
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  helm.frame(camera.aspect)
}
addEventListener('resize', resize)

const LOOKS_AHEAD = 9, CRUISES = 7.3, CREEPS = 3.1, SWINGS = 0.7, GRIPS = 1.8, WATCHES = 15, WAY_OUT = 40, wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
let onward = 1, wedged = 0, leaving = 0
/** the bearings to places further along the bayou, measured along its own curve from where the boat is nearest it */
function bearings(...lengths) {
  let x = here.x, near = Infinity
  for (let i = -30; i <= 30; i++) {
    const far = Math.hypot(i, channelAt(here.x + i) - here.y)
    if (far < near) [near, x] = [far, here.x + i]
  }
  let gone = 0, z = channelAt(x)
  return lengths.map(length => {
    while (gone < length) {
      const was = z
      x += 0.5 * onward
      z = channelAt(x)
      gone += Math.hypot(0.5, z - was)
    }
    return Math.atan2(here.y - z, x - here.x)
  })
}

/** keeps to the middle of the bayou, slowing for its bends and leaning away from trunks ahead, with a practised driver's hold on her skidding */
function pilot(dt) {
  const c = Math.cos(ship.heading), s = Math.sin(ship.heading), [close, aim, ...later] = bearings(4, LOOKS_AHEAD, 16, 23, 30), { motion, spin } = ship
  let turn = wrap(aim - ship.heading), crowded = 0
  const bend = Math.max(...later.map(b => Math.abs(wrap(b - close))))
  trunksNear(here.x, here.y, WATCHES, (tree, dx, dz) => {
    const along = dx * c - dz * s, left = -dx * s - dz * c, clear = TRUNK[tree.kind] * tree.size * 1.75 + HULL.wide + 0.9
    if (along < 0.5 || Math.abs(left) > clear) return
    const risk = (1 - Math.abs(left) / clear) * (1 - along / WATCHES)
    turn -= Math.sign(left) * 1.4 * risk
    crowded = Math.max(crowded, risk)
  })
  const wanted = lerp(CRUISES, CREEPS, smoothstep(Math.max(bend, Math.abs(turn), 1.5 * crowded), 0.15, 0.9)), helm = clamp(turn * 1.7 - spin.y * 0.8, -1, 1)
  if (!leaving) {
    const skid = -(motion.x * s + motion.z * c) * (1 - Math.exp(-GRIPS * dt))
    spin.y += (clamp(turn * 1.1, -SWINGS, SWINGS) - spin.y) * (1 - Math.exp(-3 * dt))
    motion.x += skid * s
    motion.z += skid * c
  }
  return { helm, throttle: clamp(0.24 + 0.11 * (wanted - ship.speed), 0, 0.75) }
}

const trail = []
/** when she is wedged among trunks she is poled back out the way she came */
function backOut(dt, asked) {
  const last = trail.at(-1)
  if (!leaving && ship.speed > 1 && (!last || Math.hypot(here.x - last.x, here.y - last.y) > 0.7)) {
    trail.push(here.clone())
    if (trail.length > WAY_OUT) trail.shift()
  }
  wedged = auto && ship.speed < 0.5 ? wedged + dt : 0
  if (wedged > 2.5) leaving = 9
  leaving = auto ? Math.max(leaving - dt, 0) : asked && ship.speed < 1.2 ? dt : 0
  if (!leaving || !trail.length) return false
  const to = trail.at(-1), dx = to.x - here.x, dz = to.y - here.y, far = Math.hypot(dx, dz)
  if (far < 0.35) trail.pop()
  const eased = 1 - Math.exp(-3 * dt), pace = 1.1 / Math.max(far, 0.05)
  ship.motion.x += (dx * pace - ship.motion.x) * eased
  ship.motion.z += (dz * pace - ship.motion.z) * eased
  if (auto) ship.spin.y += (clamp(wrap(bearings(LOOKS_AHEAD)[0] - ship.heading), -0.5, 0.5) - ship.spin.y) * eased
  return true
}

const HULL = { from: STERN + 0.8, to: STEM - 0.7, wide: 1.12 }, ahead = new THREE.Vector2(), push = new THREE.Vector2()
let bumped = 0
/** trunks stop the hull and turn it aside */
function fendOff(dt) {
  const c = Math.cos(ship.heading), s = -Math.sin(ship.heading)
  bumped = Math.max(bumped - 3 * dt, 0)
  trunksNear(here.x, here.y, 6, (tree, dx, dz) => {
    const along = clamp(dx * c + dz * s, HULL.from, HULL.to), nx = c * along - dx, nz = s * along - dz, far = Math.hypot(nx, nz), reach = TRUNK[tree.kind] * tree.size * 1.75 + HULL.wide
    if (far >= reach || far < 1e-4) return
    push.set(nx / far, nz / far)
    advanceSea(push.x * (reach - far), push.y * (reach - far), 0)
    const into = ship.motion.x * push.x + ship.motion.z * push.y
    if (into >= 0) return
    const hit = -into
    ship.motion.x += push.x * hit * 1.25
    ship.motion.z += push.y * hit * 1.25
    ship.spin.y += clamp(along * (s * push.x - c * push.y) * hit * 0.28, -1.6, 1.6)
    if (hit > 0.8 && !bumped) {
      bumped = 1
      sound.crack(clamp(hit / 14, 0.08, 0.6))
      shake(tree, hit)
    }
  })
  let aground = 0
  for (const x of [-1.8, -0.6, 0.6, 1.8]) aground += smoothstep(groundAt(here.x + x * c, here.y + x * s), 0.0, 0.10) / 4
  const kept = Math.exp(-1.1 * aground * dt)
  ship.motion.x *= kept
  ship.motion.z *= kept
}

const passing = new Map(), aside = new THREE.Vector2(), beside = new THREE.Vector2()
/** the camera slips round whichever side of a trunk is nearer instead of going through it */
function roundTrunks(dt) {
  const { x, y, z } = camera.position, long = Math.hypot(x, z) || 1, ax = x / long, az = z / long, seen = new Set()
  beside.set(0, 0)
  trunksNear(here.x + x, here.y + z, 5, (tree, dx, dz) => {
    const room = TRUNK[tree.kind] * tree.size * (1.15 + 2.5 * Math.exp(-(y + 0.4) / 1.25)) + 0.6, along = dx * ax + dz * az, across = dz * ax - dx * az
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
  document.body.classList.add('stranded')
  console.error(e)
}

async function begin() {
  await vessel.load(() => {})
  markCover(vessel.root)
  const swamp = createSwamp({ renderer, scene, hull: { ...LINES } }), air = createAir(renderer, swamp.sun), toBoat = new THREE.Matrix4(), offset = new THREE.Matrix4().makeTranslation(0, 0, 0)
  here.copy(start)
  const slope = (channelAt(1) - channelAt(-1)) / 2
  vessel.embark(Math.atan2(-slope, 1))
  const from = origin.clone()
  let t = 20, last = performance.now(), heading = ship.heading, nextRing = 1
  camera.position.applyAxisAngle(UP, heading)
  resize()
  camera.position.multiplyScalar(1 + 0.9 * clamp(1 - camera.aspect, 0, 0.6))
  setAuto(true)
  setAboard(false)

  function advance(dt) {
    t += dt
    const steer = auto ? pilot(dt) : { helm: pressed(HELM, -pad.push.x), throttle: pressed(THROTTLE, pad.push.y) }
    ship.byHand = !auto
    if (backOut(dt, steer.throttle < -0.3)) steer.helm = steer.throttle = 0
    fendOff(dt)
    vessel.advance(t, dt, steer.helm, steer.throttle)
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
    document.body.classList.toggle('wrecked', vessel.wrecked)
  }

  const frame = dt => {
    if (dt > 0) advance(dt)
    controls.target.y = damp(controls.target.y, 1.1 + boat.position.y, 6, dt || 0.016)
    camera.position.x -= aside.x
    camera.position.z -= aside.y
    controls.update()
    roundTrunks(dt || 0.016)
    camera.position.y = Math.max(camera.position.y, 0.3, groundAt(here.x + camera.position.x, here.y + camera.position.z) + 0.35)
    camera.lookAt(controls.target)
    camera.updateMatrixWorld()
    if (aboard) helm.update(dt, dt > 0)
    const eye = aboard ? helm.camera : camera
    eye.getWorldDirection(speck)
    ahead.set(speck.x, speck.z).setLength(24)
    vessel.sound(eye)
    toBoat.copy(boat.matrixWorld).invert().premultiply(offset)
    swamp.update(dt, here, ahead, { heading: ship.heading, pace: Math.hypot(ship.speed, ship.slip), blown: ship.running ? ship.revs ** 1.5 : 0 }, toBoat)
    swamp.water.reflect(eye, touchFirst ? 0.4 : 0.6)
    air.draw(scene, eye, { here, time: t })
    chorus(dt, lerp(1, 0.25, ship.running ? smoothstep(ship.revs, 0.1, 0.6) : 0))
  }
  if (['127.0.0.1', 'localhost'].includes(location.hostname)) window.swamp = { ship, vessel, here, camera, controls, helm, renderer, scene, swamp, advance, frame, origin, setAboard, setAuto, get auto() { return auto } }
  frame(0.016)
  renderer.domElement.classList.add('ready')
  renderer.setAnimationLoop(now => {
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    frame(dt)
  })
}
begin().catch(fail)
