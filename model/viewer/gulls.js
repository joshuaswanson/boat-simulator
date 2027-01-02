import * as THREE from 'three'
import { WIND, seenHeight, weather } from './sea.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const HALF_SPAN = 0.70, STEERS = 8, FASTEST = 9, LEAVES_AT = [7.5, 10], RESTLESS_FROM = 5.5, LANDS_WITHIN = 0.35
const WHITE = [0.86, 0.87, 0.86], GREY = [0.36, 0.39, 0.42], BLACK = [0.025, 0.025, 0.028], YELLOW = [0.75, 0.42, 0.03], PINK = [0.55, 0.26, 0.20]

/** a herring gull a little over half a metre long, with `wing` holding how far out along the spread wing and how far back across it each point lies */
function gull() {
  const position = [], normal = [], color = [], wing = [], index = []
  const add = (p, n, c, w = 0, back = 0) => { position.push(...p); normal.push(...n); color.push(...c); wing.push(w, back); return position.length / 3 - 1 }
  const spindle = (points, sides, paint) => {
    const first = position.length / 3
    points.forEach(([x, y, r]) => { for (let k = 0; k < sides; k++) { const a = 2 * Math.PI * k / sides, c = Math.cos(a), s = Math.sin(a); add([x, y + r * s, r * 0.92 * c], [0, s, c], paint(x, s)) } })
    for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < sides; k++) { const a = first + i * sides + k, b = first + i * sides + (k + 1) % sides; index.push(a, a + sides, b, b, a + sides, b + sides) }
  }
  spindle([[-0.27, 0.012, 0.004], [-0.22, 0.006, 0.030], [-0.12, -0.004, 0.066], [0, -0.010, 0.082], [0.10, 0.0, 0.074], [0.16, 0.018, 0.052], [0.20, 0.036, 0.046], [0.235, 0.044, 0.044], [0.265, 0.040, 0.030], [0.278, 0.034, 0.012]], 12, (x, up) => up > 0.55 && x < 0.08 && x > -0.2 ? GREY : WHITE)
  spindle([[0.268, 0.034, 0.013], [0.305, 0.030, 0.010], [0.325, 0.022, 0.006], [0.333, 0.014, 0.001]], 6, () => YELLOW)
  for (const side of [-1, 1]) { const first = position.length / 3; for (const [x, y] of [[0.250, 0.060], [0.242, 0.054], [0.250, 0.048], [0.258, 0.054]]) add([x, y, side * 0.0425], [0, 0, side], BLACK); index.push(first, first + 1, first + 2, first, first + 2, first + 3) }
  for (const [up, paint] of [[1, WHITE], [-1, WHITE]]) {
    const first = position.length / 3
    for (let i = 0; i <= 3; i++) for (let k = -3; k <= 3; k++) add([-0.18 - 0.055 * i, 0.012 + 0.003 * up, k * (0.012 + 0.012 * i)], [0, up, 0], paint)
    for (let i = 0; i < 3; i++) for (let k = 0; k < 6; k++) { const a = first + i * 7 + k; index.push(...up > 0 ? [a, a + 1, a + 7, a + 1, a + 8, a + 7] : [a, a + 7, a + 1, a + 1, a + 7, a + 8]) }
  }
  const SPAN = 16, CHORD = 5
  for (const side of [-1, 1]) for (const up of [1, -1]) {
    const first = position.length / 3
    for (let i = 0; i <= SPAN; i++) for (let j = 0; j <= CHORD; j++) {
      const s = i / SPAN, t = j / CHORD, front = 0.085 + 0.075 * Math.sin(Math.PI * Math.min(s / 0.8, 1)) - 0.20 * s ** 2.4, wide = 0.175 * (1 - s ** 3.2) ** 0.8 * (1 - 0.18 * s) + 0.004
      const paint = s > 0.80 ? s > 0.90 && s < 0.945 ? WHITE : BLACK : t > 0.82 || up < 0 ? WHITE : GREY
      add([front - wide * t, 0.028 + 0.020 * Math.sin(Math.PI * t) * (1 - s) + 0.004 * up, side * (0.03 + s * HALF_SPAN)], [0, up, 0], paint, side * (s + 0.001), t)
    }
    for (let i = 0; i < SPAN; i++) for (let j = 0; j < CHORD; j++) { const a = first + i * (CHORD + 1) + j, b = a + CHORD + 1; index.push(...side * up > 0 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1]) }
  }
  for (const side of [-1, 1]) {
    const first = position.length / 3
    for (const y of [-0.05, -0.155]) for (let k = 0; k < 4; k++) add([0.005 + 0.005 * Math.cos(k * Math.PI / 2), y, side * 0.032 + 0.005 * Math.sin(k * Math.PI / 2)], [Math.cos(k * Math.PI / 2), 0, Math.sin(k * Math.PI / 2)], PINK, 9)
    for (let k = 0; k < 4; k++) { const a = first + k, b = first + (k + 1) % 4; index.push(a, b, a + 4, b, b + 4, a + 4) }
  }
  const made = new THREE.InstancedBufferGeometry()
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['color', color, 3], ['wing', wing, 2]]) made.setAttribute(name, new THREE.Float32BufferAttribute(list, size))
  made.setIndex(index)
  return made
}

