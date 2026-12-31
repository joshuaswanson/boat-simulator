import * as THREE from 'three'
import { seenHeight } from './sea.js'
import { shelter } from './weather.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const FLECKS = 2600, REACH = 46, BUBBLES = 2200, RISES = 1.5, STRANDED = 5200, STRAND_GAP = 0.045

const INSIDE_GLSL = 'uniform mat4 uToShelter;\nuniform vec4 uShelter;\nfloat outdoors(vec3 at) { return uShelter.w > 0.5 && all(lessThan(abs((uToShelter * vec4(at, 1.0)).xyz), uShelter.xyz)) ? 0.0 : 1.0; }'

const drawn = (attributes, count, uniforms, vertexShader, fragmentShader) => {
  const geometry = new THREE.BufferGeometry()
  for (const [name, size] of Object.entries(attributes)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size))
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false }))
  points.frustumCulled = false
  points.renderOrder = 3
  return points
}

function createFlecks(uniforms) {
  const points = drawn({ position: 3, nature: 3 }, FLECKS, uniforms, /* glsl */`
    attribute vec3 nature;
    uniform vec3 uCarried;
    uniform float uHigh, uDim;
    varying float vSeen;
    ${INSIDE_GLSL}
    void main() {
      vec3 at = cameraPosition + mod(position * ${REACH.toFixed(1)} * 2.0 + uCarried + vec3(sin(uCarried.y + nature.y * 40.0), 0.0, 0.0) * 0.3 - cameraPosition, ${REACH.toFixed(1)} * 2.0) - ${REACH.toFixed(1)};
      vec4 p = viewMatrix * vec4(at, 1.0);
      float far = -p.z, pixels = (0.010 + 0.035 * nature.x * nature.x) * projectionMatrix[1][1] * uHigh * 0.5 / max(far, 0.1);
      vSeen = uDim * smoothstep(0.6, 3.0, far) * exp(-far / 15.0) * min(pixels / 1.5, 1.0) * min(pixels / 1.5, 1.0) * smoothstep(0.0, -1.5, at.y) * outdoors(at);
      gl_PointSize = clamp(pixels, 1.5, 9.0);
      gl_Position = projectionMatrix * p;
    }`, /* glsl */`
    varying float vSeen;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0;
      gl_FragColor = vec4(0.42, 0.60, 0.58, 0.42 * vSeen * (1.0 - smoothstep(0.2, 1.0, r)));
    }`), { position, nature } = points.geometry.attributes
  for (let i = 0; i < FLECKS; i++) {
    position.setXYZ(i, Math.random(), Math.random(), Math.random())
    nature.setXYZ(i, Math.random(), Math.random(), Math.random())
  }
  return points
}

