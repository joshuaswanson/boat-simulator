import * as THREE from 'three'
import { hazed, weather } from './sea.js'

const THREADS = 460, AT_ONCE = 14, GRAVITY = 9.8, HELD = 0.35
const between = (a, b) => a + (b - a) * Math.random()

/** water thrown up by round shot: sheets that tear into threads and threads that part into drops */
export function createShotSplashes(drift) {
  const total = THREADS * AT_ONCE, geometry = new THREE.InstancedBufferGeometry(), stream = size => new THREE.InstancedBufferAttribute(new Float32Array(total * size), size).setUsage(THREE.DynamicDrawUsage)
  const root = stream(4), flung = stream(4), nature = stream(4), starts = Array(AT_ONCE).fill(-99)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('root', root)
  geometry.setAttribute('flung', flung)
  geometry.setAttribute('nature', nature)
  const uniforms = { uNow: { value: 0 }, uCarried: { value: new THREE.Vector2() }, uFair: weather.uniforms.uFair }
  const mesh = new THREE.Mesh(geometry, hazed(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute vec4 root, flung, nature;
      uniform float uNow;
      uniform vec2 uCarried;
      varying vec2 vAt;
      varying vec4 vNature;
      varying float vAge, vLong;
      void main() {
        float t = uNow - root.w, lasts = flung.w, drag = nature.z;
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        if (t < 0.0 || t > lasts) return;
        float held = (1.0 - exp(-drag * t)) / drag;
        vec3 fall = vec3(0.0, -${GRAVITY.toFixed(1)}, 0.0), at = root.xyz + flung.xyz * held + 0.5 * fall * t * t, going = flung.xyz * exp(-drag * t) + fall * t;
        if (t > 0.15 && at.y < root.y - 0.5) return;
        at.xz -= uCarried;
        vec4 p = viewMatrix * vec4(at, 1.0);
        vec3 way = mat3(viewMatrix) * going;
        float pace = length(way), thick = nature.x * (1.0 + 1.5 * t), reach = thick + 0.5 * nature.y * pace * min(t + 0.03, 0.16);
        vec2 along = way.xy / max(length(way.xy), 1e-3);
        reach = mix(thick, reach, length(way.xy) / max(pace, 1e-3));
        p.xy += along * position.y * reach + vec2(-along.y, along.x) * position.x * thick;
        vAt = position.xy;
        vAge = t / lasts;
        vLong = reach / thick;
        vNature = nature;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform float uFair;
      varying vec2 vAt;
      varying vec4 vNature;
      varying float vAge, vLong;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      void main() {
        vec2 own = vec2(vAt.x, vAt.y * vLong * 0.55) + vNature.w * 53.0;
        float threads = noise(own * vec2(4.2, 0.9)) * 0.55 + noise(own * vec2(10.0, 2.4) + 7.0) * 0.45, beads = noise(own * vec2(8.0, 7.0) + 19.0) * 0.6 + noise(own * vec2(17.0, 15.0) + 31.0) * 0.4;
        float round_ = 1.0 - smoothstep(0.35, 1.0, length(vec2(vAt.x, vAt.y * mix(1.0, 0.9, vAge))) + 0.55 * (threads - 0.5));
        float torn = mix(threads, beads, smoothstep(0.10, 0.55, vAge)), cut = mix(0.26, 0.74, smoothstep(0.0, 0.9, vAge));
        float body = round_ * smoothstep(cut - 0.05, cut + 0.09, torn);
        float alpha = body * (1.0 - smoothstep(0.75, 1.0, vAge)) * 0.92;
        if (alpha < 0.01) discard;
        float lit_ = clamp(0.08 + 0.95 * (torn - cut) + 0.5 * beads + 0.12 * vAt.y, 0.0, 1.0);
        vec3 water = mix(vec3(0.13, 0.22, 0.24), mix(vec3(0.52, 0.57, 0.59), vec3(0.90, 0.94, 0.95), uFair), lit_);
        gl_FragColor = vec4(water, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * alpha, alpha);
      }`,
  }), 'glow'))
  mesh.frustumCulled = false
  mesh.renderOrder = 2.75
  let next = 0
  const carried = uniforms.uCarried.value

  return {
    mesh,
    /** `throwOne(speed, look, share)` sets one thread's speed and its look; `from` is where the water was struck */
    burst(from, throwOne, delay = 0) {
      const first = next * THREADS
      starts[next] = uniforms.uNow.value
      next = (next + 1) % AT_ONCE
      const speed = new THREE.Vector3(), look = {}
      for (let k = 0; k < THREADS; k++) {
        Object.assign(look, { thick: 0.12, stretch: 1, drag: HELD, lasts: 2, off: 0.4 })
        throwOne(speed, look, k / THREADS)
        const turn = 2 * Math.PI * Math.random(), i = first + k
        root.setXYZW(i, from.x + carried.x + look.off * Math.cos(turn), from.y, from.z + carried.y + look.off * Math.sin(turn), uniforms.uNow.value + delay + 0.05 * Math.random())
        flung.setXYZW(i, speed.x, speed.y, speed.z, look.lasts)
        nature.setXYZW(i, look.thick, look.stretch, look.drag, Math.random())
      }
      for (const stream of [root, flung, nature]) {
        stream.addUpdateRange(first * 4, THREADS * 4)
        stream.needsUpdate = true
      }
      mesh.visible = true
    },
    advance(dt) {
      uniforms.uNow.value += dt
      carried.x += drift.x * dt
      carried.y += drift.y * dt
      mesh.visible = uniforms.uNow.value - Math.max(...starts) < 8
      if (mesh.visible) return
      uniforms.uNow.value = 0
      starts.fill(-99)
      flung.array.fill(0)
      flung.needsUpdate = true
      carried.set(0, 0)
    },
    clear() { starts.fill(-99) },
  }
}

const turned = () => 2 * Math.PI * Math.random()

/** what a shot throws up as it goes in: a crown leaning along `lean`, `big` times that of a shot at the end of its flight */
export const crownOf = (lean, big) => (speed, look) => {
  const turn = turned(), kind = Math.random(), root = big ** 0.5, sheet = kind < 0.42
  const wide = sheet ? between(0.28, 0.62) : between(0.1, 1.1), hard = (sheet ? between(4, 11) : 3 + 15 * Math.random() ** 1.6) * root
  speed.set(lean.x + Math.cos(turn) * wide, lean.y, lean.z + Math.sin(turn) * wide).multiplyScalar(hard)
  Object.assign(look, sheet ? { thick: between(0.22, 0.5) * root, stretch: between(1.2, 2.4), lasts: between(0.9, 1.9) } : { thick: between(0.04, 0.17) * root, stretch: between(0.8, 1.6), lasts: between(1.4, 3.2), drag: between(0.2, 0.5) })
}

/** the spout that leaps up as the hole in the sea closes */
export const spoutOf = big => (speed, look, share) => {
  const turn = turned(), reaches = share ** 1.9, aside = between(0, 0.42 * (1 - reaches) ** 2 + 0.07), hard = (2.5 + 14 * reaches) * big ** 0.5 * between(0.85, 1.1)
  speed.set(Math.cos(turn) * aside * hard, hard, Math.sin(turn) * aside * hard)
  Object.assign(look, { thick: between(0.07, 0.34) * (1.2 - 0.75 * reaches) * big ** 0.5, stretch: between(1, 2), lasts: between(1.2, 1.5 + 1.7 * reaches), drag: 0.15, off: 0.28 })
}

/** the far side of a crest blown out ahead of a shot going `along` */
export const throughOf = (along, big) => (speed, look, share) => {
  const turn = turned(), aside = between(0, 0.5) * (1.2 - 0.6 * share), hard = (4 + 34 * share ** 1.5) * big ** 0.5, flat = Math.hypot(along.x, along.z)
  speed.set(along.x - along.z / flat * Math.cos(turn) * aside, along.y + 0.10 + Math.abs(Math.sin(turn)) * aside, along.z + along.x / flat * Math.cos(turn) * aside).multiplyScalar(hard)
  Object.assign(look, { thick: between(0.06, 0.4) * (1.2 - 0.6 * share), stretch: between(0.9, 1.8), lasts: between(0.9, 2.4), drag: between(0.7, 1.5), off: 0.7 })
}
