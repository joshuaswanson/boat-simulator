import * as THREE from 'three'
import { NOISE_GLSL } from './swamp-sky.js'
import { DAYLIGHT, DEEP, WIDE, fromAbove, fromLand, heightAt } from './tuebingen-land.js'

const CHUNK = 50, FINE = 1, COARSE = 5, NEAR_WATER = 28, SKIRT = 2.5
/** square pieces of ground, fine along the river; each hangs a skirt so that no gap shows against a coarser neighbour */
function piece(x0, z0, apart) {
  const many = CHUNK / apart, across = many + 3, position = [], normal = [], shore = [], index = []
  for (let b = -1; b <= many + 1; b++) for (let a = -1; a <= many + 1; a++) {
    const i = Math.min(Math.max(a, 0), many), j = Math.min(Math.max(b, 0), many), x = x0 + i * apart, z = z0 + j * apart, out = a !== i || b !== j
    position.push(x, heightAt(x, z) - (out ? SKIRT : 0), z)
    const dx = heightAt(x + apart, z) - heightAt(x - apart, z), dz = heightAt(x, z + apart) - heightAt(x, z - apart), long = Math.hypot(dx, 2 * apart, dz)
    normal.push(-dx / long, 2 * apart / long, -dz / long)
    shore.push(fromLand(x, z))
  }
  for (let b = 0; b < many + 2; b++) for (let a = 0; a < many + 2; a++) { const o = b * across + a; index.push(o, o + across, o + 1, o + 1, o + across, o + across + 1) }
  const geometry = new THREE.BufferGeometry().setIndex(index)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1))
  return geometry
}

export async function createGround(land, daylight) {
  const above = Object.assign(await new THREE.TextureLoader().loadAsync(fromAbove), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 })
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { above: { value: above }, uDaylight: { value: daylight } })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float shore;\nvarying float vShore;\nvarying vec3 vOn, vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = shore; vOn = position; vUp = normal;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vShore;\nvarying vec3 vOn, vUp;\nuniform sampler2D above;\nconst float WIDE = ${WIDE}.0, DEEP = ${DEEP}.0;\n${DAYLIGHT.common}\n${NOISE_GLSL}`).replace('#include <color_fragment>', /* glsl */`
      float patch_ = smooth_(vOn.xz * 0.11), fine_ = smooth_(vOn.xz * 2.7), grain_ = smooth_(vOn.xz * 17.0);
      vec3 grass = mix(vec3(0.058, 0.094, 0.024), vec3(0.105, 0.135, 0.042), patch_) * (0.55 + 0.45 * fine_ + 0.55 * grain_);
      vec3 earth = mix(vec3(0.15, 0.115, 0.075), vec3(0.24, 0.20, 0.145), fine_) * (0.7 + 0.5 * grain_);
      vec3 gravel = vec3(0.23, 0.215, 0.185) * (0.55 + 0.4 * fine_ + 0.5 * grain_);
      float bare = smoothstep(0.58, 0.8, smooth_(vOn.xz * 0.5) + 0.25 * (1.0 - vUp.y));
      vec3 seen = texture2D(above, vOn.xz / vec2(WIDE, DEEP)).rgb, c = mix(seen * 0.95, seen * (0.42 + 0.55 * fine_ + 0.62 * grain_), 0.8);
      c *= min(1.0, 0.27 / max(dot(c, vec3(0.3, 0.55, 0.15)), 0.01));
      float green_ = smoothstep(0.0, 0.03, seen.g - max(seen.r, seen.b * 1.1));
      c = mix(c, 0.35 * c + 0.65 * grass, 0.8 * green_);
      c = mix(c, earth, bare * 0.35 * green_);
      float steep_ = smoothstep(0.93, 0.80, vUp.y) * (1.0 - green_), near_ = smoothstep(5.0, 1.5, abs(vShore)) * (1.0 - green_);
      c = mix(c, mix(grass, earth, 0.55 * bare + 0.25 * fine_), max(0.9 * steep_, 0.85 * near_));
      c = mix(c, earth * 0.6, smoothstep(0.75, 0.15, vOn.y));
      c = mix(c, gravel * vec3(0.72, 0.74, 0.58), smoothstep(0.05, -0.25, vOn.y));
      sky_ = seenSky_(vOn.xz, 0.5);
      diffuseColor.rgb = c;`).replace('#include <lights_fragment_maps>', DAYLIGHT.lights)
  }
  for (let z = 0; z < DEEP; z += CHUNK) for (let x = 0; x < WIDE; x += CHUNK) {
    let near = false
    for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) near ||= Math.abs(fromLand(x + i * CHUNK / 2, z + j * CHUNK / 2)) < NEAR_WATER
    const mesh = new THREE.Mesh(piece(x, z, near ? FINE : COARSE), material)
    Object.assign(mesh, { receiveShadow: true, castShadow: !near })
    land.add(mesh)
  }
}