function createBubbles(uniforms, count) {
  const points = drawn({ position: 3, nature: 2 }, count, uniforms, /* glsl */`
    attribute vec2 nature;
    uniform float uHigh, uClear, uLargest;
    varying float vSeen, vOwn;
    ${INSIDE_GLSL}
    void main() {
      vec4 p = viewMatrix * vec4(position, 1.0);
      float far = max(-p.z, 0.1), pixels = nature.x * projectionMatrix[1][1] * uHigh * 0.5 / far;
      vSeen = nature.y * exp(-far * far * uClear * uClear) * min(pixels / 2.0, 1.0) * smoothstep(0.3, -0.6, position.y) * outdoors(position);
      vOwn = fract(position.x * 7.13 + nature.x * 91.0);
      gl_PointSize = clamp(pixels, 2.0, uLargest);
      gl_Position = nature.y > 0.0 ? projectionMatrix * p : vec4(2.0, 2.0, 2.0, 1.0);
    }`, /* glsl */`
    uniform float uDim;
    varying float vSeen, vOwn;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
    void main() {
      vec2 at = gl_PointCoord - 0.5;
      float r = length(at) * 2.0, billow = noise(at * 5.0 + vOwn * 60.0) * 0.6 + noise(at * 13.0 + vOwn * 90.0) * 0.4;
      gl_FragColor = vec4(mix(vec3(0.20, 0.44, 0.45), vec3(0.50, 0.72, 0.71), billow) * (0.35 + 0.65 * uDim), 0.62 * vSeen * smoothstep(1.0, 0.25, r + 0.9 * (billow - 0.5)));
    }`), { position, nature } = points.geometry.attributes
  const bubbles = Array.from({ length: count }, () => ({ at: new THREE.Vector3(0, -900, 0), speed: new THREE.Vector3(), age: 1, lasts: 1, size: 0, thick: 0, rises: RISES }))
  let next = 0
  return {
    points,
    emit(at, speed, size, lasts, thick, rises = RISES) {
      const b = bubbles[next = (next + 1) % count]
      b.at.copy(at)
      b.speed.copy(speed)
      Object.assign(b, { age: 0, lasts, size, thick, rises })
    },
    clear() { for (const b of bubbles) b.age = b.lasts },
    advance(dt, drift) {
      bubbles.forEach((b, i) => {
        b.age += dt
        const share = clamp(b.age / b.lasts, 0, 1), slowing = Math.exp(-1.4 * dt)
        b.speed.x *= slowing
        b.speed.z *= slowing
        b.speed.y = lerp(b.rises, b.speed.y, slowing)
        b.at.x += (b.speed.x - drift.x) * dt
        b.at.y += b.speed.y * dt
        b.at.z += (b.speed.z - drift.y) * dt
        position.setXYZ(i, b.at.x, b.at.y, b.at.z)
        nature.setXY(i, b.size * (1 + 1.8 * Math.sqrt(share)), share < 1 && b.at.y < 0 ? b.thick * smoothstep(share, 0, 0.06) * (1 - share) ** 1.3 : 0)
      })
      position.needsUpdate = nature.needsUpdate = true
    },
  }
}

