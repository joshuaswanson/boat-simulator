import * as THREE from 'three'
import { skin } from './submarine-skin.js'

const DECK = 2.95, RIM = 1.265, HINGE = -1.36, WIDE_OPEN = 1.88, DEEP = 11
export const TUBE = { deck: DECK, foot: DECK - DEEP }
export const HATCHES = [-1, 1].flatMap(side => Array.from({ length: 12 }, (_, k) => ({ x: 18.6 - 4 * k, z: 1.66 * side })))

const opening = { uHatch: { value: new THREE.Vector3() }, uLid: { value: new THREE.Matrix4() } }
const DECKED = new Set(['hull', 'hatch', 'gap', 'steel'])

/** the hull's own paint, but leaving out whatever lies on the open hatch, or, for the lid, showing nothing else */
function parted(material, lifted) {
  const { onBeforeCompile, customProgramCacheKey } = material
  material.customProgramCacheKey = () => `${customProgramCacheKey()} ${lifted ? 'lid' : 'parted'}`
  material.onBeforeCompile = (shader, renderer) => {
    onBeforeCompile(shader, renderer)
    Object.assign(shader.uniforms, opening)
    if (lifted) shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uLid;')
      .replace('#include <project_vertex>', `transformed = (inverse(toShip) * uLid * vec4(vShip, 1.0)).xyz;
        vNormal = normalize(mat3(viewMatrix) * transpose(mat3(uToShip)) * mat3(uLid) * vFace);
        #include <project_vertex>`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHatch;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${lifted ? 'if (!' : 'if '}(uHatch.z > 0.5 && vShip.y > 2.0 && length(vShip.xz - uHatch.xy) < ${RIM})${lifted ? ')' : ''} discard;`)
  }
  return material
}
export const hatchedSkin = (name, options) => DECKED.has(name) ? parted(skin(name, options), false) : skin(name, options)

function turned(points, material, sides = 48) {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides), material)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** the twenty-four missile hatches, any one of which can swing up off the tube beneath it */
export function createHatches(shell) {
  const group = new THREE.Group(), lid = new THREE.Group(), tube = new THREE.Group(), skins = {}
  const liner = new THREE.MeshStandardMaterial({ color: 0x59655c, roughness: 0.55, side: THREE.DoubleSide, vertexColors: true }), steel = new THREE.MeshStandardMaterial({ color: 0x8d918f, roughness: 0.35, metalness: 0.7, side: THREE.DoubleSide }), under = new THREE.MeshStandardMaterial({ color: 0x7c8780, roughness: 0.5, side: THREE.DoubleSide }), rubber = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.8, side: THREE.DoubleSide })
  const skinned = []
  shell.traverse(part => {
    if (!part.isMesh || !DECKED.has(part.material.name)) return
    const { name } = part.material, copy = new THREE.Mesh(part.geometry, skins[name] ??= parted(skin(name), true))
    copy.matrixAutoUpdate = false
    skinned.push([copy, part])
    copy.frustumCulled = false
    copy.userData.slight = true
    group.add(copy)
  })
  const wall = [[1.17, DECK - 0.02], ...Array.from({ length: 23 }, (_, k) => { const y = DECK - 0.35 - k * 0.46; return [[1.17, y + 0.06], [1.12, y + 0.04], [1.12, y - 0.04], [1.17, y - 0.06]] }).flat(), [1.17, TUBE.foot], [0, TUBE.foot]], bore = turned(wall, liner), { position } = bore.geometry.attributes
  bore.geometry.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: position.count * 3 }, (_, i) => 0.03 + 0.97 * Math.exp((position.getY(Math.floor(i / 3)) - DECK) / 1.5)), 3))
  tube.add(bore, turned([[1.17, DECK - 0.05], [1.17, DECK + 0.02], [1.20, DECK + 0.03], [1.285, DECK + 0.015], [1.285, DECK - 0.1]], steel), turned([[1.205, DECK + 0.028], [1.215, DECK + 0.045], [1.235, DECK + 0.045], [1.245, DECK + 0.026]], rubber))
  const body = new THREE.Group()
  body.position.x = -HINGE
  body.add(turned([[1.24, 0.03], [1.24, -0.02], [1.16, -0.05], [1.14, -0.30], [1.08, -0.34], [0.98, -0.34], [0.94, -0.26], [0, -0.17]], under), turned([[0.42, -0.21], [0.42, -0.30], [0.34, -0.32], [0, -0.32]], steel, 32))
  for (let k = 0; k < 8; k++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.10, 0.06).translate(0.70, -0.25, 0).rotateY(k * Math.PI / 4), under)
    rib.castShadow = true
    body.add(rib)
  }
  for (const z of [-0.42, 0.42]) body.add(new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.12, 0.13).translate(-1.24, -0.03, z), steel))
  lid.add(body)
  group.add(lid, tube)
  group.visible = false

  function settle() {
    group.updateWorldMatrix(true, false)
    shell.updateWorldMatrix(true, true)
    const homeward = group.matrixWorld.clone().invert()
    for (const [copy, part] of skinned) copy.matrix.multiplyMatrices(homeward, part.matrixWorld)
  }

  const hinge = new THREE.Vector3(), swing = new THREE.Matrix4(), back = new THREE.Matrix4()
  return {
    group,
    /** opens `hatch` by a share from shut to fully up */
    open({ x, z }, share) {
      if (share > 0 && !group.visible) settle()
      group.visible = share > 0
      opening.uHatch.value.set(x, z, group.visible ? 1 : 0)
      if (!group.visible) return
      hinge.set(x + HINGE, DECK, z)
      lid.position.copy(hinge)
      lid.rotation.z = WIDE_OPEN * share
      tube.position.set(x, 0, z)
      opening.uLid.value.makeTranslation(hinge).multiply(swing.makeRotationZ(lid.rotation.z)).multiply(back.makeTranslation(-hinge.x, -hinge.y, -hinge.z))
    },
  }
}
