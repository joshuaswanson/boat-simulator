import * as THREE from 'three'
import { HUB, PROP_REACH } from './airboat-plan.js'
import { hazed, weather } from './sea.js'

const { damp, smoothstep } = THREE.MathUtils
const IDLING = 6, FLAT_OUT = 34, BLADES = 3

export function createPropeller() {
  const group = new THREE.Group(), uSpun = { value: 0 }, uTurned = { value: 0 }
  let blades = [], rate = 0
  group.position.copy(HUB)
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(2 * PROP_REACH, 2 * PROP_REACH), hazed(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSpun, uTurned, uFair: weather.uniforms.uFair },
    vertexShader: /* glsl */`
      varying vec2 vAt;
      void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uSpun, uTurned, uFair;
      varying vec2 vAt;
      void main() {
        float r = length(vAt) / ${PROP_REACH.toFixed(3)};
        if (r > 1.0 || r < 0.09 || uSpun < 0.01) discard;
        float chord = 0.075 + 0.155 * smoothstep(0.10, 0.42, r) - 0.03 * smoothstep(0.75, 1.0, r), solid = clamp(${BLADES}.0 * chord * 1.25 / (6.2832 * max(r, 0.1) * ${PROP_REACH.toFixed(3)}), 0.0, 0.85);
        float ghost = pow(0.5 + 0.5 * cos(${BLADES}.0 * (atan(vAt.y, vAt.x) - uTurned)), 3.0), tip = smoothstep(0.885, 0.90, r), edge = 1.0 - smoothstep(0.985, 1.0, r);
        vec3 paint = mix(vec3(0.020, 0.021, 0.023), vec3(0.62, 0.37, 0.02), tip) * mix(0.30, 0.95, uFair);
        gl_FragColor = vec4(paint, solid * (0.75 + 0.8 * ghost) * mix(1.0, 1.7, tip) * edge * uSpun);
      }`,
  })))
  disc.rotation.y = Math.PI / 2
  disc.position.copy(HUB)
  disc.renderOrder = 2
  disc.castShadow = false

  return {
    group, disc,
    fit(parts) {
      blades = parts.filter(part => part.material.transparent)
      for (const part of parts) group.attach(part)
      for (const blade of blades) blade.renderOrder = 1
    },
    turn(dt, revs, running) {
      const wanted = running ? IDLING + (FLAT_OUT - IDLING) * revs : Math.min(FLAT_OUT * revs, IDLING)
      rate = damp(rate, wanted < 0.2 ? 0 : wanted, 5, dt)
      group.rotation.x = (group.rotation.x + 2 * Math.PI * Math.min(rate, 9) * dt) % (2 * Math.PI)
      const spun = smoothstep(rate, 3, 11)
      uSpun.value = spun
      uTurned.value = -group.rotation.x * 0.37
      for (const blade of blades) {
        blade.material.opacity = 1 - spun
        blade.visible = blade.castShadow = spun < 0.98
      }
    },
  }
}
