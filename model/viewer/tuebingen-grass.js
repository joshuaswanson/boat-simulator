import * as THREE from 'three'
import { chance } from './chance.js'
import { UNREFLECTED } from './ripples.js'
import { lanes, fromBox, fromLand, heightAt, stonework } from './tuebingen-land.js'
import { BEAM, HALF, berths } from './tuebingen-punts.js'

const PLOT = 40, SHOWS = 65, FADES = 25, ALL_WITHIN = 14, REACH = [0.25, 10], BESIDE_A_PUNT = 0.3, TRIES = 19, SLENDER = matchMedia('(pointer: coarse)').matches ? 0.45 : 1
const { cos, sin, PI, hypot, floor } = Math

/** a tuft of bent blades */
function tuft() {
  const random = chance(91), position = [], normal = [], tall = [], index = []
  for (let b = 0; b < 19; b++) {
    const a = 2 * PI * random(), r = 0.24 * Math.sqrt(random()), high = 0.13 + 0.20 * random(), leans = 0.05 + 0.18 * random(), wide = 0.008 + 0.006 * random(), c = cos(a), s = sin(a), x = r * cos(5 * a), z = r * sin(5 * a), first = position.length / 3
    for (const [up, share] of [[0, 1], [0.55, 0.8], [1, 0]]) for (const side of share ? [-1, 1] : [0]) {
      position.push(x + c * leans * up * up - s * side * wide * share, high * up, z + s * leans * up * up + c * side * wide * share)
      normal.push(c * 0.35, 1, s * 0.35)
      tall.push(up)
    }
    index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2, first + 2, first + 3, first + 4)
  }
  const made = new THREE.BufferGeometry().setIndex(index)
  for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['tall', tall, 1]]) made.setAttribute(name, new THREE.Float32BufferAttribute(values, size))
  return made
}

/** grass standing along the river's banks, drawn where the viewer is near */
export function createGrass(land) {
  const random = chance(33), plots = new Map(), geometry = tuft(), wind = { value: 0 }, lies = new THREE.Object3D(), hue = new THREE.Color()
  const walled = (x, z) => stonework.walls.some(line => x > line[0][0] && x < line[line.length - 1][0] && z < 420 && heightAt(x, z) > 1.6)
  const seen = new Set(), moored = berths().map(({ x, z, heading }) => [x, z, cos(heading), -sin(heading), HALF, BEAM])
  for (const [px, pz] of lanes.low) for (let u = -24; u <= 24; u++) for (let v = -24; v <= 24; v++) {
    const i = floor(px) + u, j = floor(pz) + v, key = i * 4096 + j
    if (seen.has(key)) continue
    seen.add(key)
    const far = -fromLand(i + 0.5, j + 0.5)
    if (far < REACH[0] - 1 || far > REACH[1]) continue
    for (let n = 0; n < TRIES * SLENDER; n++) {
      const x = i + random(), z = j + random(), y = heightAt(x, z), off = -fromLand(x, z)
      if (off < REACH[0] || random() < (off / REACH[1]) ** 1.3 || y < 0.12 || walled(x, z) || moored.some(box => fromBox(box, x, z) < BESIDE_A_PUNT)) continue
      const plot = `${floor(x / PLOT)} ${floor(z / PLOT)}`
      if (!plots.has(plot)) plots.set(plot, [])
      plots.get(plot).push([x, y, z])
    }
  }
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.8 })
  material.onBeforeCompile = shader => {
    shader.uniforms.uWind = wind
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float tall;\nvarying float vTall;\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vTall = tall;
      vec3 root_ = instanceMatrix[3].xyz;
      float away_ = distance((modelMatrix * vec4(root_, 1.0)).xyz, cameraPosition);
      transformed *= 1.0 - smoothstep(${(SHOWS - FADES).toFixed(1)}, ${SHOWS.toFixed(1)}, away_);
      transformed.xz += tall * tall * 0.035 * vec2(sin(uWind * 1.7 + root_.x * 0.6 + root_.z * 0.4), sin(uWind * 1.3 + root_.z * 0.7));`)

    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTall;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.50 + 0.70 * vTall;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;\nfloat faceDirection = 1.0;')
  }
  const made = [...plots.values()].map(places => {
    for (let k = places.length - 1; k > 0; k--) { const n = floor(random() * (k + 1)); [places[k], places[n]] = [places[n], places[k]] }
    const mesh = Object.assign(new THREE.InstancedMesh(geometry, material, places.length), { receiveShadow: true, visible: false })
    places.forEach(([x, y, z], k) => {
      lies.position.set(x, y - 0.03, z)
      lies.rotation.y = 2 * PI * random()
      lies.scale.set(1 + 0.5 * random(), 0.6 + 0.8 * random(), 1 + 0.5 * random())
      lies.updateMatrix()
      mesh.setMatrixAt(k, lies.matrix)
      const dry = random() ** 3
      mesh.setColorAt(k, hue.setRGB(0.125 + 0.14 * dry, 0.185 + 0.05 * dry, 0.045 + 0.05 * dry))
    })
    mesh.computeBoundingSphere()
    mesh.layers.set(UNREFLECTED)
    land.add(mesh)
    return { mesh, many: places.length, x: mesh.boundingSphere.center.x, z: mesh.boundingSphere.center.z, r: mesh.boundingSphere.radius }
  })
  return (dt, x, z) => {
    wind.value += dt
    for (const { mesh, many, x: px, z: pz, r } of made) {
      const near = hypot(x - px, z - pz) - r
      mesh.visible = near < SHOWS
      mesh.count = Math.ceil(many * Math.min(1, Math.max(1 - 0.7 * (near - ALL_WITHIN) / (SHOWS - ALL_WITHIN), 0.3)))
    }
  }
}
