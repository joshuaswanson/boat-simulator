import * as THREE from 'three'
import { clearTheCard } from './ashore.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createMurk, createSea, createSky, flash, seenHeight, squall, submerged, sunlit, updateSquall, setForce, setIce, iced, weather } from './sea.js'
import { createSunShafts } from './sun-shafts.js'
import { createSpray, createSpindrift, createRain, raiseBulwarks, shelter } from './weather.js'
import { createLightning } from './lightning.js'
import { createHelmView } from './helm.js'
import { beneath, immersed } from './beneath.js'
import { createShark } from './shark.js'
import { createDolphins } from './dolphins.js'
import { createWhale } from './whale.js'
import { createLine, fill, onSetSail } from './title.js'
import { createPad } from './pad.js'
import { createWaterline } from './waterline.js'
import { createLens } from './lens.js'
import { createSound } from './sound.js'
import { BOATS, FIRST, PLACES } from './boats.js'
import { arrivalAt, crossTo } from './crossing.js'
import { createGlow } from './glow.js'
import { createPicker } from './picker.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, arrival = arrivalAt('ocean'), FIRST_HERE = arrival?.boat ?? FIRST
sessionStorage.removeItem('crossing')
const touchFirst = matchMedia('(pointer: coarse)').matches
const LIGHT = new THREE.Vector3(0.62, 0.42, -0.66).normalize()
const UP = new THREE.Vector3(0, 1, 0)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.toneMapping = THREE.NeutralToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.body.prepend(renderer.domElement)
const glow = createGlow(renderer, { above: 1.15, strength: 0.4 })

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 4000)
const sky = createSky(LIGHT)
const skyOnly = new THREE.Scene()
const reflections = new THREE.PMREMGenerator(renderer)
const ambient = new THREE.HemisphereLight(0xb9c6cf, 0x3b4c50, 1)
const murk = createMurk(), shafts = createSunShafts(LIGHT)
scene.fog = murk.fog
scene.environmentIntensity = 1.55
scene.add(ambient)

const sun = new THREE.DirectionalLight(0xfff0dc, 1.5)
sun.castShadow = true
sun.shadow.mapSize.setScalar(touchFirst ? 2048 : 4096)
sun.shadow.bias = -0.0003
sun.shadow.normalBias = 0.02
sun.shadow.radius = 5
function aimSun() {
  Object.assign(sun.shadow.camera, framing.shadow)
  sun.shadow.normalBias = framing.softness ?? 0.02
  sun.shadow.camera.updateProjectionMatrix()
  sun.target.position.set(0, framing.sunTarget, 0)
  sun.position.copy(LIGHT).multiplyScalar(32).add(sun.target.position)
}
scene.add(sun, sun.target)

let surroundings
function light() {
  flash.value.z = 0
  submerged.value = 0
  sky.update(0)
  skyOnly.add(sky.mesh)
  const next = reflections.fromScene(skyOnly, 0.02, 1, 1000)
  scene.add(sky.mesh)
  scene.environment = next.texture
  surroundings?.dispose()
  surroundings = next
  sun.intensity = lerp(1.5, 3.4, weather.fair) * (1 - 0.7 * squall.value)
  scene.environmentIntensity = lerp(1.55, 0.8, weather.fair)
}

const NAMES = ['Calm', 'Light air', 'Light breeze', 'Gentle breeze', 'Moderate breeze', 'Fresh breeze', 'Strong breeze', 'Near gale', 'Gale', 'Strong gale', 'Storm', 'Violent storm', 'Hurricane']
const slider = document.querySelector('#storm input'), label = document.querySelector('#storm output')
if (arrival?.force !== undefined) slider.value = arrival.force
let wanted = Number(slider.value), lit = -1
const showForce = () => {
  wanted = Number(slider.value)
  label.textContent = `Force ${Math.round(wanted)} · ${NAMES[Math.round(wanted)]}`
}
slider.addEventListener('input', showForce)
slider.addEventListener('pointerup', () => slider.blur())
showForce()
setForce(wanted)

