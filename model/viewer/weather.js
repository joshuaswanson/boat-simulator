import * as THREE from 'three'
import { breaker } from './breaker.js'
import { WIND, squall, weather, waterHeight, hazed } from './sea.js'

function tornWater() {
  const n = 256, value = new Float32Array(n * n * 2)
  let gain = 0.5, total = 0
  for (const cells of [4, 8, 16, 32, 64]) {
    const lattice = [0, 1].map(() => Float32Array.from({ length: cells * cells }, Math.random))
    const at = (l, x, y) => lattice[l][(y % cells) * cells + x % cells]
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * cells, v = y / n * cells, i = Math.floor(u), j = Math.floor(v)
      const a = (u - i) ** 2 * (3 - 2 * (u - i)), b = (v - j) ** 2 * (3 - 2 * (v - j))
      const smooth = l => (at(l, i, j) * (1 - a) + at(l, i + 1, j) * a) * (1 - b) + (at(l, i, j + 1) * (1 - a) + at(l, i + 1, j + 1) * a) * b
      const o = (y * n + x) * 2
      value[o] += gain * (1 - Math.abs(2 * smooth(0) - 1)) ** 2
      value[o + 1] += gain * smooth(1)
    }
    total += gain
    gain *= 0.62
  }
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = 255 * value[i * 2] / total
    data[i * 4 + 1] = 255 * value[i * 2 + 1] / total
  }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

const KINDS = {
  drop: { id: 0, size: () => 0.008 + 0.020 * Math.random() ** 2, life: () => 0.6 + Math.random() * 1.1, drag: 0.35, gravity: 9.81, growth: 0 },
  sheet: { id: 1, size: () => 0.09 + 0.24 * Math.random() ** 1.5, life: () => 0.35 + Math.random() * 0.55, drag: 0.6, gravity: 9.81, growth: 1.5 },
  burst: { id: 1.25, size: () => 0.12 + 0.34 * Math.random() ** 1.5, life: () => 0.6 + Math.random() * 0.8, drag: 0.5, gravity: 9.81, growth: 1.3 },
  spatter: { id: 3, size: () => 0.10 + 0.26 * Math.random() ** 1.3, life: () => 0.45 + Math.random() * 0.65, drag: 0.45, gravity: 9.81, growth: 1.9 },
  plume: { id: 4, size: () => 0.4 + 0.9 * Math.random() ** 1.5, life: () => 1.1 + Math.random() * 1.2, drag: 0.7, gravity: 8.2, growth: 2.4 },
  smoke: { id: 5, size: () => 0.5 + 0.8 * Math.random(), life: () => 0.8 + Math.random() * 1.1, drag: 1.3, gravity: 3.5, growth: 2.2 },
  mist: { id: 2, size: () => 0.5 + 0.8 * Math.random(), life: () => 0.8 + Math.random() * 1.1, drag: 1.3, gravity: 3.5, growth: 2.2 },
}

/** 1 where spray settles softly onto smooth water instead of being cut off by it */
export const settling = { uSettling: { value: 0 } }
/** how brightly the day lights the spray, 1 being under storm cloud */
export const daylight = { uDaylight: { value: 1 } }
export const shelter = { uToShelter: { value: new THREE.Matrix4() }, uShelter: { value: new THREE.Vector4() } }
export const INDOORS = {
  vertex: 'uniform mat4 uToShelter; varying vec3 vSheltered;',
  fragment: 'uniform vec4 uShelter; varying vec3 vSheltered; bool indoors() { return uShelter.w > 0.5 && all(lessThan(abs(vSheltered), uShelter.xyz)); }',
}

export const bulwarks = { uToHull: { value: new THREE.Matrix4() }, uHullLow: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uHullHigh: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uHulled: { value: 0 } }
export function raiseBulwarks(boat, blocks) {
  bulwarks.uHulled.value = blocks ? 1 : 0
  if (!blocks) return
  bulwarks.uToHull.value.copy(boat.matrixWorld).invert()
  blocks.forEach(({ low, high }, i) => {
    bulwarks.uHullLow.value[i].set(...low)
    bulwarks.uHullHigh.value[i].set(...high)
  })
}
const BEHIND = {
  vertex: 'uniform mat4 uToHull; uniform float uHulled; varying vec3 vSpot, vEye;',
  fragment: `uniform vec3 uHullLow[2], uHullHigh[2]; uniform float uHulled; varying vec3 vSpot, vEye;
      bool behindHull() {
        if (uHulled < 0.5) return false;
        vec3 way = vSpot - vEye;
        way = mix(way, vec3(1e-5), lessThan(abs(way), vec3(1e-5)));
        for (int i = 0; i < 2; i++) {
          vec3 a = (uHullLow[i] - vEye) / way, b = (uHullHigh[i] - vEye) / way, near_ = min(a, b), far_ = max(a, b);
          if (min(min(far_.x, far_.y), min(far_.z, 1.0)) > max(max(near_.x, near_.y), max(near_.z, 0.0))) return true;
        }
        return false;
      }`,
}

