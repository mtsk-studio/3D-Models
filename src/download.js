// Pages can gzip assets. The browser returns decoded chunks, so use the original
// file size from the catalog, not the compressed Content-Length header.
export async function readTransfer(response, total, onProgress, kind = 'GLB') {
  if (!response.ok) throw Error(kind + ' request failed: HTTP ' + response.status)
  const mismatch = () => Error('The ' + kind + ' does not match its published size')
  if (!response.body?.getReader) {
    const data = await response.arrayBuffer()
    if (data.byteLength !== total) throw mismatch()
    onProgress(total)
    return data
  }
  const bytes = new Uint8Array(total)
  const reader = response.body.getReader()
  let loaded = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (loaded + value.byteLength > total) {
        await reader.cancel()
        throw mismatch()
      }
      bytes.set(value, loaded)
      loaded += value.byteLength
      if (loaded < total) onProgress(loaded)
    }
  } finally {
    reader.releaseLock()
  }
  if (loaded !== total) throw mismatch()
  onProgress(total)
  return bytes.buffer
}

export function transferLabel(loaded, total) {
  const scale = total >= 1e6 ? 1e6 : 1000
  const unit = scale === 1e6 ? ' MB' : ' KB'
  const format = (n) => (n / scale).toFixed(scale === 1e6 ? 2 : 1) + unit
  return {
    amount: format(loaded) + ' / ' + format(total),
    percent: Math.floor((loaded / total) * 100) + '%',
  }
}
