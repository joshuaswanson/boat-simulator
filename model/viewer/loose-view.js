import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { worn } from './motoryacht-skin.js'
import { LIT, PLAN } from './motoryacht/deck-plan.js'
import { hazed } from './sea.js'

const { clamp, damp, smoothstep } = THREE.MathUtils
const SHEET = 4, BRIGHTEST_DAY = 0.055, OPEN_SKY = 0.91
const CLOTH = { sheet: [0.12, 0.12], relief: 0.85, texture: 'canvas', bright: 1.5 }
const LOOKS = {
  canvas: { ...CLOTH, color: 0xf3ecdc }, navy: { ...CLOTH, color: 0x2a3f68 }, piping: { ...CLOTH, color: 0x22345a }, stripe: { ...CLOTH, color: 0xf3ecdc, stripes: true },
  terry: { texture: 'terry', sheet: [0.10, 0.10], relief: 1.1, color: 0xf6f3ec }, wood: { texture: 'oiled-teak', sheet: [1.0, 0.30], relief: 0.6, color: 0xffffff, hard: true }, metal: { color: 0xd4d4d1, roughness: 0.18, metalness: 1, hard: true },
}
const SHADOWED = { sofaLong: 0.62, sofaBow: 0.62, sofaShort: 0.62, settee: 0.6, tableAft: 0.3, tableDining: 0.3, tableLow: 0.45, chair: 0.42, lounger: 0.55, stool: 0.4 }

