import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const PAINTED = { hornet: 'hornet', 'hornet-spread': 'hornet', hawkeye: 'hawkeye', seahawk: 'seahawk', tractor: 'tractor', phalanx: 'phalanx', cart: 'cart', crane: 'crane', covers: 'covers' }
const NUMBERED = new Set(['modex', 'unit'])
const CLOSE = 16, MIDDLING = 95, SHADED = 60
const LIGHT_ENOUGH = 270000
const small = matchMedia('(pointer: coarse)').matches

export async function loadAirWing(renderer, painted) {
  const textures = new THREE.TextureLoader().setPath('airwing/'), models = new GLTFLoader().setPath('airwing/').setMeshoptDecoder(MeshoptDecoder)
  const picture = async (name, colorSpace) => {
    const map = await textures.loadAsync(`${name}${small ? '-half' : ''}.webp`)
    Object.assign(map, { flipY: false, colorSpace, anisotropy: renderer.capabilities.getMaxAnisotropy() })
    renderer.initTexture(map)
    return map
  }
  const skins = Object.fromEntries(await Promise.all([...new Set(Object.values(PAINTED))].map(async kind => {
    const [map, normalMap] = await Promise.all([picture(`${kind}-colour`, THREE.SRGBColorSpace), picture(`${kind}-relief`, THREE.NoColorSpace)])
    return [kind, painted(map, normalMap)]
  })))
  return Object.fromEntries(await Promise.all(Object.entries(PAINTED).map(async ([name, kind]) => {
    const { scene } = await models.loadAsync(`${name}.glb`), craft = { skin: skins[kind], marks: [] }
    scene.updateMatrixWorld(true)
    scene.traverse(part => {
      if (!part.isMesh) return
      const mark = /^mark-([a-z]+)/.exec(part.name)
      if (mark) craft.marks.push({ id: mark[1], geometry: part.geometry, matrix: part.matrixWorld })
      else craft[part.name] = { geometry: part.geometry, matrix: part.matrixWorld }
    })
    return [name, craft]
  })))
}

export class Fleet {
  group = new THREE.Group()
  parked = []

  constructor(models, glazing, signs) {
    Object.assign(this, { models, glazing, signs })
  }

  park(name, { x, y, z, turn = 0 }, modex) {
    const model = this.models[name], craft = new THREE.Group(), place = new THREE.Matrix4()
    craft.position.set(x, y, z)
    craft.rotation.y = turn
    craft.updateMatrix()
    const part = ({ geometry, matrix }, material) => {
      const mesh = Object.assign(new THREE.Mesh(geometry, material), { castShadow: true, receiveShadow: true, matrixAutoUpdate: false })
      mesh.matrix.copy(matrix)
      mesh.userData.slight = true
      craft.add(mesh)
      return mesh
    }
    const levels = [model.near, model.mid, model.far].map(level => part(level, model.skin))
    levels.forEach((mesh, n) => { mesh.visible = n === 2 })
    if (model.glass) Object.assign(part(model.glass, this.glazing), { renderOrder: -1, castShadow: false })
    for (const { id, geometry, matrix } of model.marks) this.signs.lay(NUMBERED.has(id) ? id + modex : id, geometry, place.copy(craft.matrix).multiply(matrix))
    model.near.geometry.computeBoundingSphere()
    const { center, radius } = model.near.geometry.boundingSphere
    this.parked.push({ craft, levels, detailed: !small || model.near.geometry.index.count < LIGHT_ENOUGH, centre: center.clone().applyMatrix4(model.near.matrix), radius: radius * model.near.matrix.getMaxScaleOnAxis() })
    this.group.add(craft)
  }

  show(camera) {
    const wider = Math.tan(camera.fov * Math.PI / 360) / 0.42, seen = new THREE.Vector3()
    for (const { craft, levels, detailed, centre, radius } of this.parked) {
      const away = Math.max(seen.copy(centre).applyMatrix4(craft.matrixWorld).distanceTo(camera.position) - radius, 0) * wider
      const level = away < CLOSE && detailed ? 0 : away < MIDDLING ? 1 : 2
      levels.forEach((mesh, n) => {
        mesh.visible = n === level
        mesh.castShadow = away < SHADED
      })
    }
  }
}
