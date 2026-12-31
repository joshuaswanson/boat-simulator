import * as THREE from 'three'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const EYE = new THREE.Vector3(-4.02, 2.20, 0.30)
const FIELD = 74
const NARROWEST = 54
const WIDEST = 96
const STEADYING = 0.4
const NECK = { stiffness: 70, damping: 9, reach: 0.13, tucked: 0.04 }
const FREE = { yaw: 0, pitch: 0, holds: 0, braced: 0 }, STEEPEST = 1.45
const SECONDS_TO_SWITCH = 2.5
const ROUND_THE_SHEET = 0.32
const LOOK_AHEAD = -0.24

const RADIANS = Math.PI / 180
export const fieldFor = aspect => clamp(2 * Math.atan(Math.tan(NARROWEST * RADIANS / 2) / aspect) / RADIANS, FIELD, WIDEST)

export function createHelmView(canvas, ship, { eye = EYE, roundTheSheet = ROUND_THE_SHEET, lookAhead = LOOK_AHEAD, steadying = STEADYING, facing = 0, guide = FREE } = {}) {
  const camera = new THREE.PerspectiveCamera(FIELD, 1, 0.04, 4000)
  const level = new THREE.Quaternion(), look = new THREE.Quaternion(), angles = new THREE.Euler(0, 0, 0, 'YXZ')
  const drags = new Map(), socket = new THREE.Vector3(), before = new THREE.Vector3(), velocity = new THREE.Vector3(), jolt = new THREE.Vector3(), head = new THREE.Vector3(), headSpeed = new THREE.Vector3()
  let settled = false, clock = 0, seat = 1, berth = 1, waiting = 0

  function chooseSide(dt) {
    waiting = ship.tack === seat ? 0 : waiting + dt
    if (waiting > SECONDS_TO_SWITCH) seat = ship.tack
    berth += clamp(seat - berth, -1.6 * dt, 1.6 * dt)
  }

  function throwHead(dt) {
    velocity.subVectors(socket, before).divideScalar(dt)
    before.copy(socket)
    if (settled) headSpeed.addScaledVector(jolt.subVectors(jolt, velocity).clampLength(0, 1.5), 0.55)
    settled = true
    jolt.copy(velocity)
    headSpeed.addScaledVector(head, -NECK.stiffness * dt).multiplyScalar(Math.exp(-NECK.damping * dt))
    head.addScaledVector(headSpeed, dt).clampLength(0, lerp(NECK.reach, NECK.tucked, Math.max(guide.holds, guide.braced)))
  }

  let active = false, yaw = 0, pitch = lookAhead, shownYaw = 0, shownPitch = lookAhead

  function lookWhereLed(dt) {
    if (!guide.holds) return
    const ahead = 2 * Math.PI * Math.round(yaw / (2 * Math.PI)), follows = 1 - Math.exp(-2.2 * guide.holds * dt)
    yaw += (ahead - yaw) * follows
    pitch += (lookAhead - pitch) * follows
  }

  let zoom = 1
  function setZoom(wanted) {
    const field = fieldFor(camera.aspect)
    zoom = clamp(wanted, 22 / field, Math.max(85, field) / field)
    camera.fov = field * zoom
    camera.updateProjectionMatrix()
  }
  const leaving = new AbortController(), until = { signal: leaving.signal }
  const spread = () => {
    const [a, b] = drags.values()
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }

  canvas.addEventListener('pointerdown', e => {
    if (!active) return
    canvas.setPointerCapture(e.pointerId)
    drags.set(e.pointerId, [e.clientX, e.clientY])
  }, until)
  canvas.addEventListener('pointermove', e => {
    const from = drags.get(e.pointerId)
    if (!active || !from) return
    const perPixel = camera.fov * Math.PI / 180 / innerHeight / drags.size
    yaw += (e.clientX - from[0]) * perPixel
    pitch = clamp(pitch + (e.clientY - from[1]) * perPixel, -1.35, 1.35)
    const apart = drags.size === 2 && spread()
    drags.set(e.pointerId, [e.clientX, e.clientY])
    if (apart) setZoom(zoom * apart / Math.max(spread(), 1))
  }, until)
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, e => drags.delete(e.pointerId), until)
  canvas.addEventListener('wheel', e => {
    if (!active) return
    e.preventDefault()
    setZoom(zoom * Math.exp(clamp(e.deltaY, -60, 60) * 0.0025))
  }, { passive: false, ...until })

  return {
    camera,
    release: () => leaving.abort(),
    get zoom() { return zoom },
    set zoom(wanted) { setZoom(wanted) },
    setActive(on) {
      active = on
      drags.clear()
      settled = false
      seat = berth = ship.tack
      waiting = 0
      head.set(0, 0, 0)
      headSpeed.set(0, 0, 0)
      yaw = shownYaw = 0
      pitch = shownPitch = lookAhead
      setZoom(1)
    },
    frame(aspect) {
      camera.aspect = aspect
      setZoom(zoom)
    },
    update(dt, moving) {
      const ease = 1 - Math.exp(-18 * dt)
      if (!drags.size) lookWhereLed(dt)
      shownYaw += (yaw - shownYaw) * ease
      shownPitch += (pitch - shownPitch) * ease
      if (moving) chooseSide(dt)
      ship.group.localToWorld(socket.set(eye.x + roundTheSheet * (1 - berth ** 4), eye.y, -eye.z * berth))
      if (moving) throwHead(dt)
      camera.position.addVectors(socket, head)
      if (moving) clock += dt
      const buffet = 0.007 * ship.wild * (0.4 + ship.blast)
      level.setFromEuler(angles.set(0, ship.group.rotation.y, 0))
      look.setFromEuler(angles.set(clamp(shownPitch + guide.pitch, -STEEPEST, STEEPEST) + head.y * 0.25 + buffet * Math.sin(clock * 23), facing + shownYaw + guide.yaw - Math.PI / 2 + buffet * Math.sin(clock * 17 + 1), buffet * Math.sin(clock * 19 + 2)))
      camera.quaternion.setFromRotationMatrix(ship.group.matrixWorld).slerp(level, lerp(steadying, 0.1, ship.wild) * (1 - smoothstep(Math.abs(ship.roll.value), 0.7, 1.5))).multiply(look)
      camera.updateMatrixWorld()
    },
  }
}
