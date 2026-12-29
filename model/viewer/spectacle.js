import * as THREE from 'three'
import { HALF_LONG, HALF_WIDE, MAIN_DECK } from './platform.js'
import { WIND, weather, hazed } from './sea.js'

const SEGMENTS = 14

function ribbons(roots) {
  const geometry = new THREE.BufferGeometry(), root = [], along = [], axis = [], index = []
  roots.forEach(({ at, towards = [0, -1, 0], reach }, n) => {
    for (let k = 0; k <= SEGMENTS; k++) for (const side of [-1, 1]) {
      root.push(...at)
      along.push(side, k / SEGMENTS, reach, Math.random())
      axis.push(...towards)
      if (k < SEGMENTS && side < 0) { const a = 2 * (n * (SEGMENTS + 1) + k); index.push(a, a + 1, a + 3, a, a + 3, a + 2) }
    }
    const own = Math.random()
    for (let i = along.length - 1, seen = 0; seen < 2 * (SEGMENTS + 1); i -= 4, seen++) along[i] = own
  })
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(root, 3))
  geometry.setAttribute('along', new THREE.Float32BufferAttribute(along, 4))
  geometry.setAttribute('axis', new THREE.Float32BufferAttribute(axis, 3))
  geometry.setIndex(index)
  return geometry
}

const veil = (geometry, material, order) => Object.assign(new THREE.Mesh(geometry, hazed(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...material }), material.blending === THREE.AdditiveBlending ? 'glow' : 'veil')), { frustumCulled: false, renderOrder: order })

export function createDrains(uniforms) {
  const roots = []
  for (const side of [-1, 1]) {
    for (let x = -42; x <= 42; x += 6) roots.push({ at: [x + 0.8, MAIN_DECK - 1.75, side * (HALF_WIDE + 0.45)], reach: 21 })
    for (let z = -33; z <= 33; z += 6) roots.push({ at: [side * (HALF_LONG + 1.45), MAIN_DECK - 0.1, z], reach: 22 })
  }
  return veil(ribbons(roots), {
    uniforms,
    vertexShader: /* glsl */`
      attribute vec4 along;
      uniform vec3 uBlow;
      uniform float uRunning;
      varying vec4 vAlong;
      varying float vAway;
      vec3 falls(vec3 from, float f, float reach) {
        float t = f * sqrt(reach / 4.9);
        return from + uBlow * t * t - vec3(0.0, 4.9 * t * t, 0.0);
      }
      void main() {
        vec3 from = (modelMatrix * vec4(position, 1.0)).xyz, p = falls(from, along.y, along.z), next = falls(from, along.y + 0.05, along.z);
        vec3 side = normalize(cross(next - p, cameraPosition - p));
        p += side * along.x * (0.10 + 1.1 * along.y * along.y + 0.25 * along.y) * (0.6 + 0.6 * along.w);
        vAlong = along;
        vAway = distance(p, cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uGrime;
      uniform float uTime, uRunning, uGale;
      varying vec4 vAlong;
      varying float vAway;
      void main() {
        float f = vAlong.y, own = vAlong.w, amount = clamp(uRunning * (0.45 + 0.9 * own) + 0.18 * uRunning * sin(uTime * (0.7 + own) + own * 30.0), 0.0, 1.0);
        vec2 p = vec2(vAlong.x * (0.10 + 0.25 * f) + own * 9.0, f * 0.9 - uTime * 0.85 + own * 5.0);
        float strands = texture2D(uGrime, p).a * 0.55 + texture2D(uGrime, p * vec2(3.0, 2.3)).g * 0.45;
        float body = strands + 0.55 * (1.0 - f) - 0.30 * f, edge = 1.0 - pow(abs(vAlong.x), 2.0);
        float alpha = smoothstep(0.98 - 0.62 * amount, 1.32 - 0.42 * amount, body + 0.25 * edge) * edge * (1.0 - smoothstep(0.55, 1.0, f)) * smoothstep(0.02, 0.2, amount) * 0.62;
        alpha *= exp(-vAway / 380.0);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(vec3(0.60, 0.655, 0.67) * (1.0 - 0.10 * uGale), alpha);
      }`,
  }, 3)
}

