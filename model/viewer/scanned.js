import * as THREE from 'three'

const FOLDER = new URL('venice/', import.meta.url), LAYERS = 10
/** what the scanned surfaces are, in the order they lie on their sheet */
export const SCAN = { PLASTER: 0, WORN: 1, BRICK: 2, BLOCKS: 3, TILES: 4, MARBLE: 5, PLANKS: 6, MOSSY: 7, GRAVEL: 8, RUBBLE: 9 }

/** cuts a sheet of square tiles into the layers of one texture */
export async function layers(renderer, name, colorSpace) {
  const sheet = await createImageBitmap(await (await fetch(new URL(name, FOLDER))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), side = sheet.width / 4, map = new THREE.DataArrayTexture(null, side, side, LAYERS)
  Object.assign(map, { colorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true })
  renderer.initTexture(map)
  const gl = renderer.getContext(), pen = new OffscreenCanvas(side, side).getContext('2d')
  renderer.state.activeTexture(gl.TEXTURE0)
  renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(map).__webglTexture)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  for (let k = 0; k < LAYERS; k++) {
    pen.drawImage(sheet, (k % 4) * side, Math.floor(k / 4) * side, side, side, 0, 0, side, side)
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, side, side, 1, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas)
  }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  sheet.close()
  return map
}