export function createDeepWater(ship, model, drift, { clear, screw, blades, vents, blows, size = 1, largest = 90, most = BUBBLES, pace = 12, cavitates = 0, stirs = 1, tips }) {
  const uniforms = { uCarried: { value: new THREE.Vector3() }, uHigh: { value: 1 }, uDim: { value: 1 }, uClear: { value: clear }, uLargest: { value: largest }, ...shelter }
  const flecks = createFlecks(uniforms), bubbles = createBubbles(uniforms, tips ? STRANDED : most), group = new THREE.Group(), at = new THREE.Vector3(), speed = new THREE.Vector3()
  group.add(flecks, bubbles.points)
  const screws = [screw].flat(), loose = () => Math.random() - 0.5, turned = screws.map(() => 0)
  function trailFromTips(dt, stern, c, s) {
    screws.forEach(({ x, y, z }, i) => {
      const to = tips.turn(i), from = turned[i], swept = to - from, hand = Math.sign(swept), gone = ship.speed * dt
      turned[i] = to
      if (stern < 0.05 || Math.abs(swept) > 1.5 || Math.abs(swept) < 1e-5) return
      const steps = Math.min(Math.ceil(Math.hypot(swept * tips.radius, gone) / STRAND_GAP), 12)
      for (const blade of tips.blades) for (let k = 0; k < steps; k++) {
        const share = (k + Math.random()) / steps, a = blade + from + swept * share, up = Math.cos(a), out = Math.sin(a)
        model.localToWorld(at.set(x - 0.15 - gone * (1 - share), y + tips.radius * up, z + tips.radius * out))
        const swirl = 0.75 * hand * stern, across = up * swirl + 0.12 * loose()
        speed.set(-0.5 * c + across * s, -out * swirl + 0.12 * loose(), 0.5 * s + across * c)
        bubbles.emit(at, speed, 0.030 + 0.050 * Math.random() ** 2, 2.6 + 2.2 * Math.random(), 0.95 * Math.min(stern * 1.6, 1), 0.22)
      }
      model.localToWorld(at.set(x - 0.35, y, z))
      speed.set(-1.6 * c + 0.3 * loose(), 0.3 * loose(), 1.6 * s + 0.3 * loose())
      if (Math.random() < 90 * dt) bubbles.emit(at, speed, 0.10 + 0.08 * Math.random(), 2.5 + 2 * Math.random(), 0.5, 0.3)
    })
  }
  function trailBehindMast({ x, z, girth }, waterline, going, dt) {
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading), drawnDown = Math.min(going * going / 19.6, 2.2)
    for (let n = 260 * Math.min(going / 4.5, 1.2) * dt + Math.random(); n > 1; n--) {
      const side = Math.random() < 0.5 ? -1 : 1, down = Math.random() ** 1.6, back = Math.random() ** 2
      model.localToWorld(at.set(x - girth * (0.3 + 1.6 * back) - going * dt * Math.random(), 0, z + side * girth * (0.35 + 0.65 * Math.random())))
      at.y = waterline - 0.04 - drawnDown * down
      const along = 0.16 * going * (1 - 0.6 * down) + 0.25 * loose(), aside = side * (0.10 + 0.07 * going) * (1 - 0.5 * down) + 0.25 * loose()
      speed.set(along * c + aside * s, -0.10 * going * (1 - down), aside * c - along * s)
      bubbles.emit(at, speed, girth * (0.16 + 0.50 * Math.random() ** 2), 1.0 + 2.8 * (1 - down) * Math.random(), 0.75 - 0.35 * down, 0.28)
    }
  }
  return {
    group, trailBehindMast,
    bubble: bubbles.emit,
    clear: bubbles.clear,
    see(camera, high) {
      uniforms.uHigh.value = high
      uniforms.uDim.value = Math.exp(Math.min(camera.position.y, 0) * 0.014)
      group.visible = camera.position.y < seenHeight(camera.position.x, camera.position.z) + 0.3
    },
    advance(dt) {
      uniforms.uCarried.value.x -= drift.x * dt
      uniforms.uCarried.value.z -= drift.y * dt
      uniforms.uCarried.value.y -= 0.03 * dt
      const { heading } = ship, c = Math.cos(heading), s = Math.sin(heading), stern = Math.min(ship.speed / pace, 1.1) * Math.max(1 - smoothstep(ship.deep, 25, 60), cavitates)
      if (tips) trailFromTips(dt, stern, c, s)
      for (let n = 70 * stirs * stern * dt + Math.random(); n > 1; n--) {
        const a = 2 * Math.PI * Math.random(), r = blades * Math.sqrt(0.55 + 0.45 * Math.random())
        const { x, y, z = 0 } = screws[Math.floor(Math.random() * screws.length)]
        model.localToWorld(at.set(x - 0.25 * blades, y + r * Math.cos(a), z + r * Math.sin(a)))
        speed.set(-2.6 * c + loose(), loose() * 1.5, 2.6 * s + loose())
        bubbles.emit(at, speed, size * (0.25 + 0.4 * Math.random()), 4 + 5 * Math.random(), tips ? 0.34 : 0.22)
      }
      if (ship.venting > 0.1 || ship.ballast > 0.4 && ship.deep > 1 && ship.under < 1 && ship.sinking > 0) for (let n = 190 * dt + Math.random(); n > 1; n--) {
        const vent = vents[Math.floor(Math.random() * vents.length)]
        model.localToWorld(at.set(vent.x + 1.4 * size * loose(), vent.y, vent.z + 0.5 * size * loose()))
        speed.set(loose() * 1.6, 2.5 + 2.5 * Math.random(), loose() * 1.6)
        bubbles.emit(at, speed, size * (0.35 + 0.7 * Math.random()), 2.5 + 3 * Math.random(), 0.5)
      }
      if (ship.blowing > 0.1) for (let n = 420 * dt + Math.random(); n > 1; n--) {
        const { from, to, y, z } = blows[Math.floor(Math.random() * blows.length)], side = Math.random() < 0.5 ? -1 : 1
        model.localToWorld(at.set(lerp(from, to, Math.random()), y + 1.5 * size * loose(), side * z * (0.4 + 0.6 * Math.random())))
        speed.set(loose() * 2, 1 + Math.random(), side * (1.8 + 2 * Math.random()) * c)
        bubbles.emit(at, speed, size * (0.5 + 1.1 * Math.random()), 4 + 4 * Math.random(), 0.55)
      }
      bubbles.advance(dt, drift)
    },
  }
}
