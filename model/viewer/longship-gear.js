import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const { damp, smoothstep } = THREE.MathUtils
const ON_DECK = 0.72, HUNG = 0.86, PLAIN = new Set(['rope', 'hide'])

export async function createGear(loose, skins) {
  const { scene } = await new GLTFLoader().setPath('longship/').setMeshoptDecoder(MeshoptDecoder).loadAsync('gear.glb')
  const group = new THREE.Group(), kinds = [], place = new THREE.Matrix4(), inverse = new THREE.Matrix4()
  scene.updateMatrixWorld(true)
  for (const name of new Set(loose.things.map(thing => thing.name))) {
    const things = loose.things.filter(thing => thing.name === name), lit = new THREE.InstancedBufferAttribute(new Float32Array(things.length * 4), 4).setUsage(THREE.DynamicDrawUsage), meshes = []
    scene.getObjectByName(name).traverse(part => {
      if (!part.isMesh) return
      const geometry = part.geometry.clone(), { position, color } = geometry.attributes
      geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: position.count * 3 }, (_, i) => position.getComponent(Math.floor(i / 3), i % 3)), 3))
      geometry.applyMatrix4(part.matrixWorld)
      geometry.setAttribute('shade', color)
      geometry.deleteAttribute('color')
      geometry.setAttribute('lit', lit)
      const mesh = new THREE.InstancedMesh(geometry, skins(part.material.name, { loose: true }), things.length)
      Object.assign(mesh, { castShadow: !PLAIN.has(part.material.name), receiveShadow: true, frustumCulled: false })
      meshes.push(mesh)
      group.add(mesh)
    })
    kinds.push({ things, lit, meshes })
  }
  return {
    group,
    show(dt) {
      inverse.copy(group.matrixWorld).invert()
      for (const { things, lit, meshes } of kinds) {
        things.forEach((thing, i) => {
          const { r, shape: { middle: m } } = thing, day = thing.afloat ? 1 : thing.kind.hung ? HUNG : ON_DECK
          if (thing.lost) place.makeScale(0, 0, 0)
          else place.set(r[0], r[1], r[2], thing.x - r[0] * m[0] - r[1] * m[1] - r[2] * m[2], r[3], r[4], r[5], thing.y - r[3] * m[0] - r[4] * m[1] - r[5] * m[2], r[6], r[7], r[8], thing.z - r[6] * m[0] - r[7] * m[1] - r[8] * m[2], 0, 0, 0, 1)
          if (thing.afloat) place.premultiply(inverse)
          thing.day = thing.stowed ? day : damp(thing.day ?? day, day, 6, dt)
          thing.wet = Math.max((thing.wet ?? 0) * Math.exp(-0.02 * dt), thing.afloat ? 1 : smoothstep(thing.soaked, 0, 0.3))
          lit.setXYZW(i, thing.day, 0, 0, thing.wet)
          for (const mesh of meshes) mesh.setMatrixAt(i, place)
        })
        lit.needsUpdate = true
        for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true
      }
    },
  }
}
