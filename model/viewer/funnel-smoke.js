import * as THREE from 'three'
import { WIND, hazed, seenHeight, weather } from './sea.js'

const FEWEST = 420, PER_MOUTH = 100, LASTS = 15, PER_SECOND = 8
const { smoothstep } = THREE.MathUtils

export function createFunnelSmoke(mouths, ship, drift, scale = 1) {
  const PUFFS = Math.max(FEWEST, PER_MOUTH * mouths.length)
  const geometry = new THREE.InstancedBufferGeometry(), place = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4), nature = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 3), 3)
  const puffs = Array.from({ length: PUFFS }, () => ({ at: new THREE.Vector3(), speed: new THREE.Vector3(), age: LASTS, lasts: LASTS, size: 0, turn: 0, dense: 0, swirl: 0 })), uFair = weather.uniforms.uFair
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('place', place)
  geometry.setAttribute('nature', nature)
  const mesh = new THREE.Mesh(geometry, hazed(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uFair },
    vertexShader: /* glsl */`
      attribute vec4 place;
      attribute vec3 nature;
      varying vec2 vAt;
      varying vec3 vNature;
      varying float vNear;
      void main() {
        vec4 p = viewMatrix * vec4(place.xyz, 1.0);
        float c = cos(nature.x), s = sin(nature.x);
        p.xy += mat2(c, s, -s, c) * position.xy * place.w;
        vAt = position.xy;
        vNature = nature;
        vNear = smoothstep(4.0, 45.0, -p.z);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform float uFair;
      varying vec2 vAt;
      varying vec3 vNature;
      varying float vNear;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      void main() {
        vec2 own = vAt * 1.6 + vNature.z * 37.0;
        float billow = noise(own * 1.3) * 0.55 + noise(own * 3.1 + 4.0) * 0.30 + noise(own * 7.0 + 9.0) * 0.15;
        float body = smoothstep(1.0, 0.15, length(vAt) + 0.75 * (billow - 0.45));
        float alpha = body * vNature.y * vNear;
        if (alpha < 0.004) discard;
        vec3 lit = mix(vec3(0.055, 0.058, 0.062), vec3(0.17, 0.16, 0.15), uFair) * (0.75 + 0.6 * billow);
        gl_FragColor = vec4(lit, alpha);
        #include <colorspace_fragment>
      }`,
  })))
  mesh.frustumCulled = false
  mesh.renderOrder = 3.5
  let owed = 0, next = 0
  const pace = new THREE.Vector3(), outlet = new THREE.Vector3()

  function puff(mouth) {
    outlet.copy(mouth).applyMatrix4(ship.group.matrixWorld)
    if (outlet.y < seenHeight(outlet.x, outlet.z)) return
    const p = puffs[next = (next + 1) % PUFFS]
    p.at.copy(outlet)
    p.at.x += 2.4 * scale * (Math.random() - 0.5)
    p.at.z += 2.4 * scale * (Math.random() - 0.5)
    Object.assign(p, { age: 0, lasts: LASTS * (0.55 + 0.45 * Math.random()), size: scale * (2.1 + 0.9 * Math.random()), turn: 6.28 * Math.random(), dense: 0.15 + 0.13 * Math.random(), swirl: Math.random() - 0.5 })
    p.speed.set(0, 1, 0)
    if (mouth.way) p.speed.copy(mouth.way).transformDirection(ship.group.matrixWorld)
    p.speed.multiplyScalar((7 + 2 * Math.random()) * scale)
    p.speed.x -= drift.x * 0.1
    p.speed.z -= drift.y * 0.1
  }

  function advance(dt) {
    const wind = 0.75 * weather.wind, tearing = 1 + 1.3 * smoothstep(weather.force, 5, 11)
    owed += dt * PER_SECOND * mouths.length
    while (owed > 1) {
      owed--
      puff(mouths[Math.floor(Math.random() * mouths.length)])
    }
    pace.set(WIND.x * wind - drift.x, 1.1, WIND.y * wind - drift.y)
    puffs.forEach((p, i) => {
      p.age += dt
      const left = p.age < p.lasts ? 1 - p.age / p.lasts : 0
      p.speed.lerp(pace, 1 - Math.exp(-dt * 1.5))
      p.at.addScaledVector(p.speed, dt)
      p.at.y += p.swirl * dt * 1.6
      const grown = p.size * (1 + 0.85 * p.age * (0.8 + 0.2 * tearing))
      place.setXYZW(i, p.at.x, p.at.y, p.at.z, left ? grown : 0)
      nature.setXYZ(i, p.turn + p.swirl * p.age * 0.35, p.dense * left ** 1.4 * smoothstep(p.age, 0, 0.18) / (1 + 0.10 * p.age * tearing), (i * 0.618) % 1)
    })
    place.needsUpdate = nature.needsUpdate = true
  }

  function clear() { for (const p of puffs) p.age = p.lasts }
  return { mesh, advance, clear }
}