let litSquall = 0
function changeWeather(t, dt) {
  updateSquall(t, dt)
  if (Math.abs(wanted - weather.force) > 0.002) setForce(weather.force + (wanted - weather.force) * (1 - Math.exp(-2.2 * dt)))
  if (Math.abs(weather.force - lit) > 0.12 || Math.abs(squall.value - litSquall) > 0.12) {
    lit = weather.force
    litSquall = squall.value
    light()
  }
}

const LOWEST_TILT = 1.7
const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.06
controls.enablePan = false
controls.maxPolarAngle = LOWEST_TILT
controls.autoRotate = true
controls.autoRotateSpeed = 0.35

const HELM = { KeyA: 1, ArrowLeft: 1, KeyD: -1, ArrowRight: -1 }, THROTTLE = { KeyW: 1, ArrowUp: 1, KeyS: -1, ArrowDown: -1 }
const held = new Set(), steering = document.querySelectorAll('#steering button'), views = document.querySelectorAll('#view button')
const pad = createPad(document.getElementById('pad'))
const drift = new THREE.Vector2(3, 0), spray = createSpray(drift), sound = createSound(document.getElementById('sound'))
async function hire(name) {
  const { createVessel, framing } = await BOATS[name].fetch(), vessel = createVessel({ renderer, scene, light: LIGHT, drift, spray, sound })
  return { name, framing, vessel, helm: createHelmView(renderer.domElement, vessel.ship, framing.seat) }
}
async function fitOut({ vessel, framing }, progress) {
  const { hull, deck } = await vessel.load(progress)
  return createSea(hull, deck, LIGHT, vessel.washed, vessel.aboardWater.surface, framing.farthest)
}
let { name: berthed, framing, vessel, helm } = await hire(FIRST_HERE), { ship } = vessel, boat = ship.group, sea
const aboutShip = { velocity: drift, get heading() { return ship.heading }, get room() { return framing.room ?? 0 }, get iced() { return Boolean(framing.iced) }, get beam() { return framing.beam ?? this.room }, get keel() { return framing.keel ?? 3 }, get speed() { return Math.abs(ship.speed) }, get deep() { return ship.deep ?? 0 }, get aloft() { return Boolean(ship.aloft) } }
function frameBoat() {
  aimSun()
  controls.minDistance = framing.nearest
  controls.maxDistance = framing.farthest
  controls.target.copy(framing.target)
}
frameBoat()
const RISING = [6, 30]
function levelTarget() {
  if (!framing.farTarget) return
  const { y } = controls.target, wanted = lerp(framing.target.y, framing.farTarget.y, smoothstep(controls.getDistance(), ...RISING))
  controls.target.y = wanted
  camera.position.y += wanted - y
}
let chasing = false, steered = false, auto = true
function setAuto(on) {
  auto = on
  steering.forEach(b => b.setAttribute('aria-pressed', (b.value === 'auto') === on))
  document.body.classList.toggle('steering', !on)
  pad.release()
  if (on) return ship.holdCourse()
  if (!steered) chasing = true
  steered = true
  controls.autoRotate = false
}
steering.forEach(b => b.addEventListener('click', () => { setAuto(b.value === 'auto'); b.blur() }))
setAuto(true)

const under = document.getElementById('under')
let aboard = false
function setAboard(on) {
  aboard = on
  helm.setActive(on)
  controls.enabled = !on && castOff === 1
  under.style.opacity = 0
  lens?.dry()
  views.forEach(b => b.setAttribute('aria-pressed', (b.value === 'helm') === on))
  resize()
}
views.forEach(b => b.addEventListener('click', () => { setAboard(b.value === 'helm'); b.blur() }))
addEventListener('keydown', e => { if (e.code === 'Escape' && aboard) setAboard(false) })
addEventListener('keydown', e => {
  if (!sailing || e.metaKey || e.ctrlKey || e.altKey || !(e.code in HELM || e.code in THROTTLE)) return
  e.preventDefault()
  slider.blur()
  held.add(e.code)
  if (auto) setAuto(false)
})
addEventListener('keyup', e => held.delete(e.code))
addEventListener('blur', () => held.clear())
controls.addEventListener('start', () => {
  controls.autoRotate = false
  chasing = false
  vessel.lookAway?.()
})
const pressed = (keys, push) => clamp([...held].reduce((sum, code) => sum + (keys[code] ?? 0), push), -1, 1)

