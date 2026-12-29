import * as THREE from 'three'
import { hazed } from './sea.js'

const MOST = 7000, PIECES = 5

export function createTorn() {
  const geometry = new THREE.InstancedBufferGeometry(), corners = [], pieces = [], index = []
  for (let i = 0; i < PIECES; i++) {
    corners.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0)
    pieces.push(i, i, i, i)
    index.push(...[0, 1, 2, 0, 2, 3].map(o => o + 4 * i))
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3))
  geometry.setAttribute('piece', new THREE.Float32BufferAttribute(pieces, 1))
  geometry.setIndex(index)
  const buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST * 6), 6).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('centre', new THREE.InterleavedBufferAttribute(buffer, 3, 0))
  geometry.setAttribute('velocity', new THREE.InterleavedBufferAttribute(buffer, 3, 3))
  geometry.instanceCount = 0
  const age = { value: 0 }
  const mesh = new THREE.Mesh(geometry, hazed(new THREE.ShaderMaterial({
    uniforms: { uAge: age }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 centre, velocity;
      attribute float piece;
      uniform float uAge;
      varying vec2 vUv;
      varying float vFade;
      vec3 strewn(float n) { return fract(sin(vec3(n, n + 17.3, n + 41.9)) * 43758.5453); }
      void main() {
        vec3 chance = strewn(float(gl_InstanceID) * 5.0 + piece), stray = strewn(float(gl_InstanceID) * 5.0 + piece + 611.0) - 0.5;
        vec3 going = velocity + stray * (0.8 + 0.9 * length(velocity));
        vec4 p = modelViewMatrix * vec4(centre + velocity * uAge + (chance - 0.5) * 0.15, 1.0);
        vec3 v = mat3(modelViewMatrix) * going;
        float distance = max(-p.z, 0.1), size = 0.0022 + 0.0095 * pow(chance.x, 5.0), width = max(size, distance * 0.0009);
        vec2 heading = length(v.xy) > 0.01 ? normalize(v.xy) : vec2(0.0, 1.0);
        p.xy += vec2(-heading.y, heading.x) * position.x * width + heading * position.y * (width + min(length(v.xy) * 0.005, 5.0 * width));
        vUv = position.xy;
        vFade = size / width * smoothstep(0.15, 0.6, distance);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying float vFade;
      void main() {
        float alpha = (1.0 - smoothstep(0.25, 1.0, abs(vUv.x))) * (1.0 - smoothstep(0.55, 1.0, abs(vUv.y))) * 0.6 * vFade;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(mix(vec3(0.42, 0.48, 0.49), vec3(0.70, 0.74, 0.75), smoothstep(0.5, -0.4, vUv.x)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })))
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  let shown = null
  return {
    mesh,
    update(dt, drops) {
      age.value = Math.min(age.value + dt, 0.06)
      if (drops === shown) return
      shown = drops
      age.value = 0
      geometry.instanceCount = drops ? drops.length / 6 : 0
      if (!drops?.length) return
      buffer.array.set(drops)
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0, drops.length)
      buffer.needsUpdate = true
    },
  }
}
