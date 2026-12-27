import * as THREE from 'three'

export const FROM = new THREE.Vector3(-74, -24, -58), SPAN = new THREE.Vector3(144, 114, 104)

function volume(data, [x, y, z]) {
  const texture = new THREE.Data3DTexture(data, x, y, z)
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}

export const everywhere = (...value) => volume(new Uint8Array(value), [1, 1, 1])

export function bakeLight(geometry, lamps, onBaked) {
  const worker = new Worker(new URL('./occlusion-worker.js', import.meta.url)), span = SPAN.toArray()
  worker.onmessage = ({ data: { open, lamplight } }) => {
    worker.terminate()
    onBaked({ open: volume(open, span), lamplight: volume(lamplight, span) })
  }
  worker.postMessage({ position: geometry.attributes.position.array, index: geometry.index.array, lamps: lamps.map(({ x, y, z, size }) => ({ x, y, z, size })), from: FROM.toArray(), span })
}