scene.add(vessel.root)
const spindrift = createSpindrift(spray, drift)
const rain = createRain(drift)
const pauseButton = document.getElementById('pause')
let paused = false
function setPaused(on) {
  paused = on
  sound.hold(on)
  pauseButton.setAttribute('aria-pressed', String(on))
  pauseButton.setAttribute('aria-label', on ? 'Play' : 'Pause')
}
pauseButton.addEventListener('click', () => { setPaused(!paused); pauseButton.blur() })
addEventListener('keydown', e => {
  if (!sailing || e.code !== 'Space' || e.repeat || e.target.closest?.('button')) return
  e.preventDefault()
  setPaused(!paused)
})
const picker = createPicker(document.getElementById('boats'), BOATS, FIRST_HERE, name => changeBoat(name))
const places = createPicker(document.getElementById('places'), PLACES, 'ocean', name => goTo(name))
let justChanged = false, changing = false, chosen = FIRST_HERE, onDrawn = null
const still = document.getElementById('still'), line = createLine(document.getElementById('changing')), nextFrame = () => new Promise(requestAnimationFrame)

function holdPicture() {
  const { domElement: seen } = renderer
  Object.assign(still, { width: seen.width, height: seen.height })
  still.getContext('2d').drawImage(seen, 0, 0)
  line.empty()
  document.body.classList.add('changing')
}

async function goTo(place) {
  if (place === 'ocean' || changing || onDrawn) return
  places.show(place)
  await new Promise(drawn => { onDrawn = drawn })
  crossTo(place, still, { boat: berthed, aboard, auto, force: slider.value, heard: sound.wanted })
}

function putAshore() {
  helm.setActive(false)
  helm.release()
  vessel.release?.()
  scene.remove(vessel.root, sea.mesh)
  clearTheCard(scene, renderer, [surroundings, surroundings.texture, beneath.uBeneath.value])
}

async function changeTo(name) {
  const { heading } = ship, { scale = 1 } = framing, seen = camera.position.clone().sub(controls.target), { zoom } = helm
  putAshore()
  const next = await hire(name)
  sea = await fitOut(next, () => {})
  ;({ name: berthed, framing, vessel, helm } = next)
  ;({ ship } = vessel)
  boat = ship.group
  vessel.embark(heading)
  vessel.settle?.()
  lastHeading = ship.heading
  scene.add(vessel.root, sea.mesh)
  frameBoat()
  leveling = false
  fitDepthDial()
  fitAction()
  camera.position.copy(controls.target).add(seen.multiplyScalar((framing.scale ?? 1) / scale))
  levelTarget()
  if (!aboard) glide.left = 1
  castOff = 1
  raised = 0
  chasing = false
  if (auto) ship.holdCourse()
  setAboard(aboard)
  helm.zoom = zoom
}

async function changeBoat(name) {
  chosen = name
  picker.show(name)
  if (changing || onDrawn || chosen === berthed) return
  await new Promise(drawn => { onDrawn = drawn })
  THREE.DefaultLoadingManager.onProgress = (_, loaded, total) => line.fill(0.9 * loaded / Math.max(total, 4))
  await nextFrame()
  await nextFrame()
  try {
    while (chosen !== berthed) await changeTo(chosen)
    await Promise.all([vessel.root, sea.mesh].map(part => renderer.compileAsync(part, camera, scene)))
  } catch (e) {
    return fail(e)
  }
  line.fill(1)
  justChanged = true
  changing = false
  sharpen()
  await nextFrame()
  await nextFrame()
  document.body.classList.remove('changing')
}
const again = document.getElementById('again'), fate = document.querySelector('#lost p'), GONE_UNDER = 2.5
const wentUnder = () => ship.sunk || ship.deep > GONE_UNDER || ship.levelAt && ship.y < ship.levelAt(0, 0) - GONE_UNDER
const howSheWasLost = () => vessel.fate ?? (wentUnder() ? 'You sank' : ship.over ? 'You capsized' : 'You were swamped')
again.addEventListener('click', () => { vessel.renew(); fitDepthDial(); again.blur() })
const action = document.getElementById('action')
function act() {
  if (sailing && !paused && !changing) vessel.action?.act()
}
action.addEventListener('click', () => { act(); action.blur() })
addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) act() })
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
fitAction()
const lightning = createLightning(sound.thunder)
const lens = createLens()
const waterline = createWaterline()
scene.add(shafts.mesh, spray.points, rain.lines, ...lens.meshes, waterline.mesh, ...lightning.objects)

