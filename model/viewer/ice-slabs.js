import * as THREE from 'three'
import { CELLS, ICE_GLSL, ice, indexOf } from './ice-field.js'
import { BORNE_GLSL, NOISE_GLSL, wavesGlsl } from './ice-sheet.js'

export const CORNERS = 12
const RINGS = [[0, 0.5], [0.93, 0.5], [1, 0.40], [1.02, 0.02], [0.97, -0.5], [0, -0.5]]
const PACKED = CORNERS / 2

function plate() {
  const corner = [], index = [], at = (ring, k) => ring * CORNERS + k % CORNERS
  for (const [out, up] of RINGS) for (let k = 0; k < CORNERS; k++) corner.push(k, out, up)
  for (let ring = 0; ring < RINGS.length - 1; ring++) for (let k = 0; k < CORNERS; k++) {
    if (ring) index.push(at(ring, k), at(ring, k + 1), at(ring + 1, k))
    if (ring < RINGS.length - 2) index.push(at(ring, k + 1), at(ring + 1, k + 1), at(ring + 1, k))
    if (!ring) index.push(at(0, k), at(1, k + 1), at(1, k))
  }
  return { corner, index }
}

/** a pool of loose ice plates, each with its own outline, thickness, lean and wetness */
export function createSlabs(count) {
  const geometry = new THREE.InstancedBufferGeometry(), { corner, index } = plate(), attribute = size => new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corner, 3))
  geometry.setIndex(index)
  const outlines = Array.from({ length: PACKED }, () => attribute(4)), place = attribute(4), pose = attribute(4), nature = attribute(2)
  outlines.forEach((a, i) => geometry.setAttribute(`outline${i}`, a))
  geometry.setAttribute('place', place)
  geometry.setAttribute('pose', pose)
  geometry.setAttribute('nature', nature)
  geometry.instanceCount = count
  const mesh = new THREE.Mesh(geometry)
  mesh.frustumCulled = false
  mesh.receiveShadow = true

  function shape(i, ring, alone = true) {
    ring.forEach(([x, z], k) => { outlines[k >> 1].array[4 * i + 2 * (k % 2)] = x; outlines[k >> 1].array[4 * i + 2 * (k % 2) + 1] = z })
    for (const a of outlines) {
      if (alone) a.addUpdateRange(4 * i, 4)
      a.needsUpdate = true
    }
  }

  /** lays a slab on a cell of the ice, to move with the floe that cell belongs to */
  const rest = (i, on) => { nature.array[2 * i + 1] = -1 - indexOf(on.i, on.j) }

  function finish(sea) {
    const common = /* glsl */`
      ${wavesGlsl(sea)}
      attribute vec4 ${outlines.map((_, i) => `outline${i}`).join(', ')}, place, pose;
      attribute vec2 nature;
      uniform vec2 uDrift;
      ${ICE_GLSL}${BORNE_GLSL}
      vec3 leant(vec3 v, vec3 up) { vec3 axis = vec3(up.z, 0.0, -up.x); return v * up.y + cross(axis, v) + axis * dot(axis, v) / (1.0 + max(up.y, -0.95)); }
      vec3 lay(vec3 corner, out vec2 flat_) {
        flat_ = vec2(0.0);
        if (place.y < -300.0) return vec3(0.0, -400.0, 0.0);
        vec4 packed_[${PACKED}] = vec4[${PACKED}](${outlines.map((_, i) => `outline${i}`).join(', ')});
        int k = int(corner.x + 0.5);
        vec4 pair = packed_[k / 2];
        flat_ = (k % 2 == 0 ? pair.xy : pair.zw) * corner.y;
        float c = cos(pose.w), s = sin(pose.w);
        vec3 own = vec3(c * flat_.x - s * flat_.y, corner.z * place.w, s * flat_.x + c * flat_.y);
        int cell_ = int(-nature.y - 0.5);
        ivec2 bed_ = nature.y < -0.5 ? ivec2(cell_ % ${CELLS}, cell_ / ${CELLS}) : ivec2(-1);
        vec2 lean;
        vec3 bed = borne(place.xz - uDrift, bed_, place.y > 0.3, lean);
        return bed + leant(leant(own, pose.xyz) + vec3(0.0, place.y, 0.0), normalize(vec3(lean.x, 1.0, lean.y)));
      }`
    const uniforms = shader => {
      Object.assign(shader.uniforms, ice)
      for (const name of ['uWave', 'uPhase', 'uSteepness', 'uRolling', 'uBreaker', 'uBreakerSize', 'uDrift']) shader.uniforms[name] = sea[name]
    }
    const material = new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true })
    material.onBeforeCompile = shader => {
      uniforms(shader)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${common}\nvarying vec2 vFlat, vNature;\nvarying float vUp, vThick;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', 'vec3 transformed = lay(position, vFlat);\nvNature = nature;\nvUp = position.z;\nvThick = place.w;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vFlat, vNature;\nvarying float vUp, vThick;\n${NOISE_GLSL}`)
        .replace('#include <color_fragment>', /* glsl */`
          vec2 own_ = vFlat + vNature.x * 57.0;
          float crusted = drift_(own_ * 1.9) * 0.6 + drift_(own_ * 6.3) * 0.4, aground = step(vNature.y, -0.5), soaked = max(vNature.y, 0.0) * smoothstep(0.15, 0.55, crusted + 0.45 * vNature.y);
          vec3 snow = mix(vec3(0.80, 0.845, 0.885) * (0.90 + 0.14 * crusted), vec3(0.40, 0.57, 0.63) * (0.75 + 0.5 * crusted), soaked);
          float down_ = 0.5 - vUp;
          vec3 rime = mix(snow, vec3(0.44, 0.63, 0.70) * (0.8 + 0.4 * crusted), 0.75 * smoothstep(0.15, 0.5, down_) * smoothstep(0.30, 0.62, crusted));
          diffuseColor.rgb = aground > 0.5 ? rime : down_ < 0.004 ? snow : mix(snow, brokenFace(down_, own_, vThick), smoothstep(0.0, 0.10, down_));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.85, 0.28, max(soaked, (1.0 - aground) * smoothstep(0.05, 0.3, down_)));')
        .replace('#include <normal_fragment_maps>', /* glsl */`
          vec2 dent = vec2(drift_(own_ * 3.7 + vUp * 5.0), drift_(own_ * 3.7 + 19.0 - vUp * 5.0)) - 0.5;
          normal = normalize(normal + mat3(viewMatrix) * vec3(dent.x, 0.0, dent.y) * 0.34);`)
    }
    mesh.material = material
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
    mesh.customDepthMaterial.onBeforeCompile = shader => {
      uniforms(shader)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${common}`).replace('#include <begin_vertex>', 'vec2 flat_;\nvec3 transformed = lay(position, flat_);')
    }
  }

  return { mesh, place, pose, nature, shape, rest, finish }
}