export function createSpray(drift, capacity = 22000) {
  const position = new Float32Array(capacity * 3), velocity = new Float32Array(capacity * 3), look = new Float32Array(capacity * 4)
  const life = new Float32Array(capacity).fill(1), size = new Float32Array(capacity), kinds = new Array(capacity).fill(KINDS.drop)
  look.fill(1)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  const attributes = Object.entries({ centre: [position, 3], velocity: [velocity, 3], look: [look, 4] }).map(([name, [array, width]]) => {
    const a = new THREE.InstancedBufferAttribute(array, width).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, a)
    return a
  })
  const uniforms = { uTorn: { value: tornWater() }, uPixel: { value: 0.001 }, ...settling, ...daylight, ...shelter, ...bulwarks }
  const mesh = new THREE.Mesh(geometry, hazed(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 centre, velocity;
      attribute vec4 look;
      uniform float uPixel;
      ${INDOORS.vertex}
      ${BEHIND.vertex}
      varying vec2 vUv;
      varying vec3 vLook;
      varying float vFade;
      varying vec2 vAbove;
      void main() {
        vec4 p = viewMatrix * vec4(centre, 1.0);
        vec3 v = mat3(viewMatrix) * velocity;
        float kind = look.z, size = look.x, distance = max(-p.z, 0.1);
        vec2 heading = length(v.xy) > 0.01 ? normalize(v.xy) : vec2(0.0, 1.0), across = vec2(-heading.y, heading.x);
        float width = size, reach = size;
        vFade = smoothstep(0.4, 2.5, distance);
        if (kind < 0.5) {
          width = max(size, uPixel * distance * 0.6);
          vFade *= clamp(size / width * 1.6, 0.0, 1.0);
          reach = width + length(v.xy) * 0.016;
        } else {
          reach = size * (1.0 + min(length(v.xy) * 0.07, 0.8));
        }
        p.xy += across * position.x * width + heading * position.y * reach;
        if (uHulled > 0.5) {
          vSpot = (uToHull * vec4(cameraPosition + transpose(mat3(viewMatrix)) * p.xyz, 1.0)).xyz;
          vEye = (uToHull * vec4(cameraPosition, 1.0)).xyz;
        }
        if (kind > 1.5) p.xyz *= max(1.0 - 1.3 * size / length(p.xyz), 0.4);
        if (kind > 3.5) vFade *= 1.0 - smoothstep(0.22, 0.65, size / distance);
        vSheltered = (uToShelter * vec4(cameraPosition + transpose(mat3(viewMatrix)) * p.xyz, 1.0)).xyz;
        vUv = position.xy;
        vLook = look.yzw;
        vAbove = vec2(cameraPosition.y + dot(viewMatrix[1].xyz, p.xyz), min(0.7 * size, 0.6));
        gl_Position = look.y >= 1.0 || vFade <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uTorn;
      uniform float uSettling, uDaylight;
      varying vec2 vUv, vAbove;
      varying vec3 vLook;
      varying float vFade;
      ${INDOORS.fragment}
      ${BEHIND.fragment}
      void main() {
        if (indoors() || vLook.y > 0.5 && behindHull()) discard;
        float age = vLook.x, kind = vLook.y, seed = vLook.z, r = length(vUv), alpha;
        vec3 water = vec3(0.50, 0.545, 0.555);
        if (kind < 0.5) {
          float taper = 1.0 - smoothstep(0.3, 1.0, abs(vUv.x) / max(0.15, 1.0 - 0.75 * abs(vUv.y - 0.25)));
          alpha = taper * (1.0 - smoothstep(0.65, 1.0, abs(vUv.y))) * 0.62 * (1.0 - age * age);
        } else if (kind > 4.5) {
          if (r > 0.98) discard;
          float wisps = smoothstep(0.30, 0.80, texture2D(uTorn, vUv * vec2(0.36, 0.27) + vec2(fract(seed * 7.13), fract(seed * 3.71))).g * 0.7 + texture2D(uTorn, vUv + seed).g * 0.45);
          alpha = wisps * pow(1.0 - r * r, 1.5) * 0.17 * smoothstep(0.0, 0.15, age) * (1.0 - age);
        } else if (kind > 3.5) {
          vec2 at = vUv * 0.21 + vec2(fract(seed * 7.13), fract(seed * 3.71)) + vec2(0.0, age * 0.05);
          vec2 torn = texture2D(uTorn, at).rg, fine = texture2D(uTorn, at * 3.7 + 0.4).rg, grain = texture2D(uTorn, at * 11.0 + 0.2).rg;
          float body = torn.g * 0.55 + fine.g * 0.30 + grain.g * 0.24 + 0.34 * (1.0 - r) - 0.30 * age;
          alpha = smoothstep(0.42, 0.92, body) * (1.0 - smoothstep(0.35, 1.0, r + (fine.g - 0.5) * 0.5)) * 0.50 * smoothstep(0.0, 0.06, age) * pow(1.0 - age, 1.3);
          water = mix(vec3(0.42, 0.47, 0.485), vec3(0.74, 0.77, 0.775), smoothstep(0.45, 0.85, body + 0.25 * (grain.r - 0.4) + 0.12 * vUv.y));
        } else if (kind > 2.5) {
          alpha = 0.0;
          float cover = (1.0 - smoothstep(0.15, 1.0, r)) * (1.0 - 0.75 * age);
          for (int i = 0; i < 3; i++) {
            vec2 p = (vUv + seed * 3.0) * (9.0 + 11.0 * float(i)), id = floor(p);
            float h = fract(sin(dot(id, vec2(127.1, 311.7)) + seed * 57.0) * 43758.5), g = fract(h * 91.7), size = 0.07 + 0.20 * g * g * g, blur = fwidth(p.x) * 0.9 + 0.09;
            vec2 centre = 0.3 + 0.4 * vec2(fract(h * 37.1), fract(h * 71.3)), off = (fract(p) - centre) * vec2(1.0, 0.7);
            alpha = max(alpha, (1.0 - smoothstep(size - blur, size + blur, length(off))) * step(h, cover * 0.62) * (0.30 + 0.35 * g));
          }
          float cloud = smoothstep(0.35, 0.9, texture2D(uTorn, vUv * 0.3 + seed).g + 0.45 * (1.0 - r)) * (1.0 - smoothstep(0.3, 1.0, r));
          alpha = max(alpha, cloud * 0.20 * (1.0 - age));
          water = mix(vec3(0.40, 0.47, 0.49), vec3(0.62, 0.67, 0.685), fract(seed * 17.3));
        } else {
          vec2 at = vUv * vec2(0.36, 0.27) + vec2(fract(seed * 7.13), fract(seed * 3.71));
          vec2 torn = texture2D(uTorn, at).rg, fine = texture2D(uTorn, at * 3.1 + 0.4).rg;
          float ragged = r + (torn.g - 0.5) * 1.1;
          if (kind < 1.5) {
            float body = torn.r * 0.62 + fine.r * 0.48 + (1.0 - ragged) * 0.34 - age * 0.62;
            alpha = smoothstep(0.50, 0.78, body) * (1.0 - smoothstep(0.45, 1.0, r)) * 0.62;
            water = mix(vec3(0.36, 0.42, 0.43), vec3(0.62, 0.65, 0.655), smoothstep(0.52, 0.80, body));
            if (kind > 1.1) {
              alpha *= 1.5;
              water = mix(vec3(0.66, 0.74, 0.78), vec3(0.97, 0.98, 0.98), smoothstep(0.50, 0.72, body));
            }
          } else {
            float wisps = smoothstep(0.30, 0.85, torn.g * 0.7 + fine.g * 0.45);
            alpha = wisps * (1.0 - smoothstep(0.1, 0.95, ragged)) * (1.0 - smoothstep(0.7, 1.0, r)) * 0.055 * smoothstep(0.0, 0.15, age) * (1.0 - age);
          }
        }
        alpha *= vFade * mix(1.0, smoothstep(0.0, vAbove.y, vAbove.x), uSettling);
        if (alpha < 0.003) discard;
        if (kind > 0.5) { water *= mix(vec3(1.0), vec3(0.62, 0.55, 0.43), uSettling); alpha *= 1.0 - 0.35 * uSettling; }
        gl_FragColor = vec4(water * uDaylight, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })))
  mesh.frustumCulled = false
  let next = 0
  const emit = (p, v, spread, name, scale = 1) => {
    const i = next, kind = KINDS[name]
    next = (next + 1) % capacity
    for (let a = 0; a < 3; a++) {
      position[i * 3 + a] = p.getComponent(a) + (Math.random() - 0.5) * 0.3 * scale
      velocity[i * 3 + a] = v.getComponent(a) + (Math.random() - 0.5) * spread
    }
    kinds[i] = kind
    life[i] = kind.life() * Math.sqrt(scale)
    size[i] = kind.size() * scale
    look.set([size[i], 0, kind.id, Math.random()], i * 4)
  }
  return {
    points: mesh, emit,
    resize: (height, fov) => { uniforms.uPixel.value = 2 * Math.tan(fov * Math.PI / 360) / height },
    update(dt) {
      for (let i = 0; i < capacity; i++) {
        const l = i * 4, o = i * 3
        if (look[l + 1] >= 1) continue
        const kind = kinds[i], drag = kind.drag * dt, age = Math.min(look[l + 1] + dt / life[i], 1)
        velocity[o] += (WIND.x * weather.wind * 0.75 - drift.x - velocity[o]) * drag
        velocity[o + 1] -= velocity[o + 1] * drag + kind.gravity * dt
        velocity[o + 2] += (WIND.y * weather.wind * 0.75 - drift.y - velocity[o + 2]) * drag
        for (let a = 0; a < 3; a++) position[o + a] += velocity[o + a] * dt
        look[l] = size[i] * (1 + age * kind.growth)
        look[l + 1] = age
      }
      attributes.forEach(a => { a.needsUpdate = true })
    },
  }
}