export function createBeams(lamps, uniforms) {
  return veil(ribbons(lamps.map(({ x, y, z, towards, reach = 14 }) => ({ at: [x, y, z], towards, reach }))), {
    uniforms, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 along;
      attribute vec3 axis;
      varying vec4 vAlong;
      varying float vAway, vEndOn;
      void main() {
        vec3 from = (modelMatrix * vec4(position, 1.0)).xyz, way = normalize(mat3(modelMatrix) * axis), eye = cameraPosition - from;
        vec3 side = normalize(cross(way, eye));
        vEndOn = 1.0 - pow(abs(dot(way, normalize(eye))), 6.0);
        vec3 p = from + way * along.y * along.z + side * along.x * (0.22 + 0.42 * along.y * along.z);
        vAlong = along;
        vAway = distance(p, cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uGrime;
      uniform float uTime, uLit, uWet;
      varying vec4 vAlong;
      varying float vAway, vEndOn;
      void main() {
        float f = vAlong.y, soft = pow(1.0 - vAlong.x * vAlong.x, 2.0), rain = texture2D(uGrime, vec2(vAlong.x * (0.3 + f) * 0.9 + vAlong.w * 7.0 + uTime * 0.23, f * 0.35 - uTime * 0.9)).g;
        float drifts = texture2D(uGrime, vec2(vAlong.x * 0.08 + uTime * 0.05 + vAlong.w, f * 0.15)).r;
        float light = soft * pow(1.0 - f, 1.7) * smoothstep(0.0, 0.03, f) * (0.35 + 0.75 * drifts + 0.55 * smoothstep(0.75, 1.0, rain)) * uLit * uWet * vEndOn * 0.20 * exp(-vAway / 420.0);
        gl_FragColor = vec4(vec3(1.0, 0.80, 0.54) * light, 1.0);
      }`,
  }, 4)
}

function firstReaching(flat, wanted) {
  let low = 0, high = flat.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (flat[middle][0] >= wanted) high = middle
    else low = middle + 1
  }
  return low
}

export function createSplashes(geometry, uniforms, { count = 9000, above = MAIN_DECK, dry, smallest = 0.5 } = {}) {
  const { array: p } = geometry.attributes.position, { array: n } = geometry.attributes.normal, { array: index } = geometry.index, flat = []
  let total = 0
  const spot = new THREE.Vector3()
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3]
    if (n[index[t] * 4 + 1] < 120 || p[a + 1] < above) continue
    const size = 0.5 * Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c] - p[a]))
    if (size < smallest) continue
    flat.push([total += size, a, b, c])
  }
  const spots = new Float32Array(count * 3), seeds = Float32Array.from({ length: count }, Math.random)
  for (let i = 0; i < count; i++) {
    const wanted = Math.random() * total, [, a, b, c] = flat[firstReaching(flat, wanted)]
    let u = Math.random(), v = Math.random()
    if (u + v > 1) { u = 1 - u; v = 1 - v }
    for (let k = 0; k < 3; k++) spots[i * 3 + k] = p[a + k] + (p[b + k] - p[a + k]) * u + (p[c + k] - p[a + k]) * v
    if (dry?.containsPoint(spot.fromArray(spots, i * 3))) i--
  }
  const room = dry ?? new THREE.Box3()
  const points = new THREE.BufferGeometry()
  points.setAttribute('position', new THREE.BufferAttribute(spots, 3))
  points.setAttribute('seed', new THREE.BufferAttribute(seeds, 1))
  const mesh = new THREE.Points(points, hazed(new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uDryFrom: { value: room.min }, uDryTo: { value: room.max } }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute float seed;
      uniform float uTime, uWet, uHigh;
      uniform vec3 uDryFrom, uDryTo;
      varying float vAge, vSeed, vFaint;
      void main() {
        float beat = uTime * (2.2 + seed) + seed * 37.0, round = floor(beat);
        vAge = fract(beat);
        vSeed = fract(seed * 91.7 + round * 0.37);
        vec2 hop = (vec2(fract(sin(round * 12.9 + seed * 78.0) * 43758.5), fract(sin(round * 39.3 + seed * 11.0) * 24634.6)) - 0.5) * 1.6;
        vec3 lands = position + vec3(hop.x, 0.06, hop.y);
        bool indoors = all(greaterThan(lands, uDryFrom)) && all(lessThan(lands, uDryTo));
        vec4 p = viewMatrix * modelMatrix * vec4(lands, 1.0);
        float metre = projectionMatrix[1][1] * uHigh * 0.5 / max(-p.z, 0.1);
        gl_PointSize = (0.10 + 0.22 * vAge) * metre * (0.6 + 0.8 * vSeed);
        vFaint = smoothstep(1.2, 4.0, gl_PointSize) * step(vSeed, uWet) * smoothstep(0.5, 2.0, -p.z);
        gl_Position = vFaint > 0.0 && !indoors ? projectionMatrix * p : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vAge, vSeed, vFaint;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        p.y = -p.y;
        float spread = 0.25 + 0.6 * vAge, crown = 0.0;
        for (int i = 0; i < 5; i++) {
          float k = float(i), side = (k - 2.0) * 0.38 * spread + 0.06 * sin(vSeed * 40.0 + k * 9.0), high = (0.75 - 0.22 * abs(k - 2.0) + 0.2 * sin(vSeed * 70.0 + k * 5.0)) * 2.4 * vAge * (1.0 - vAge);
          crown = max(crown, 1.0 - smoothstep(0.05, 0.14, length((p - vec2(side, high)) * vec2(1.0, 0.6))));
        }
        float ring = (1.0 - smoothstep(0.04, 0.16, abs(length(p * vec2(1.0, 3.2)) - spread))) * 0.5;
        float alpha = max(crown, ring) * (1.0 - vAge) * 0.5 * vFaint;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(0.70, 0.75, 0.77, alpha);
      }`,
  })))
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return mesh
}

