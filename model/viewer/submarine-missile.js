import * as THREE from 'three'
import { WATER, createGunSmoke } from './gun-smoke.js'
import { createDetonations } from './detonation.js'
import { hazed, seenHeight } from './sea.js'
import { HATCHES, TUBE, createHatches } from './submarine-hatch.js'
import { clang, ejection, hydraulics, rocket } from './submarine-sounds.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const LONG = 12.6, GIRTH = 1.02, GRAVITY = 9.8, STILL = matchMedia('(prefers-reduced-motion: reduce)').matches
const OPENS = [0.2, 2.9], EJECTS = 3.4, PUSH = 27, SHUTS_AFTER = 3.2, SHUTS_IN = 2.8, READY_AFTER = 75, COMES_DOWN = 16.5, ADMIRED = 50
const RISES = 15, LIGHTS_AT = 5, THRUST = [20, 46], TILTS = 0.95, LOST_AT = 3400, WATCHED = 6.2
const UP = new THREE.Vector3(0, 1, 0), between = (a, b) => a + (b - a) * Math.random()

function paintBody() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), g = canvas.getContext('2d'), band = (from, to, colour, start = 0, end = 1) => { g.fillStyle = colour; g.fillRect(1024 * start, 1024 * (1 - to), 1024 * (end - start), 1024 * (to - from)) }
  band(0, 1, '#d9d8d0')
  for (let i = 0; i < 260; i++) {
    const x = 1024 * Math.random(), y = 1024 * Math.random()
    g.fillStyle = `rgba(60,58,50,${0.05 * Math.random()})`
    g.fillRect(x, y, 2 + 5 * Math.random(), 40 + 260 * Math.random())
  }
  band(0, 0.05, '#17181a')
  band(0.375, 0.415, '#17181a')
  band(0.66, 0.69, '#17181a')
  for (let k = 0; k < 4; k++) {
    band(0.05, 0.16, '#17181a', k / 4, k / 4 + 0.125)
    band(0.69, 0.76, '#17181a', k / 4 + 0.125, k / 4 + 0.25)
  }
  band(0.352, 0.358, '#a3281c')
  band(0.80, 0.806, '#a3281c')
  g.strokeStyle = 'rgba(30,30,28,0.55)'
  g.lineWidth = 2
  for (const y of [0.05, 0.16, 0.375, 0.415, 0.55, 0.66, 0.69, 0.76]) { g.beginPath(); g.moveTo(0, 1024 * (1 - y)); g.lineTo(1024, 1024 * (1 - y)); g.stroke() }
  g.fillStyle = 'rgba(25,25,25,0.7)'
  for (const y of [0.056, 0.369, 0.421, 0.654, 0.697]) for (let x = 6; x < 1024; x += 21) g.fillRect(x, 1024 * (1 - y), 3, 3)
  return Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })
}

function buildMissile() {
  const group = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ map: paintBody(), roughness: 0.42 }), dark = new THREE.MeshStandardMaterial({ color: 0x1b1a19, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide }), wood = new THREE.MeshStandardMaterial({ color: 0xcfcec6, roughness: 0.38 })
  const add = (shape, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(shape, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  }
  const nose = Array.from({ length: 17 }, (_, k) => { const a = k / 16 * Math.PI / 2; return new THREE.Vector2(Math.max(GIRTH * Math.cos(a) ** 0.72, 0.001), 10.4 + 2.05 * Math.sin(a)) })
  add(new THREE.CylinderGeometry(GIRTH, GIRTH, 10.4, 64, 1, true).translate(0, 5.2, 0), skin)
  add(new THREE.LatheGeometry(nose, 64), wood)
  add(new THREE.LatheGeometry([[0, 0.35], [0.5, 0.3], [0.92, 0.02], [GIRTH, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 48), dark)
  add(new THREE.LatheGeometry([[0.30, 0.3], [0.33, 0.05], [0.52, -0.38], [0.66, -0.72], [0.62, -0.72], [0.28, 0.02]].map(([r, y]) => new THREE.Vector2(r, y)), 40), dark)
  add(new THREE.BoxGeometry(0.16, 9.2, 0.22).translate(0, 5.1, 0), wood, 0, 0, GIRTH)
  const spike = add(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 14).translate(0, 0.75, 0), dark, 0, 10.9, 0), disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.07, 24).translate(0, 1.5, 0), dark)
  spike.add(disc)
  return { group, spike, paints: [skin, wood], bare: [skin, wood].map(({ color }) => color.clone()) }
}