document.body.classList.toggle('touch', touchFirst)
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('touch') }, true)

const SECONDS_TO_CAST_OFF = 3.2
const sailingView = new THREE.Spherical(), between = new THREE.Spherical()
const CLEAR_OF_THE_CONTROLS = 0.1
let sailing = false, castOff = 0
function compose() {
  const beside = 1 - smoothstep(castOff, 0, 1), upright = innerHeight > innerWidth
  camera.setViewOffset(innerWidth, innerHeight, upright ? 0 : -0.21 * innerWidth * beside, upright ? lerp(CLEAR_OF_THE_CONTROLS, -0.17, beside) * innerHeight : 0, innerWidth, innerHeight)
  camera.updateProjectionMatrix()
}
function approach(dt) {
  if (sailing) castOff = Math.min(castOff + dt / SECONDS_TO_CAST_OFF, 1)
  const k = smoothstep(castOff, 0, 1), far = Math.max(1, 0.75 / camera.aspect)
  sailingView.setFromVector3(point.copy(framing.outside).multiplyScalar(far).sub(controls.target))
  const title = (camera.aspect < 1 ? framing.uprightTitle : framing.title) ?? sailingView
  between.set(lerp(title.radius * far, sailingView.radius, k), lerp(title.phi, sailingView.phi, k), lerp(title.theta, sailingView.theta, k))
  camera.position.setFromSpherical(between).add(controls.target)
  compose()
  if (castOff === 1) controls.enabled = !aboard
}

const SHARPEST = 1.6
let sharpness = SHARPEST
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, sharpness))
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  compose()
  helm.frame(camera.aspect)
}

const SLOWEST_FRAME = 1 / 32, SLOWEST_ON_DESKTOP = 1 / 46, FRAMES_JUDGED = 60
let judged = 0, spent = 0
function sharpen() {
  if (touchFirst || sharpness === SHARPEST) return
  sharpness = SHARPEST
  judged = spent = 0
  resize()
}
slider.addEventListener('change', sharpen)
function keepUp(seconds) {
  const softest = touchFirst ? 1 : framing.softest ?? SHARPEST
  if (sharpness <= softest || seconds > 0.25) return
  spent += seconds
  if (++judged < FRAMES_JUDGED) return
  if (spent / judged > (touchFirst ? SLOWEST_FRAME : SLOWEST_ON_DESKTOP)) {
    sharpness = Math.max(softest, sharpness - 0.15)
    resize()
  }
  judged = spent = 0
}
addEventListener('resize', resize)
setAboard(false)

const point = new THREE.Vector3(), velocity = new THREE.Vector3()
function splashOf(at, heading, power) {
  const c = Math.cos(heading), s = Math.sin(heading)
  for (let i = 0; i < 300 * power; i++) {
    const turn = Math.random() * 2 * Math.PI, out = (0.3 + 1.9 * Math.random()) * Math.sqrt(power), forward = 1.2 * Math.random(), r = Math.random()
    velocity.set(Math.cos(turn) * out + forward * c - drift.x, (0.8 + 4.2 * Math.random() ** 1.4) * Math.sqrt(power), Math.sin(turn) * out - forward * s - drift.y)
    spray.emit(at, velocity, 0.6, r < 0.55 ? 'burst' : r < 0.62 ? 'mist' : 'drop')
  }
}

const lift = new THREE.Vector3(), astern = new THREE.Vector3()
let lastHeading = 0
function turnWithBoat(dt) {
  const turned = ship.heading - lastHeading
  lastHeading = ship.heading
  camera.position.applyAxisAngle(UP, turned)
  controls.target.applyAxisAngle(UP, turned)
  if (!chasing) return
  const k = 1 - Math.exp(-1.5 * dt)
  astern.copy(framing.astern).applyAxisAngle(UP, ship.heading)
  const distance = lerp(camera.position.length(), astern.length(), k)
  camera.position.lerp(astern, k).setLength(distance)
  controls.target.lerp(framing.asternTarget, k)
  if (camera.position.distanceTo(astern) < framing.arrived) chasing = false
}

