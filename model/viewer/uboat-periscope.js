import * as THREE from 'three'
import { beneath } from './beneath.js'
import { seenHeight } from './sea.js'
import { ATTACK, PERISCOPE } from './uboat-plan.js'

const { clamp, damp, smoothstep } = THREE.MathUtils
const SIZE = 768, FRAMES_BETWEEN = 2, FIELD = 34, CUP = 0.0705, INSET = 0.236, FILLS = CUP / (ATTACK.reach - INSET), AWASH = 0.05

/** the picture in the attack periscope's eyepiece, painted by direction of view as an eye at the glass sees it */
export function createPeriscope(renderer, model) {
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 }), camera = new THREE.PerspectiveCamera(FIELD, 1, 0.02, 4000)
  const nothing = new THREE.DataTexture(new Float32Array([1]), 1, 1, THREE.RedFormat, THREE.FloatType), lens = new THREE.Vector3(), upright = new THREE.Quaternion(), aim = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
  nothing.needsUpdate = true
  const uniforms = { uSeen: { value: target.texture }, uDrowned: { value: 0 }, uHoused: { value: 1 }, uTime: { value: 0 }, uBearing: { value: 0 } }
  let frame = 0, wash = 0
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 vWay; void main() { vWay = position - (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D uSeen;
      uniform float uDrowned, uHoused, uTime, uBearing;
      varying vec3 vWay;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      float stroke(float d, float wide) { float soft = max(fwidth(d), 1e-5); return 1.0 - smoothstep(wide, wide + soft, abs(d)); }
      void main() {
        vec2 p = vWay.xy / max(-vWay.z, 1e-3) / ${FILLS.toFixed(4)}, at = 0.5 + 0.5 * p;
        float r = length(p);
        vec2 runs = vec2(noise(at * vec2(16.0, 4.0) + vec2(0.0, uTime * 1.6)), noise(at * vec2(15.0, 5.0) + vec2(9.0, uTime * 1.9))) - 0.5;
        vec3 c = texture2D(uSeen, clamp(at + runs * 0.09 * uDrowned, 0.002, 0.998)).rgb;
        vec2 swirl = p + 0.35 * vec2(noise(p * 2.3 + vec2(0.0, uTime * 0.9)), noise(p * 2.1 + vec2(7.0, -uTime * 0.7))) + uTime * vec2(0.12, -0.55);
        float cloud = noise(swirl * 2.6) * 0.46 + noise(swirl * 6.1 + 3.0) * 0.27 + noise(swirl * 14.0 + 8.0) * 0.16 + noise(swirl * 33.0) * 0.11, fizz = pow(noise(swirl * vec2(70.0, 46.0)), 5.0) * smoothstep(0.42, 0.72, cloud);
        vec3 murk = mix(vec3(0.010, 0.046, 0.050), vec3(0.046, 0.135, 0.130), smoothstep(-1.0, 1.0, p.y)) * (0.55 + 0.95 * cloud) + 0.16 * fizz;
        c = mix(c, murk, smoothstep(0.75, 1.0, uDrowned)) * vec3(0.90, 0.97, 0.90);
        float mark = max(stroke(p.x, 0.0016) * step(0.04, abs(p.y)), stroke(p.y, 0.0016) * step(0.04, abs(p.x)));
        for (int k = 1; k < 9; k++) mark = max(mark, max(stroke(abs(p.x) - float(k) * 0.10, 0.0016) * step(abs(p.y), k == 4 || k == 8 ? 0.034 : 0.016), stroke(abs(p.y) - float(k) * 0.10, 0.0016) * step(abs(p.x), k == 4 || k == 8 ? 0.034 : 0.016)));
        float turn = uBearing + p.x * ${(FIELD / 2).toFixed(1)}, wide = max(fwidth(turn), 1e-4), degree = abs(fract(turn + 0.5) - 0.5), tall = abs(fract(turn / 10.0 + 0.5) - 0.5) < 0.05 ? 0.075 : abs(fract(turn / 5.0 + 0.5) - 0.5) < 0.1 ? 0.052 : 0.030;
        mark = max(mark, step(-0.80 - tall, p.y) * step(p.y, -0.80) * (1.0 - smoothstep(0.045, 0.045 + wide, degree)));
        c *= (1.0 - 0.88 * mark) * (1.0 - 0.5 * smoothstep(0.6, 1.0, r)) * (1.0 - smoothstep(0.945, 0.965, r));
        gl_FragColor = vec4(mix(c, vec3(0.003, 0.004, 0.005), uHoused), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const glass = new THREE.Mesh(new THREE.CircleGeometry(CUP, 56), material)
  glass.rotation.y = -Math.PI / 2
  glass.position.set(-INSET, ATTACK.sight, 0)
  glass.frustumCulled = false
  return {
    glass,
    release() { target.dispose(); nothing.dispose() },
    look(scene, root, ship, yaw, t, dt) {
      model.localToWorld(lens.set(ATTACK.x, ATTACK.eye, ATTACK.z))
      const above = lens.y - seenHeight(lens.x, lens.z)
      wash = above < AWASH ? 1 : Math.max(damp(wash, 0, 1.1, dt), 0)
      uniforms.uTime.value = t
      uniforms.uDrowned.value = above < AWASH ? 1 : clamp(wash, 0, 0.74)
      uniforms.uHoused.value = smoothstep(ship.deep, PERISCOPE + 1.2, PERISCOPE + 2.4)
      uniforms.uBearing.value = 90 - THREE.MathUtils.radToDeg(ship.heading + yaw)
      if (uniforms.uHoused.value === 1 || above < -1 || frame++ % FRAMES_BETWEEN) return
      camera.position.copy(lens)
      model.getWorldQuaternion(upright)
      camera.quaternion.copy(upright).multiply(aim.setFromAxisAngle(up, yaw - Math.PI / 2))
      camera.updateMatrixWorld()
      const { value: sounding } = beneath.uSounding, { autoUpdate } = renderer.shadowMap
      beneath.uSounding.value = nothing
      renderer.shadowMap.autoUpdate = root.visible = false
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = autoUpdate
      root.visible = true
      beneath.uSounding.value = sounding
    },
  }
}
