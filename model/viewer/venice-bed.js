import * as THREE from 'three'
import { level } from './level.js'
import { MAPPED_NOISE } from './noise.js'
import { UNREFLECTED } from './ripples.js'
import { TILE, chance } from './venice-land.js'
import { CAUSTICS, SUNK, time } from './venice-skin.js'

const ACROSS = 48, CELLS = 160, SPECKS = 1400, ROOM = 7

/** The bottom of the canals and the specks that hang in their water, which are there only for an eye below the surface. */
export function createBed({ ground, noise }) {
  const uniforms = { uGround: { value: ground }, uNoise: { value: noise }, uLevel: level, uTime: time, uHere: { value: new THREE.Vector2() } }
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 })
  material.customProgramCacheKey = () => 'venice bed'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    const HEIGHT = /* glsl */`
      uniform sampler2D uGround;
      uniform vec2 uHere;
      ${MAPPED_NOISE}
      float ripples_(vec2 p) { float bend = 5.0 * cloudy_(p * 0.35); return 0.5 + 0.5 * sin(p.x * 21.0 + p.y * 9.0 + 6.2832 * bend); }`
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HEIGHT}\nvarying vec2 vLand;\nvarying float vHigh;`)
      .replace('#include <begin_vertex>', /* glsl */`
        vLand = (modelMatrix * vec4(position, 1.0)).xz + uHere;
        vec3 transformed = position;
        transformed.y += min(textureLod(uGround, vLand / ${TILE}.0, 0.0).r, -1.7) + 0.16 * (textureLod(uNoise, vLand * 0.9 / 8.0, 0.0).r - 0.5);
        vHigh = transformed.y;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        uniform float uLevel, uTime;
        varying vec2 vLand;
        varying float vHigh;
        float lift_;
        ${HEIGHT}
        ${CAUSTICS}
        ${SUNK}`)
      .replace('#include <color_fragment>', /* glsl */`
        float close_ = 1.0 - smoothstep(3.0, 11.0, length(vViewPosition)), grain = smooth_(vLand * 41.0) * 0.6 + smooth_(vLand * 97.0) * 0.4, clouds = cloudy_(vLand * 0.6 + 3.0), waves = ripples_(vLand) * smoothstep(0.62, 0.40, clouds);
        vec3 c = mix(vec3(0.090, 0.078, 0.050), vec3(0.150, 0.132, 0.090), clouds) * (0.80 + 0.40 * grain) * (0.86 + 0.22 * waves);
        lift_ = 0.010 * waves + 0.006 * grain;
        float weed = smoothstep(0.52, 0.66, cloudy_(vLand * 0.75 + 41.0) + 0.10 * (grain - 0.5));
        c = mix(c, mix(vec3(0.020, 0.038, 0.012), vec3(0.060, 0.090, 0.022), grain), 0.70 * weed);
        lift_ += 0.018 * weed * smooth_(vLand * vec2(33.0, 27.0));
        float soft = 0.003 + 0.5 * (fwidth(vLand.x) + fwidth(vLand.y));
        for (int k = 0; k < 3; k++) {
          float size = k == 0 ? 0.62 : k == 1 ? 0.31 : 0.17;
          vec2 at = vLand / size + float(k) * 17.3, cell = floor(at);
          cell = mod(cell, floor(${TILE}.0 / size));
          float lot = hash_(cell + float(k) * 7.0), turn = 6.2832 * hash_(cell + 3.0);
          if (lot > 0.30) continue;
          vec2 q = (fract(at) - 0.5 - 0.22 * (vec2(hash_(cell + 11.0), hash_(cell + 23.0)) - 0.5)) * size, r = vec2(cos(turn) * q.x + sin(turn) * q.y, cos(turn) * q.y - sin(turn) * q.x);
          float edge;
          vec3 own;
          if (k == 0) { vec2 b = abs(r + 0.012 * (smooth_(vLand * 23.0) - 0.5)) - vec2(0.115, 0.055); edge = max(b.x, b.y); own = mix(vec3(0.190, 0.070, 0.040), vec3(0.110, 0.095, 0.065), 0.35 + 0.5 * clouds) * (0.7 + 0.6 * grain); }
          else if (k == 1) { edge = length(r * vec2(1.0, 1.45)) - 0.052 * (0.7 + 0.6 * hash_(cell + 5.0)); own = vec3(0.150, 0.145, 0.125) * (0.6 + 0.8 * hash_(cell + 9.0)); }
          else { edge = abs(r.y) - 0.017 * (1.0 - pow(abs(r.x) / 0.045, 2.0)); own = mix(vec3(0.120, 0.070, 0.022), vec3(0.055, 0.050, 0.018), hash_(cell + 13.0)); }
          float on = 1.0 - smoothstep(-soft, soft, edge);
          c = mix(c * mix(1.0, 0.55, 1.0 - smoothstep(0.0, 0.045, edge)), own, on);
          lift_ = mix(lift_, k == 0 ? 0.045 : k == 1 ? 0.03 * (1.0 - smoothstep(-0.05, 0.0, edge)) : 0.008, on);
        }
        diffuseColor.rgb = c;
        lift_ *= close_;`)
      .replace('#include <normal_fragment_begin>', /* glsl */`
        float faceDirection = 1.0;
        vec3 along_ = dFdx(-vViewPosition), up_ = dFdy(-vViewPosition), normal = normalize(cross(along_, up_)), nonPerturbedNormal = normal;
        {
          vec3 right = cross(up_, normal), over = cross(normal, along_);
          float size = dot(along_, right);
          normal = normalize(abs(size) * normal - clamp(sign(size) * (dFdx(lift_) * right + dFdy(lift_) * over), -abs(size), abs(size)));
        }`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        vec3 down_ = sunk_(uLevel - vHigh);
        reflectedLight.directDiffuse *= down_ * (0.45 + 2.4 * threads_(vLand * 1.1, uTime));
        reflectedLight.indirectDiffuse *= down_;
        reflectedLight.directSpecular *= 0.0;
        reflectedLight.indirectSpecular *= 0.0;`)
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ACROSS, ACROSS, CELLS, CELLS).rotateX(-Math.PI / 2), material)
  Object.assign(mesh, { receiveShadow: true, frustumCulled: false })

  const random = chance(71), places = Float32Array.from({ length: 3 * SPECKS }, () => ROOM * random()), specks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(places, 3)), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...uniforms, uTall: { value: 900 }, uLit: { value: 1 } },
    vertexShader: /* glsl */`
      uniform vec2 uHere;
      uniform float uTime, uTall, uLevel;
      varying float vStrong;
      void main() {
        vec3 middle = cameraPosition + vec3(uHere.x, uLevel, uHere.y), own = position + 0.12 * vec3(sin(uTime * 0.31 + position.y * 5.0), sin(uTime * 0.23 + position.x * 4.0), cos(uTime * 0.27 + position.z * 6.0));
        vec3 off = mod(own - middle, ${ROOM}.0) - ${(ROOM / 2).toFixed(1)};
        vec4 seen = viewMatrix * vec4(cameraPosition + off, 1.0);
        float away = length(off), size = (0.0012 + 0.0030 * pow(fract(position.x * 13.7), 6.0)) * uTall / max(-seen.z, 0.05);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = clamp(size, 1.5, 14.0);
        vStrong = min(size / 1.5, 1.0) * smoothstep(0.12, 0.5, away) * smoothstep(${(ROOM / 2).toFixed(1)}, 1.2, away) * step(cameraPosition.y + off.y, -0.02);
      }`,
    fragmentShader: 'uniform float uLit;\nvarying float vStrong;\nvoid main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.42, 0.50, 0.34) * uLit, 0.55 * vStrong * (1.0 - smoothstep(0.35, 1.0, r)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }))
  const distance = new THREE.Mesh(new THREE.SphereGeometry(ACROSS * 6, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide }))
  specks.frustumCulled = distance.frustumCulled = false
  const group = new THREE.Group()
  group.add(mesh, specks, distance)
  group.traverse(part => part.layers.set(UNREFLECTED))
  return {
    group, material,
    update(eye, here, under, daylight) {
      group.visible = under
      if (!under) return
      uniforms.uHere.value.copy(here)
      mesh.position.set(eye.x, -level.value, eye.z)
      distance.position.copy(eye)
      specks.material.uniforms.uTall.value = 1.2 * innerHeight * Math.min(devicePixelRatio, 2)
      specks.material.uniforms.uLit.value = 0.25 + 0.75 * daylight
    },
  }
}