const depthDial = document.getElementById('depth'), depthInput = depthDial.querySelector('input'), depthLabel = depthDial.querySelector('output')
const SHALLOWEST_CAMERA = 7, SHARKS_BELOW = 90, PITCH_DARK = 260
const ABOVE_WATER = -1
let leveling = false
const LOWEST_FLIGHT = 8
let flown = false
const inMetres = height => height ? `${Math.round(height)} m` : 'Surface'
function orderHeight() {
  const wanted = Number(depthInput.value)
  ship.order = wanted < LOWEST_FLIGHT ? 0 : wanted
  depthLabel.textContent = inMetres(ship.order)
}
function showHeight() {
  if (!framing.heights || flown) return
  depthInput.value = ship.order
  depthLabel.textContent = inMetres(ship.order)
}
depthInput.addEventListener('pointerdown', () => { flown = true })
for (const end of ['pointerup', 'pointercancel', 'change']) depthInput.addEventListener(end, () => { flown = false })
const ICE = [[0.03, 'Open water'], [0.35, 'Scattered floes'], [0.68, 'Drift ice'], [0.89, 'Pack ice'], [1, 'Solid ice']]
function orderIce() {
  const cover = Number(depthInput.value) / 100
  setIce(cover)
  depthLabel.textContent = ICE.find(([most]) => cover <= most)[1]
}
function orderDepth() {
  if (framing.iced) return orderIce()
  if (framing.heights) return orderHeight()
  const { periscope, shallowest = 0 } = framing.depths, wanted = Number(depthInput.value), order = wanted < Math.max(periscope * 0.4, shallowest * 0.5) ? 0 : wanted < periscope * 1.6 ? periscope : Math.max(wanted, shallowest)
  depthLabel.textContent = order === 0 ? 'Surface' : order === periscope ? 'Periscope' : `${Math.round(order)} m`
  if (order === ship.order) return
  leveling = !order !== !ship.order
  ship.order = order
}
depthInput.addEventListener('input', orderDepth)
for (const end of ['pointerup', 'change']) depthInput.addEventListener(end, () => {
  if (!framing.iced && (framing.heights || ship.order <= Math.max(framing.depths.periscope, framing.depths.shallowest ?? 0))) depthInput.value = ship.order
  depthInput.blur()
})
controls.addEventListener('start', () => { leveling = false })
function fitDepthDial() {
  document.body.classList.toggle('dives', Boolean(framing.depths))
  document.body.classList.toggle('flies', Boolean(framing.heights))
  document.body.classList.toggle('freezes', Boolean(framing.iced))
  if (framing.iced) {
    depthInput.max = 100
    depthInput.setAttribute('aria-label', 'Ice')
    depthInput.value = 100 * iced.cover
    return orderIce()
  }
  if (!framing.depths && !framing.heights) return
  depthInput.max = framing.depths?.deepest ?? framing.heights.highest
  depthInput.setAttribute('aria-label', framing.depths ? 'Depth' : 'Height')
  depthInput.value = 0
  depthLabel.textContent = 'Surface'
}
fitDepthDial()
function levelWithBoat(dt) {
  if (!leveling || aboard) return
  const { outside, target } = framing, offset = point.subVectors(camera.position, controls.target), distance = offset.length()
  const wanted = ship.order ? Math.min(0.16 * distance, ship.order - (framing.depths.camera ?? SHALLOWEST_CAMERA) - target.y) : (outside.y - target.y) / outside.distanceTo(target) * distance
  const tilt = Math.asin(clamp(offset.y / distance, -1, 1)), aim = Math.asin(clamp(wanted / distance, -1, 1)), next = tilt + (aim - tilt) * (1 - Math.exp(-0.9 * dt)), level = Math.hypot(offset.x, offset.z)
  offset.set(offset.x / level * Math.cos(next), Math.sin(next), offset.z / level * Math.cos(next)).multiplyScalar(distance)
  camera.position.copy(controls.target).add(offset)
  leveling = Math.abs(aim - next) > 0.004
}