export function createGulls(count, perches, ship, drift) {
  const geometry = gull(), beat = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })
  geometry.setAttribute('beat', beat)
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 wing;\nattribute vec4 beat;').replace('#include <beginnormal_vertex>', /* glsl */`
      float out_ = abs(wing.x), side_ = sign(wing.x), folded = beat.z, round_ = mix(mix(1.85, 0.20, wing.y), mix(0.95, 0.55, wing.y), out_ * out_);
      vec3 objectNormal = normal;
      if (out_ > 0.0 && out_ < 5.0) objectNormal = normalize(mix(normal, normal.y * vec3(0.0, cos(round_), side_ * sin(round_)), folded));`).replace('#include <begin_vertex>', /* glsl */`
      #include <begin_vertex>
      if (out_ == 0.0 && position.x < -0.17) transformed.z *= mix(1.0, 0.34, folded);
      if (out_ > 5.0) transformed.y = mix(-0.05, transformed.y, folded);
      else if (out_ > 0.0) {
        float hand = max(out_ - 0.42, 0.0);
        vec3 spread = transformed;
        float back_ = 0.125 - 0.40 * out_ - 0.05 * wing.y * (1.0 - out_), girth = 0.006 + 0.086 * smoothstep(-0.34, 0.0, back_) * (1.0 - 0.35 * smoothstep(0.04, 0.14, back_)) + 0.002 * normal.y;
        vec3 shut = vec3(back_, 0.002 + 0.012 * out_ + girth * cos(round_), side_ * girth * 0.95 * sin(round_));
        spread.y += ${HALF_SPAN.toFixed(2)} * (sin(beat.x) * out_ + 1.15 * sin(beat.y) * hand);
        spread.z -= side_ * ${HALF_SPAN.toFixed(2)} * (0.42 * beat.x * beat.x * out_ + 0.5 * beat.y * beat.y * hand);
        spread.x -= 0.10 * abs(beat.y) * hand;
        transformed = mix(spread, shut, folded);
      }`)
  }
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.frustumCulled = false
  const free = new Set(perches.map((_, i) => i)), birds = Array.from({ length: count }, (_, i) => ({ at: new THREE.Vector3(), speed: new THREE.Vector3(), own: Array.from({ length: 6 }, Math.random), phase: 6.28 * Math.random(), flap: 1, bank: 0, yaw: 0, tilt: 0, folded: 0, perch: i < perches.length - 1 ? i : -1, seated: i < perches.length - 1, bored: 15 + 60 * Math.random(), gone: 0 }))
  for (const bird of birds) if (bird.seated) free.delete(bird.perch)
  const wanted = new THREE.Vector3(), push = new THREE.Vector3(), turn = new THREE.Quaternion(), lean = new THREE.Euler(0, 0, 0, 'YZX'), one = new THREE.Vector3(1, 1, 1), matrix = new THREE.Matrix4(), offset = new THREE.Vector3(0, 0.155, 0)

  const leave = bird => {
    if (bird.perch >= 0) free.add(bird.perch)
    Object.assign(bird, { perch: -1, seated: false, bored: 25 + 90 * Math.random() })
    bird.speed.set(0, 1.6, 0)
  }

  /** each bird quarters its own loop over the wake, or makes for the perch it has picked */
  function aim(bird, t) {
    const { own: [a, b, c, d, e, f] } = bird
    if (bird.perch >= 0) return ship.group.localToWorld(wanted.copy(perches[bird.perch])).add(offset)
    const heading = ship.heading, along = lerp(-13, -3, a) + (6 + 6 * b) * Math.sin(t * lerp(0.16, 0.34, c) + 6.28 * d), across = (4 + 7 * e) * Math.sin(t * lerp(0.20, 0.42, f) + 6.28 * a), high = 7.5 + 4.5 * b + 2.2 * Math.sin(t * lerp(0.25, 0.5, d) + 6.28 * c)
    wanted.set(along * Math.cos(heading) + across * Math.sin(heading), high + 0.5 * ship.group.position.y, across * Math.cos(heading) - along * Math.sin(heading))
    return bird.gone ? wanted.addScaledVector(push.set(WIND.x, 0.35, WIND.y), 26 * bird.gone) : wanted
  }

  function fly(bird, t, dt, storm) {
    bird.gone = storm > bird.own[4] ? bird.gone + dt : Math.max(bird.gone - 2 * dt, 0)
    const { at, speed } = bird, target = aim(bird, t), landing = bird.perch >= 0
    push.subVectors(target, at)
    const far = push.length()
    if (landing && far < LANDS_WITHIN) return void (bird.seated = true)
    push.multiplyScalar(landing ? Math.min(1.5, 5 / Math.max(far, 0.1)) : 0.75).clampLength(0, FASTEST).sub(speed)
    const effort = push.multiplyScalar(1.7).clampLength(0, STEERS)
    speed.addScaledVector(effort, dt)
    at.addScaledVector(speed, dt)
    at.y = Math.max(at.y, seenHeight(at.x, at.z) + 0.7)
    const airX = speed.x + drift.x - WIND.x * weather.wind * 0.75, airZ = speed.z + drift.y - WIND.y * weather.wind * 0.75, pace = Math.hypot(airX, airZ), yaw = pace > 0.6 ? Math.atan2(-airZ, airX) : bird.yaw
    bird.yaw += Math.atan2(Math.sin(yaw - bird.yaw), Math.cos(yaw - bird.yaw)) * (1 - Math.exp(-3.5 * dt))
    const sideways = effort.x * Math.sin(bird.yaw) + effort.z * Math.cos(bird.yaw)
    bird.bank = damp(bird.bank, clamp(sideways * 0.13, -0.9, 0.9), 4, dt)
    bird.tilt = damp(bird.tilt, clamp(speed.y * 0.10, -0.45, 0.45) + (landing && far < 3 ? 0.4 : 0), 4, dt)
    const working = clamp(0.35 * speed.y + 0.12 * effort.y + 1 - pace / 10 + (landing ? 0.5 : 0) + 0.7 * Math.max(Math.sin(t * 0.6 + 6.28 * bird.own[2]), 0) - 0.2, 0, 1)
    bird.flap = damp(bird.flap, working, 3, dt)
  }

  function advance(t, dt) {
    const storm = smoothstep(weather.force, ...LEAVES_AT)
    birds.forEach((bird, i) => {
      bird.bored -= dt
      if (bird.seated) {
        bird.at.copy(aim(bird, t))
        bird.yaw = ship.heading + (bird.own[1] - 0.5) * 2.4 + 0.25 * Math.round(Math.sin(t * 0.3 + 6.28 * bird.own[3]))
        bird.bank = ship.group.rotation.x * 0.3
        bird.tilt = 0.10
        bird.flap = 0
        if (bird.bored < 0 || weather.force > RESTLESS_FROM + bird.own[2] || ship.group.matrixWorld.elements[5] < 0.9 || ship.foundering) leave(bird)
      } else {
        fly(bird, t, dt, Math.max(storm, ship.deep > 6 ? 1 : 0))
        if (bird.perch >= 0 && (weather.force > RESTLESS_FROM || ship.foundering)) leave(bird)
        else if (bird.bored < 0 && free.size && weather.force < RESTLESS_FROM - 0.5 && !ship.foundering) {
          bird.perch = [...free][Math.floor(Math.random() * free.size)]
          free.delete(bird.perch)
          bird.bored = 40 + 80 * Math.random()
        }
      }
      bird.folded = damp(bird.folded, bird.seated ? 1 : 0, 5, dt)
      bird.phase += (14 + 7 * bird.flap) * dt * (0.25 + 0.75 * bird.flap)
      const sweep = 0.12 + 0.62 * bird.flap
      beat.setXYZW(i, 0.13 + sweep * Math.sin(bird.phase) * bird.flap, -0.20 + 0.55 * bird.flap * Math.sin(bird.phase - 1.1), bird.folded, 0)
      lean.set(bird.bank, bird.yaw, bird.tilt)
      mesh.setMatrixAt(i, matrix.compose(bird.at, turn.setFromEuler(lean), bird.gone > 12 ? push.set(0, 0, 0) : one))
    })
    mesh.instanceMatrix.needsUpdate = beat.needsUpdate = true
  }

  function gather() {
    for (const bird of birds) {
      if (!bird.seated) bird.at.copy(aim(bird, 0))
      Object.assign(bird, { gone: 0, folded: bird.seated ? 1 : 0 })
      bird.speed.set(0, 0, 0)
    }
  }
  return { mesh, advance, gather, get near() { return birds.reduce((sum, bird) => sum + (bird.gone < 4 ? 1 : 0), 0) / count } }
}
