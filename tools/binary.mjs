import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
// The exporter reads its binary Blob through a browser FileReader.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
export async function binary(scene) {
  return Buffer.from(await new GLTFExporter().parseAsync(scene, { binary: true }))
}
