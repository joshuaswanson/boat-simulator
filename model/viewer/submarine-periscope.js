import * as THREE from 'three'
import { beneath } from './beneath.js'
import { seenHeight } from './sea.js'
import { MASTS, PERISCOPE } from './submarine-plan.js'

const { clamp, damp, smoothstep } = THREE.MathUtils
const WIDE = 896, HIGH = 504, FRAMES_BETWEEN = 2, HOUSED = 5

export function createPeriscope(renderer, ship, model) {
  const target = new THREE.WebGLRenderTarget(WIDE, HIGH, { type: THREE.HalfFloatType, samples: 4 }), camera = new THREE.PerspectiveCamera(30, WIDE / HIGH, 0.2, 4000)
  const nothing = new THREE.DataTexture(new Float32Array([1]), 1, 1, THREE.RedFormat, THREE.FloatType), lens = new THREE.Vector3(), aim = new THREE.Euler(0, 0, 0, 'YXZ')
  nothing.needsUpdate = true
  const uniforms = { uSeen: { value: target.texture }, uDrowned: { value: 0 }, uHoused: { value: 1 }, uTime: { value: 0 }, uBearing: { value: 0 } }
  let frame = 0, wash = 0
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vAt; void main() { vAt = vec2(uv.x * 4.0, 1.0 - uv.y * 4.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D uSeen;
      uniform float uDrowned, uHoused, uTime, uBearing;
      varying vec2 vAt;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      float stroke(float d, float wide) { float soft = fwidth(d); return 1.0 - smoothstep(wide, wide + soft, abs(d)); }
      void main() {
        vec2 at = vAt, p = (at - 0.5) * vec2(16.0 / 9.0, 1.0);
        vec2 runs = vec2(noise(at * vec2(26.0, 5.0) + vec2(0.0, uTime * 1.6)), noise(at * vec2(24.0, 6.0) + vec2(9.0, uTime * 1.9))) - 0.5;
        vec3 c = texture2D(uSeen, clamp(at + runs * 0.09 * uDrowned, 0.002, 0.998)).rgb;
        float froth = smoothstep(0.55, 0.8, noise(p * 9.0 + uTime * vec2(0.7, 1.9)) * 0.6 + noise(p * 23.0 - uTime * vec2(1.1, 2.7)) * 0.4);
        c = mix(c, vec3(0.018, 0.070, 0.068) + 0.22 * froth, smoothstep(0.75, 1.0, uDrowned));
        c *= 1.0 - 0.45 * smoothstep(0.55, 1.05, length(p));
        float mark = max(stroke(p.x, 0.0011) * step(0.05, abs(p.y)) * step(abs(p.y), 0.36), stroke(p.y, 0.0011) * step(0.05, abs(p.x)) * step(abs(p.x), 0.62));
        for (int k = 1; k < 9; k++) mark = max(mark, max(stroke(abs(p.x) - float(k) * 0.07, 0.0011) * step(abs(p.y), k == 4 || k == 8 ? 0.022 : 0.011), stroke(abs(p.y) - float(k) * 0.042, 0.0011) * step(abs(p.x), k == 4 || k == 8 ? 0.022 : 0.011)));
        float turn = uBearing + p.x * 30.0, tick = abs(fract(turn / 5.0 + 0.5) - 0.5) * 5.0, tall = abs(fract(turn / 10.0 + 0.5) - 0.5) < 0.05 ? 0.034 : 0.018;
        mark = max(mark, step(0.455, p.y) * step(p.y, 0.455 + tall) * (1.0 - smoothstep(0.06, 0.14, tick)));
        c = mix(c, vec3(1.0, 0.62, 0.14), 0.80 * mark);
        c = mix(c, vec3(0.004, 0.010, 0.013) + vec3(0.02, 0.05, 0.06) * stroke(length(p) - 0.33, 0.0015), uHoused);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  return {
    material,
    release() { target.dispose(); nothing.dispose() },
    look(scene, t, dt) {
      const { x, z, eye } = MASTS.scope
      model.localToWorld(lens.set(x, eye, z))
      const above = lens.y - seenHeight(lens.x, lens.z), housed = ship.deep > PERISCOPE + HOUSED
      wash = above < 0 ? 1 : Math.max(damp(wash, 0, 1.1, dt), 0)
      const sweep = 0.55 * Math.sin(t * 0.07) + 0.12 * Math.sin(t * 0.19), bearing = ship.heading + sweep
      Object.assign(uniforms.uTime, { value: t })
      uniforms.uDrowned.value = above < 0 ? 1 : clamp(wash, 0, 0.74)
      uniforms.uHoused.value = smoothstep(ship.deep, PERISCOPE + 1.5, PERISCOPE + HOUSED)
      uniforms.uBearing.value = 90 - THREE.MathUtils.radToDeg(bearing)
      if (housed || above < -1 || frame++ % FRAMES_BETWEEN) return
      camera.position.copy(lens)
      camera.quaternion.setFromEuler(aim.set(-0.035 + 0.25 * ship.pitch.value, bearing - Math.PI / 2, 0.25 * ship.roll.value))
      camera.updateMatrixWorld()
      const { value: sounding } = beneath.uSounding, { autoUpdate } = renderer.shadowMap
      beneath.uSounding.value = nothing
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = autoUpdate
      beneath.uSounding.value = sounding
    },
  }
}