function material(name, textures, light) {
  const { texture, sheet, relief, stripes, hard, bright = 1, ...look } = LOOKS[name], cloth = !hard
  const made = new THREE.MeshStandardMaterial({ roughness: 1, ...look, map: textures[`${texture}-colour`] ?? null, normalMap: textures[`${texture}-relief`] ?? null })
  made.color.multiplyScalar(bright)
  made.customProgramCacheKey = () => `loose ${name}`
  made.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn, { uSelf: { value: light } })
    const repeat = sheet ? `vec2(${(SHEET / sheet[0]).toFixed(3)}, ${(SHEET / sheet[1]).toFixed(3)})` : 'vec2(1.0)'
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nattribute vec4 lit;\nvarying vec2 vSelf, vCloth;\nvarying vec4 vLit;\nvarying vec3 vUpright;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvCloth = uv * ${SHEET.toFixed(1)};\nvSelf = uv1;\nvLit = lit;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);\n${sheet ? `vMapUv = uv * ${repeat};\nvNormalMapUv = vMapUv;` : ''}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSelf;\nuniform float uLit, uWet;\nvarying vec2 vSelf, vCloth;\nvarying vec4 vLit;\nvarying vec3 vUpright;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 self_ = texture2D(uSelf, vSelf).rg;
        float hidden_ = mix(0.28, 1.0, mix(self_.r, self_.g, vLit.z)), soaked_ = max(vLit.w, uWet * smoothstep(0.25, 0.75, vLit.x));
        ${stripes ? `{
          float band = fract(vCloth.y / 0.062), soft = fwidth(vCloth.y / 0.062) + 0.02;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.10, 0.17, 0.34), smoothstep(0.36 - soft, 0.36 + soft, band) * (1.0 - smoothstep(0.80 - soft, 0.80 + soft, band)));
        }` : ''}
        diffuseColor.rgb *= 1.0 - ${cloth ? '0.45' : name === 'wood' ? '0.35' : '0.0'} * soaked_;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness${texture ? ' * texture2D(normalMap, vNormalMapUv).b' : ''};\nroughnessFactor = mix(roughnessFactor, ${cloth ? '0.55' : '0.16'}, 0.8 * soaked_);`)
      .replace('#include <normal_fragment_maps>', texture ? `{
          vec2 lean = (texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0) * ${relief.toFixed(2)};
          normal = normalize(tbn * vec3(lean, sqrt(max(1.0 - dot(lean, lean), 0.05))));
        }` : '')
      .replace('#include <aomap_fragment>', `
        float upward_ = dot(normalize(vUpright), normal), shade_ = clamp(hidden_ * vLit.x * (0.80 + 0.20 * upward_), 0.0, 1.0);
        reflectedLight.indirectDiffuse *= shade_;
        reflectedLight.indirectSpecular *= mix(0.10, 1.0, shade_) * ${cloth ? '0.6' : '1.0'};
        vec3 warm_ = vec3(1.0, 0.80, 0.55) * vLit.y * uLit * 62.0 * hidden_;
        reflectedLight.indirectDiffuse += warm_ * diffuseColor.rgb;
        reflectedLight.indirectSpecular += warm_ * 0.05 * metalnessFactor;`)
  }
  return made
}

function deckLight(x, y, z, out) {
  let best = null
  for (const floor of Object.values(LIT)) if (y > floor.level - 0.1 && x > floor.x - 0.5 && x < floor.x + (floor.columns - 1) * PLAN.cell + 0.5 && (!best || floor.level > best.level)) best = floor
  if (!best || y > best.level + 2.6) return out.set(1, 0)
  const u = clamp((x - best.x) / PLAN.cell, 0, best.columns - 1.001), v = clamp((z + 4.5) / PLAN.cell, 0, best.rows - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = (j * best.columns + i) * 2, next = best.columns * 2, { light } = best
  const at = k => (light[o + k] * (1 - a) + light[o + 2 + k] * a) * (1 - b) + (light[o + next + k] * (1 - a) + light[o + next + 2 + k] * a) * b
  return out.set(clamp(at(0) / BRIGHTEST_DAY / OPEN_SKY, 0, 1), at(1))
}

function shadows(count) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), hazed(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: 'attribute vec3 lit;\nvarying vec2 vAt;\nvarying vec3 vLit;\nvoid main() { vAt = position.xz; vLit = lit; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vAt;\nvarying vec3 vLit;\nvoid main() { vec2 edge = 1.0 - smoothstep(1.0 - 2.0 * vLit.yz, vec2(1.0), abs(vAt)); float dark = edge.x * edge.y * vLit.x; if (dark < 0.004) discard; gl_FragColor = vec4(0.012, 0.010, 0.008, dark); }',
  })), count)
  mesh.geometry.setAttribute('lit', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
  mesh.frustumCulled = false
  mesh.renderOrder = -0.6
  return mesh
}

async function picture(renderer, name, colour) {
  const map = await new THREE.TextureLoader().loadAsync(`motoryacht/${name}.webp`)
  Object.assign(map, { flipY: false, anisotropy: 8, colorSpace: colour ? THREE.SRGBColorSpace : THREE.NoColorSpace })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  renderer.initTexture(map)
  return map
}

export async function createLooseView(renderer, loose) {
  const names = ['canvas', 'terry', 'oiled-teak'].flatMap(name => [`${name}-colour`, `${name}-relief`])
  const [{ scene }, light, ...maps] = await Promise.all([new GLTFLoader().setPath('motoryacht/').setMeshoptDecoder(MeshoptDecoder).loadAsync('furniture.glb'), picture(renderer, 'furniture-light'), ...names.map(name => picture(renderer, name, name.endsWith('colour')))])
  const textures = Object.fromEntries(names.map((name, i) => [name, maps[i]])), skins = {}, group = new THREE.Group(), kinds = [], place = new THREE.Matrix4(), inverse = new THREE.Matrix4(), day = new THREE.Vector2(), flat = new THREE.Quaternion(), way = new THREE.Vector3(), scale = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
  scene.updateMatrixWorld(true)
  for (const name of new Set(loose.things.map(thing => thing.name))) {
    const things = loose.things.filter(thing => thing.name === name), lit = new THREE.InstancedBufferAttribute(new Float32Array(things.length * 4), 4).setUsage(THREE.DynamicDrawUsage), meshes = []
    scene.getObjectByName(name).traverse(part => {
      if (!part.isMesh) return
      const geometry = part.geometry.clone(), look = part.material.name
      const floats = Float32Array.from({ length: geometry.attributes.position.count * 3 }, (_, i) => geometry.attributes.position.getComponent(Math.floor(i / 3), i % 3))
      geometry.setAttribute('position', new THREE.BufferAttribute(floats, 3))
      geometry.applyMatrix4(part.matrixWorld)
      geometry.setAttribute('lit', lit)
      const mesh = new THREE.InstancedMesh(geometry, skins[look] ??= material(look, textures, light), things.length)
      mesh.castShadow = look !== 'piping'
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      meshes.push(mesh)
      group.add(mesh)
    })
    kinds.push({ things, lit, meshes })
  }
  const standing = loose.things.filter(thing => thing.name in SHADOWED), blobs = shadows(standing.length)
  group.add(blobs)

  function darkenDeck() {
    standing.forEach((thing, i) => {
      const { half, bottom } = thing.shape, r = thing.r, floor = thing.afloat || thing.lost ? -Infinity : loose.deck.floorUnder(thing.x, thing.y, thing.z), gap = thing.y - floor
      const strength = SHADOWED[thing.name] * smoothstep(r[4], 0.2, 0.9) * (1 - smoothstep(gap + bottom, 0.05, 0.6)) * thing.day
      way.set(r[0], 0, r[6]).normalize()
      flat.setFromAxisAngle(UP, Math.atan2(-way.z, way.x))
      const long = half[0] + 0.14, wide = half[2] + 0.14
      blobs.setMatrixAt(i, place.compose(way.set(thing.x, strength > 0.004 ? floor + 0.006 : -99, thing.z), flat, scale.set(long, 1, wide)))
      blobs.geometry.attributes.lit.setXYZ(i, strength, Math.min(0.17 / long, 0.5), Math.min(0.17 / wide, 0.5))
    })
    blobs.instanceMatrix.needsUpdate = blobs.geometry.attributes.lit.needsUpdate = true
  }

  return {
    group,
    show(dt) {
      inverse.copy(group.matrixWorld).invert()
      for (const { things, lit, meshes } of kinds) {
        things.forEach((thing, i) => {
          const { r, shape: { middle: m } } = thing
          if (thing.lost) place.makeScale(0, 0, 0)
          else place.set(r[0], r[1], r[2], thing.x - r[0] * m[0] - r[1] * m[1] - r[2] * m[2], r[3], r[4], r[5], thing.y - r[3] * m[0] - r[4] * m[1] - r[5] * m[2], r[6], r[7], r[8], thing.z - r[6] * m[0] - r[7] * m[1] - r[8] * m[2], 0, 0, 0, 1)
          if (thing.afloat) {
            place.premultiply(inverse)
            day.set(1, 0)
          } else deckLight(thing.x, thing.y, thing.z, day)
          if (thing.stowed || !('day' in thing)) Object.assign(thing, { day: day.x, lamp: day.y, nested: 1, wet: 0 })
          thing.day = damp(thing.day, day.x, 6, dt)
          thing.lamp = damp(thing.lamp, day.y, 6, dt)
          thing.nested = damp(thing.nested, thing.stowed || Math.hypot(thing.x - thing.homeX, thing.y - thing.homeY, thing.z - thing.homeZ) < 0.12 ? 1 : 0, 4, dt)
          thing.wet = Math.max(thing.wet * Math.exp(-0.01 * dt), thing.afloat ? 1 : smoothstep(thing.soaked, 0, 0.3))
          lit.setXYZW(i, thing.day, thing.lamp, thing.nested, thing.wet)
          for (const mesh of meshes) mesh.setMatrixAt(i, place)
        })
        lit.needsUpdate = true
        for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true
      }
      darkenDeck()
    },
  }
}