export function createSpindrift(spray, drift) {
  const p = new THREE.Vector3(), v = new THREE.Vector3()
  return () => {
    if (weather.force < 6) return
    if (breaker.height > 1) for (let i = 0; i < 16; i++) {
      const aside = 28 * (Math.random() - 0.5), ahead = breaker.front * 0.5 * Math.random()
      const x = breaker.x + breaker.dx * ahead - breaker.dz * aside, z = breaker.z + breaker.dz * ahead + breaker.dx * aside
      if (Math.hypot(x, z) > 70) continue
      p.set(x, waterHeight(x, z, 5) + 0.1, z)
      v.set(breaker.dx * 11 - drift.x, 1.5 + 2.5 * Math.random(), breaker.dz * 11 - drift.y)
      for (let j = 0; j < 3; j++) spray.emit(p, v, 2.2, j ? 'mist' : breaker.curl > 0.5 ? 'drop' : 'sheet')
    }
    for (let i = 0; i < 26 + 70 * weather.hurricane; i++) {
      const a = Math.random() * 2 * Math.PI, r = 16 + 40 * Math.random()
      const x = r * Math.cos(a), z = r * Math.sin(a), y = waterHeight(x, z, 9)
      if (y < 1.75 * Math.max(weather.gale, 1)) continue
      p.set(x, y + 0.1, z)
      v.set(WIND.x * weather.wind * 0.58 - drift.x, 1.2 + Math.random(), WIND.y * weather.wind * 0.58 - drift.y)
      for (let j = 0; j < 3; j++) spray.emit(p, v, 1.6, j ? 'mist' : 'drop')
    }
  }
}

