import * as THREE from 'three'

const { addEventListener, removeEventListener } = THREE.EventDispatcher.prototype
const onTheCard = new Set()

THREE.EventDispatcher.prototype.addEventListener = function (type, listener) {
  if (type === 'dispose') onTheCard.add(this)
  addEventListener.call(this, type, listener)
}
THREE.EventDispatcher.prototype.removeEventListener = function (type, listener) {
  removeEventListener.call(this, type, listener)
  if (type === 'dispose' && !this._listeners?.dispose?.length) onTheCard.delete(this)
}

function usedIn(scene, renderer) {
  const used = new Set(), keep = value => { if (value?.isTexture) used.add(value); else if (Array.isArray(value)) value.forEach(keep) }
  scene.traverse(o => {
    if (o.geometry) used.add(o.geometry)
    for (const material of [o.material, o.customDepthMaterial].flat()) {
      if (!material) continue
      used.add(material)
      Object.values(material).forEach(keep)
      for (const uniforms of [material.uniforms, renderer.properties.get(material).uniforms]) for (const uniform of Object.values(uniforms ?? {})) keep(uniform?.value)
    }
  })
  return used
}

export function clearTheCard(scene, renderer, spared) {
  const used = usedIn(scene, renderer)
  for (const thing of spared) used.add(thing)
  for (const thing of [...onTheCard]) if (!used.has(thing)) thing.dispose()
  renderer.renderLists.dispose()
}