export function createWindsock(at) {
  const root = new THREE.Group(), joints = [], long = 0.62
  root.position.copy(at)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.2, 12).translate(0, -2.1, 0), new THREE.MeshStandardMaterial({ color: 0xd4d6d2, roughness: 0.5 }))
  root.add(pole)
  let parent = root
  for (let k = 0; k < 6; k++) {
    const joint = new THREE.Group(), wide = 0.42 - 0.045 * k
    joint.position.x = k ? long : 0.05
    const cloth = new THREE.Mesh(new THREE.CylinderGeometry(wide - 0.045, wide, long * 1.04, 20, 3, true).rotateZ(-Math.PI / 2).translate(long / 2, 0, 0), new THREE.MeshStandardMaterial({ color: k % 2 ? 0xe9e6dc : 0xe2560f, roughness: 0.85, side: THREE.DoubleSide }))
    cloth.castShadow = true
    joint.add(cloth)
    parent.add(joint)
    joints.push(joint)
    parent = joint
  }
  return {
    root,
    blow(t, heading) {
      const full = THREE.MathUtils.smoothstep(weather.wind, 1, 13), whip = 0.05 + 0.14 * Math.min(weather.gale, 2) / 2
      joints.forEach((joint, k) => {
        const lag = k * 0.9
        joint.rotation.z = (k ? -0.10 : -0.75) * (1 - full) + whip * (0.4 + 0.2 * k) * Math.sin(t * (4 + 9 * full) - lag)
        joint.rotation.y = (k ? 0 : Math.atan2(-WIND.y, WIND.x) - heading) + whip * (0.4 + 0.2 * k) * Math.sin(t * (3.1 + 7 * full) - lag * 1.2 + 1)
      })
    },
  }
}