function buildFlame() {
  const uniforms = { uTime: { value: 0 }, uPower: { value: 0 } }, geometry = new THREE.PlaneGeometry(2, 1.25).translate(0, -0.375, 0)
  const mesh = new THREE.Mesh(geometry, hazed(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec2 vAt;
      void main() {
        vec3 root = modelMatrix[3].xyz, axis = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0)), eye = cameraPosition - root, side = normalize(cross(axis, eye) + 1e-4);
        vAt = vec2(position.x, -position.y);
        vec3 p = root + axis * position.y * 21.0 + side * position.x * 3.6;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uPower;
      varying vec2 vAt;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      void main() {
        float f = max(vAt.y, 0.0), lit = step(0.0, vAt.y), torn = noise(vec2(vAt.x * 3.0, f * 9.0 - uTime * 26.0)) * 0.6 + noise(vec2(vAt.x * 7.0, f * 21.0 - uTime * 44.0)) * 0.4;
        float wide = mix(0.15, 0.62, pow(f, 0.7)) * (0.8 + 0.4 * torn), r = abs(vAt.x) / wide, body = 1.0 - smoothstep(0.25, 1.0, r), core = 1.0 - smoothstep(0.0, 0.62, r + 0.9 * f);
        float fade = (1.0 - smoothstep(0.25, 1.0, f + 0.35 * (torn - 0.5))) * lit, off = length(vec2(vAt.x * 3.6, vAt.y * 21.0 - 1.2)), halo = exp(-0.95 * off) * (1.0 - smoothstep(2.4, 3.5, off));
        vec3 light = vec3(1.0, 0.46, 0.13) * body * fade * 1.5 + vec3(1.0, 0.88, 0.66) * core * fade * 3.2 + vec3(1.0, 0.62, 0.30) * halo;
        gl_FragColor = vec4(light * uPower, 1.0);
        #include <colorspace_fragment>
      }`,
  }), 'glow'))
  mesh.frustumCulled = false
  mesh.renderOrder = 3.1
  return { mesh, uniforms }
}

/** the light of the engine coming down through the surface, seen from under it */
function buildGlow() {
  const uniforms = { uPower: { value: 0 }, uTime: { value: 0 } }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(150, 150).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vAt; varying float vFar; void main() { vAt = uv * 2.0 - 1.0; vec4 p = modelViewMatrix * vec4(position, 1.0); vFar = length(p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: /* glsl */`
      uniform float uPower, uTime;
      varying vec2 vAt;
      varying float vFar;
      void main() {
        float r = length(vAt), ripple = sin(vAt.x * 41.0 + 2.0 * sin(vAt.y * 23.0 + uTime * 1.7)) * sin(vAt.y * 37.0 + 2.0 * sin(vAt.x * 19.0 - uTime * 2.1));
        float light = (exp(-60.0 * r * r) * 1.3 + 0.35 * exp(-7.0 * r * r)) * (0.75 + 0.45 * ripple) * (1.0 - smoothstep(0.8, 1.0, r));
        gl_FragColor = vec4(vec3(0.95, 0.66, 0.32) * max(light, 0.0) * uPower * exp(-vFar / 150.0), 1.0);
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  return { mesh, uniforms }
}

export function createLauncher({ ship, model, shell, drift, spray, sound, scene, bubble, light, renderer }) {
  const hatches = createHatches(shell), { group: missile, spike, paints, bare } = buildMissile(), flame = buildFlame(), glow = buildGlow(), smoke = createGunSmoke(drift, { count: 1500, pale: 1 }), glare = new THREE.PointLight(0xffb066, 0, 420, 1.6), sky = new THREE.Group()
  const at = new THREE.Vector3(), axis = new THREE.Vector3(), speed = new THREE.Vector3(), point = new THREE.Vector3(), blown = new THREE.Vector3(), tail = new THREE.Vector3(), last = new THREE.Vector3(), leaning = new THREE.Vector3()
  const detonations = createDetonations({ ship, drift, spray, bubble, sound, light, renderer }), yonder = new THREE.Vector3(), follows = new THREE.Vector3()
  const watched = { at: new THREE.Vector3(), hold: 0, most: 1, bearing: 0, swings: false }
  let clock = Infinity, hatch = HATCHES[0], racks = [...HATCHES], turning = 0, bound = null, travel = 0, afloat = 0, stage = 'racked', pushed = 0, burning = 0, wet = 0, broke = false, wasUnder = false, heardFrom = 100, wanted = false, drowned = false, sounded = {}
  missile.add(flame.mesh)
  flame.mesh.position.y = -0.7
  sky.add(missile, smoke.mesh, glare, glow.mesh, detonations.group)
  scene.add(sky)
  missile.visible = flame.mesh.visible = glow.mesh.visible = false

  const level = (x, z) => seenHeight(clamp(x, -900, 900), clamp(z, -900, 900))
  const once = (name, act) => { if (!sounded[name]) { sounded[name] = true; act() } }
  const near = from => clamp(from / Math.max(heardFrom, from), 0, 1)
  const many = (perSecond, dt) => Math.floor(perSecond * dt + Math.random())
  const place = () => {
    missile.position.copy(at)
    missile.quaternion.setFromUnitVectors(UP, axis)
  }

  function standInTube() {
    model.localToWorld(at.set(hatch.x, TUBE.deck - LONG - 0.55 + travel, hatch.z))
    axis.set(0, 1, 0).transformDirection(model.matrixWorld)
    place()
  }

  function gasFromTheTube(dt, strength) {
    model.localToWorld(point.set(hatch.x, TUBE.deck + 0.1, hatch.z))
    const under = point.y < level(point.x, point.z) - 0.4
    for (let n = many((under ? 620 : 170) * strength, dt); n > 0; n--) {
      const turn = 2 * Math.PI * Math.random(), r = 1.1 * Math.sqrt(Math.random()), out = between(0.5, 5)
      model.localToWorld(blown.set(hatch.x + r * Math.cos(turn), TUBE.deck + 0.1, hatch.z + r * Math.sin(turn)))
      speed.set(out * Math.cos(turn), between(5, 21), out * Math.sin(turn))
      if (under) bubble(blown, speed.add(leaning.set(drift.x, 0, drift.y)), between(0.5, 1.9), between(2.5, 6.5), 0.85, between(2.2, 5.5))
      else smoke.emit(blown, speed.set(speed.x * 1.4 - drift.x * 0.2, speed.y * 0.8, speed.z * 1.4 - drift.y * 0.2), { lasts: between(2.5, 5), size: 1, grows: between(2.5, 4.5), dense: between(0.4, 0.7), drag: 2.4 })
    }
  }

  function sheathe(dt) {
    for (let n = many(520, dt); n > 0; n--) {
      const turn = 2 * Math.PI * Math.random(), up = LONG * Math.random() ** 1.8, r = GIRTH * between(0.95, 1.5)
      blown.copy(at).addScaledVector(axis, up - 1.5).add(point.set(r * Math.cos(turn), 0, r * Math.sin(turn)))
      speed.set(1.6 * Math.cos(turn) + drift.x * 0.2, pushed * between(0.05, 0.75), 1.6 * Math.sin(turn) + drift.y * 0.2)
      bubble(blown, speed, between(0.25, 1.3), between(1.8, 5.5), between(0.45, 0.9), between(1.6, 4))
    }
  }

  function heave(x, z, strength, amount) {
    const y = level(x, z)
    for (let i = 0; i < amount; i++) {
      const turn = 2 * Math.PI * Math.random(), r = 4.2 * Math.sqrt(Math.random()), out = between(1, 6.5) * strength, kind = Math.random()
      point.set(x + r * Math.cos(turn), y + 0.3, z + r * Math.sin(turn))
      speed.set(Math.cos(turn) * out - drift.x, between(5, 17) * strength * (1.2 - 0.14 * r), Math.sin(turn) * out - drift.y)
      spray.emit(point, speed, 2.2, kind < 0.5 ? 'plume' : kind < 0.68 ? 'sheet' : kind < 0.8 ? 'smoke' : 'drop', kind < 0.8 ? between(1.6, 4) : 3)
    }
  }

  function burstOut() {
    const { x, z } = at
    heave(x, z, 1.25, 620)
    for (let i = 0; i < 46; i++) {
      const turn = 2 * Math.PI * Math.random(), high = Math.random(), out = between(1, 7) * (1.2 - high)
      point.set(x + Math.cos(turn), level(x, z), z + Math.sin(turn))
      smoke.emit(point, speed.set(Math.cos(turn) * out - drift.x, 5 + 14 * high, Math.sin(turn) * out - drift.y), { lasts: between(1.6, 3.2), size: between(0.8, 1.6), grows: between(1.6, 3.4), dense: 0.8, heat: WATER, falls: 1 })
    }
    sound.splash(1)
  }

  function shedWater(dt) {
    wet = Math.max(wet - dt / 2.6, 0)
    for (let n = many(420 * wet, dt); n > 0; n--) {
      const turn = 2 * Math.PI * Math.random()
      blown.copy(at).addScaledVector(axis, LONG * Math.random()).add(point.set(GIRTH * Math.cos(turn), 0, GIRTH * Math.sin(turn)))
      if (blown.y < level(blown.x, blown.z)) continue
      spray.emit(blown, speed.set(1.2 * Math.cos(turn) - drift.x * 0.2, pushed * 0.35, 1.2 * Math.sin(turn) - drift.y * 0.2), 0.7, Math.random() < 0.4 ? 'sheet' : 'drop', between(1.4, 2.6))
    }
  }

  function exhaust(dt) {
    const gone = last.distanceTo(tail), puffs = clamp(Math.ceil(gone / 2.4), 1, 4)
    for (let k = 0; k < puffs; k++) {
      blown.lerpVectors(last, tail, (k + Math.random()) / puffs).addScaledVector(axis, -between(3, 9))
      speed.copy(axis).multiplyScalar(-between(18, 46)).add(point.set(between(-3, 3), between(-2, 2), between(-3, 3)))
      smoke.emit(blown, speed, { lasts: between(9, 14), size: between(1.3, 2.2), grows: between(4.5, 8), dense: between(0.75, 0.95), heat: between(0.55, 0.9), cools: between(6, 10), drag: 3.2 })
    }
    last.copy(tail)
    const high = tail.y - level(tail.x, tail.z)
    if (high > 60) return
    const strength = 1 - high / 60
    for (let n = many(520 * strength, dt); n > 0; n--) {
      const turn = 2 * Math.PI * Math.random(), r = between(1, 9), out = between(10, 34) * strength
      point.set(tail.x + r * Math.cos(turn), 0, tail.z + r * Math.sin(turn))
      point.y = level(point.x, point.z) + 0.3
      spray.emit(point, speed.set(Math.cos(turn) * out - drift.x, between(1, 7), Math.sin(turn) * out - drift.y), 2.4, Math.random() < 0.6 ? 'smoke' : 'plume', between(2.2, 5))
    }
    for (let n = many(34 * strength, dt); n > 0; n--) {
      const turn = 2 * Math.PI * Math.random(), out = between(12, 30)
      point.set(tail.x, level(tail.x, tail.z) + 1.5, tail.z)
      smoke.emit(point, speed.set(Math.cos(turn) * out - drift.x, between(0.5, 5), Math.sin(turn) * out - drift.y), { lasts: between(6, 10), size: 2, grows: between(5, 9), dense: 0.7, heat: 0.3, cools: 7, drag: 1.7 })
    }
  }

  function fly(dt) {
    const under = at.y + 0.4 * LONG < level(at.x, at.z), nose = at.y + LONG > level(at.x, at.z)
    if (stage === 'rising') {
      afloat += dt
      const left = 1 - Math.exp(-0.8 * afloat)
      at.x -= drift.x * left * dt
      at.z -= drift.y * left * dt
      pushed = under ? damp(pushed, RISES, 0.9, dt) : pushed - GRAVITY * dt
      axis.lerp(UP, 1 - Math.exp(-1.2 * dt)).normalize()
      if (under) sheathe(dt)
      if (at.y > level(at.x, at.z) + LIGHTS_AT || !under && pushed < 1.5) {
        stage = 'burning'
        burning = 0
        last.copy(at)
        sound.boom('ejection', { level: 1.5 * near(150), rate: 1.7, cutoff: 9000 })
      }
    } else {
      burning += dt
      pushed += (lerp(...THRUST, smoothstep(burning, 0, 7)) * smoothstep(burning, 0, 0.35) - GRAVITY * axis.y) * dt
      const tilt = TILTS * smoothstep(burning, 1.2, 13)
      axis.set(Math.cos(ship.heading) * Math.sin(tilt), Math.cos(tilt), -Math.sin(ship.heading) * Math.sin(tilt))
    }
    if (nose && !broke) {
      broke = true
      if (wasUnder) {
        wet = 1
        burstOut()
      }
    }
    if (broke && wasUnder && stage === 'rising' && at.y < level(at.x, at.z) + 1) heave(at.x, at.z, 0.8, many(420, dt))
    at.addScaledVector(axis, pushed * dt)
    if (stage === 'burning') {
      at.x -= drift.x * dt
      at.z -= drift.y * dt
    }
    if (wet) shedWater(dt)
    place()
    tail.copy(at).addScaledVector(axis, -0.7)
    if (stage === 'burning') exhaust(dt)
    if (at.length() > LOST_AT) stage = 'gone'
  }

  function shine(t) {
    const lit = stage === 'burning' ? smoothstep(burning, 0, 0.18) : 0, flicker = 0.88 + 0.12 * Math.sin(t * 71) * Math.sin(t * 43)
    flame.mesh.visible = lit > 0
    flame.uniforms.uPower.value = lit * flicker
    flame.uniforms.uTime.value = glow.uniforms.uTime.value = t
    glare.intensity = 16000 * lit * flicker * (drowned ? 0.12 : 1)
    glare.position.copy(tail).addScaledVector(axis, -5)
    const high = Math.max(tail.y, 0)
    glow.uniforms.uPower.value = lit * flicker / (1 + (high / 55) ** 2)
    glow.mesh.position.set(tail.x, -1.2, tail.z)
    spike.position.y = 10.9 + 1.5 * smoothstep(burning, 0.3, 0.6) * (stage === 'burning' ? 1 : 0)
    const deep = Math.max(level(at.x, at.z) - at.y - 0.5 * LONG, 0)
    paints.forEach((paint, i) => paint.color.copy(bare[i]).multiply(leaning.set(Math.exp(-deep / 14), Math.exp(-deep / 45), Math.exp(-deep / 55))))
    return lit
  }

  function look(dt) {
    const below = smoothstep(ship.under, 0.1, 0.6)
    if (clock > COMES_DOWN + lerp(ADMIRED, 38, below)) wanted = false
    watched.hold = clamp(watched.hold + (wanted ? dt / 1.3 : -dt / 2.6), 0, 1)
    turning = clamp(turning + (burning > WATCHED ? dt / 3.5 : 0), 0, 1)
    if (stage !== 'gone' && stage !== 'racked') follows.copy(at).addScaledVector(axis, 0.45 * LONG)
    if (!bound) return
    bound.x -= drift.x * dt
    bound.z -= drift.y * dt
    const share = smoothstep(turning, 0, 1)
    yonder.set(bound.x, 0, bound.z).normalize().multiplyScalar(1000).setY(detonations.seemsAs * lerp(130, 600, 1 - Math.exp(-Math.max(clock - COMES_DOWN, 0) / 22)))
    watched.at.copy(follows)
    if (share) watched.at.setLength(lerp(follows.length(), 1000, share)).lerp(yonder, share)
    watched.most = lerp(1, lerp(lerp(0.45, 0.70, smoothstep(clock, COMES_DOWN + 5, COMES_DOWN + 26)), 1, below), share)
    watched.bearing = Math.atan2(bound.z, bound.x)
    watched.swings = wanted && turning > 0
  }

  function load(dt) {
    const opened = smoothstep(clock, ...OPENS), shutting = smoothstep(clock, EJECTS + SHUTS_AFTER, EJECTS + SHUTS_AFTER + SHUTS_IN)
    hatches.open(hatch, clock < EJECTS + SHUTS_AFTER + SHUTS_IN ? Math.max(opened * (1 - shutting), 1e-4) : 0)
    const swinging = clock > OPENS[0] && clock < OPENS[1] || shutting > 0 && shutting < 1
    sound.motor('hydraulics', hydraulics, swinging ? 0.30 * near(70) : 0, 1, 2600)
    if (clock > OPENS[0]) once('unlatch', () => sound.chime('clang', clang, 0.5 * near(80), 2400))
    if (shutting >= 1) once('latch', () => sound.chime('clang', clang, 0.6 * near(80), 1800))
  }

  function eject(dt) {
    once('blow', () => {
      stage = 'leaving'
      wanted = !STILL
      sound.boom('ejection', { level: 2.2 * near(120), rate: 1, cutoff: 12000 })
      ship.heave.speed -= 0.55
      ship.roll.speed += 0.035 * Math.sign(hatch.z)
      ship.pitch.speed += 0.012 * Math.sign(-hatch.x)
    })
    pushed += PUSH * dt
    travel += pushed * dt
    standInTube()
    wasUnder = at.y + LONG < level(at.x, at.z)
    if (travel < LONG) return
    stage = 'rising'
    broke = !wasUnder
  }

  function clear() {
    clock = Infinity
    stage = 'racked'
    wanted = watched.swings = false
    watched.hold = turning = burning = travel = pushed = afloat = 0
    missile.visible = flame.mesh.visible = glow.mesh.visible = false
    glare.intensity = 0
    smoke.clear()
    hatches.open(hatch, 0)
  }
  clear()
  const renew = () => {
    clear()
    detonations.clear()
    racks = [...HATCHES]
    bound = null
  }

  return {
    hatches: hatches.group, watched,
    lookAway() { wanted = watched.swings = false },
    get exposure() { return 1 + detonations.dazzle },
    get tremor() { return detonations.tremor },
    action: {
      label: 'Fire',
      get left() { return racks.length },
      get readiness() { return !racks.length ? 0 : clock === Infinity ? 1 : clamp(clock / READY_AFTER, 0, 1) },
      act() {
        if (this.readiness < 1) return
        const held = watched.hold
        clear()
        watched.hold = held
        wanted = held > 0
        hatch = racks.splice(Math.floor(Math.random() * racks.length), 1)[0]
        clock = 0
        bound = detonations.aim(ship.heading)
        detonations.expect(bound, COMES_DOWN)
        broke = false
        sounded = {}
        missile.visible = true
      },
    },
    see(camera, isDrowned) {
      drowned = isDrowned
      detonations.see(drowned, camera)
      smoke.mesh.visible = !drowned
      glow.mesh.visible = drowned && stage === 'burning'
      heardFrom = stage === 'racked' || stage === 'gone' ? camera.position.distanceTo(ship.group.position) : Math.min(camera.position.distanceTo(at), 2500)
    },
    advance(t, dt) {
      sound.prepared('ejection', ejection)
      clock += dt
      smoke.advance(dt)
      detonations.advance(t, dt)
      if (clock !== Infinity) load(dt)
      if (stage === 'racked' && clock < EJECTS) standInTube()
      else if (clock !== Infinity && (stage === 'racked' || stage === 'leaving')) eject(dt)
      else if (stage === 'rising' || stage === 'burning') fly(dt)
      if (clock > EJECTS && clock < EJECTS + 2.4) gasFromTheTube(dt, (1 - (clock - EJECTS) / 2.4) ** 1.5)
      missile.visible = clock !== Infinity && stage !== 'gone'
      const lit = shine(t)
      sound.motor('rocket', rocket, lit * 1.5 * clamp(170 / Math.max(heardFrom, 60), 0.03, 1.4), 0.9 + 0.25 * near(200), clamp(900000 / Math.max(heardFrom, 60), 500, 9000))
      look(dt)
    },
    renew,
    release() {
      renew()
      detonations.release()
      scene.remove(sky)
      sound.motor('rocket', rocket, 0, 1, 1000)
      sound.motor('hydraulics', hydraulics, 0, 1, 1000)
    },
  }
}
