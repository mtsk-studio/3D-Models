import { DRACOLoader, DRACO_GLTF_CONFIG } from 'three/addons/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export function configure(loader, renderer, formats) {
  const decoders = []
  if (formats.includes('Draco')) {
    const draco = new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG).setWorkerLimit(2)
    loader.setDRACOLoader(draco)
    decoders.push(draco)
  }
  if (formats.includes('KTX2')) {
    const ktx = new KTX2Loader().setWorkerLimit(2).detectSupport(renderer)
    loader.setKTX2Loader(ktx)
    decoders.push(ktx)
  }
  if (formats.includes('Meshopt')) loader.setMeshoptDecoder(MeshoptDecoder)
  return () => decoders.forEach((d) => d.dispose())
}
