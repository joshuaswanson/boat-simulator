import * as THREE from 'three'
import { dappleFrom } from './dapple.js'
import { origin, sunlit } from './sea.js'
import { shelter } from './weather.js'

const { smoothstep } = THREE.MathUtils
const CURTAINS = 11, NEAREST = 2.6, SPACING = 1.42, BENDS = 1.333

export function createSunShafts(light) {
  const down = new THREE.Vector3(light.x, 0, light.z).normalize().multiplyScalar(Math.sqrt(1 - Math.min(light.y / light.length(), 1) ** 2) / BENDS)
  down.y = Math.sqrt(1 - down.lengthSq())
  const ahead = new THREE.Vector3(), uniforms = { uSun: { value: down }, uAside: { value: new THREE.Vector3() }, uOut: { value: new THREE.Vector3() }, uDrift: { value: origin }, uBright: { value: 0 }, uTime: { value: 0 }, ...shelter }
  const geometry = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2))
  geometry.instanceCount = CURTAINS
  geometry.setAttribute('far', new THREE.InstancedBufferAttribute(Float32Array.from({ length: CURTAINS }, (_, i) => NEAREST * SPACING ** i), 1))
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute float far;
      uniform vec3 uSun, uAside, uOut;
      varying vec3 vAt;
      varying float vFar;
      void main() {
        vAt = cameraPosition + uOut * far + (uAside * position.x + uSun * position.y) * (far * 7.0 + 70.0);
        vFar = far;
        gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun;
      uniform vec2 uDrift;
      uniform float uBright, uTime;
      varying vec3 vAt;
      varying float vFar;
      uniform mat4 uToShelter;
      uniform vec4 uShelter;
      float outdoors(vec3 at) { vec3 past = max(abs((uToShelter * vec4(at, 1.0)).xyz) - uShelter.xyz, 0.0); return uShelter.w > 0.5 ? smoothstep(0.0, 3.5, length(past)) : 1.0; }
      float speck(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float cloudy(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(speck(i), speck(i + vec2(1.0, 0.0)), f.x), mix(speck(i + vec2(0.0, 1.0)), speck(i + 1.0), f.x), f.y); }
      void main() {
        if (vAt.y > 0.0) discard;
        vec2 entry = vAt.xz - uSun.xz / uSun.y * vAt.y + uDrift;
        float wide = 1.0 + vFar * 0.035;
        float broad = cloudy(entry / (5.2 * wide) + uTime * vec2(0.045, -0.03)), beam = cloudy(entry / (1.5 * wide) + uTime * vec2(-0.11, 0.08) + 7.0), fine = cloudy(entry / (0.55 * wide) + uTime * vec2(0.19, 0.13));
        float shaft = smoothstep(0.44, 0.84, broad * 0.55 + beam * 0.45) * (0.55 + 0.45 * mix(fine, 0.5, smoothstep(6.0, 24.0, vFar)));
        float reach = distance(vAt, cameraPosition);
        float left = exp(vAt.y / 24.0) * smoothstep(0.0, -9.0, vAt.y) * exp(-reach / 46.0) * smoothstep(0.8, 3.5, reach);
        gl_FragColor = vec4(vec3(0.42, 0.80, 0.88) * shaft * left * uBright * 0.048 * outdoors(vAt), 1.0);
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return {
    mesh,
    update(depth, camera) {
      dappleFrom(depth)
      const bright = sunlit() * smoothstep(depth, 0, 0.4)
      mesh.visible = bright > 0.01
      if (!mesh.visible) return
      camera.getWorldDirection(ahead)
      uniforms.uAside.value.crossVectors(down, ahead)
      const across = uniforms.uAside.value.length()
      uniforms.uAside.value.normalize()
      uniforms.uOut.value.crossVectors(uniforms.uAside.value, down).normalize()
      uniforms.uBright.value = bright * smoothstep(across, 0.05, 0.45)
      uniforms.uTime.value = performance.now() / 1000
    },
  }
}
