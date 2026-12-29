import * as THREE from 'three'
import { LAMPLIGHT_GLSL, lit } from './submersible-lamps.js'
import { shelter } from './weather.js'

const FLECKS = 7500, REACH = 10, FASTEST_SEEN = 3.2

export function createSnow() {
  const geometry = new THREE.BufferGeometry(), uniforms = { ...lit, uCarried: { value: new THREE.Vector3() }, uHigh: { value: 1 }, uShown: { value: 0 }, ...shelter }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from({ length: FLECKS * 3 }, Math.random), 3))
  geometry.setAttribute('nature', new THREE.Float32BufferAttribute(Float32Array.from({ length: FLECKS * 2 }, Math.random), 2))
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec2 nature;
      uniform mat4 uToShip, uToShelter;
      uniform vec4 uShelter;
      uniform vec3 uCarried;
      uniform float uHigh, uShown;
      varying vec3 vLit;
      ${LAMPLIGHT_GLSL}
      void main() {
        const float WIDE = ${(2 * REACH).toFixed(1)};
        vec3 at = cameraPosition + mod(position * WIDE + uCarried + 0.10 * sin(uCarried.y * 2.0 + nature.y * 40.0) - cameraPosition, WIDE) - 0.5 * WIDE;
        vec4 seen = viewMatrix * vec4(at, 1.0);
        float far = max(-seen.z, 0.05), pixels = (0.0022 + 0.0100 * pow(nature.x, 4.0)) * 2.0 * projectionMatrix[1][1] * uHigh * 0.5 / far, sheltered = uShelter.w > 0.5 && all(lessThan(abs((uToShelter * vec4(at, 1.0)).xyz), uShelter.xyz)) ? 0.0 : 1.0;
        vLit = lamplight((uToShip * vec4(at, 1.0)).xyz, vec3(0.0), 1.0) * vec3(1.7, 1.8, 1.75) * uShown * sheltered * smoothstep(0.25, 0.9, far) * smoothstep(${REACH.toFixed(1)}, ${(0.6 * REACH).toFixed(1)}, length(seen.xyz)) * exp(-far * vec3(0.08, 0.026, 0.019)) * pow(min(pixels / 1.6, 1.0), 2.0);
        gl_PointSize = clamp(pixels, 1.6, 14.0);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vLit;
      void main() { gl_FragColor = vec4(vLit * (1.0 - smoothstep(0.25, 1.0, length(gl_PointCoord - 0.5) * 2.0)), 1.0); }`,
  }))
  points.frustumCulled = false
  points.renderOrder = 3
  return {
    points,
    see(high) { uniforms.uHigh.value = high },
    advance(dt, ship, drift, shown) {
      uniforms.uShown.value = shown
      points.visible = shown > 0.01
      const { value } = uniforms.uCarried, seen = FASTEST_SEEN * Math.tanh(ship.sinking / FASTEST_SEEN)
      value.x -= drift.x * dt
      value.z -= drift.y * dt
      value.y -= (0.015 + ship.sinking - seen) * dt
    },
  }
}
