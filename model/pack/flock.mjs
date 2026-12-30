import { writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { mergeDocuments, prune, quantize, reorder, unpartition, weld } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'

const [target, ...sources] = process.argv.slice(2)

await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), all = new Document()
for (const source of sources) {
  const one = await io.read(source)
  for (const node of one.getRoot().listNodes()) node.setName(basename(source, '.glb').replace('deep-', ''))
  mergeDocuments(all, one)
}
const [first, ...others] = all.getRoot().listScenes()
for (const scene of others) {
  for (const node of scene.listChildren()) first.addChild(node)
  scene.dispose()
}
await all.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeColor: 16, quantizationVolume: 'mesh' }), prune({ keepAttributes: true }), unpartition())
all.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
const packed = await io.writeBinary(all)
writeFileSync(target, packed)
console.log(`${(packed.length / 1e6).toFixed(2)} MB`, first.listChildren().map(node => node.getName()).join(' '))
