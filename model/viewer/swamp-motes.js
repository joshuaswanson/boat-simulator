import * as THREE from 'three'
import { UNREFLECTED } from './swamp-water.js'

const MANY = 1500, ROOM = 7

/** rotten scraps hanging in the water, always about the eye */
export function createMotes() {
  const place = new Float32Array(3 * MANY).map(() => ROOM * Math.random()), kind = new Float32Array(2 * MANY).map(() => Math.random()), geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3))
  geometry.setAttribute('kind', new THREE.BufferAttribute(kind, 2))
  const uniforms = { uHere: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uTall: { value: 800 } }
  const mesh = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      attribute vec2 kind;
      uniform vec3 uHere, uEye;
      uniform float uTime, uTall;
      varying vec2 vKind;
      varying float vTurn;
      void main() {
        vec3 drifts = position + vec3(0.05 * sin(uTime * 0.31 + kind.x * 40.0), -0.012 * uTime * (0.3 + kind.x), 0.05 * cos(uTime * 0.27 + kind.y * 40.0));
        vec3 about = mod(drifts - uHere - uEye, ${ROOM}.0) - ${ROOM / 2};
        vec4 seen = viewMatrix * vec4(uEye + about, 1.0);
        vKind = kind;
        vTurn = 6.283 * kind.y + 0.4 * uTime * (kind.x - 0.5);
        gl_Position = projectionMatrix * seen;
        if (uEye.y + about.y > -0.02) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        gl_PointSize = clamp(uTall * projectionMatrix[1][1] * 0.5 * mix(0.006, 0.030, pow(kind.x, 5.0)) / max(-seen.z, 0.15), 1.0, 40.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vKind;
      varying float vTurn;
      void main() {
        vec2 at = gl_PointCoord - 0.5;
        at = vec2(at.x * cos(vTurn) - at.y * sin(vTurn), at.x * sin(vTurn) + at.y * cos(vTurn));
        at.y *= 1.0 + 1.8 * vKind.y;
        if (length(at) > 0.36 + 0.10 * sin(atan(at.y, at.x) * 3.0 + vKind.x * 30.0)) discard;
        gl_FragColor = vec4(mix(vec3(0.05, 0.022, 0.006), vec3(0.34, 0.20, 0.06), vKind.y), 1.0);
      }`,
  }))
  mesh.frustumCulled = mesh.visible = false
  mesh.layers.set(UNREFLECTED)
  mesh.onBeforeRender = renderer => { uniforms.uTall.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height }
  return {
    mesh,
    update(dt, under, here, eye) {
      mesh.visible = under
      uniforms.uTime.value += dt
      uniforms.uHere.value.set(here.x % (ROOM * 64), 0, here.y % (ROOM * 64))
      uniforms.uEye.value.copy(eye)
    },
  }
}