let raised = 0
function seeOver(eye) {
  let wanted = eye.y
  const top = Math.max(boat.position.y, seenHeight(0, 0) - 0.3) + 0.9, margin = lerp(0.15, 0.7, Math.min(weather.gale, 1))
  for (let k = 0; k < 7; k++) {
    const f = k / 8, x = eye.x * (1 - f), z = eye.z * (1 - f)
    wanted = Math.max(wanted, (seenHeight(x, z) + margin * (1 - 0.6 * f) - f * top) / (1 - f))
  }
  const need = Math.min(wanted - eye.y, 9)
  raised = Math.max(need * 0.55, raised + (need - raised) * 0.12)
  return eye.y + raised * smoothstep(eye.y / Math.hypot(eye.x, eye.z), 0.12, 0.3)
}

const CLEAR_OF_THE_SEA = 9
const toShip = new THREE.Vector3(), toSight = new THREE.Vector3()
function watch({ at, hold, most }) {
  const share = most * smoothstep(hold, 0, 1), lifted = smoothstep(hold, 0, 1), surface = Math.max(seenHeight(camera.position.x, camera.position.z), 0)
  camera.position.y += lifted * Math.max(Math.min(at.y, surface + CLEAR_OF_THE_SEA) - camera.position.y, 0)
  toShip.copy(controls.target).add(lift).sub(camera.position).normalize()
  toSight.copy(at).sub(camera.position).normalize()
  camera.lookAt(toShip.lerp(toSight, share).add(camera.position))
}

const SWUNG_LOW = 1.47
const orbit = new THREE.Spherical()
function swingToward({ bearing }, dt) {
  const k = 1 - Math.exp(-1.1 * dt)
  orbit.setFromVector3(point.subVectors(camera.position, controls.target))
  const astray = Math.PI / 2 - (bearing + Math.PI + lerp(0.09, 0.42, smoothstep(camera.aspect, 0.5, 1.5))) - orbit.theta
  orbit.theta += k * Math.atan2(Math.sin(astray), Math.cos(astray))
  orbit.phi += k * (SWUNG_LOW - orbit.phi)
  camera.position.setFromSpherical(orbit).add(controls.target)
}

function tremble(eye, tremor) {
  const now = performance.now() / 1000, size = 0.017 * tremor
  eye.rotateX(size * (Math.sin(now * 47) + 0.7 * Math.sin(now * 71 + 1)))
  eye.rotateY(size * (Math.sin(now * 53 + 2) + 0.7 * Math.sin(now * 83)))
  eye.updateMatrixWorld()
}

function ride() {
  const { deep = 0 } = ship
  lift.copy(controls.target).applyAxisAngle(UP, -ship.heading).applyMatrix4(boat.matrix).sub(controls.target)
  lift.y += deep
  if (framing.overTheCrests) lift.y = Math.max(lift.y, seenHeight(0, 0) - 0.3)
  if (ship.foundering) lift.y = Math.max(lift.y, seenHeight(0, 0) - 1.5)
  const distance = camera.position.distanceTo(controls.target)
  lift.multiplyScalar(lerp(1, 0.3, smoothstep(distance, ...framing.riding)))
  const rest = camera.position.clone()
  lift.y -= deep
  camera.position.add(lift)
  camera.position.y = Math.max(camera.position.y, framing.lowest - deep)
  if (framing.overTheCrests) {
    camera.position.y = seeOver(camera.position)
    camera.lookAt(point.copy(controls.target).add(lift))
  }
  if (vessel.watched?.hold) watch(vessel.watched)
  if (vessel.tremor > 0.01) tremble(camera, vessel.tremor)
  camera.updateMatrixWorld()
  return () => { camera.position.copy(rest) }
}