export const frost = { snows: false }
const SNOWFLAKES = 44000
const downfall = () => THREE.MathUtils.clamp((weather.gale - 0.6) * 1.2, 0, 1)
export const rainfall = () => frost.snows ? 0 : downfall()

export function createRain(drift, count = 30000) {
  const seed = new Float32Array(count * 6), end = new Float32Array(count * 2), order = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const s = [Math.random(), Math.random(), Math.random()]
    seed.set([...s, ...s], i * 6)
    end[i * 2 + 1] = 1
    order[i * 2] = order[i * 2 + 1] = i / count
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(seed, 3))
  geometry.setAttribute('tail', new THREE.BufferAttribute(end, 1))
  geometry.setAttribute('order', new THREE.BufferAttribute(order, 1))
  const uniforms = { uAmount: { value: 0 }, uPour: squall, uFallen: { value: new THREE.Vector3() }, uFall: { value: new THREE.Vector3(0, -9.5, 0) }, uSnow: { value: 0 }, ...shelter }
  const lines = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute float tail; uniform vec3 uFall, uFallen; attribute float order; uniform float uAmount, uPour; varying float vAlpha; ${INDOORS.vertex}
      void main() { vec3 box = vec3(34.0, 22.0, 34.0);
        vec3 p = mod(position * box + uFallen - cameraPosition, box) - box * 0.5;
        vAlpha = (1.0 - smoothstep(9.0, 17.0, length(p))) * smoothstep(0.8, 3.0, length(p)) * (1.0 - tail) * step(order, uAmount);
        vec4 at = vec4(p + cameraPosition - uFall * tail * (0.035 + 0.02 * uPour), 1.0);
        vSheltered = (uToShelter * at).xyz;
        gl_Position = projectionMatrix * viewMatrix * at; }`,
    fragmentShader: `varying float vAlpha; uniform float uPour, uSnow; ${INDOORS.fragment} void main() { if (indoors()) discard; gl_FragColor = vec4(mix(vec3(0.72, 0.76, 0.79), vec3(0.88, 0.91, 0.94), uSnow), vAlpha * mix(0.30 + 0.12 * uPour, 0.62, uSnow)); }`,
  }))
  lines.frustumCulled = false
  const falling = { uAmount: { value: 0 }, uFallen: { value: new THREE.Vector3() }, uHigh: { value: 1 }, uTime: { value: 0 }, ...shelter }, flakes = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: falling, transparent: true, depthWrite: false,
    vertexShader: `uniform vec3 uFallen; attribute float order; uniform float uAmount, uHigh, uTime; varying float vAlpha; ${INDOORS.vertex}
      void main() { vec3 box = vec3(46.0, 26.0, 46.0);
        float own = fract(order * 977.0);
        vec3 p = mod(position * box + uFallen - cameraPosition + 0.35 * vec3(sin(uTime * (0.9 + own) + 40.0 * own), 0.0, cos(uTime * (0.7 + own) + 90.0 * own)), box) - box * 0.5;
        float far = length(p);
        vec4 at = vec4(p + cameraPosition, 1.0);
        vSheltered = (uToShelter * at).xyz;
        gl_Position = projectionMatrix * viewMatrix * at;
        float wide = (0.006 + 0.010 * own * own) * uHigh * projectionMatrix[1][1] / gl_Position.w;
        gl_PointSize = max(wide, 1.3);
        vAlpha = (1.0 - smoothstep(13.0, 23.0, far)) * smoothstep(0.5, 1.6, far) * step(order, uAmount) * min(wide / 1.3, 1.0); }`,
    fragmentShader: `varying float vAlpha; ${INDOORS.fragment} void main() { if (indoors()) discard; float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.90, 0.93, 0.96), vAlpha * 0.85 * (1.0 - smoothstep(0.22, 0.5, r))); }`,
  }))
  flakes.geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: 3 * SNOWFLAKES }, Math.random), 3))
  flakes.geometry.setAttribute('order', new THREE.BufferAttribute(Float32Array.from({ length: SNOWFLAKES }, (_, i) => i / SNOWFLAKES), 1))
  flakes.frustumCulled = false
  lines.add(flakes)
  function snow(dt) {
    falling.uAmount.value = Math.max(0.10 * THREE.MathUtils.smoothstep(weather.force, 3, 5), 0.95 * downfall()) + 0.25 * squall.value
    falling.uTime.value += dt
    falling.uFallen.value.add({ x: (WIND.x * weather.wind * 0.6 - drift.x) * dt, y: -1.5 * dt, z: (WIND.y * weather.wind * 0.6 - drift.y) * dt })
  }
  return { lines, snows: false, resize(high) { falling.uHigh.value = high }, fall: uniforms.uFall.value, amount() { return this.snows ? 0 : uniforms.uAmount.value }, update(dt) {
      frost.snows = this.snows
      flakes.visible = this.snows
      if (this.snows) snow(dt)
      uniforms.uAmount.value = this.snows ? 0.9 * THREE.MathUtils.smoothstep(weather.force, 6.5, 11.5) : 0.3 * rainfall() + 0.7 * squall.value
      uniforms.uSnow.value = Number(this.snows)
      const fall = uniforms.uFall.value
      fall.x = WIND.x * weather.wind * 0.58 - drift.x
      fall.z = WIND.y * weather.wind * 0.58 - drift.y
      fall.y = this.snows ? -2.2 : -9.5
      uniforms.uFallen.value.addScaledVector(fall, dt)
    } }
}
