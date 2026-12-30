import * as THREE from 'three'
import { hazed } from './sea.js'

export function createLamps(lamps, uniforms) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(({ x, y, z }) => [x, y, z]), 3))
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(lamps.flatMap(({ colour }) => new THREE.Color(colour).toArray()), 3))
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(lamps.map(({ size }) => size), 1))
  geometry.setAttribute('downward', new THREE.Float32BufferAttribute(lamps.map(({ downward }) => downward ? 1 : 0), 1))
  geometry.setAttribute('aim', new THREE.Float32BufferAttribute(lamps.flatMap(({ aim }) => aim ?? [0, 0, 0]), 3))
  const points = new THREE.Points(geometry, hazed(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 tint, aim;
      attribute float size, downward;
      uniform float uHigh, uLit;
      varying vec3 vTint;
      varying float vCore, vFaced;
      void main() {
        vec4 p = viewMatrix * modelMatrix * vec4(position, 1.0);
        float metre = projectionMatrix[1][1] * uHigh * 0.5 / max(-p.z, 0.1), wide = size * (1.3 + 3.2 * uLit) * metre;
        gl_PointSize = clamp(wide, 3.0, 180.0);
        vCore = clamp(0.16 * size * metre / gl_PointSize * 2.0, 0.05, 0.5);
        vec3 at = (modelMatrix * vec4(position, 1.0)).xyz;
        vFaced = dot(aim, aim) < 0.01 ? 1.0 : smoothstep(0.05, 0.45, dot(normalize(cameraPosition - at), normalize(mat3(modelMatrix) * aim)));
        vTint = tint;
        p.xyz *= 1.0 - 0.6 / max(length(p.xyz), 1.0);
        gl_Position = projectionMatrix * p;
        if (vFaced <= 0.0 || downward > 0.5 && dot(cameraPosition - at, modelMatrix[1].xyz) > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uLit;
      varying vec3 vTint;
      varying float vCore, vFaced;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float halo = pow(1.0 - r, 3.0) * 0.32 * uLit, core = 1.0 - smoothstep(vCore, vCore * 1.8, r);
        gl_FragColor = vec4((vTint * halo + mix(vTint, vec3(1.0), 0.6) * core * (0.35 + 0.65 * uLit)) * vFaced, 1.0);
      }`,
  }), 'glow'))
  points.frustumCulled = false
  points.renderOrder = 4
  return points
}