const SECONDS_TO_GLIDE = 2.2
const glide = { left: 0, position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
const shown = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
function glideFromLastBoat(dt) {
  if (glide.left === 1) {
    glide.position.copy(shown.position)
    glide.quaternion.copy(shown.quaternion)
  }
  if (glide.left) {
    const k = smoothstep(glide.left, 0, 1)
    camera.position.lerp(glide.position, k)
    camera.quaternion.slerp(glide.quaternion, k)
    camera.position.y = Math.max(camera.position.y, seenHeight(camera.position.x, camera.position.z) + 0.25)
    camera.updateMatrixWorld()
    glide.left = Math.max(glide.left - dt / SECONDS_TO_GLIDE, 0)
  }
  shown.position.copy(camera.position)
  shown.quaternion.copy(camera.quaternion)
}

let swamped = false
function dive(aboardWater) {
  const depth = seenHeight(camera.position.x, camera.position.z) - camera.position.y
  murk.update(depth, framing.water)
  shafts.update(depth, camera)
  immersed.value = depth > 0
  waterline.hide()
  under.style.opacity = clamp(depth * 3, 0, 0.5) * (1 - sunlit())
  spray.points.visible = rain.lines.visible = depth < 0
  for (const mesh of aboardWater.meshes) mesh.material.visible = depth < 0
  if (depth > 0 !== swamped && Math.abs(depth) > 0.03) {
    swamped = depth > 0
    sound.splash(swamped ? 0.7 : 0.45)
  }
  return depth
}

/** how deep the eye is aboard; at periscope depth it still looks out above the sea */
const eyeDeep = () => framing.windowed ? Math.max(ship.deep, vessel.aboardWater.depthOver(helm.camera.position, vessel.model)) : Math.max((ship.deep ?? 0) - (framing.depths?.periscope ?? 0), 0)
const seesOut = () => !((ship.deep ?? 0) > PITCH_DARK)
function drawScene() {
  renderer.toneMappingExposure = vessel.exposure ?? 1
  sky.mesh.visible = seesOut() && !(aboard && framing.hatchShut)
  sea.mesh.visible = seesOut() && !(aboard && framing.shutIn)
  renderer.render(scene, aboard ? helm.camera : camera)
  glow()
  if (!onDrawn) return
  holdPicture()
  changing = true
  onDrawn()
  onDrawn = null
}

function fail(e) {
  document.getElementById('error').textContent = 'The boat could not be loaded. Reload the page to try again.'
  document.body.classList.add('stranded')
  console.error(e)
}

function arrive(setSail) {
  setSail(true)
  setAuto(arrival.auto)
  setAboard(arrival.aboard)
  sound.carryOn(arrival.heard)
  line.fill(1)
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('changing')))
}

