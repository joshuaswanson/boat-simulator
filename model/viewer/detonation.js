import * as THREE from 'three'
import { fieldFor } from './helm.js'
import { arc, blast, engulf, reachOf, shock } from './blast.js'
import { createMushroom } from './mushroom.js'
import { hazed, haze, seenHeight, weather } from './sea.js'
import { explosion } from './submarine-sounds.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const CLOUDS = 6, AWAY = [10400, 11800], SPREAD = 0.30, GUSTS = 6, THROUGH_WATER = 1500, REACHES = 2600, HIGH = 420
const tan = degrees => Math.tan(degrees * Math.PI / 360)
const between = (a, b) => a + (b - a) * Math.random()

/** the wall of torn-up spray and squeezed air that travels with the shock */
function buildWall() {
  const uniforms = { uShock: shock, uFacing: { value: 0 }, uTime: { value: 0 }, uFair: weather.uniforms.uFair, uFarSight: weather.uniforms.uFarSight, hazeAir: haze.hazeAir }, sheets = 4, columns = 96, at = [], index = []
  for (let sheet = 0; sheet < sheets; sheet++) for (let i = 0; i <= columns; i++) {
    const base = at.length / 3
    for (const up of [0, 1]) at.push(2 * i / columns - 1, up, sheet / (sheets - 1))
    if (i < columns) index.push(base, base + 2, base + 1, base + 1, base + 2, base + 3)
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setIndex(index)
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform vec4 uShock;
      uniform float uFacing;
      varying vec3 vAt;
      varying float vSheet, vFar;
      void main() {
        float aside = sign(position.x) * position.x * position.x * ${REACHES.toFixed(1)}, turn = uFacing + aside / uShock.z, reach = uShock.z - 70.0 * position.z;
        vec3 p = vec3(uShock.x + cos(turn) * reach, position.y * ${HIGH.toFixed(1)} - 6.0, uShock.y + sin(turn) * reach);
        vAt = vec3(aside, p.y, position.z);
        vSheet = position.z;
        vFar = length(p.xz - cameraPosition.xz);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec4 uShock, hazeAir;
      uniform float uTime, uFair, uFarSight;
      varying vec3 vAt;
      varying float vSheet, vFar;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      void main() {
        vec2 p = vec2(vAt.x, vAt.y) + vSheet * 170.0;
        float torn = noise(p / 41.0 - vec2(0.0, uTime * 0.7)) * 0.5 + noise(p / 15.0 - vec2(0.0, uTime * 1.6)) * 0.3 + noise(p / 5.0 - vec2(0.0, uTime * 4.0)) * 0.2, tall = 46.0 + 95.0 * noise(vec2(vAt.x / 60.0 + vSheet * 9.0, uTime * 0.4));
        float spray = smoothstep(0.30, 0.62, torn + 0.55 - 0.75 * vAt.y / tall);
        float squeezed = 0.15 * exp(-max(vAt.y, 0.0) / 150.0) * (1.0 - smoothstep(${(0.7 * HIGH).toFixed(1)}, ${HIGH.toFixed(1)}, vAt.y)) * (0.6 + 0.8 * noise(p / vec2(50.0, 130.0)));
        float shown = uShock.w * (1.0 - smoothstep(mix(300.0, 2000.0, uFarSight), mix(1100.0, 4200.0, uFarSight), vFar)) * (1.0 - smoothstep(0.55, 1.0, abs(vAt.x) / ${REACHES.toFixed(1)}));
        gl_FragColor = vec4(hazeAir.rgb * mix(0.55, 1.30, smoothstep(0.1, 1.1, vAt.y / tall + 0.7 * (torn - 0.5))) * mix(1.15, 0.92, uFair), clamp(0.80 * spray + squeezed, 0.0, 1.0) * shown * mix(1.0, 0.55, vSheet));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = mesh.visible = false
  mesh.renderOrder = 2.7
  return { mesh, uniforms }
}

/** nuclear explosions beyond the horizon: the flash, the cloud, and in its own time the shock */
export function createDetonations({ ship, drift, spray, bubble, sound, light, renderer }) {
  const group = new THREE.Group(), clouds = Array.from({ length: CLOUDS }, () => createMushroom(light)), wall = buildWall(), glow = new THREE.DirectionalLight(0xffa866, 0), outward = new THREE.Vector2(), point = new THREE.Vector3(), velocity = new THREE.Vector3()
  group.add(...clouds.map(({ mesh }) => mesh), wall.mesh, glow, glow.target)
  let coming = [], fronts = [], turn = 0, sinceHit = Infinity, hitWith = 0, drowned = false, time = 0, tremor = 0

  const submerged = () => (ship.under ?? 0) > 0.6
  const youngest = () => clouds.reduce((a, b) => a.age <= b.age ? a : b)

  function detonate({ x, z }) {
    const cloud = clouds.find(({ age }) => age === Infinity) ?? clouds.reduce((a, b) => a.age > b.age ? a : b)
    cloud.begin(point.set(x, 0, z))
    fronts.push({ foot: cloud.foot.clone(), age: 0, struck: false, felt: false })
  }

  function strike(front) {
    const far = Math.hypot(front.foot.x, front.foot.z), under = ship.under ?? 0, felt = lerp(1, 0.22, under)
    outward.set(-front.foot.x / far, -front.foot.z / far)
    front.struck = true
    sinceHit = 0
    hitWith = felt
    if (!submerged()) tremor = felt
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), along = outward.x * c - outward.y * s, aside = outward.x * s + outward.y * c
    ship.roll.speed += 0.26 * aside * felt
    ship.pitch.speed += 0.045 * along * felt
    ship.heave.speed -= 1.3 * felt
    ship.speed += 1.8 * along * felt
    sound.boom('explosion', { level: 3.4, rate: 0.92 + 0.1 * Math.random(), cutoff: drowned || under > 0.8 ? 520 : 15000 })
  }

  /** the shock runs ahead through the water, where only a boat that is down in it is struck by it */
  function shudder(front) {
    front.felt = true
    if (!submerged()) return
    tremor = Math.max(tremor, 0.30)
    ship.heave.speed += 0.35
    sound.boom('explosion', { level: 1.5, rate: 0.55, cutoff: 110 })
  }

  function gust(dt) {
    engulf.value = clamp(hitWith * smoothstep(sinceHit, -0.05, 0.22) * (1 - smoothstep(sinceHit, 1.1, GUSTS)), 0, 0.96) * (drowned ? 0 : 1)
    if (sinceHit > GUSTS || (ship.under ?? 0) > 0.7) return
    const strength = hitWith * (1 - sinceHit / GUSTS) ** 1.4
    for (let n = Math.floor(1900 * strength * dt + Math.random()); n > 0; n--) {
      const along = between(-70, 70), aside = between(-95, 95), kind = Math.random()
      point.set(outward.x * along - outward.y * aside, 0, outward.y * along + outward.x * aside)
      point.y = seenHeight(point.x, point.z) + 0.3
      const pace = between(24, 62) * (0.35 + strength)
      velocity.set(outward.x * pace, between(1.5, 9) * strength, outward.y * pace)
      spray.emit(point, velocity, 2.4, kind < 0.05 ? 'mist' : kind < 0.45 ? 'sheet' : 'drop', between(1, 2.2))
    }
  }

  /** the sea tears open under the shock, and a curtain of white water is driven down from the surface */
  function cavitate(dt) {
    if (!drowned || sinceHit > 1.6) return
    for (let n = Math.floor(1500 * (1 - sinceHit / 1.6) * dt + Math.random()); n > 0; n--) {
      const along = lerp(-90, 90, sinceHit / 0.7) + between(-30, 30), aside = between(-70, 70)
      point.set(outward.x * along - outward.y * aside, between(-4, -0.5), outward.y * along + outward.x * aside)
      velocity.set(outward.x * between(3, 12), between(-34, -9), outward.y * between(3, 12))
      bubble(point, velocity, between(0.7, 3.4), between(2.5, 6.5), between(0.55, 1), between(0.8, 2.4))
    }
  }

  function runTheShocks(dt) {
    for (const front of fronts) {
      front.age += dt
      front.foot.x -= drift.x * dt
      front.foot.z -= drift.y * dt
      if (!front.felt && front.age * THROUGH_WATER >= Math.hypot(front.foot.x, front.foot.z)) shudder(front)
      if (!front.struck && reachOf(front.age) >= Math.hypot(front.foot.x, front.foot.z)) strike(front)
    }
    fronts = fronts.filter(({ foot, age }) => reachOf(age) < Math.hypot(foot.x, foot.z) + 2600)
    const [front] = fronts
    wall.mesh.visible = false
    shock.value.w = arc.value.w = 0
    if (!front) return
    const { foot, age } = front, far = Math.hypot(foot.x, foot.z), reach = reachOf(age), passed = reach - far
    shock.value.set(foot.x, foot.z, reach, 1 - smoothstep(passed, 900, 2500))
    arc.value.set(foot.x / far, foot.z / far, Math.min(reach / far, 1), smoothstep(age, 1.5, 4) * (1 - smoothstep(reach / far, 0.97, 1)) * weather.farSight)
    wall.uniforms.uFacing.value = Math.atan2(-foot.z, -foot.x)
    wall.uniforms.uTime.value = time
    wall.mesh.visible = passed > -4300
  }

  function shed(cloud) {
    const { age, foot } = cloud, far = Math.hypot(foot.x, foot.z) || 1, power = age === Infinity ? 0 : 1.5 * Math.exp(-age / 1.2) + 0.95 * Math.exp(-age / 14) + 0.22 * Math.exp(-age / 50)
    blast.value.set(foot.x / far, foot.z / far, power > 0.002 ? power : 0, clamp(age / 8, 0, 1))
    glow.position.set(foot.x / far * 100, 26, foot.z / far * 100)
    glow.color.setRGB(1, lerp(0.92, 0.50, clamp(age / 7, 0, 1)), lerp(0.80, 0.18, clamp(age / 7, 0, 1)))
    glow.intensity = 3.2 * power * (drowned ? 0.15 : 1)
    return age === Infinity ? 0 : 13 * Math.exp(-age / 0.45) * smoothstep(age, 0, 0.05) + 2.4 * Math.exp(-age / 1.3) - 0.60 * smoothstep(age, 1, 5) * (0.35 * Math.exp(-age / 70) + 0.65 * Math.exp(-Math.max(age - 6, 0) / 22))
  }

  function clear() {
    for (const cloud of clouds) cloud.end()
    coming = []
    fronts = []
    sinceHit = Infinity
    tremor = 0
    engulf.value = shock.value.w = arc.value.w = blast.value.z = glow.intensity = 0
    wall.mesh.visible = false
  }

  const events = {
    group, clear, dazzle: 0, seemsAs: 1,
    get tremor() { return tremor },
    /** where the missile fired along `heading` will come down */
    aim(heading) {
      const bearing = -heading + between(-SPREAD, SPREAD), away = between(...AWAY)
      return { x: Math.cos(bearing) * away, z: Math.sin(bearing) * away }
    },
    expect(spot, seconds) { coming.push({ ...spot, seconds }) },
    advance(t, dt) {
      time = t
      sound.prepared('explosion', explosion)
      for (const due of coming) {
        due.seconds -= dt
        due.x -= drift.x * dt
        due.z -= drift.y * dt
        if (due.seconds <= 0) detonate(due)
      }
      coming = coming.filter(({ seconds }) => seconds > 0)
      const oldest = clouds.reduce((a, b) => (a.age === Infinity ? -1 : a.age) > (b.age === Infinity ? -1 : b.age) ? a : b)
      if (clouds.every(({ age }) => age !== Infinity) && coming.some(({ seconds }) => seconds < 5) && !oldest.dismissed) oldest.dismissed = 0.001
      for (const cloud of clouds) cloud.advance(dt, drift)
      runTheShocks(dt)
      sinceHit += dt
      tremor *= Math.exp(-0.62 * dt)
      gust(dt)
      cavitate(dt)
      events.dazzle = shed(youngest()) * (drowned ? 0.12 : lerp(0.4, 1, weather.farSight))
    },
    /** the lens outside is far longer than the eye, so the cloud is drawn as large there as it looks from aboard */
    see(isDrowned, { fov, aspect }) {
      events.seemsAs = ship.aboard ? 1 : tan(fov) / tan(fieldFor(aspect))
      drowned = isDrowned
      if (drowned) {
        wall.mesh.visible = false
        arc.value.w = 0
      }
      const alight = clouds.filter(({ age }) => age !== Infinity)
      if (alight.length) {
        const newest = youngest(), bright = lerp(0.40, 1, weather.fair)
        const next = newest.age < 6 ? newest : alight[turn++ % alight.length]
        next.paint(renderer, bright)
        if (newest.age < 1.2) newest.paint(renderer, bright)
      }
      for (const cloud of clouds) {
        cloud.hang(weather, events.seemsAs)
        if (drowned) cloud.mesh.visible = false
      }
    },
    release() {
      clear()
      for (const cloud of clouds) cloud.release()
    },
  }
  return events
}
