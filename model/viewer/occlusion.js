import * as THREE from 'three'

function volume(data, [x, y, z]) {
  const texture = new THREE.Data3DTexture(data, x, y, z)
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}

export const everywhere = (...value) => volume(new Uint8Array(value), [1, 1, 1])

export function bakeLight({ position, index }, lamps, { from, span }, onBaked) {
  const worker = new Worker(new URL('./occlusion-worker.js', import.meta.url))
  worker.onmessage = ({ data: { open, lamplight } }) => {
    worker.terminate()
    onBaked({ open: volume(open, span.toArray()), lamplight: volume(lamplight, span.toArray()) })
  }
  worker.postMessage({ position, index, lamps: lamps.map(({ x, y, z, size }) => ({ x, y, z, size })), from: from.toArray(), span: span.toArray() })
}