async function start() {
  sea = await fitOut({ vessel, framing }, share => { (arrival ? line.fill : fill)(0.95 * share) })
  scene.add(sea.mesh)
  const shark = createShark(renderer, scene)
  const dolphins = createDolphins(renderer, scene, aboutShip, splashOf, sound.splash)
  const whale = createWhale(renderer, scene, aboutShip, spray, sound.splash)

  let t = 20, last = performance.now(), sunk = -1
  for (let i = 0; i < 600; i++) ship.step(t += 0.02, 0.02)
  vessel.settle?.()
  renderer.domElement.classList.add('ready')
  const setSail = atOnce => {
    sailing = true
    if (atOnce || matchMedia('(prefers-reduced-motion: reduce)').matches) castOff = 1
    approach(0)
  }
  if (arrival) arrive(setSail)
  else onSetSail(() => setSail(false))
  const advance = dt => {
    t += dt
    changeWeather(t, dt)
    lightning.update(dt, aboard ? helm.camera : camera, aboard ? eyeDeep() : sunk)
    ship.byHand = !auto
    ship.aboard = aboard
    vessel.advance(t, dt, auto ? ship.autopilot() : pressed(HELM, -pad.push.x), auto ? ship.cruise ?? 1 : pressed(THROTTLE, pad.push.y))
    if (!framing.makesItsOwnSpray) spindrift()
    if (sailing) {
      dolphins.update(dt, aboard ? helm.camera : camera)
      whale.update(dt, aboard ? helm.camera : camera)
    }
    spray.update(dt)
    sky.update(t)
    rain.snows = Boolean(framing.iced)
    rain.resize(renderer.domElement.height)
    rain.update(dt)
    sea.update(t, vessel.model, vessel.slam, ship.trail, ship.speed)
    turnWithBoat(dt)
    levelWithBoat(dt)
    showHeight()
    showReadiness()
    if (framing.sunFollows) {
      sun.target.position.y = framing.sunTarget + boat.position.y
      sun.position.copy(LIGHT).multiplyScalar(32).add(sun.target.position)
    }
    document.body.classList.toggle('wrecked', Boolean(vessel.wrecked))
    if (vessel.wrecked) fate.textContent = howSheWasLost()
  }
  if (['127.0.0.1', 'localhost'].includes(location.hostname)) window.storm = {
    boats: BOATS, changeBoat, renderer, weather, camera, controls, waterline, lens, dolphins, whale, setPaused, setAboard,
    get changing() { return changing },
    get ship() { return ship },
    get vessel() { return vessel },
    get helm() { return helm },
    get aboardWater() { return vessel.aboardWater },
    get now() {
      const eye = aboard ? helm.camera : camera, degrees = THREE.MathUtils.radToDeg
      return {
        time: t, paused, aboard, auto, force: weather.force, heel: degrees(ship.roll.value), heading: degrees(ship.heading), speed: ship.speed, buried: ship.buried, flood: ship.flood, slam: vessel.slam,
        eye: eye.position.toArray(), looking: eye.getWorldDirection(new THREE.Vector3()).toArray(),
        depth: vessel.aboardWater.depthOver(eye.position, vessel.model),
      }
    },
  }
  renderer.setAnimationLoop(now => {
    if (changing) return void (last = now)
    const { model, aboardWater } = vessel
    const dt = Math.min((now - last) / 1000, 0.05)
    keepUp((now - last) / 1000)
    last = now
    if (!paused || justChanged) advance(paused ? 1 / 60 : dt)
    justChanged = false
    if (castOff < 1) approach(dt)
    const turning = controls.autoRotate
    if (paused || castOff < 1) controls.autoRotate = false
    if (castOff === 1) levelTarget()
    if (framing.closest) controls.minDistance = framing.closest(point.subVectors(camera.position, controls.target).normalize())
    controls.maxPolarAngle = Math.max(LOWEST_TILT, Math.acos(clamp((framing.lowest - controls.target.y - (ship.aloft ? ship.height : 0)) / camera.position.distanceTo(controls.target), -0.7, 0)))
    if (vessel.watched?.swings && !aboard && !paused) swingToward(vessel.watched, dt)
    controls.update()
    camera.near = clamp(0.006 * camera.position.distanceTo(controls.target), 0.1, 2)
    camera.updateProjectionMatrix()
    controls.autoRotate = turning
    if (aboard) helm.update(dt, !paused)
    if (aboard && vessel.tremor > 0.01) tremble(helm.camera, vessel.tremor)
    const listener = aboard ? helm.camera : camera, depth = aboard ? aboardWater.depthOver(helm.camera.position, model) : sunk
    if (!paused) sound.update(t, { ship, slam: vessel.slam, pool: aboardWater.flow, camera: listener, aboard, depth, enclosed: vessel.enclosed })
    vessel.keepDry?.(shelter)
    shelter.uShelter.value.w = vessel.keepDry ? 1 : 0
    raiseBulwarks(ship.group, vessel.bulwarks)
    if (aboard) {
      if (framing.windowed && depth > 0 && depth < SHARKS_BELOW) shark.update(paused ? 0 : dt, depth, helm.camera)
      else shark.hide()
      murk.update(framing.windowed ? depth : ABOVE_WATER, framing.water)
      shafts.update(framing.windowed ? depth : ABOVE_WATER, helm.camera)
      immersed.value = depth > 0
      for (const mesh of aboardWater.meshes) mesh.material.visible = true
      spray.points.visible = rain.lines.visible = vessel.covered === undefined ? !framing.windowed || depth < 0 : vessel.covered < 0
      under.style.opacity = 0
      if (framing.windowed || framing.sealed) waterline.hide()
      else waterline.update(t, depth, helm.camera, model, aboardWater)
      if (framing.indoors) lens.dry()
      else lens.update(paused ? 0 : dt, depth, helm.camera, rain)
      spray.resize(renderer.domElement.height, helm.camera.fov)
      sky.mesh.visible = sea.mesh.visible = seesOut()
      vessel.sound(helm.camera)
      return drawScene()
    }
    spray.resize(renderer.domElement.height, camera.fov)
    const restore = ride()
    glideFromLastBoat(dt)
    sunk = dive(aboardWater)
    if (sunk < SHARKS_BELOW) shark.update(paused ? 0 : dt, sunk, camera)
    else shark.hide()
    lens.update(paused ? 0 : dt, sunk, camera)
    vessel.sound(camera)
    drawScene()
    restore()
  })
}

start().catch(fail)
